'use client';

import { useEffect, useState } from 'react';
import { useAppStore } from '@/lib/store';
import type { DoubanItem } from '@/lib/types';
import { cn } from '@/lib/utils';
import { Icon } from './icon';
import { SmartImage } from './smart-image';

const SPOTLIGHT_SIZE = 6;
const AUTOPLAY_MS = 6000;

/**
 * 首页主视觉：左侧焦点影片，右侧（≥lg）为可直接切换的片单。
 * 推荐接口只有竖版海报，用模糊放大的海报作背景，避免横向裁切。
 * 内容取首次加载到的列表，之后切换下方分类不会让主视觉跟着跳变。
 */
export function Spotlight({
  items,
  loading,
  onPick,
}: {
  items: DoubanItem[];
  loading: boolean;
  onPick: (title: string) => void;
}) {
  const mode = useAppStore((s) => s.imageProxyMode);
  const customProxy = useAppStore((s) => s.customImageProxy);
  const [picks, setPicks] = useState<DoubanItem[]>([]);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (picks.length === 0 && items.length > 0) {
      setPicks(items.filter((item) => item.cover).slice(0, SPOTLIGHT_SIZE));
    }
  }, [items, picks.length]);

  useEffect(() => {
    if (paused || picks.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setTimeout(() => setIndex((i) => (i + 1) % picks.length), AUTOPLAY_MS);
    return () => clearTimeout(timer);
  }, [index, paused, picks.length]);

  const current = picks[index];
  const frame = 'mb-6 h-[208px] sm:h-[300px] lg:h-[360px] rounded-2xl';
  if (!current) return loading ? <div className={cn(frame, 'animate-pulse bg-chip')} /> : null;

  return (
    <div
      className={cn(frame, 'relative flex overflow-hidden bg-[#17191c] text-white')}
      role="group"
      aria-label="精选推荐"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div key={`bg-${current.id}`} className="absolute inset-0 animate-fade-in" aria-hidden>
        <SmartImage
          url={current.cover}
          mode={mode}
          customProxy={customProxy}
          alt=""
          loading="eager"
          className="h-full w-full scale-125 object-cover blur-2xl"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/65 to-black/45" />
      </div>

      <div className="relative flex min-w-0 flex-1 items-center gap-3 px-5 pb-3 min-[380px]:gap-5 sm:gap-10 sm:px-10 sm:pb-0">
        <div key={current.id} className="min-w-0 flex-1 animate-slide-up">
          <h2 className="line-clamp-2 text-balance text-xl font-extrabold leading-tight min-[380px]:text-2xl sm:text-3xl md:text-4xl lg:text-5xl lg:leading-tight">
            {current.title}
          </h2>
          {current.rating && (
            <p className="mt-2 text-sm text-white/75 sm:mt-3 sm:text-base">
              评分 <span className="text-lg font-bold text-rating sm:text-2xl">{current.rating}</span>
            </p>
          )}
          <button
            type="button"
            onClick={() => onPick(current.title)}
            className="mt-3 inline-flex h-10 items-center gap-2 whitespace-nowrap rounded-full bg-[#1fd68f] px-5 text-sm font-bold text-[#04170f] transition-colors hover:bg-[#54e6ad] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:mt-6 sm:h-12 sm:px-7 sm:text-base"
          >
            <Icon name="play" className="h-4 w-4" />
            立即观看
          </button>
        </div>
        <SmartImage
          key={`poster-${current.id}`}
          url={current.cover}
          mode={mode}
          customProxy={customProxy}
          alt=""
          loading="eager"
          className="aspect-[2/3] h-[136px] min-[380px]:h-[160px] shrink-0 animate-fade-in rounded-lg object-cover shadow-2xl sm:h-[236px] lg:h-[288px]"
        />
      </div>

      {/* 桌面片单：鼠标移入即预览，点击直接搜索 */}
      <ol className="relative hidden w-[300px] shrink-0 flex-col justify-center gap-1 bg-black/35 p-4 lg:flex">
        {picks.map((item, i) => (
          <li key={item.id}>
            <button
              type="button"
              onMouseEnter={() => setIndex(i)}
              onFocus={() => setIndex(i)}
              onClick={() => onPick(item.title)}
              className={cn(
                'flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors',
                i === index ? 'bg-white/15 font-semibold text-white' : 'text-white/70'
              )}
            >
              <span className="min-w-0 flex-1 truncate">{item.title}</span>
              {item.rating && <span className="shrink-0 font-bold text-rating">{item.rating}</span>}
            </button>
          </li>
        ))}
      </ol>

      <div className="absolute -bottom-1 left-4 flex sm:bottom-3 sm:left-8 lg:hidden">
        {picks.map((item, i) => (
          <button
            key={item.id}
            type="button"
            aria-label={`查看推荐：${item.title}`}
            aria-current={i === index}
            onClick={() => setIndex(i)}
            className="px-1 py-3"
          >
            <span className={cn('block h-1.5 rounded-full transition-all', i === index ? 'w-5 bg-[#1fd68f]' : 'w-1.5 bg-white/40')} />
          </button>
        ))}
      </div>
    </div>
  );
}
