import React, { memo, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, radius } from '../theme';
import type { VideoGroup } from '../types';
import { useGroupHeight } from '../quality';
import { Pulse, QualityTag } from './ui';

export const POSTER_RATIO = 0.7;
const CAPTION_HEIGHT = 50;

export function posterCardHeight(width: number): number {
  return Math.round(width / POSTER_RATIO) + CAPTION_HEIGHT;
}

/** 海报图：缺图或加载失败时显示片名首字 */
export function PosterImage({ uri, name, style }: { uri?: string; name: string; style: StyleProp<ViewStyle> }) {
  const [failedUri, setFailedUri] = useState<string>();
  return (
    <View style={[styles.poster, style]}>
      {uri && failedUri !== uri ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" onError={() => setFailedUri(uri)} />
      ) : (
        <Text style={styles.fallback}>{name.slice(0, 1)}</Text>
      )}
    </View>
  );
}

export const PosterCard = memo(function PosterCard({
  group,
  width,
  onOpen,
}: {
  group: VideoGroup;
  width: number;
  onOpen: (group: VideoGroup) => void;
}) {
  const item = group.items[0];
  const height = useGroupHeight(group);
  const pic = group.items.find((candidate) => candidate.pic)?.pic;
  const score = group.items.find((candidate) => candidate.score)?.score;
  const meta = [item.year, item.typeName].filter(Boolean).join(' · ') || item.sourceName;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[item.name, item.remarks, score ? `评分 ${score}` : ''].filter(Boolean).join('，')}
      onPress={() => onOpen(group)}
      style={({ pressed }) => [{ width, height: posterCardHeight(width) }, pressed && styles.pressed]}
    >
      <PosterImage uri={pic} name={item.name} style={{ width, height: Math.round(width / POSTER_RATIO) }} />
      <View style={[styles.shade, { width, height: 44, top: Math.round(width / POSTER_RATIO) - 44 }]}>
        <Text numberOfLines={1} style={styles.remarks}>
          {item.remarks}
        </Text>
      </View>
      <View style={styles.quality}>
        <QualityTag height={height} overlay />
      </View>
      {score ? <Text style={styles.score}>{score}</Text> : null}
      <Text numberOfLines={1} style={styles.title}>
        {item.name}
      </Text>
      <Text numberOfLines={1} style={styles.meta}>
        {meta}
      </Text>
    </Pressable>
  );
});

export function PosterSkeleton({ width }: { width: number }) {
  return (
    <View style={{ width, height: posterCardHeight(width) }}>
      <Pulse style={{ width, height: Math.round(width / POSTER_RATIO) }} />
      <Pulse style={{ width: '78%', height: 12, marginTop: 9 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.75 },
  poster: { borderRadius: radius.sm, overflow: 'hidden', backgroundColor: colors.raised, alignItems: 'center', justifyContent: 'center' },
  fallback: { color: colors.faint, fontSize: 30, fontWeight: '700' },
  shade: {
    position: 'absolute',
    left: 0,
    justifyContent: 'flex-end',
    paddingHorizontal: 7,
    paddingBottom: 6,
    borderBottomLeftRadius: radius.sm,
    borderBottomRightRadius: radius.sm,
    backgroundImage: 'linear-gradient(to bottom, rgba(0,0,0,0), rgba(0,0,0,0.78))',
  },
  remarks: { color: '#fff', fontSize: 11, textAlign: 'right' },
  quality: { position: 'absolute', top: 6, left: 6 },
  score: {
    position: 'absolute',
    top: 6,
    right: 6,
    color: colors.score,
    backgroundColor: colors.scrim,
    borderRadius: 5,
    overflow: 'hidden',
    paddingHorizontal: 5,
    paddingVertical: 1,
    fontSize: 11,
    fontWeight: '700',
  },
  title: { color: colors.text, fontSize: 13, lineHeight: 18, fontWeight: '600', marginTop: 7 },
  meta: { color: colors.faint, fontSize: 11, lineHeight: 15, marginTop: 1 },
});
