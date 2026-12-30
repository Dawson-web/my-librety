export const colors = {
  background: '#0e0f11',
  surface: '#17191c',
  raised: '#212429',
  border: '#2a2e34',
  primary: '#1fd68f',
  primarySoft: 'rgba(31, 214, 143, 0.14)',
  onPrimary: '#04170f',
  text: '#f4f5f6',
  muted: '#a3a8b0',
  faint: '#7d838c',
  danger: '#ff7a7a',
  score: '#ffb84d',
  scrim: 'rgba(0, 0, 0, 0.62)',
} as const;

export const radius = { sm: 8, md: 12, lg: 18, pill: 999 } as const;

/** 宽屏（平板横屏、桌面）从底部标签栏切换为左侧导航 */
export const WIDE_BREAKPOINT = 840;
export const SIDEBAR_WIDTH = 88;
export const MAX_CONTENT_WIDTH = 1440;
