import type { Source } from './types';

/**
 * 用户提供并要求预置的去重点播源。这里保留 HTTP 地址的原始协议；
 * app.json 已为 iOS/Android 开启兼容，否则这些源在原生端会被系统拦截。
 */
export const DEFAULT_SOURCES: Source[] = [
  {
    key: 'feifan',
    name: '非凡资源',
    url: 'https://api.ffzyapi.com/api.php/provide/vod',
    note: '分类齐全、响应快',
  },
  {
    key: 'wujin',
    name: '无尽点播',
    url: 'https://api.wujinapi.com/api.php/provide/vod',
    note: '稳定、响应快',
  },
  {
    key: '360',
    name: '360点播',
    url: 'https://360zy.com/api.php/provide/vod',
    note: 'HTTPS 偶发 TLS 波动',
  },
  {
    key: 'huya',
    name: '虎牙点播',
    url: 'https://www.huyaapi.com/api.php/provide/vod',
    note: '搜索响应快',
  },
  {
    key: 'guangsu',
    name: '光速资源',
    url: 'http://api.guangsuapi.com/api.php/provide/vod/from/gsm3u8',
    note: 'GSM3U8 线路',
  },
  {
    key: 'hongniu',
    name: '紅牛資源',
    url: 'http://hongniuzy2.com/api.php/provide/vod/from/hnm3u8',
    note: 'HNM3U8 线路',
  },
  {
    key: 'baidu',
    name: '百度资源',
    url: 'http://api.apibdzy.com/api.php/provide/vod',
    note: '可用但响应较慢',
  },
  {
    key: 'haohua',
    name: '豪华点播',
    url: 'https://hhzyapi.com/api.php/provide/vod',
    note: '可用但响应较慢',
  },
  {
    key: 'zuida',
    name: '最大点播',
    url: 'http://zuidazy.me/api.php/provide/vod',
    note: '偶发连接失败',
  },
];

let customSources: Source[] = [];

export function setCustomSources(sources: Source[]): void {
  customSources = sources;
}

export function allSources(): Source[] {
  return [...DEFAULT_SOURCES, ...customSources];
}

export function findSource(key: string): Source | undefined {
  return allSources().find((source) => source.key === key);
}

/**
 * 把用户输入整理成接口地址：只填域名时补全 Apple CMS 的标准路径，
 * 没写协议时先试 https 再试 http。无法识别时返回空数组。
 */
export function sourceUrlCandidates(input: string): string[] {
  const value = input.trim();
  if (!value || /\s/.test(value)) return [];
  const bare = value.replace(/^https?:\/\//i, '');
  const protocols = bare === value ? ['https', 'http'] : [value.slice(0, value.indexOf(':')).toLowerCase()];
  const [address = '', query = ''] = (bare.split('#')[0] as string).split('?');
  const [host = '', ...rest] = address.replace(/\/+$/, '').split('/');
  if (!/^[\w-]+(?:\.[\w-]+)+(?::\d+)?$/.test(host)) return [];
  const path = rest.length > 0 ? rest.join('/') : 'api.php/provide/vod';
  // 复制来的地址常带 ?ac=list 等查询参数，会与应用自己的参数冲突
  const kept = query.split('&').filter((pair) => pair && !/^(?:ac|t|pg|wd|ids|h)=/.test(pair)).join('&');
  return protocols.map((protocol) => `${protocol}://${host}/${path}${kept ? `?${kept}` : ''}`);
}

export function isSameSource(a: string, b: string): boolean {
  const plain = (url: string) => url.toLowerCase().replace(/^https?:\/\//, '').replace(/\/+$/, '');
  return plain(a) === plain(b);
}
