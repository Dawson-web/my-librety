import { useEvent, useEventListener } from 'expo';
import { StatusBar } from 'expo-status-bar';
import { useVideoPlayer, VideoView } from 'expo-video';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Episodes } from '../components/episodes';
import { Button, IconButton, QualityTag } from '../components/ui';
import { heightOf, recordQuality, useQualityVersion } from '../quality';
import { colors } from '../theme';
import type { Episode, VideoDetail } from '../types';

const SIDE_WIDTH = 340;

export function PlayerScreen({
  detail,
  initialIndex,
  onBack,
}: {
  detail: VideoDetail;
  initialIndex: number;
  onBack: () => void;
}) {
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(initialIndex);
  const episode = detail.episodes[index] as Episode;
  const hasNext = index < detail.episodes.length - 1;

  const player = useVideoPlayer(episode.url, (instance) => instance.play());
  const { status, error } = useEvent(player, 'statusChange', { status: player.status });

  // 换集时 useVideoPlayer 只替换片源，不会重新执行初始化回调
  useEffect(() => {
    player.play();
  }, [episode.url, player]);

  // 播放器读到的是真实分辨率，记下来供列表和排序使用
  const recordTracks = () => {
    const tracks = [...player.availableVideoTracks, player.videoTrack];
    recordQuality(detail, tracks.flatMap((track) => (track ? [track.size] : [])));
  };
  useEventListener(player, 'sourceLoad', recordTracks);
  useEventListener(player, 'videoTrackChange', recordTracks);
  useQualityVersion();

  useEventListener(player, 'playToEnd', () => {
    if (hasNext) setIndex(index + 1);
  });

  const retry = async () => {
    try {
      await player.replaceAsync(episode.url);
      player.play();
    } catch {
      // 失败会通过 statusChange 再次进入错误状态，界面已有提示
    }
  };

  const width = window.width - insets.left - insets.right;
  const landscapePhone = window.width > window.height && window.height < 500;
  const side = !landscapePhone && width >= 960;
  const videoWidth = side ? width - SIDE_WIDTH : width;
  const videoHeight = landscapePhone
    ? window.height - insets.top - insets.bottom
    : Math.min((videoWidth * 9) / 16, window.height * (side ? 0.78 : 0.5));
  const padding = side ? 24 : 18;

  const actions = (
    <View style={styles.actions}>
      <Button label="上一集" variant="secondary" disabled={index === 0} onPress={() => setIndex(index - 1)} style={styles.action} />
      <Button label="下一集" variant="secondary" disabled={!hasNext} onPress={() => setIndex(index + 1)} style={styles.action} />
    </View>
  );
  const heading = (
    <View style={styles.heading}>
      <Text accessibilityRole="header" numberOfLines={2} style={styles.title}>
        {detail.name}
      </Text>
      <View style={styles.metaRow}>
        <QualityTag height={heightOf(detail)} />
        <Text numberOfLines={1} style={styles.meta}>
          {episode.name} · {detail.sourceName}
        </Text>
      </View>
    </View>
  );
  const episodes = (
    <Episodes
      episodes={detail.episodes}
      activeIndex={index}
      // 侧栏左边框占去不足 1px，不扣除会让最后一列折行
      width={(side ? SIDE_WIDTH - 1 : width) - padding * 2}
      onSelect={setIndex}
    />
  );

  return (
    <View style={[styles.root, { paddingTop: insets.top, paddingLeft: insets.left, paddingRight: insets.right }]}>
      <StatusBar style="light" hidden={landscapePhone} />
      <View style={side ? styles.row : styles.column}>
        <View style={side ? styles.main : undefined}>
          <View style={[styles.video, { width: videoWidth, height: videoHeight }]}>
            <VideoView
              style={styles.fill}
              player={player}
              nativeControls
              fullscreenOptions={{ enable: true, orientation: 'landscape' }}
              allowsPictureInPicture
              contentFit="contain"
            />
            {status === 'loading' ? (
              <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center]}>
                <ActivityIndicator size="large" color={colors.primary} />
              </View>
            ) : null}
            {status === 'error' ? (
              <View style={[StyleSheet.absoluteFill, styles.center, styles.errorPanel]}>
                <Text style={styles.errorTitle}>视频加载失败</Text>
                <Text numberOfLines={2} style={styles.errorText}>
                  {error?.message ?? '线路可能已失效，可返回详情切换来源'}
                </Text>
                <View style={styles.actions}>
                  <Button label="重试" icon="refresh" variant="secondary" onPress={() => void retry()} />
                  <Button label="切换来源" onPress={onBack} />
                </View>
              </View>
            ) : null}
            <View style={styles.back}>
              <IconButton icon="back" label="返回" filled onPress={onBack} />
            </View>
          </View>
          {side ? (
            <ScrollView style={styles.fillFlex} contentContainerStyle={{ padding, gap: 16 }}>
              <View style={styles.info}>
                {heading}
                {actions}
              </View>
              {detail.actor ? (
                <Text numberOfLines={2} style={styles.about}>
                  主演：{detail.actor}
                </Text>
              ) : null}
              {detail.content ? <Text style={styles.about}>{detail.content}</Text> : null}
            </ScrollView>
          ) : null}
        </View>
        {landscapePhone ? null : (
          <ScrollView
            style={side ? styles.side : styles.panel}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ padding, paddingBottom: insets.bottom + 24, gap: 20 }}
          >
            {side ? null : heading}
            {side ? null : actions}
            {episodes}
          </ScrollView>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000' },
  row: { flex: 1, flexDirection: 'row' },
  column: { flex: 1 },
  main: { flex: 1, backgroundColor: colors.background },
  video: { backgroundColor: '#000' },
  fill: { width: '100%', height: '100%' },
  back: { position: 'absolute', top: 8, left: 8 },
  center: { alignItems: 'center', justifyContent: 'center' },
  errorPanel: { backgroundColor: 'rgba(0,0,0,0.82)', gap: 8, padding: 20 },
  errorTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
  errorText: { color: colors.muted, fontSize: 12, lineHeight: 18, textAlign: 'center', marginBottom: 6 },
  panel: { flex: 1, backgroundColor: colors.background },
  side: { width: SIDE_WIDTH, flexGrow: 0, backgroundColor: colors.background, borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: colors.border },
  fillFlex: { flex: 1 },
  about: { color: colors.muted, fontSize: 14, lineHeight: 23, maxWidth: 760 },
  info: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  heading: { flexShrink: 1, flexGrow: 1, gap: 5 },
  title: { color: colors.text, fontSize: 19, lineHeight: 26, fontWeight: '800' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  meta: { color: colors.muted, fontSize: 13, flexShrink: 1 },
  actions: { flexDirection: 'row', gap: 10 },
  action: { flexGrow: 1 },
});
