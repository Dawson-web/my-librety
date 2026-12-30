'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ThemeToggle } from './theme';
import { SourceManagerDrawer } from './source-manager';
import { HistoryPanel } from './history-panel';
import { requestShowDownloadManager } from './download-manager';
import { Icon, type IconName } from './icon';
import { SearchHistoryDropdown, useSearchHistory } from './search-history';
import { cn } from '@/lib/utils';

/**
 * 全站导航：顶栏（Logo、主导航、搜索、工具按钮）+ 手机底部导航。
 * activeQuery 为当前页面正在展示的搜索词，用于首页回填搜索框。
 */
export function Header({ activeQuery = '' }: { activeQuery?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [query, setQuery] = useState(activeQuery);
  useEffect(() => setQuery(activeQuery), [activeQuery]);
  const searchHistory = useSearchHistory(query);

  const submitSearch = (text: string) => {
    const q = text.trim().slice(0, 100);
    if (!q) return;
    searchHistory.close();
    router.push(`/?s=${encodeURIComponent(q)}`, { scroll: false });
    searchHistory.record(q);
  };

  const pickHistory = (text: string) => {
    setQuery(text);
    submitSearch(text);
  };

  const isHome = pathname === '/';

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-line bg-page/90 backdrop-blur-md">
        <div className="page-container flex h-14 items-center gap-3 sm:h-16 sm:gap-5">
          <Link href="/" aria-label="LibreTV 首页" className="flex shrink-0 items-center gap-2.5">
            {/* 深色界面直接用图形本身；浅色下亮色图形对比度不足，保留深色底 */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/icon-96.png" alt="" className="h-8 w-8 dark:hidden sm:h-9 sm:w-9" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons/logo-mark.png" alt="" className="hidden h-8 w-8 dark:block sm:h-9 sm:w-9" />
            <span className="hidden text-lg font-bold tracking-tight text-content lg:inline">LibreTV</span>
          </Link>

          <nav aria-label="主导航" className="hidden items-center gap-1 sm:flex">
            <HeaderLink href="/" active={isHome}>首页</HeaderLink>
            <HeaderLink href="/live" active={pathname === '/live'}>直播</HeaderLink>
            <HeaderLink href="/about" active={pathname === '/about'} className="hidden md:block">关于</HeaderLink>
          </nav>

          <form
            role="search"
            className="min-w-0 flex-1 sm:mx-auto sm:max-w-xl"
            onSubmit={(e) => {
              e.preventDefault();
              submitSearch(query);
            }}
          >
            <div ref={searchHistory.containerRef} className="relative">
              <div
                className={cn(
                  'flex h-10 items-center border pl-3.5 pr-1 transition-colors sm:h-11',
                  // 下拉展开时改为「上圆下直」，与下方浮层拼成同一个面板
                  searchHistory.visible
                    ? 'rounded-b-none rounded-t-[20px] border-accent border-b-line bg-surface-raised'
                    : 'rounded-full border-transparent bg-chip focus-within:border-accent focus-within:bg-surface-raised'
                )}
              >
                <input
                  className="h-full min-w-0 flex-1 bg-transparent text-sm text-content placeholder:text-faint focus:outline-none"
                  aria-label="搜索影片"
                  placeholder="搜索影片"
                  value={query}
                  maxLength={100}
                  enterKeyHint="search"
                  onChange={(e) => {
                    setQuery(e.target.value);
                    searchHistory.resetActive();
                  }}
                  onFocus={searchHistory.onFocus}
                  onKeyDown={(e) => searchHistory.onKeyDown(e, pickHistory)}
                  role="combobox"
                  aria-expanded={searchHistory.visible}
                  aria-controls="header-search-history"
                  aria-autocomplete="list"
                  aria-activedescendant={
                    searchHistory.visible && searchHistory.activeIndex >= 0
                      ? `header-search-history-${searchHistory.activeIndex}`
                      : undefined
                  }
                />
                {query && (
                  <button
                    type="button"
                    className="shrink-0 rounded-full p-2 text-faint transition-colors hover:text-content"
                    aria-label="清空"
                    onClick={(e) => {
                      setQuery('');
                      searchHistory.resetActive();
                      e.currentTarget.closest('form')?.querySelector('input')?.focus();
                    }}
                  >
                    <Icon name="close" className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="submit"
                  aria-label="搜索"
                  className="flex h-8 shrink-0 items-center justify-center rounded-full bg-accent px-3 text-on-accent transition-colors hover:bg-accent-hover sm:h-9 sm:px-5"
                >
                  <Icon name="search" className="h-4 w-4" />
                </button>
              </div>
              {searchHistory.visible && (
                <SearchHistoryDropdown
                  id="header-search-history"
                  matches={searchHistory.matches}
                  activeIndex={searchHistory.activeIndex}
                  onPick={pickHistory}
                  onRemove={searchHistory.remove}
                  onClearAll={searchHistory.clearAll}
                />
              )}
            </div>
          </form>

          <div className="flex shrink-0 items-center gap-0.5">
            <ThemeToggle />
            <div className="hidden items-center gap-0.5 sm:flex">
              <IconButton label="观看历史" onClick={() => setHistoryOpen(true)}>
                <Icon name="clock" />
              </IconButton>
              <IconButton label="下载管理" onClick={requestShowDownloadManager}>
                <Icon name="download" />
              </IconButton>
              <IconButton label="设置" onClick={() => setSettingsOpen(true)}>
                <Icon name="gear" />
              </IconButton>
            </div>
          </div>
        </div>
      </header>

      {/* 手机底部导航：常用入口都在拇指可及范围内，不再藏进折叠菜单。
          必须放在 header 之外：backdrop-filter 会让 fixed 子元素改为相对 header 定位 */}
      <nav
        data-tab-bar
        aria-label="底部导航"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] sm:hidden"
      >
        <div className="grid h-14 grid-cols-5">
          <TabLink href="/" icon="home" active={isHome}>首页</TabLink>
          <TabLink href="/live" icon="tv" active={pathname === '/live'}>直播</TabLink>
          <TabButton icon="clock" onClick={() => setHistoryOpen(true)}>历史</TabButton>
          <TabButton icon="download" onClick={requestShowDownloadManager}>下载</TabButton>
          <TabButton icon="gear" onClick={() => setSettingsOpen(true)}>设置</TabButton>
        </div>
      </nav>

      <SourceManagerDrawer open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <HistoryPanel open={historyOpen} onClose={() => setHistoryOpen(false)} />
    </>
  );
}

function HeaderLink({
  href,
  active,
  className,
  children,
}: {
  href: string;
  active: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'rounded-full px-3.5 py-2 text-sm transition-colors',
        active ? 'bg-chip font-semibold text-content' : 'text-muted hover:text-content',
        className
      )}
    >
      {children}
    </Link>
  );
}

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      className="rounded-full p-2.5 text-muted transition-colors hover:bg-chip hover:text-content"
      title={label}
      aria-label={label}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

const TAB_CLASS = 'flex flex-col items-center justify-center gap-0.5 text-[11px] transition-colors';

function TabLink({ href, icon, active, children }: { href: string; icon: IconName; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={cn(TAB_CLASS, active ? 'font-semibold text-accent' : 'text-faint')}
    >
      <Icon name={icon} className="h-[22px] w-[22px]" />
      {children}
    </Link>
  );
}

function TabButton({ icon, onClick, children }: { icon: IconName; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className={cn(TAB_CLASS, 'text-faint active:text-content')}>
      <Icon name={icon} className="h-[22px] w-[22px]" />
      {children}
    </button>
  );
}
