export interface Source {
  key: string;
  name: string;
  url: string;
  note: string;
  /** 用户自行添加的源，可以删除 */
  custom?: boolean;
}

export interface VideoItem {
  id: string;
  sourceKey: string;
  sourceName: string;
  name: string;
  pic?: string;
  remarks?: string;
  year?: string;
  typeName?: string;
  score?: string;
  blurb?: string;
  /** 用于读取分辨率的一集播放地址 */
  sample?: string;
}

/** 多个点播源里的同一部影片 */
export interface VideoGroup {
  key: string;
  name: string;
  items: [VideoItem, ...VideoItem[]];
}

export interface Episode {
  name: string;
  url: string;
}

export interface VideoDetail extends VideoItem {
  actor?: string;
  director?: string;
  area?: string;
  content?: string;
  episodes: Episode[];
}

export interface Category {
  id: string;
  name: string;
}

export interface SourceResult {
  source: Source;
  items: VideoItem[];
  elapsed: number;
  hasMore: boolean;
  error?: string;
}
