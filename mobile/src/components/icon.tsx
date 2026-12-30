import React from 'react';
import { Image, type ImageSourcePropType } from 'react-native';
import { colors } from '../theme';

const ICONS = {
  home: require('../../assets/icons/home.png'),
  'home-fill': require('../../assets/icons/home-fill.png'),
  search: require('../../assets/icons/search.png'),
  layers: require('../../assets/icons/layers.png'),
  'layers-fill': require('../../assets/icons/layers-fill.png'),
  back: require('../../assets/icons/back.png'),
  forward: require('../../assets/icons/forward.png'),
  close: require('../../assets/icons/close.png'),
  play: require('../../assets/icons/play.png'),
  refresh: require('../../assets/icons/refresh.png'),
  clock: require('../../assets/icons/clock.png'),
  trash: require('../../assets/icons/trash.png'),
  sort: require('../../assets/icons/sort.png'),
  plus: require('../../assets/icons/plus.png'),
  check: require('../../assets/icons/check.png'),
} satisfies Record<string, ImageSourcePropType>;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 22, color = colors.text }: { name: IconName; size?: number; color?: string }) {
  return <Image source={ICONS[name]} style={{ width: size, height: size }} tintColor={color} fadeDuration={0} />;
}
