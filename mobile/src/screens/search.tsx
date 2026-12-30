import React, { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, FlatList, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { normalize, searchVideos } from '../api';
import { Icon } from '../components/icon';
import { PosterImage } from '../components/poster';
import { Button, Chip, IconButton, Message, QualityTag } from '../components/ui';
import { mergeGroups, rankGroups } from '../feed';
import { useLayout } from '../layout';
import { byQuality, cancelProbes, heightOf, itemTier, probeQualities, qualityLabel, useGroupHeight, useQualityVersion, useSettledOrder } from '../quality';
import { loadSearches, saveSearches, withSearch } from '../storage';
import { colors, radius } from '../theme';
import type { Source, SourceResult, VideoGroup } from '../types';

export function SearchScreen({
  sources,
  active,
  onOpen,
}: {
  sources: Source[];
  active: boolean;
  onOpen: (group: VideoGroup) => void;
}) {
  const layout = useLayout();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const request = useRef(0);
  const [keyword, setKeyword] = useState('');
  const [query, setQuery] = useState('');
  const [groups, setGroups] = useState<VideoGroup[]>([]);
  const [results, setResults] = useState<SourceResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => {
    void loadSearches().then(setRecent);
  }, []);

  useEffect(() => {
    if (active && !query) input.current?.focus();
    // 仅在切入搜索页时聚焦；清空关键词的聚焦由清空按钮处理
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = useCallback(
    async (raw: string) => {
      const value = raw.trim().slice(0, 100);
      if (!value || sources.length === 0) return;
      Keyboard.dismiss();
      const id = ++request.current;
      setKeyword(value);
      setQuery(value);
      setScrolled(false);
      cancelProbes('search');
      setGroups([]);
      setResults([]);
      setLoading(true);
      setRecent((previous) => {
        const next = withSearch(previous, value);
        saveSearches(next);
        return next;
      });
      await searchVideos(value, sources, (result) => {
        if (request.current !== id) return;
        setResults((previous) => [...previous, result]);
        setGroups((previous) => mergeGroups(previous, result.items));
        // 片名完全一致的最可能是用户要找的，优先读取分辨率
        const exact = result.items.filter((item) => normalize(item.name) === normalize(value));
        void probeQualities(result.items.filter((item) => !exact.includes(item)), 'search');
        void probeQualities(exact, 'search', true);
      });
      if (request.current === id) setLoading(false);
    },
    [sources]
  );

  const clear = () => {
    request.current += 1;
    cancelProbes('search');
    setKeyword('');
    setQuery('');
    setGroups([]);
    setResults([]);
    setLoading(false);
    input.current?.focus();
  };

  const version = useQualityVersion();
  const ranked = useMemo(() => rankGroups(groups, query), [groups, query, version]); // eslint-disable-line react-hooks/exhaustive-deps
  const ordered = useSettledOrder(ranked, scrolled);
  const failed = results.filter((result) => result.error);
  const columns = layout.width >= 1100 ? 3 : layout.width >= 640 ? 2 : 1;
  const cardWidth = Math.floor((layout.width - layout.padding * 2 - layout.gap * (columns - 1)) / columns);

  return (
    <View style={styles.root}>
      <View style={[styles.bar, { paddingHorizontal: layout.padding }]}>
        <View style={styles.field}>
          <Icon name="search" size={18} color={colors.faint} />
          <TextInput
            ref={input}
            value={keyword}
            onChangeText={setKeyword}
            onSubmitEditing={() => void submit(keyword)}
            accessibilityLabel="搜索影片"
            placeholder="输入片名"
            placeholderTextColor={colors.faint}
            selectionColor={colors.primary}
            returnKeyType="search"
            maxLength={100}
            style={styles.input}
          />
          {keyword ? <IconButton icon="close" label="清空" onPress={clear} /> : null}
        </View>
        <Button label="搜索" disabled={!keyword.trim() || sources.length === 0} onPress={() => void submit(keyword)} />
      </View>

      {!query ? (
        <View style={{ paddingHorizontal: layout.padding, paddingTop: 18, gap: 14 }}>
          {recent.length > 0 ? (
            <>
              <View style={styles.recentHeader}>
                <Text style={styles.recentTitle}>最近搜索</Text>
                <IconButton
                  icon="trash"
                  label="清空最近搜索"
                  onPress={() => {
                    setRecent([]);
                    saveSearches([]);
                  }}
                />
              </View>
              <View style={styles.recentList}>
                {recent.map((entry) => (
                  <Chip key={entry} label={entry} onPress={() => void submit(entry)} />
                ))}
              </View>
            </>
          ) : (
            <Message title="搜索想看的影片" detail={`将同时搜索 ${sources.length} 个已启用的点播源`} />
          )}
        </View>
      ) : (
        <FlatList
          key={columns}
          data={ordered}
          scrollEventThrottle={100}
          onScroll={({ nativeEvent }) => nativeEvent.contentOffset.y > 8 && setScrolled(true)}
          numColumns={columns}
          keyExtractor={(group) => group.key}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={{ width: layout.width, paddingHorizontal: layout.padding, paddingBottom: 24, rowGap: 12 }}
          columnWrapperStyle={columns > 1 ? { gap: layout.gap } : undefined}
          ListHeaderComponent={
            <View style={styles.status}>
              {loading ? <ActivityIndicator size="small" color={colors.primary} /> : null}
              <Text style={styles.statusText}>
                {loading ? `已完成 ${results.length}/${sources.length} 个源，找到 ${groups.length} 部` : `找到 ${groups.length} 部影片，高分辨率优先`}
                {failed.length > 0 ? `，${failed.map((result) => result.source.name).join('、')}暂时不可用` : ''}
              </Text>
            </View>
          }
          ListEmptyComponent={
            loading ? undefined : (
              <Message
                title={`没有找到“${query}”`}
                detail="试试更短的片名，或启用更多点播源"
                action={failed.length > 0 ? '重新搜索' : undefined}
                onAction={() => void submit(query)}
              />
            )
          }
          renderItem={({ item }) => <ResultCard group={item} width={cardWidth} onOpen={onOpen} />}
        />
      )}
    </View>
  );
}

function ResultCard({ group, width, onOpen }: { group: VideoGroup; width: number; onOpen: (group: VideoGroup) => void }) {
  const item = group.items[0];
  const pic = group.items.find((candidate) => candidate.pic)?.pic;
  const height = useGroupHeight(group);
  const sources = byQuality(group.items, itemTier).map((candidate) =>
    [candidate.sourceName, qualityLabel(heightOf(candidate))].filter(Boolean).join(' ')
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[item.name, qualityLabel(height), `${sources.length} 个来源`].filter(Boolean).join('，')}
      onPress={() => onOpen(group)}
      style={({ pressed }) => [styles.card, { width }, pressed && styles.pressed]}
    >
      <PosterImage uri={pic} name={item.name} style={styles.cardPoster} />
      <View style={styles.cardBody}>
        <Text numberOfLines={2} style={styles.cardTitle}>
          {item.name}
        </Text>
        <View style={styles.cardMetaRow}>
          <QualityTag height={height} />
          <Text numberOfLines={1} style={styles.cardMeta}>
            {[item.year, item.typeName].filter(Boolean).join(' · ')}
          </Text>
        </View>
        {item.remarks ? (
          <Text numberOfLines={1} style={styles.cardRemarks}>
            {item.remarks}
          </Text>
        ) : null}
        <Text numberOfLines={1} style={styles.cardSources}>
          {sources.length > 1 ? `${sources.length} 个来源：${sources.join('、')}` : group.items[0].sourceName}
        </Text>
      </View>
      <Icon name="forward" size={18} color={colors.faint} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  pressed: { opacity: 0.7 },
  bar: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, maxWidth: 820 },
  field: { flex: 1, height: 46, borderRadius: radius.pill, backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', gap: 9, paddingLeft: 15 },
  input: { flex: 1, minWidth: 0, height: 46, color: colors.text, fontSize: 16, paddingVertical: 0 },
  recentHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  recentTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
  recentList: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 },
  statusText: { flex: 1, color: colors.muted, fontSize: 12, lineHeight: 18 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 10, paddingRight: 12, borderRadius: radius.md, backgroundColor: colors.surface },
  cardPoster: { width: 78, height: 111 },
  cardBody: { flex: 1, gap: 5 },
  cardTitle: { color: colors.text, fontSize: 15, lineHeight: 21, fontWeight: '700' },
  cardMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  cardMeta: { color: colors.muted, fontSize: 12, flexShrink: 1 },
  cardRemarks: { color: colors.primary, fontSize: 12 },
  cardSources: { color: colors.faint, fontSize: 12, marginTop: 2 },
});
