import React, { useEffect, useState } from 'react';
import { Image, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { loadDetail, normalize, searchVideos } from '../api';
import { Episodes } from '../components/episodes';
import { PosterImage } from '../components/poster';
import { Button, Chip, ChipRow, IconButton, Message, QualityTag } from '../components/ui';
import { byQuality, heightOf, isProbed, itemTier, probeQualities, qualityLabel, useQualityVersion, within } from '../quality';
import { findSource } from '../sources';
import { colors } from '../theme';
import type { Source, VideoDetail, VideoGroup, VideoItem } from '../types';

/** 比较来源分辨率的最长等待时间，超时先用已知最清晰的来源 */
const COMPARE_LIMIT = 2500;

export function DetailScreen({
  group,
  sources,
  onBack,
  onPlay,
}: {
  group: VideoGroup;
  sources: Source[];
  onBack: () => void;
  onPlay: (detail: VideoDetail, episodeIndex: number) => void;
}) {
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<VideoItem[]>(group.items);
  // 多个来源时先比较分辨率，默认选中最清晰的；null 表示仍在比较
  const [picked, setPicked] = useState<VideoItem | null>(() =>
    group.items.length === 1 || group.items.every(isProbed) ? (byQuality(group.items, itemTier)[0] ?? null) : null
  );
  const item = picked ?? group.items[0];
  useQualityVersion();
  const [detail, setDetail] = useState<VideoDetail | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [finding, setFinding] = useState<'idle' | 'busy' | 'done'>('idle');

  useEffect(() => {
    let alive = true;
    void within(probeQualities(group.items, 'detail', true), COMPARE_LIMIT).then(() => {
      if (alive) setPicked((current) => current ?? byQuality(group.items, itemTier)[0] ?? group.items[0]);
    });
    return () => {
      alive = false;
    };
  }, [group]);

  useEffect(() => {
    if (!picked) return;
    let alive = true;
    setDetail(null);
    setError('');
    const source = findSource(picked.sourceKey);
    if (!source) {
      setError('点播源不存在');
      return;
    }
    loadDetail(source, picked.id)
      .then((next) => alive && setDetail(next))
      .catch((reason: unknown) => alive && setError(reason instanceof Error ? reason.message : '加载详情失败'));
    return () => {
      alive = false;
    };
  }, [attempt, picked]);

  const findSources = async () => {
    setFinding('busy');
    const name = normalize(group.name);
    const rest = sources.filter((source) => !items.some((existing) => existing.sourceKey === source.key));
    await searchVideos(group.name, rest, (result) => {
      const match = result.items.find((candidate) => normalize(candidate.name) === name);
      if (!match) return;
      setItems((previous) => [...previous, match]);
      void probeQualities([match], 'detail', true);
    });
    setFinding('done');
  };

  const width = Math.min(window.width - insets.left - insets.right, 1080);
  const wide = window.width >= 700;
  const padding = wide ? 32 : 18;
  const posterWidth = wide ? 200 : 116;
  const info = detail ?? item;
  const pic = info.pic ?? item.pic;
  const tags = [info.year, detail?.area, info.typeName].filter(Boolean).join(' · ');

  return (
    <View style={styles.root}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ alignItems: 'center', paddingBottom: insets.bottom + 32 }}>
        <View style={styles.backdrop} pointerEvents="none">
          {pic ? <Image source={{ uri: pic }} blurRadius={30} resizeMode="cover" style={StyleSheet.absoluteFill} /> : null}
          <View style={[StyleSheet.absoluteFill, styles.backdropShade]} />
        </View>
        <View style={{ width, paddingHorizontal: padding, paddingTop: insets.top + 72, gap: 22 }}>
          <View style={[styles.head, { gap: wide ? 28 : 16 }]}>
            <PosterImage uri={pic} name={item.name} style={{ width: posterWidth, height: posterWidth / 0.7 }} />
            <View style={styles.headInfo}>
              <Text accessibilityRole="header" numberOfLines={3} style={[styles.title, wide && styles.titleWide]}>
                {item.name}
              </Text>
              {tags || heightOf(item) ? (
                <View style={styles.tags}>
                  <QualityTag height={heightOf(item)} />
                  {tags ? <Text style={[styles.meta, styles.shrink]}>{tags}</Text> : null}
                </View>
              ) : null}
              <Text style={styles.meta}>
                {info.score ? <Text style={styles.score}>豆瓣 {info.score}　</Text> : null}
                {info.remarks ? <Text style={styles.remarks}>{info.remarks}</Text> : null}
              </Text>
              {wide ? <PlayButton detail={detail} onPlay={onPlay} /> : null}
            </View>
          </View>
          {wide ? null : <PlayButton detail={detail} onPlay={onPlay} />}

          <View style={styles.section}>
            <Text style={styles.label}>来源</Text>
            <ChipRow padding={0}>
              {byQuality(items, itemTier).map((candidate) => (
                <Chip
                  key={candidate.sourceKey}
                  label={candidate.sourceName}
                  badge={qualityLabel(heightOf(candidate))}
                  active={candidate.sourceKey === picked?.sourceKey}
                  onPress={() => setPicked(candidate)}
                />
              ))}
              {finding === 'done' ? null : (
                <Chip label={finding === 'busy' ? '正在查找…' : '查找其他来源'} onPress={() => finding === 'idle' && void findSources()} />
              )}
            </ChipRow>
            {finding === 'done' && items.length === 1 ? <Text style={styles.hint}>其他点播源暂无同名影片</Text> : null}
          </View>

          {error ? (
            <Message title="详情加载失败" detail={error} action="重试" onAction={() => setAttempt((value) => value + 1)} />
          ) : !detail ? (
            <Message title={picked ? '正在加载选集' : '正在比较各来源的分辨率'} loading />
          ) : (
            <>
              {detail.episodes.length > 0 ? (
                <Episodes episodes={detail.episodes} width={width - padding * 2} onSelect={(index) => onPlay(detail, index)} />
              ) : (
                <Message title="当前来源没有可播放线路" detail="可以切换到其他来源" />
              )}
              {detail.content || detail.actor || detail.director ? (
                <View style={styles.section}>
                  <Text accessibilityRole="header" style={styles.heading}>
                    简介
                  </Text>
                  {detail.director ? <Text style={styles.people}>导演：{detail.director}</Text> : null}
                  {detail.actor ? (
                    <Text numberOfLines={expanded ? undefined : 2} style={styles.people}>
                      主演：{detail.actor}
                    </Text>
                  ) : null}
                  {detail.content ? (
                    <Text numberOfLines={expanded ? undefined : 4} style={styles.content}>
                      {detail.content}
                    </Text>
                  ) : null}
                  {(detail.content?.length ?? 0) + (detail.actor?.length ?? 0) > 90 ? (
                    <Text accessibilityRole="button" onPress={() => setExpanded((value) => !value)} style={styles.toggle}>
                      {expanded ? '收起' : '展开全部'}
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </>
          )}
        </View>
      </ScrollView>
      <View style={[styles.back, { top: insets.top + 8, left: insets.left + 10 }]}>
        <IconButton icon="back" label="返回" filled onPress={onBack} />
      </View>
    </View>
  );
}

function PlayButton({ detail, onPlay }: { detail: VideoDetail | null; onPlay: (detail: VideoDetail, index: number) => void }) {
  const first = detail?.episodes[0];
  return (
    <Button
      icon="play"
      label={detail && detail.episodes.length > 1 ? `播放 ${first?.name ?? ''}` : '立即播放'}
      disabled={!first}
      onPress={() => detail && onPlay(detail, 0)}
      style={styles.play}
    />
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, height: 340, overflow: 'hidden' },
  backdropShade: { backgroundImage: 'linear-gradient(to bottom, rgba(14,15,17,0.5), #0e0f11)' },
  back: { position: 'absolute' },
  head: { flexDirection: 'row' },
  headInfo: { flex: 1, justifyContent: 'center', alignItems: 'flex-start', gap: 8 },
  title: { color: colors.text, fontSize: 21, lineHeight: 28, fontWeight: '800' },
  titleWide: { fontSize: 32, lineHeight: 42 },
  meta: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  tags: { flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: '100%' },
  shrink: { flexShrink: 1 },
  score: { color: colors.score, fontWeight: '700' },
  remarks: { color: colors.primary },
  play: { minHeight: 48, minWidth: 180, marginTop: 4 },
  section: { gap: 10 },
  label: { color: colors.faint, fontSize: 12 },
  hint: { color: colors.faint, fontSize: 12 },
  heading: { color: colors.text, fontSize: 17, fontWeight: '700' },
  people: { color: colors.muted, fontSize: 13, lineHeight: 20 },
  content: { color: colors.muted, fontSize: 14, lineHeight: 23 },
  toggle: { color: colors.primary, fontSize: 13, paddingVertical: 8 },
});
