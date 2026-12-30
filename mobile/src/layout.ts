import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MAX_CONTENT_WIDTH, SIDEBAR_WIDTH, WIDE_BREAKPOINT } from './theme';

export interface Layout {
  wide: boolean;
  /** 内容区可用宽度（已扣除侧边导航与安全区） */
  width: number;
  height: number;
  padding: number;
  gap: number;
  columns: number;
  posterWidth: number;
  heroHeight: number;
}

/** 统一计算栅格：手机固定三列，平板以上按最小海报宽度自适应列数 */
export function useLayout(): Layout {
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const wide = window.width >= WIDE_BREAKPOINT;
  const available = window.width - insets.left - insets.right - (wide ? SIDEBAR_WIDTH : 0);
  const width = Math.min(available, MAX_CONTENT_WIDTH);
  const padding = wide ? 28 : window.width >= 600 ? 22 : 16;
  const gap = wide ? 18 : 10;
  const inner = width - padding * 2;
  const columns = window.width < 600 ? 3 : Math.max(4, Math.floor((inner + gap) / ((wide ? 158 : 136) + gap)));
  return {
    wide,
    width,
    height: window.height,
    padding,
    gap,
    columns,
    // 横屏手机高度有限，主视觉不能占满首屏
    heroHeight: Math.round(window.width < 600 ? 196 : Math.min(wide ? 340 : 260, Math.max(180, window.height * 0.46))),
    posterWidth: Math.floor((inner - gap * (columns - 1)) / columns),
  };
}
