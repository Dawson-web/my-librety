import type { Category } from './types';

export interface Genre {
  key: string;
  label: string;
  match: RegExp;
}

export interface Channel {
  key: string;
  label: string;
  genres: Genre[];
}

/**
 * 各源的 type_id 互不相同，且「电影」「连续剧」等父分类通常没有数据，
 * 所以频道按子分类名称匹配，实际 id 由每个源的分类表换算。
 */
export const CHANNELS: Channel[] = [
  {
    key: 'movie',
    label: '电影',
    genres: [
      { key: 'drama', label: '剧情', match: /^剧情片?$/ },
      { key: 'action', label: '动作', match: /^动作片?$/ },
      { key: 'comedy', label: '喜剧', match: /^喜剧片?$/ },
      { key: 'romance', label: '爱情', match: /^爱情片?$/ },
      { key: 'scifi', label: '科幻', match: /^科幻片?$/ },
      { key: 'horror', label: '恐怖', match: /^恐怖片?$/ },
      { key: 'war', label: '战争', match: /^战争片?$/ },
      { key: 'documentary', label: '纪录', match: /^[记纪]录片?$/ },
    ],
  },
  {
    key: 'tv',
    label: '剧集',
    genres: [
      { key: 'cn', label: '国产', match: /^(?:国产|内地|大陆)剧$/ },
      { key: 'west', label: '欧美', match: /^欧美剧$/ },
      { key: 'kr', label: '韩剧', match: /^韩国?剧$/ },
      { key: 'jp', label: '日剧', match: /^日本?剧$/ },
      { key: 'hk', label: '港剧', match: /^(?:香港|港澳|港)剧$/ },
      { key: 'tw', label: '台剧', match: /^台湾?剧$/ },
      { key: 'th', label: '泰剧', match: /^(?:泰国?|马泰)剧$/ },
    ],
  },
  {
    key: 'variety',
    label: '综艺',
    genres: [
      { key: 'cn', label: '大陆', match: /^大陆综艺$/ },
      { key: 'hk', label: '港台', match: /^港台综艺$/ },
      { key: 'asia', label: '日韩', match: /^日韩综艺$/ },
      { key: 'west', label: '欧美', match: /^欧美综艺$/ },
    ],
  },
  {
    key: 'anime',
    label: '动漫',
    genres: [
      { key: 'cn', label: '国漫', match: /^(?:国产|中国)动漫$/ },
      { key: 'jp', label: '日漫', match: /^日[韩本]动漫$/ },
      { key: 'west', label: '欧美', match: /^欧美动漫$/ },
      { key: 'film', label: '剧场版', match: /^(?:动漫电影|动画片|动漫片)$/ },
    ],
  },
  {
    key: 'short',
    label: '短剧',
    genres: [
      { key: 'all-in-one', label: '综合', match: /^短剧$/ },
      { key: 'city', label: '都市', match: /^现代都市$/ },
      { key: 'costume', label: '古装', match: /^古装仙侠$/ },
      { key: 'twist', label: '逆袭', match: /^反转爽剧$/ },
      { key: 'love', label: '言情', match: /^(?:言情总裁|女频恋爱)$/ },
      { key: 'mystery', label: '悬疑', match: /^脑洞悬疑$/ },
    ],
  },
];

/** 返回该频道（或指定类型）在某个源里对应的分类，未指定类型时最多取 limit 个 */
export function matchCategories(
  categories: Category[],
  channel: Channel,
  genreKey: string | null,
  limit: number
): Category[] {
  const genres = genreKey ? channel.genres.filter((genre) => genre.key === genreKey) : channel.genres;
  return genres
    .map((genre) => categories.find((category) => genre.match.test(category.name)))
    .filter((category): category is Category => category !== undefined)
    .slice(0, limit);
}
