import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, BackHandler, Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from './src/components/icon';
import { Overlay } from './src/components/ui';
import { DetailScreen } from './src/screens/detail';
import { HomeScreen } from './src/screens/home';
import { PlayerScreen } from './src/screens/player';
import { SearchScreen } from './src/screens/search';
import { SourcesScreen } from './src/screens/sources';
import { allSources, setCustomSources } from './src/sources';
import { loadSourceState, saveSourceState, type SourceState } from './src/storage';
import { colors, SIDEBAR_WIDTH, WIDE_BREAKPOINT } from './src/theme';
import type { VideoDetail, VideoGroup } from './src/types';

type Tab = 'home' | 'search' | 'sources';
type Playback = { detail: VideoDetail; index: number };

const TABS: { key: Tab; label: string; icon: IconName; activeIcon: IconName }[] = [
  { key: 'home', label: '首页', icon: 'home', activeIcon: 'home-fill' },
  { key: 'search', label: '搜索', icon: 'search', activeIcon: 'search' },
  { key: 'sources', label: '点播源', icon: 'layers', activeIcon: 'layers-fill' },
];

function MobileApp() {
  const insets = useSafeAreaInsets();
  const wide = useWindowDimensions().width >= WIDE_BREAKPOINT;
  const [tab, setTab] = useState<Tab>('home');
  const [opened, setOpened] = useState<VideoGroup | null>(null);
  const [playback, setPlayback] = useState<Playback | null>(null);
  const [sourceState, setSourceState] = useState<SourceState | null>(null);

  useEffect(() => {
    void loadSourceState().then((state) => {
      setCustomSources(state.custom);
      setSourceState(state);
    });
  }, []);

  const sources = useMemo(
    () => (sourceState ? allSources().filter((source) => sourceState.enabled.includes(source.key)) : []),
    [sourceState]
  );

  const updateSources = useCallback((state: SourceState) => {
    setCustomSources(state.custom);
    setSourceState(state);
    saveSourceState(state);
  }, []);

  // Android 返回键逐层退出：播放 → 详情 → 首页标签 → 退出应用
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (playback) setPlayback(null);
      else if (opened) setOpened(null);
      else if (tab !== 'home') setTab('home');
      else return false;
      return true;
    });
    return () => subscription.remove();
  }, [opened, playback, tab]);

  if (!sourceState) {
    return (
      <View style={[styles.root, styles.center]}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <View style={[styles.shell, wide && styles.shellWide, { paddingLeft: insets.left, paddingRight: insets.right }]}>
        <View style={[styles.body, { paddingTop: insets.top }]}>
          <View style={tab === 'home' ? styles.page : styles.hidden}>
            <HomeScreen
              // 启停点播源后重建首页，避免混入已关闭源的内容
              key={sources.map((source) => source.key).join('|')}
              sources={sources}
              active={tab === 'home' && !opened}
              onOpen={setOpened}
              onSearch={() => setTab('search')}
              onManageSources={() => setTab('sources')}
            />
          </View>
          <View style={tab === 'search' ? styles.page : styles.hidden}>
            <SearchScreen sources={sources} active={tab === 'search'} onOpen={setOpened} />
          </View>
          <View style={tab === 'sources' ? styles.page : styles.hidden}>
            <SourcesScreen state={sourceState} onChange={updateSources} />
          </View>
        </View>

        <View
          accessibilityRole="tablist"
          style={wide ? [styles.sidebar, { paddingTop: insets.top + 18 }] : [styles.tabBar, { paddingBottom: insets.bottom }]}
        >
          {wide ? <Image source={require('./assets/logo.png')} style={styles.logo} /> : null}
          {TABS.map((entry) => {
            const active = entry.key === tab;
            return (
              <Pressable
                key={entry.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                onPress={() => setTab(entry.key)}
                style={({ pressed }) => [wide ? styles.sideItem : styles.tabItem, wide && active && styles.sideItemActive, pressed && styles.pressed]}
              >
                <Icon name={active ? entry.activeIcon : entry.icon} size={24} color={active ? colors.primary : colors.faint} />
                <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{entry.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {opened ? (
        <Overlay key={opened.key}>
          <DetailScreen
            group={opened}
            sources={sources}
            onBack={() => setOpened(null)}
            onPlay={(detail, index) => setPlayback({ detail, index })}
          />
        </Overlay>
      ) : null}
      {playback ? (
        <Overlay>
          <PlayerScreen detail={playback.detail} initialIndex={playback.index} onBack={() => setPlayback(null)} />
        </Overlay>
      ) : null}
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <MobileApp />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  center: { alignItems: 'center', justifyContent: 'center' },
  shell: { flex: 1 },
  shellWide: { flexDirection: 'row-reverse' },
  body: { flex: 1 },
  page: { flex: 1 },
  hidden: { display: 'none' },
  pressed: { opacity: 0.65 },
  tabBar: { flexDirection: 'row', backgroundColor: colors.surface, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  tabItem: { flex: 1, height: 56, alignItems: 'center', justifyContent: 'center', gap: 3 },
  sidebar: { width: SIDEBAR_WIDTH, alignItems: 'center', gap: 10, backgroundColor: colors.surface },
  logo: { width: 40, height: 40, marginBottom: 18 },
  sideItem: { width: 68, height: 64, borderRadius: 16, alignItems: 'center', justifyContent: 'center', gap: 4 },
  sideItemActive: { backgroundColor: colors.primarySoft },
  tabLabel: { color: colors.faint, fontSize: 11 },
  tabLabelActive: { color: colors.primary, fontWeight: '700' },
});
