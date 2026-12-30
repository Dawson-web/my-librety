import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CHANNELS, type Channel } from '../channels';
import { Hero } from '../components/hero';
import { Icon } from '../components/icon';
import { PosterCard, PosterSkeleton, posterCardHeight } from '../components/poster';
import { Chip, ChipRow, Message, SectionHeader } from '../components/ui';
import { ChannelFeed, mergeGroups } from '../feed';
import { useLayout, type Layout } from '../layout';
import { byQuality, cancelProbes, groupTier, probeQualities, useQualityVersion, useSettledOrder, within } from '../quality';
import { colors, radius } from '../theme';
import type { Source, VideoGroup, VideoItem } from '../types';

const FEATURED = 'featured';
const TABS = [{ key: FEATURED, label: '精选' }, ...CHANNELS.map(({ key, label }) => ({ key, label }))];
const RAIL_SIZE = 18;
const HERO_SIZE = 5;
/** 翻页时最多等多久分辨率结果 */
const PAGE_PROBE_LIMIT = 4000;

interface ScreenProps {
  sources: Source[];
  onOpen: (group: VideoGroup) => void;
}

export function HomeScreen({
  sources,
  active,
  onOpen,
  onSearch,
  onManageSources,
}: ScreenProps & { active: boolean; onSearch: () => void; onManageSources: () => void }) {
  const layout = useLayout();
  const [tab, setTab] = useState(FEATURED);
  // 去过的频道保持挂载，来回切换不重新加载、不丢滚动位置
  const [visited, setVisited] = useState<string[]>([FEATURED]);
  const select = useCallback((key: string) => {
    setTab(key);
    setVisited((previous) => (previous.includes(key) ? previous : [...previous, key]));
  }, []);

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingHorizontal: layout.padding }]}>
        {layout.wide ? null : <Image source={require('../../assets/logo.png')} style={styles.logo} />}
        <Pressable
          accessibilityRole="search"
          accessibilityLabel="搜索影片"
          onPress={onSearch}
          style={({ pressed }) => [styles.search, pressed && styles.pressed]}
        >
          <Icon name="search" size={18} color={colors.faint} />
          <Text style={styles.searchText}>搜索电影、剧集、综艺、动漫</Text>
        </Pressable>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.tabs}
        contentContainerStyle={[styles.tabsContent, { paddingHorizontal: layout.padding }]}
      >
        {TABS.map(({ key, label }) => (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityState={{ selected: key === tab }}
            onPress={() => select(key)}
            style={styles.tab}
          >
            <Text style={[styles.tabText, key === tab && styles.tabTextActive]}>{label}</Text>
            <View style={[styles.tabLine, key === tab && styles.tabLineActive]} />
          </Pressable>
        ))}
      </ScrollView>

      {sources.length === 0 ? (
        <Message title="还没有启用点播源" detail="启用至少一个点播源后即可浏览和搜索" action="去启用" onAction={onManageSources} />
      ) : (
        visited.map((key) => {
          const channel = CHANNELS.find((candidate) => candidate.key === key);
          const visible = key === tab;
          return (
            <View key={key} style={visible ? styles.page : styles.hidden}>
              {channel ? (
                <ChannelGrid channel={channel} sources={sources} layout={layout} onOpen={onOpen} />
              ) : (
                <Featured sources={sources} layout={layout} active={active && visible} onOpen={onOpen} onMore={select} />
              )}
            </View>
          );
        })
      )}
    </View>
  );
}

type RailState = { groups: VideoGroup[]; done: boolean };

function Featured({
  sources,
  layout,
  active,
  onOpen,
  onMore,
}: ScreenProps & { layout: Layout; active: boolean; onMore: (channel: string) => void }) {
  const [rails, setRails] = useState<Record<string, RailState>>({});
  const [refreshing, setRefreshing] = useState(false);
  const request = useRef(0);

  const load = useCallback(async () => {
    const id = ++request.current;
    const update = (key: string, change: (state: RailState) => RailState) => {
      if (request.current !== id) return;
      setRails((previous) => ({ ...previous, [key]: change(previous[key] ?? { groups: [], done: false }) }));
    };
    await Promise.all(
      CHANNELS.map(async (channel) => {
        const feed = new ChannelFeed(sources, channel, null, { batch: 2, genres: 2 });
        let fresh: VideoGroup[] = [];
        await feed.next(RAIL_SIZE, (items) => {
          fresh = mergeGroups(fresh, items);
          if (fresh.length === 0 || request.current !== id) return;
          update(channel.key, (state) => ({ ...state, groups: fresh }));
          void probeQualities(fresh.slice(0, RAIL_SIZE).map((group) => group.items[0]), 'featured');
        });
        update(channel.key, (state) => ({ ...state, done: true }));
      })
    );
  }, [sources]);

  useEffect(() => {
    void load();
    return () => {
      request.current += 1;
      cancelProbes('featured');
    };
  }, [load]);

  const refresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  // 主视觉一旦确定就不随后到的源变化，避免用户正要点时被换掉
  const heroRef = useRef<VideoGroup[]>([]);
  const heroGroups = useMemo(() => {
    const pool = ['movie', 'tv'].flatMap((key) => (rails[key]?.groups ?? []).filter((group) => group.items[0].pic));
    if (heroRef.current.length < HERO_SIZE) {
      const rated = pool.filter((group) => Number(group.items[0].score ?? 0) >= 6);
      heroRef.current = [...new Set([...heroRef.current, ...rated, ...pool])].slice(0, HERO_SIZE);
    }
    return heroRef.current;
  }, [rails]);

  useEffect(() => {
    if (heroGroups.length > 0) void probeQualities(heroGroups.map((group) => group.items[0]), 'featured', true);
  }, [heroGroups]);

  const inner = layout.width - layout.padding * 2;
  const railWidth = layout.wide ? 150 : 112;
  const finished = CHANNELS.every((channel) => rails[channel.key]?.done);
  const empty = finished && CHANNELS.every((channel) => rails[channel.key]?.groups.length === 0);

  if (empty) {
    return <Message title="内容加载失败" detail="当前启用的点播源均无响应，请检查网络或更换点播源" action="重新加载" onAction={() => void load()} />;
  }

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      contentContainerStyle={styles.featured}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} tintColor={colors.primary} colors={[colors.primary]} progressBackgroundColor={colors.raised} />}
    >
      <View style={{ width: layout.width, paddingHorizontal: layout.padding }}>
        {heroGroups.length > 0 ? (
          <Hero groups={heroGroups} width={inner} height={layout.heroHeight} wide={layout.wide} active={active} onOpen={onOpen} />
        ) : (
          <View style={[styles.heroPlaceholder, { height: layout.heroHeight }]}>
            <ActivityIndicator color={colors.primary} />
          </View>
        )}
      </View>
      {CHANNELS.map((channel) => {
        const rail = rails[channel.key];
        if (rail?.done && rail.groups.length === 0) return null;
        return (
          <View key={channel.key} style={{ width: layout.width }}>
            <View style={{ paddingHorizontal: layout.padding }}>
              <SectionHeader title={channel.label} action="更多" onAction={() => onMore(channel.key)} />
            </View>
            {rail && rail.groups.length > 0 ? (
              <Rail groups={rail.groups} width={railWidth} layout={layout} onOpen={onOpen} />
            ) : (
              <View style={[styles.skeletonRow, { gap: layout.gap, paddingHorizontal: layout.padding }]}>
                {Array.from({ length: Math.ceil(inner / railWidth) }, (_, index) => (
                  <PosterSkeleton key={index} width={railWidth} />
                ))}
              </View>
            )}
          </View>
        );
      })}
    </ScrollView>
  );
}

function Rail({
  groups,
  width,
  layout,
  onOpen,
}: {
  groups: VideoGroup[];
  width: number;
  layout: Layout;
  onOpen: (group: VideoGroup) => void;
}) {
  const [scrolled, setScrolled] = useState(false);
  const version = useQualityVersion();
  // version 变化代表有新的分辨率结果
  const ranked = useMemo(() => byQuality(groups.slice(0, RAIL_SIZE), groupTier), [groups, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const ordered = useSettledOrder(ranked, scrolled);
  return (
    <FlatList
      horizontal
      data={ordered}
      keyExtractor={(group) => group.key}
      showsHorizontalScrollIndicator={false}
      initialNumToRender={6}
      scrollEventThrottle={100}
      onScroll={({ nativeEvent }) => nativeEvent.contentOffset.x > 8 && setScrolled(true)}
      style={{ height: posterCardHeight(width), marginTop: 12 }}
      contentContainerStyle={{ gap: layout.gap, paddingHorizontal: layout.padding }}
      renderItem={({ item }) => <PosterCard group={item} width={width} onOpen={onOpen} />}
    />
  );
}

const ChannelGrid = memo(function ChannelGrid({
  channel,
  sources,
  layout,
  onOpen,
}: ScreenProps & { channel: Channel; layout: Layout }) {
  const [genre, setGenre] = useState<string | null>(null);
  const [groups, setGroups] = useState<VideoGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [exhausted, setExhausted] = useState(false);
  const [failed, setFailed] = useState<string[]>([]);
  const [scrolled, setScrolled] = useState(false);
  const feedRef = useRef<ChannelFeed | null>(null);

  const loadMore = useCallback(async (feed: ChannelFeed) => {
    setLoading(true);
    const firstPage = !feed.started;
    const scope = `channel:${channel.key}`;
    const received: VideoItem[] = [];
    await feed.next(30, (items) => {
      if (feedRef.current !== feed) return;
      received.push(...items);
      // 首屏先显示、随后按分辨率重排；后续页读完分辨率再追加，不打乱正在浏览的内容
      if (firstPage) {
        void probeQualities(items, scope);
        setGroups((previous) => mergeGroups(previous, items));
      }
    });
    if (feedRef.current !== feed) return;
    if (!firstPage) {
      await within(probeQualities(received, scope), PAGE_PROBE_LIMIT);
      if (feedRef.current !== feed) return;
      setGroups((previous) => mergeGroups(previous, received));
    }
    setExhausted(!feed.hasMore);
    setFailed([...feed.failed]);
    setLoading(false);
  }, [channel.key]);

  const restart = useCallback(() => {
    const feed = new ChannelFeed(sources, channel, genre, { batch: 3, genres: 3 });
    cancelProbes(`channel:${channel.key}`);
    feedRef.current = feed;
    setScrolled(false);
    setGroups([]);
    setExhausted(false);
    setFailed([]);
    void loadMore(feed);
  }, [channel, genre, loadMore, sources]);

  useEffect(() => {
    restart();
    return () => {
      feedRef.current = null;
      cancelProbes(`channel:${channel.key}`);
    };
  }, [channel.key, restart]);

  const version = useQualityVersion();
  const ranked = useMemo(() => byQuality(groups, groupTier), [groups, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const ordered = useSettledOrder(ranked, scrolled);

  const onEndReached = () => {
    if (!loading && !exhausted && groups.length > 0 && feedRef.current) void loadMore(feedRef.current);
  };

  return (
    <>
      <View style={styles.genres}>
        <ChipRow padding={layout.padding}>
          <Chip label="全部" active={genre === null} onPress={() => setGenre(null)} />
          {channel.genres.map(({ key, label }) => (
            <Chip key={key} label={label} active={key === genre} onPress={() => setGenre(key)} />
          ))}
        </ChipRow>
      </View>
      <FlatList
        key={layout.columns}
        data={ordered}
        scrollEventThrottle={100}
        onScroll={({ nativeEvent }) => nativeEvent.contentOffset.y > 8 && setScrolled(true)}
        numColumns={layout.columns}
        keyExtractor={(group) => group.key}
        style={styles.page}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.grid, { paddingHorizontal: layout.padding, width: layout.width }]}
        columnWrapperStyle={{ gap: layout.gap }}
        initialNumToRender={layout.columns * 4}
        windowSize={7}
        onEndReached={onEndReached}
        onEndReachedThreshold={0.8}
        refreshControl={<RefreshControl refreshing={false} onRefresh={restart} tintColor={colors.primary} colors={[colors.primary]} progressBackgroundColor={colors.raised} />}
        renderItem={({ item }) => <PosterCard group={item} width={layout.posterWidth} onOpen={onOpen} />}
        ListEmptyComponent={
          loading ? (
            <View style={[styles.skeletonGrid, { gap: layout.gap }]}>
              {Array.from({ length: layout.columns * 3 }, (_, index) => (
                <PosterSkeleton key={index} width={layout.posterWidth} />
              ))}
            </View>
          ) : (
            <Message
              title={failed.length > 0 ? '内容加载失败' : '这个分类暂时没有内容'}
              detail={failed.length > 0 ? `${failed.join('、')} 暂时不可用` : '可以换一个分类，或启用更多点播源'}
              action="重新加载"
              onAction={restart}
            />
          )
        }
        ListFooterComponent={
          groups.length > 0 ? (
            <View style={styles.footer}>
              {loading ? <ActivityIndicator color={colors.primary} /> : exhausted ? <Text style={styles.footerText}>已经到底了</Text> : null}
            </View>
          ) : undefined
        }
      />
    </>
  );
});

const styles = StyleSheet.create({
  root: { flex: 1 },
  pressed: { opacity: 0.7 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingTop: 10, paddingBottom: 4 },
  logo: { width: 34, height: 34 },
  search: { flex: 1, maxWidth: 520, height: 42, borderRadius: radius.pill, backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 15 },
  searchText: { color: colors.faint, fontSize: 14 },
  tabs: { flexGrow: 0 },
  tabsContent: { gap: 24 },
  tab: { height: 48, justifyContent: 'center', alignItems: 'center' },
  tabText: { color: colors.muted, fontSize: 16 },
  tabTextActive: { color: colors.text, fontSize: 18, fontWeight: '800' },
  tabLine: { position: 'absolute', bottom: 4, width: 18, height: 3, borderRadius: 2 },
  tabLineActive: { backgroundColor: colors.primary },
  page: { flex: 1 },
  hidden: { display: 'none' },
  featured: { paddingTop: 6, paddingBottom: 32, gap: 24 },
  heroPlaceholder: { borderRadius: radius.lg, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  skeletonRow: { flexDirection: 'row', overflow: 'hidden', marginTop: 12 },
  skeletonGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 },
  genres: { paddingTop: 4, paddingBottom: 12 },
  grid: { paddingBottom: 24, rowGap: 12 },
  footer: { height: 56, alignItems: 'center', justifyContent: 'center' },
  footerText: { color: colors.faint, fontSize: 12 },
});
