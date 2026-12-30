import { matchCategories, type Channel } from './channels';
import { parseCategories, parseDetail, parseList, parsePageCount, sampleUrl } from './cms';
import { findSource, sourceUrlCandidates } from './sources';
import type { Category, Source, SourceResult, VideoDetail, VideoItem } from './types';

// 百度等慢源实测可达 26s，留出移动网络抖动余量；结果按源增量显示，不会阻塞快源。
const REQUEST_TIMEOUT = 45_000;
/** 频道浏览有其它源可以补位，不必为单个慢源等太久 */
const BROWSE_TIMEOUT = 15_000;
/** 添加源时宁可多等：部分可用源首次响应超过 15s */
const VERIFY_TIMEOUT = 30_000;
const ADULT_PATTERN = /(?:无码|有码|素人|女优|巨乳|中出|强奸|人妻|乱伦|AV片|AV女優|成人|色情|情色|番号)/i;
const ADULT_TYPE_PATTERN = /伦理|三级|擦边|写真|两性|情色|福利/;

function isAllowed(item: VideoItem): boolean {
  return !ADULT_PATTERN.test(`${item.name} ${item.typeName ?? ''}`) && !ADULT_TYPE_PATTERN.test(item.typeName ?? '');
}

export function normalize(value: string): string {
  return value.toLowerCase().replace(/[\s·•:：\-—_!！?？,.，。'"“”‘’《》【】()[\]（）]/g, '');
}

function apiUrl(source: Source, params: Record<string, string>): string {
  const separator = source.url.includes('?') ? '&' : '?';
  const query = Object.entries(params)
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .join('&');
  return `${source.url}${separator}${query}`;
}

async function fetchJson(url: string, timeout = REQUEST_TIMEOUT): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json, text/plain, */*',
        'User-Agent': 'LibreTV-Mobile/1.0',
      },
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const raw = (await response.text()).replace(/^\uFEFF/, '').trim();
    return JSON.parse(raw) as unknown;
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw new Error('请求超时');
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function settle(
  source: Source,
  load: () => Promise<{ items: VideoItem[]; hasMore: boolean }>
): Promise<SourceResult> {
  const startedAt = Date.now();
  try {
    const { items, hasMore } = await load();
    return { source, items: items.filter(isAllowed), hasMore, elapsed: Date.now() - startedAt };
  } catch (error) {
    return {
      source,
      items: [],
      hasMore: false,
      elapsed: Date.now() - startedAt,
      error: error instanceof Error ? error.message : '请求失败',
    };
  }
}

const categoryCache = new Map<string, Promise<Category[]>>();

function loadCategories(source: Source): Promise<Category[]> {
  const cached = categoryCache.get(source.key);
  if (cached) return cached;
  const request = fetchJson(apiUrl(source, { ac: 'list' }), BROWSE_TIMEOUT).then(parseCategories);
  categoryCache.set(source.key, request);
  // 失败不缓存，下次进入频道可以重试
  request.catch(() => categoryCache.delete(source.key));
  return request;
}

/** 轮流取各分类的条目，避免列表前几屏全是同一类型 */
function interleave(lists: VideoItem[][]): VideoItem[] {
  const length = Math.max(0, ...lists.map((list) => list.length));
  return Array.from({ length }, (_, index) => lists.map((list) => list[index]))
    .flat()
    .filter((item): item is VideoItem => item !== undefined);
}

export function loadChannelPage(
  source: Source,
  channel: Channel,
  genreKey: string | null,
  page: number,
  genreLimit: number
): Promise<SourceResult> {
  return settle(source, async () => {
    const categories = matchCategories(await loadCategories(source), channel, genreKey, genreLimit);
    const settled = await Promise.allSettled(
      categories.map((category) =>
        fetchJson(apiUrl(source, { ac: 'videolist', t: category.id, pg: String(page) }), BROWSE_TIMEOUT)
      )
    );
    const payloads = settled.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []));
    const failure = settled.find((result) => result.status === 'rejected');
    if (payloads.length === 0 && failure?.status === 'rejected') throw failure.reason;
    return {
      items: interleave(payloads.map((payload) => parseList(payload, source))),
      hasMore: payloads.some((payload) => parsePageCount(payload) > page),
    };
  });
}

export async function searchVideos(
  keyword: string,
  sources: Source[],
  onResult: (result: SourceResult) => void
): Promise<void> {
  const query = keyword.trim();
  const needle = normalize(query);
  await Promise.all(
    sources.map(async (source) => {
      const result = await settle(source, async () => {
        const payload = await fetchJson(apiUrl(source, { ac: 'videolist', pg: '1', wd: query }));
        const items = parseList(payload, source).filter((item) => normalize(item.name).includes(needle));
        return { items, hasMore: false };
      });
      onResult(result);
    })
  );
}

export async function loadDetail(source: Source, id: string, timeout = REQUEST_TIMEOUT): Promise<VideoDetail> {
  const payload = await fetchJson(apiUrl(source, { ac: 'videolist', ids: id }), timeout);
  return parseDetail(payload, source);
}

/** 列表没有附带播放地址时，从详情里取一集 */
export async function loadEpisodeUrl(item: VideoItem): Promise<string | undefined> {
  const source = findSource(item.sourceKey);
  return source ? sampleUrl((await loadDetail(source, item.id, BROWSE_TIMEOUT)).episodes) : undefined;
}

/** 确认地址是可用的点播接口，返回实际可用的地址 */
export async function verifySource(input: string): Promise<string> {
  const candidates = sourceUrlCandidates(input);
  if (candidates.length === 0) throw new Error('请输入有效的网址，例如 https://example.com/api.php/provide/vod');
  let reason = '';
  for (const url of candidates) {
    const source: Source = { key: 'verify', name: 'verify', url, note: '' };
    try {
      const items = parseList(await fetchJson(apiUrl(source, { ac: 'videolist', pg: '1' }), VERIFY_TIMEOUT), source);
      if (items.some(isAllowed)) return url;
      reason = '接口没有返回影片数据';
    } catch (error) {
      reason =
        error instanceof SyntaxError
          ? '返回的不是 JSON 数据，请确认是 Apple CMS 的 JSON 接口'
          : `无法连接到该地址（${error instanceof Error ? error.message : '请求失败'}）`;
    }
  }
  throw new Error(reason);
}
