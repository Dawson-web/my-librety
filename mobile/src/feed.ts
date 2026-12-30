import { loadChannelPage, normalize } from './api';
import type { Channel } from './channels';
import { byQuality, groupTier } from './quality';
import type { Source, VideoGroup, VideoItem } from './types';

function sameRelease(a?: string, b?: string): boolean {
  const left = Number.parseInt(a ?? '', 10);
  const right = Number.parseInt(b ?? '', 10);
  // 各源标注的年份常差一年；差得更多才视为同名的另一部作品
  return !left || !right || Math.abs(left - right) <= 1;
}

/** 把新条目并入已有分组：同名影片合并来源，新影片只追加到末尾，已显示的卡片不会移位 */
export function mergeGroups(previous: VideoGroup[], items: VideoItem[]): VideoGroup[] {
  if (items.length === 0) return previous;
  const groups = [...previous];
  const byName = new Map<string, number[]>();
  groups.forEach((group, index) => {
    const name = normalize(group.name);
    byName.set(name, [...(byName.get(name) ?? []), index]);
  });

  for (const item of items) {
    const name = normalize(item.name);
    const candidates = byName.get(name) ?? [];
    const index = candidates.find((candidate) => sameRelease(groups[candidate]?.items[0].year, item.year));
    const group = index === undefined ? undefined : groups[index];
    if (index === undefined || !group) {
      byName.set(name, [...candidates, groups.length]);
      groups.push({ key: `${item.sourceKey}:${item.id}`, name: item.name, items: [item] });
    } else if (!group.items.some((existing) => existing.sourceKey === item.sourceKey)) {
      groups[index] = { ...group, items: [...group.items, item] };
    }
  }
  return groups;
}

/** 搜索排序：片名完全一致的正片在最前，其次是其他正片、短剧；每一档内分辨率高的优先 */
export function rankGroups(groups: VideoGroup[], keyword: string): VideoGroup[] {
  const needle = normalize(keyword);
  const rank = (group: VideoGroup) => {
    const name = normalize(group.name);
    const relevance = name === needle ? 0 : 1;
    const isShort = /短剧|都市|爽剧|仙侠|穿越|总裁|重生|脑洞悬疑|漫剧/.test(group.items[0].typeName ?? '');
    return relevance + (isShort ? 2 : 0);
  };
  const prefixed = (group: VideoGroup) => (normalize(group.name).startsWith(needle) ? 0 : 1);
  return byQuality([...groups].sort((a, b) => prefixed(a) - prefixed(b)), groupTier)
    .map((group) => ({ group, rank: rank(group) }))
    .sort((a, b) => a.rank - b.rank)
    .map((entry) => entry.group);
}

export interface FeedOptions {
  /** 每批并行的源数量 */
  batch: number;
  /** 「全部」最多混排几个子分类 */
  genres: number;
}

/**
 * 频道的分页队列：按源的顺序分批请求，凑够一屏即停，
 * 翻页时先用尚未请求过的源，再取各源的下一页。
 */
export class ChannelFeed {
  private queue: { source: Source; page: number }[];
  readonly failed = new Set<string>();
  started = false;

  constructor(
    sources: Source[],
    private channel: Channel,
    private genreKey: string | null,
    private options: FeedOptions
  ) {
    this.queue = sources.map((source) => ({ source, page: 1 }));
  }

  get hasMore(): boolean {
    return this.queue.length > 0;
  }

  async next(minimum: number, onItems: (items: VideoItem[]) => void): Promise<void> {
    this.started = true;
    let received = 0;
    while (received < minimum && this.queue.length > 0) {
      const batch = this.queue.splice(0, this.options.batch);
      await Promise.all(
        batch.map(async ({ source, page }) => {
          const result = await loadChannelPage(source, this.channel, this.genreKey, page, this.options.genres);
          if (result.error) this.failed.add(source.name);
          if (result.hasMore) this.queue.push({ source, page: page + 1 });
          received += result.items.length;
          onItems(result.items);
        })
      );
    }
  }
}
