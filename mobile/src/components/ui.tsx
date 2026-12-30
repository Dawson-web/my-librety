import React, { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { isHighQuality, qualityLabel } from '../quality';
import { colors, radius } from '../theme';
import { Icon, type IconName } from './icon';

export function IconButton({
  icon,
  label,
  onPress,
  filled = false,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  filled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, filled && styles.iconButtonFilled, pressed && styles.pressed]}
    >
      <Icon name={icon} size={22} />
    </Pressable>
  );
}

export function Button({
  label,
  icon,
  onPress,
  variant = 'primary',
  disabled = false,
  style,
}: {
  label: string;
  icon?: IconName;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const primary = variant === 'primary';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        primary ? styles.buttonPrimary : styles.buttonSecondary,
        variant === 'danger' && styles.buttonDanger,
        disabled && styles.disabled,
        pressed && styles.pressed,
        style,
      ]}
    >
      {icon ? <Icon name={icon} size={16} color={primary ? colors.onPrimary : colors.text} /> : null}
      <Text numberOfLines={1} style={[styles.buttonText, primary && styles.buttonTextPrimary]}>
        {label}
      </Text>
    </Pressable>
  );
}

/** 分辨率标签；未知时不显示 */
export function QualityTag({ height, overlay = false }: { height: number; overlay?: boolean }) {
  const label = qualityLabel(height);
  if (!label) return null;
  const high = isHighQuality(height);
  return (
    <View style={[styles.quality, high && styles.qualityHigh, overlay && styles.qualityOverlay]}>
      <Text style={[styles.qualityText, high && styles.qualityTextHigh]}>{label}</Text>
    </View>
  );
}

export function Chip({
  label,
  badge,
  active = false,
  onPress,
}: {
  label: string;
  badge?: string;
  active?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      hitSlop={{ top: 5, bottom: 5 }}
      onPress={onPress}
      style={({ pressed }) => [styles.chip, active && styles.chipActive, pressed && styles.pressed]}
    >
      <Text numberOfLines={1} style={[styles.chipText, active && styles.chipTextActive]}>
        {label}
        {badge ? <Text style={styles.chipBadge}>　{badge}</Text> : null}
      </Text>
    </Pressable>
  );
}

/** 单行横向滑动的筛选条，窄屏不会折行挤占内容 */
export function ChipRow({ children, padding }: { children: ReactNode; padding: number }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      style={styles.chipRow}
      contentContainerStyle={[styles.chipRowContent, { paddingHorizontal: padding }]}
    >
      {children}
    </ScrollView>
  );
}

export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.sectionHeader}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>
        {title}
      </Text>
      {action && onAction ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${title}，${action}`}
          hitSlop={10}
          onPress={onAction}
          style={({ pressed }) => [styles.sectionAction, pressed && styles.pressed]}
        >
          <Text style={styles.sectionActionText}>{action}</Text>
          <Icon name="forward" size={14} color={colors.faint} />
        </Pressable>
      ) : null}
    </View>
  );
}

export function Message({
  title,
  detail,
  loading = false,
  action,
  onAction,
}: {
  title: string;
  detail?: string;
  loading?: boolean;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.message} accessibilityLiveRegion="polite">
      {loading ? <ActivityIndicator color={colors.primary} size="large" /> : null}
      <Text style={styles.messageTitle}>{title}</Text>
      {detail ? <Text style={styles.messageDetail}>{detail}</Text> : null}
      {action && onAction ? <Button label={action} variant="secondary" onPress={onAction} /> : null}
    </View>
  );
}

/** 骨架占位的呼吸动画 */
export function Pulse({ style }: { style: StyleProp<ViewStyle> }) {
  const [opacity] = useState(() => new Animated.Value(1));
  useEffect(() => {
    const native = Platform.OS !== 'web';
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.45, duration: 700, useNativeDriver: native }),
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: native }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [opacity]);
  return <Animated.View style={[styles.pulse, style, { opacity }]} />;
}

/** 覆盖在当前页之上的二级页面：底层页面保持挂载，返回时滚动位置不丢 */
export function Overlay({ children }: { children: ReactNode }) {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(progress, { toValue: 1, duration: 200, useNativeDriver: Platform.OS !== 'web' }).start();
  }, [progress]);
  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        styles.overlay,
        { opacity: progress, transform: [{ translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [36, 0] }) }] },
      ]}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.65 },
  disabled: { opacity: 0.35 },
  iconButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  iconButtonFilled: { backgroundColor: colors.scrim },
  button: { minHeight: 44, borderRadius: radius.pill, paddingHorizontal: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  buttonPrimary: { backgroundColor: colors.primary },
  buttonSecondary: { backgroundColor: colors.raised },
  buttonDanger: { backgroundColor: '#c23b3b' },
  buttonText: { color: colors.text, fontSize: 14, fontWeight: '600' },
  buttonTextPrimary: { color: colors.onPrimary, fontWeight: '700' },
  chip: { minHeight: 34, justifyContent: 'center', borderRadius: radius.pill, paddingHorizontal: 15, backgroundColor: colors.surface },
  chipActive: { backgroundColor: colors.primarySoft },
  chipText: { color: colors.muted, fontSize: 13 },
  chipTextActive: { color: colors.primary, fontWeight: '700' },
  chipBadge: { fontSize: 11, fontWeight: '700' },
  quality: { borderRadius: 4, paddingHorizontal: 5, height: 18, justifyContent: 'center', backgroundColor: colors.raised },
  qualityHigh: { backgroundColor: colors.primarySoft },
  qualityOverlay: { backgroundColor: colors.scrim },
  qualityText: { color: colors.muted, fontSize: 10.5, lineHeight: 14, fontWeight: '700' },
  qualityTextHigh: { color: colors.primary },
  chipRow: { flexGrow: 0 },
  chipRowContent: { gap: 8, alignItems: 'center' },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { color: colors.text, fontSize: 18, lineHeight: 24, fontWeight: '700' },
  sectionAction: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  sectionActionText: { color: colors.faint, fontSize: 13 },
  message: { flexGrow: 1, minHeight: 280, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  messageTitle: { color: colors.text, fontSize: 15, fontWeight: '600', textAlign: 'center' },
  messageDetail: { color: colors.muted, fontSize: 13, lineHeight: 20, textAlign: 'center' },
  pulse: { backgroundColor: colors.surface, borderRadius: radius.sm },
  overlay: { backgroundColor: colors.background },
});
