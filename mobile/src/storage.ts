import AsyncStorage from '@react-native-async-storage/async-storage';
import { DEFAULT_SOURCES } from './sources';
import type { Source } from './types';

const SOURCES_KEY = 'libretv-mobile:sources-v2';
const CUSTOM_KEY = 'libretv-mobile:custom-sources';
const LEGACY_SOURCES_KEY = 'libretv-mobile:enabled-sources';
const SEARCHES_KEY = 'libretv-mobile:recent-searches';
const MAX_SEARCHES = 12;

/** 旧版只存启用列表，没有记录当时有哪些源；这里是旧版内置的全部 key */
const LEGACY_KNOWN = ['wujin', '360', 'huya', 'guangsu', 'hongniu', 'baidu', 'haohua', 'senlin', 'zuida'];

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string') : [];
}

async function readJson(key: string): Promise<unknown> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  AsyncStorage.setItem(key, JSON.stringify(value)).catch(() => {});
}

/** 保留用户的启停选择；版本更新后新增的源默认启用，已移除的源自动剔除 */
export function resolveEnabled(enabled: string[], known: string[], custom: Source[] = []): string[] {
  return [
    ...DEFAULT_SOURCES.map((source) => source.key).filter((key) => enabled.includes(key) || !known.includes(key)),
    ...custom.map((source) => source.key).filter((key) => enabled.includes(key)),
  ];
}

function isSource(value: unknown): value is Source {
  const source = value as Partial<Source> | null;
  return [source?.key, source?.name, source?.url].every((field) => typeof field === 'string' && field);
}

export interface SourceState {
  custom: Source[];
  enabled: string[];
}

export async function loadSourceState(): Promise<SourceState> {
  const stored = await readJson(CUSTOM_KEY);
  const custom = Array.isArray(stored) ? stored.filter(isSource) : [];
  const saved = await readJson(SOURCES_KEY);
  if (saved && typeof saved === 'object') {
    const { enabled, known } = saved as { enabled?: unknown; known?: unknown };
    return { custom, enabled: resolveEnabled(strings(enabled), strings(known), custom) };
  }
  const legacy = await readJson(LEGACY_SOURCES_KEY);
  if (Array.isArray(legacy)) return { custom, enabled: resolveEnabled(strings(legacy), LEGACY_KNOWN, custom) };
  return { custom, enabled: [...DEFAULT_SOURCES, ...custom].map((source) => source.key) };
}

export function saveSourceState({ custom, enabled }: SourceState): void {
  writeJson(CUSTOM_KEY, custom);
  writeJson(SOURCES_KEY, { enabled, known: DEFAULT_SOURCES.map((source) => source.key) });
}

export async function loadSearches(): Promise<string[]> {
  return strings(await readJson(SEARCHES_KEY)).slice(0, MAX_SEARCHES);
}

export function withSearch(searches: string[], keyword: string): string[] {
  return [keyword, ...searches.filter((entry) => entry !== keyword)].slice(0, MAX_SEARCHES);
}

export function saveSearches(searches: string[]): void {
  writeJson(SEARCHES_KEY, searches);
}
