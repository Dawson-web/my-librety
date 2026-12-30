import React, { useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useGroupHeight } from '../quality';
import { colors, radius } from '../theme';
import type { VideoGroup } from '../types';
import { Icon } from './icon';
import { PosterImage } from './poster';
import { QualityTag } from './ui';

const AUTOPLAY_INTERVAL = 6000;

/** 首页主视觉：源站只有竖版海报，用其模糊放大作背景，避免横向裁切 */
export function Hero({
  groups,
  width,
  height,
  wide,
  active,
  onOpen,
}: {
  groups: VideoGroup[];
  width: number;
  height: number;
  wide: boolean;
  active: boolean;
  onOpen: (group: VideoGroup) => void;
}) {
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const [index, setIndex] = useState(0);
  // 高度不足（横屏手机）时沿用紧凑排版
  const large = wide && height >= 260;
  const posterHeight = height - (large ? 56 : 36);

  useEffect(() => {
    if (!active || groups.length < 2) return;
    // 依赖 index：手动滑动后重新计时，不会刚停下就被自动翻走
    const timer = setTimeout(() => {
      scroller.current?.scrollTo({ x: ((index + 1) % groups.length) * width, animated: true });
    }, AUTOPLAY_INTERVAL);
    return () => clearTimeout(timer);
  }, [active, groups.length, index, width]);

  useEffect(() => {
    setIndex(0);
    scroller.current?.scrollTo({ x: 0, animated: false });
  }, [width]);

  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    setIndex(Math.min(groups.length - 1, Math.max(0, Math.round(event.nativeEvent.contentOffset.x / width))));
  };

  return (
    <View style={[styles.frame, { width, height }]}>
      <ScrollView
        ref={scroller}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={64}
        onScroll={onScroll}
      >
        {groups.map((group) => {
          const item = group.items[0];
          const pic = group.items.find((candidate) => candidate.pic)?.pic;
          return (
            <Pressable
              key={group.key}
              accessibilityRole="button"
              accessibilityLabel={`推荐：${item.name}`}
              onPress={() => onOpen(group)}
              style={{ width, height }}
            >
              <Image source={{ uri: pic }} blurRadius={28} resizeMode="cover" style={StyleSheet.absoluteFill} />
              <View style={[StyleSheet.absoluteFill, styles.shade]} />
              <View style={[styles.content, { paddingHorizontal: large ? 40 : 18, gap: large ? 36 : 16 }]}>
                <View style={styles.info}>
                  <Text numberOfLines={2} style={[styles.title, large && styles.titleWide]}>
                    {item.name}
                  </Text>
                  <View style={styles.metaRow}>
                    <HeroQuality group={group} />
                    <Text numberOfLines={1} style={styles.meta}>
                      {item.score ? <Text style={styles.score}>{item.score} 分　</Text> : null}
                      {[item.year, item.typeName, large ? item.remarks : undefined].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                  {item.blurb ? (
                    <Text numberOfLines={large ? 3 : 2} style={[styles.blurb, large && styles.blurbWide]}>
                      {item.blurb}
                    </Text>
                  ) : null}
                  <View style={styles.play}>
                    <Icon name="play" size={13} color={colors.onPrimary} />
                    <Text style={styles.playText}>立即观看</Text>
                  </View>
                </View>
                <PosterImage uri={pic} name={item.name} style={{ width: posterHeight * 0.7, height: posterHeight }} />
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
      {groups.length > 1 ? (
        <View pointerEvents="none" style={[styles.dots, { left: large ? 40 : 18 }]}>
          {groups.map((group, dot) => (
            <View key={group.key} style={[styles.dot, dot === index && styles.dotActive]} />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function HeroQuality({ group }: { group: VideoGroup }) {
  return <QualityTag height={useGroupHeight(group)} overlay />;
}

const styles = StyleSheet.create({
  frame: { borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surface },
  shade: { backgroundImage: 'linear-gradient(90deg, rgba(10,11,13,0.9) 0%, rgba(10,11,13,0.68) 55%, rgba(10,11,13,0.34) 100%)' },
  content: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  info: { flex: 1, alignItems: 'flex-start', paddingBottom: 8 },
  title: { color: '#fff', fontSize: 20, lineHeight: 26, fontWeight: '800' },
  titleWide: { fontSize: 34, lineHeight: 44 },
  meta: { color: 'rgba(255,255,255,0.76)', fontSize: 12, lineHeight: 18, flexShrink: 1 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 5, maxWidth: '100%' },
  score: { color: colors.score, fontWeight: '700' },
  blurb: { color: 'rgba(255,255,255,0.68)', fontSize: 12, lineHeight: 18, marginTop: 6 },
  blurbWide: { fontSize: 14, lineHeight: 22, maxWidth: 560, marginTop: 10 },
  play: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.primary, borderRadius: radius.pill, paddingHorizontal: 15, minHeight: 34, marginTop: 11 },
  playText: { color: colors.onPrimary, fontSize: 13, fontWeight: '700' },
  dots: { position: 'absolute', bottom: 10, flexDirection: 'row', gap: 5 },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.34)' },
  dotActive: { width: 15, backgroundColor: colors.primary },
});
