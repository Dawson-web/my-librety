import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, radius } from '../theme';
import type { Episode } from '../types';
import { Icon } from './icon';
import { Chip, ChipRow } from './ui';

const RANGE_SIZE = 50;

/** 选集：长剧按 50 集分段，避免一次渲染上千个按钮，也便于跳到后面的集数 */
export function Episodes({
  episodes,
  activeIndex,
  width,
  onSelect,
}: {
  episodes: Episode[];
  activeIndex?: number;
  width: number;
  onSelect: (index: number) => void;
}) {
  const [range, setRange] = useState(Math.floor((activeIndex ?? 0) / RANGE_SIZE));
  const [reversed, setReversed] = useState(false);

  useEffect(() => {
    if (activeIndex !== undefined) setRange(Math.floor(activeIndex / RANGE_SIZE));
  }, [activeIndex]);

  const ranges = Math.ceil(episodes.length / RANGE_SIZE);
  const start = range * RANGE_SIZE;
  const visible = episodes.slice(start, start + RANGE_SIZE).map((episode, offset) => ({ episode, index: start + offset }));
  if (reversed) visible.reverse();

  const gap = 8;
  // 综艺、电影的集名较长（如「20260101期」「HD中字」），按最长集名决定列宽
  const longest = Math.max(...visible.map(({ episode }) => episode.name.length));
  const minimum = longest > 8 ? 132 : longest > 5 ? 96 : 68;
  const columns = Math.max(2, Math.floor((width + gap) / (minimum + gap)));
  const cell = Math.floor((width - gap * (columns - 1)) / columns);

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Text accessibilityRole="header" style={styles.title}>
          选集
        </Text>
        <Text style={styles.count}>共 {episodes.length} 集</Text>
        {episodes.length > 1 ? (
          <Pressable
            accessibilityRole="button"
            hitSlop={10}
            onPress={() => setReversed((value) => !value)}
            style={({ pressed }) => [styles.sort, pressed && styles.pressed]}
          >
            <Icon name="sort" size={16} color={colors.muted} />
            <Text style={styles.sortText}>{reversed ? '倒序' : '正序'}</Text>
          </Pressable>
        ) : null}
      </View>
      {ranges > 1 ? (
        <ChipRow padding={0}>
          {Array.from({ length: ranges }, (_, index) => (
            <Chip
              key={index}
              label={`${index * RANGE_SIZE + 1}-${Math.min(episodes.length, (index + 1) * RANGE_SIZE)}`}
              active={index === range}
              onPress={() => setRange(index)}
            />
          ))}
        </ChipRow>
      ) : null}
      <View style={[styles.grid, { gap }]}>
        {visible.map(({ episode, index }) => {
          const active = index === activeIndex;
          return (
            <Pressable
              key={index}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => onSelect(index)}
              style={({ pressed }) => [styles.cell, { width: cell }, active && styles.cellActive, pressed && styles.pressed]}
            >
              <Text numberOfLines={1} style={[styles.cellText, active && styles.cellTextActive]}>
                {episode.name}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 14 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { color: colors.text, fontSize: 17, fontWeight: '700' },
  count: { color: colors.faint, fontSize: 12, flex: 1 },
  sort: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  sortText: { color: colors.muted, fontSize: 13 },
  pressed: { opacity: 0.65 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { height: 44, borderRadius: radius.sm, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  cellActive: { backgroundColor: colors.primarySoft },
  cellText: { color: colors.muted, fontSize: 13 },
  cellTextActive: { color: colors.primary, fontWeight: '700' },
});
