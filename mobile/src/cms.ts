import type { Category, Episode, Source, VideoDetail, VideoItem } from './types';

type CmsVideo = Record<string, unknown>;

function text(value: unknown): string {
  return typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
}

function cleanHtml(value: unknown): string {
  return text(value)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    // 先还原 &amp;：部分源会二次转义成 &amp;nbsp;
    .replace(/&amp;/gi, '&')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&([lr])dquo;/gi, (_, side: string) => (side.toLowerCase() === 'l' ? '“' : '”'))
    .replace(/&middot;/gi, '·')
    .replace(/&hellip;/gi, '…')
    .replace(/&mdash;/gi, '—')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .trim();
}

function listOf(payload: unknown): CmsVideo[] {
  if (!payload || typeof payload !== 'object') return [];
  const list = (payload as { list?: unknown }).list;
  return Array.isArray(list)
    ? list.filter((item): item is CmsVideo => Boolean(item) && typeof item === 'object')
    : [];
}

function score(value: unknown): string | undefined {
  const parsed = Number.parseFloat(text(value));
  return parsed > 0 && parsed <= 10 ? parsed.toFixed(1) : undefined;
}

export function parseCategories(payload: unknown): Category[] {
  const list = payload && typeof payload === 'object' ? (payload as { class?: unknown }).class : undefined;
  if (!Array.isArray(list)) return [];
  return (list as CmsVideo[])
    .map((raw) => ({ id: text(raw?.type_id), name: cleanHtml(raw?.type_name) }))
    .filter((category) => category.id && category.name);
}

export function parsePageCount(payload: unknown): number {
  if (!payload || typeof payload !== 'object') return 1;
  return Number.parseInt(text((payload as { pagecount?: unknown }).pagecount), 10) || 1;
}

export function parseList(payload: unknown, source: Source): VideoItem[] {
  return listOf(payload)
    .map((raw) => ({
      id: text(raw.vod_id),
      sourceKey: source.key,
      sourceName: source.name,
      name: cleanHtml(raw.vod_name),
      pic: text(raw.vod_pic) || undefined,
      remarks: cleanHtml(raw.vod_remarks) || undefined,
      year: text(raw.vod_year) || undefined,
      typeName: cleanHtml(raw.type_name) || undefined,
      // 只采用豆瓣评分：部分源的 vod_score 是随机数，没有参考价值
      score: score(raw.vod_douban_score),
      blurb: cleanHtml(raw.vod_blurb).replace(/\s+/g, ' ') || undefined,
      sample: sampleUrl(parseEpisodes(raw)),
    }))
    .filter((item) => item.id && item.name);
}

function parseEpisodeLine(line: string, index: number): Episode | null {
  const splitAt = line.lastIndexOf('$');
  const name = splitAt > 0 ? line.slice(0, splitAt).trim() : `第 ${index + 1} 集`;
  const url = (splitAt > 0 ? line.slice(splitAt + 1) : line).trim();
  if (!/^https?:\/\//i.test(url)) return null;
  return { name: name || `第 ${index + 1} 集`, url };
}

function parseEpisodes(raw: CmsVideo): Episode[] {
  const groups = text(raw.vod_play_url)
    .split('$$$')
    .map((group) =>
      group
        .split('#')
        .map(parseEpisodeLine)
        .filter((episode): episode is Episode => episode !== null)
    )
    .filter((group) => group.length > 0);

  if (groups.length === 0) return [];
  return groups.find((group) => group.some((episode) => /\.m3u8(?:\?|$)/i.test(episode.url))) ?? groups[0] ?? [];
}

/** 取中间一集：部分源的第一集是预告或广告 */
export function sampleUrl(episodes: Episode[]): string | undefined {
  return episodes[Math.floor(episodes.length / 2)]?.url;
}

export function parseDetail(payload: unknown, source: Source): VideoDetail {
  const raw = listOf(payload)[0];
  if (!raw) throw new Error('未找到视频详情');
  const base = parseList({ list: [raw] }, source)[0];
  if (!base) throw new Error('视频详情格式不正确');

  return {
    ...base,
    actor: cleanHtml(raw.vod_actor) || undefined,
    director: cleanHtml(raw.vod_director) || undefined,
    area: cleanHtml(raw.vod_area) || undefined,
    content: cleanHtml(raw.vod_content) || undefined,
    episodes: parseEpisodes(raw),
  };
}
