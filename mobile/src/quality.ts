import { fetch } from 'expo/fetch';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { loadEpisodeUrl } from './api';
import { decryptAes128, isPlaceholderSize, parseVideoSize, qualityHeight, type VideoSize } from './media';
import type { VideoGroup, VideoItem } from './types';

/**
 * 分辨率不在点播接口里，只能从播放列表或分片开头读取。
 * 每部影片只请求几十 KB，结果保存在本机，再次出现时直接使用。
 */

const STORAGE_KEY = 'libretv-mobile:quality-v1';
const MAX_ENTRIES = 1500;
const TTL = 30 * 24 * 3600_000;
/** 读不出分辨率的结果隔天重试，源站可能换了片源 */
const UNKNOWN_TTL = 24 * 3600_000;
const RETRY_AFTER = 5 * 60_000;
const CONCURRENCY = 10;
const TIMEOUT = 12_000;
const PLAYLIST_BYTES = 48 * 1024;
const SEGMENT_BYTES = 16 * 1024;

interface Entry {
  /** 0 表示源站可访问，但读不出分辨率 */
  height: number;
  at: number;
}

const keyOf = (item: Pick<VideoItem, 'sourceKey' | 'id'>) => `${item.sourceKey}:${item.id}`;

const entries = new Map<string, Entry>();
const failedAt = new Map<string, number>();

// ——— 订阅与持久化 ———

const listeners = new Set<() => void>();
let version = 0;
let notifyTimer: ReturnType<typeof setTimeout> | undefined;
let saveTimer: ReturnType<typeof setTimeout> | undefined;

function changed(): void {
  // 合并短时间内的多条结果，避免列表逐条重排
  notifyTimer ??= setTimeout(() => {
    notifyTimer = undefined;
    version += 1;
    listeners.forEach((listener) => listener());
  }, 600);
}

function save(): void {
  saveTimer ??= setTimeout(() => {
    saveTimer = undefined;
    const recent = [...entries].sort((a, b) => b[1].at - a[1].at).slice(0, MAX_ENTRIES);
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(recent)).catch(() => {});
  }, 2000);
}

const restored = AsyncStorage.getItem(STORAGE_KEY)
  .then((raw) => {
    const saved: unknown = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(saved)) return;
    for (const [key, entry] of saved as [string, Entry][]) {
      if (!entries.has(key) && Number.isFinite(entry?.height) && Date.now() - entry.at < (entry.height ? TTL : UNKNOWN_TTL)) entries.set(key, entry);
    }
    changed();
  })
  .catch(() => {});

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** 订阅分辨率变化；返回值可作为排序等计算的依赖 */
export function useQualityVersion(): number {
  return useSyncExternalStore(subscribe, () => version, () => version);
}

/** 影片在各来源中的最高分辨率；只在数值变化时触发重绘 */
export function useGroupHeight(group: VideoGroup): number {
  const read = () => groupHeight(group);
  return useSyncExternalStore(subscribe, read, read);
}

// ——— 档位 ———

const TIERS: [height: number, label: string][] = [
  [2160, '4K'],
  [1440, '2K'],
  [1080, '1080P'],
  [720, '720P'],
  [540, '540P'],
  [480, '480P'],
  [360, '360P'],
];

/** 片源常有轻微裁切，与标准档位相差 15% 以内视为同一档 */
function tierOf(height: number): [height: number, label: string] {
  const near = TIERS.filter(([value]) => Math.abs(value - height) <= value * 0.15);
  near.sort((a, b) => Math.abs(a[0] - height) - Math.abs(b[0] - height));
  return near[0] ?? [height, `${height}P`];
}

export function qualityLabel(height: number): string | undefined {
  return height > 0 ? tierOf(height)[1] : undefined;
}

export function isHighQuality(height: number): boolean {
  return height > 0 && tierOf(height)[0] >= 1080;
}

export function heightOf(item: Pick<VideoItem, 'sourceKey' | 'id'>): number {
  return entries.get(keyOf(item))?.height ?? 0;
}

/** 已经有探测结论（包括读不出），不必再等待 */
export function isProbed(item: VideoItem): boolean {
  return entries.has(keyOf(item));
}

/** 用于排序：同一档位视为相等，未知排在最后 */
export function itemTier(item: VideoItem): number {
  const height = heightOf(item);
  return height > 0 ? tierOf(height)[0] : 0;
}

export function groupHeight(group: VideoGroup): number {
  return Math.max(...group.items.map(heightOf));
}

export function groupTier(group: VideoGroup): number {
  return Math.max(...group.items.map(itemTier));
}

/** 分辨率从高到低；同档保持原有顺序 */
export function byQuality<T>(list: T[], tier: (entry: T) => number): T[] {
  return list
    .map((entry) => ({ entry, tier: tier(entry) }))
    .sort((a, b) => b.tier - a.tier)
    .map(({ entry }) => entry);
}

/** 播放器解码得到的真实分辨率，优先于探测结果 */
export function recordQuality(item: Pick<VideoItem, 'sourceKey' | 'id'>, sizes: VideoSize[]): void {
  const height = Math.max(0, ...sizes.filter((size) => !isPlaceholderSize(size)).map(qualityHeight));
  if (!height || heightOf(item) === height) return;
  entries.set(keyOf(item), { height, at: Date.now() });
  changed();
  save();
}

// ——— 探测 ———

interface Chunk {
  data: Uint8Array;
  /** 跳转后的最终地址，用于解析相对路径 */
  url: string;
}

async function read(url: string, limit: number, signal: AbortSignal, partial = false): Promise<Chunk> {
  const response = await fetch(url, { signal, headers: partial ? { Range: `bytes=0-${limit - 1}` } : {} });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const reader = response.body?.getReader();
  const finalUrl = response.url || url;
  if (!reader) return { data: new Uint8Array(await response.arrayBuffer()).subarray(0, limit), url: finalUrl };
  const out = new Uint8Array(limit);
  let size = 0;
  while (size < limit) {
    const { done, value } = await reader.read();
    if (done) break;
    const chunk = value.subarray(0, limit - size);
    out.set(chunk, size);
    size += chunk.length;
  }
  // 部分源站忽略 Range，读够后主动断开，避免下载整个分片
  reader.cancel().catch(() => {});
  return { data: out.subarray(0, size), url: finalUrl };
}

async function readPlaylist(url: string, signal: AbortSignal): Promise<{ text: string; url: string }> {
  const chunk = await read(url, PLAYLIST_BYTES, signal);
  return { text: new TextDecoder().decode(chunk.data), url: chunk.url };
}

function lines(playlist: string): string[] {
  return playlist.split('\n').map((line) => line.trim()).filter(Boolean);
}

function hexBytes(hex: string): Uint8Array {
  return Uint8Array.from(hex.padStart(32, '0').match(/../g) ?? [], (pair) => Number.parseInt(pair, 16));
}

async function readSegment(playlist: string, base: string, signal: AbortSignal): Promise<Uint8Array | undefined> {
  const list = lines(playlist);
  const init = playlist.match(/#EXT-X-MAP:.*?URI="([^"]+)"/)?.[1];
  const first = init ?? list.find((line) => !line.startsWith('#'));
  if (!first) return undefined;
  const { data } = await read(new URL(first, base).href, SEGMENT_BYTES, signal, true);
  const encryption = list.find((line) => line.startsWith('#EXT-X-KEY:'));
  const method = encryption?.match(/METHOD=([^,]+)/)?.[1];
  if (init || !encryption || !method || method === 'NONE') return data;
  const uri = encryption.match(/URI="([^"]+)"/)?.[1];
  if (method !== 'AES-128' || !uri) return undefined;
  const { data: key } = await read(new URL(uri, base).href, 16, signal);
  // 未声明 IV 时按规范使用分片序号
  const sequence = Number(playlist.match(/#EXT-X-MEDIA-SEQUENCE:(\d+)/)?.[1] ?? 0);
  const iv = hexBytes(encryption.match(/IV=0x([0-9a-f]+)/i)?.[1] ?? sequence.toString(16));
  return key.length === 16 ? decryptAes128(data, key, iv) : undefined;
}

async function readHeight(url: string, signal: AbortSignal): Promise<number> {
  if (!/\.m3u8(?:[?#]|$)/i.test(url)) {
    if (!/\.mp4(?:[?#]|$)/i.test(url)) return 0;
    const size = parseVideoSize((await read(url, 256 * 1024, signal, true)).data);
    return size ? qualityHeight(size) : 0;
  }
  let playlist = await readPlaylist(url, signal);
  const declared = [...playlist.text.matchAll(/RESOLUTION=(\d+)x(\d+)/g)]
    .map((match) => ({ width: Number(match[1]), height: Number(match[2]) }))
    .filter((size) => !isPlaceholderSize(size))
    .map(qualityHeight);
  if (declared.length > 0) return Math.max(...declared);
  if (!playlist.text.includes('#EXTM3U')) return 0;

  if (playlist.text.includes('#EXT-X-STREAM-INF')) {
    const child = lines(playlist.text).filter((line) => !line.startsWith('#')).pop();
    if (!child) return 0;
    playlist = await readPlaylist(new URL(child, playlist.url).href, signal);
  }
  const segment = await readSegment(playlist.text, playlist.url, signal);
  const size = segment && parseVideoSize(segment);
  return size ? qualityHeight(size) : 0;
}

interface Job {
  item: VideoItem;
  scope: string;
  done: Promise<void>;
  finish: () => void;
}

const queue: Job[] = [];
const jobs = new Map<string, Job>();
let running = 0;

async function run(job: Job): Promise<void> {
  const key = keyOf(job.item);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT);
  try {
    const url = job.item.sample ?? (await loadEpisodeUrl(job.item));
    const height = url ? await readHeight(url, controller.signal) : 0;
    // 播放器可能已先一步写入真实值
    if (!heightOf(job.item)) entries.set(key, { height, at: Date.now() });
    changed();
    save();
  } catch {
    failedAt.set(key, Date.now());
  } finally {
    clearTimeout(timer);
    jobs.delete(key);
    job.finish();
  }
}

function pump(): void {
  while (running < CONCURRENCY) {
    const job = queue.shift();
    if (!job) return;
    running += 1;
    void run(job).finally(() => {
      running -= 1;
      pump();
    });
  }
}

/**
 * 探测一批影片。scope 标识发起的页面，离开页面时用 cancelProbes 撤回未开始的任务；
 * urgent 用于用户正在查看的内容，排到队首。
 */
export async function probeQualities(items: VideoItem[], scope: string, urgent = false): Promise<void> {
  await restored;
  const waiting: Promise<void>[] = [];
  const added: Job[] = [];
  for (const item of items) {
    const key = keyOf(item);
    const pending = jobs.get(key);
    if (pending) {
      const index = urgent ? queue.indexOf(pending) : -1;
      if (index >= 0) {
        queue.splice(index, 1);
        pending.scope = scope;
        added.push(pending);
      }
      waiting.push(pending.done);
      continue;
    }
    if (entries.has(key) || Date.now() - (failedAt.get(key) ?? 0) < RETRY_AFTER) continue;
    let finish = () => {};
    const done = new Promise<void>((resolve) => (finish = resolve));
    const job = { item, scope, done, finish };
    jobs.set(key, job);
    added.push(job);
    waiting.push(done);
  }
  if (urgent) queue.unshift(...added);
  else queue.push(...added);
  pump();
  await Promise.all(waiting);
}

export function cancelProbes(scope: string): void {
  for (let index = queue.length - 1; index >= 0; index--) {
    const job = queue[index];
    if (job?.scope !== scope) continue;
    queue.splice(index, 1);
    jobs.delete(keyOf(job.item));
    job.finish();
  }
}

/** 最多等待指定时间：慢源不应拖住整个列表 */
export function within(task: Promise<void>, ms: number): Promise<void> {
  return Promise.race([task, new Promise<void>((resolve) => setTimeout(resolve, ms))]);
}

/**
 * 列表随分辨率结果重排；locked 后保持当前顺序，新条目只追加在末尾，
 * 避免用户滚动或正要点击时卡片移位。
 */
export function useSettledOrder(ranked: VideoGroup[], locked: boolean): VideoGroup[] {
  const order = useRef<string[]>([]);
  const list = useMemo(() => {
    if (!locked) return ranked;
    const position = new Map(order.current.map((key, index) => [key, index]));
    const last = position.size;
    return ranked
      .map((group) => ({ group, at: position.get(group.key) ?? last }))
      .sort((a, b) => a.at - b.at)
      .map(({ group }) => group);
  }, [locked, ranked]);
  useEffect(() => {
    order.current = list.map((group) => group.key);
  }, [list]);
  return list;
}
