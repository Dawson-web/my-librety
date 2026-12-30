import React, { useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Keyboard, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { verifySource } from '../api';
import { Button, IconButton } from '../components/ui';
import { useLayout } from '../layout';
import { allSources, isSameSource } from '../sources';
import type { SourceState } from '../storage';
import { colors, radius } from '../theme';
import type { Source } from '../types';

export function SourcesScreen({ state, onChange }: { state: SourceState; onChange: (state: SourceState) => void }) {
  const layout = useLayout();
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);
  const { custom, enabled } = state;
  const sources = allSources();
  const columns = layout.width >= 1100 ? 3 : layout.width >= 680 ? 2 : 1;
  const cardWidth = Math.floor((layout.width - layout.padding * 2 - layout.gap * (columns - 1)) / columns);

  const add = (source: Source) => {
    onChange({ custom: [...custom, source], enabled: [...enabled, source.key] });
    setAdding(false);
  };
  const remove = (key: string) => {
    onChange({ custom: custom.filter((source) => source.key !== key), enabled: enabled.filter((entry) => entry !== key) });
    setRemoving(null);
  };
  const toggle = (key: string, on: boolean) =>
    onChange({ custom, enabled: on ? [...enabled, key] : enabled.filter((entry) => entry !== key) });

  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      contentContainerStyle={{ width: layout.width, padding: layout.padding, paddingBottom: 32 }}
    >
      <View style={styles.header}>
        <View style={styles.info}>
          <Text accessibilityRole="header" style={styles.title}>
            点播源
          </Text>
          <Text style={styles.subtitle}>
            已启用 {enabled.length}/{sources.length}
          </Text>
        </View>
        {adding ? null : <Button label="添加" icon="plus" onPress={() => setAdding(true)} />}
      </View>

      {adding ? <SourceForm onAdd={add} onCancel={() => setAdding(false)} /> : null}

      <View style={[styles.list, { gap: layout.gap }]}>
        {/* 自己添加的源放在最前，方便管理 */}
        {[...custom, ...sources.filter((source) => !source.custom)].map((source) => (
          <View key={source.key} style={[styles.card, { width: cardWidth }]}>
            <View style={styles.info}>
              <Text numberOfLines={1} style={styles.name}>
                {source.name}
              </Text>
              <Text numberOfLines={1} style={styles.note}>
                {source.custom ? '自行添加' : source.note}
              </Text>
              <Text numberOfLines={1} style={styles.url}>
                {source.url.replace(/^https?:\/\//, '')}
              </Text>
            </View>
            {removing === source.key ? (
              <>
                <Button label="取消" variant="secondary" onPress={() => setRemoving(null)} style={styles.small} />
                <Button label="删除" variant="danger" onPress={() => remove(source.key)} style={styles.small} />
              </>
            ) : (
              <>
                {source.custom ? (
                  <IconButton icon="trash" label={`删除${source.name}`} onPress={() => setRemoving(source.key)} />
                ) : null}
                <Switch
                  accessibilityLabel={source.name}
                  value={enabled.includes(source.key)}
                  onValueChange={(on) => toggle(source.key, on)}
                  trackColor={{ false: colors.border, true: colors.primary }}
                  thumbColor="#ffffff"
                />
              </>
            )}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

function SourceForm({ onAdd, onCancel }: { onAdd: (source: Source) => void; onCancel: () => void }) {
  const nameInput = useRef<ComponentRef<typeof TextInput>>(null);
  const [url, setUrl] = useState('');
  const [name, setName] = useState('');
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');

  const submit = async () => {
    if (checking || !url.trim()) return;
    Keyboard.dismiss();
    setError('');
    setChecking(true);
    try {
      const verified = await verifySource(url);
      const existing = allSources().find((source) => isSameSource(source.url, verified));
      if (existing) throw new Error(`这个接口已存在：${existing.name}`);
      const host = verified.replace(/^https?:\/\//, '').split('/')[0] as string;
      onAdd({ key: `custom-${Date.now().toString(36)}`, name: name.trim() || host, url: verified, note: '', custom: true });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '添加失败');
      setChecking(false);
    }
  };

  return (
    <View style={styles.form}>
      <Text style={styles.label}>接口地址</Text>
      <TextInput
        autoFocus
        value={url}
        onChangeText={setUrl}
        editable={!checking}
        accessibilityLabel="接口地址"
        placeholder="https://example.com/api.php/provide/vod"
        placeholderTextColor={colors.faint}
        selectionColor={colors.primary}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        returnKeyType="next"
        onSubmitEditing={() => nameInput.current?.focus()}
        style={styles.input}
      />
      <Text style={styles.label}>名称（可不填）</Text>
      <TextInput
        ref={nameInput}
        value={name}
        onChangeText={setName}
        editable={!checking}
        accessibilityLabel="点播源名称"
        placeholder="默认使用网站域名"
        placeholderTextColor={colors.faint}
        selectionColor={colors.primary}
        maxLength={20}
        returnKeyType="done"
        onSubmitEditing={() => void submit()}
        style={styles.input}
      />
      <Text accessibilityLiveRegion="polite" style={[styles.hint, error ? styles.error : null]}>
        {error || '支持 Apple CMS（苹果 CMS）的 JSON 接口，添加前会先检测能否使用'}
      </Text>
      <View style={styles.formActions}>
        <Button label="取消" variant="secondary" onPress={onCancel} />
        <Button label={checking ? '正在检测…' : '检测并添加'} disabled={checking || !url.trim()} onPress={() => void submit()} />
        {checking ? <ActivityIndicator color={colors.primary} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 18 },
  title: { color: colors.text, fontSize: 24, lineHeight: 32, fontWeight: '800' },
  subtitle: { color: colors.muted, fontSize: 13, lineHeight: 20 },
  list: { flexDirection: 'row', flexWrap: 'wrap' },
  card: { minHeight: 88, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12, paddingHorizontal: 16, borderRadius: radius.md, backgroundColor: colors.surface },
  info: { flex: 1, minWidth: 0, gap: 3 },
  name: { color: colors.text, fontSize: 15, fontWeight: '700' },
  note: { color: colors.muted, fontSize: 12 },
  url: { color: colors.faint, fontSize: 11 },
  small: { minHeight: 38, paddingHorizontal: 15 },
  form: { maxWidth: 640, padding: 16, marginBottom: 18, borderRadius: radius.md, backgroundColor: colors.surface },
  label: { color: colors.muted, fontSize: 13, marginBottom: 7 },
  input: { height: 46, borderRadius: radius.sm, paddingHorizontal: 13, marginBottom: 14, backgroundColor: colors.raised, color: colors.text, fontSize: 15, paddingVertical: 0 },
  hint: { color: colors.faint, fontSize: 12, lineHeight: 18 },
  error: { color: colors.danger },
  formActions: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14 },
});
