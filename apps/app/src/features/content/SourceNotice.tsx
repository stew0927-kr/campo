import { Pressable, StyleSheet, Text, View } from 'react-native';
import { theme as t } from '../../ui/theme.ts';
import type { AppContentState } from './useAppContent.ts';

export interface SourceProps { sourceMode?: AppContentState['mode']; sourceNotice?: string | null; onReload?: (() => void) | undefined; reloading?: boolean }

/**
 * Data-source notice as one thin strip (not a full card): a short title, the notice text and a small reload link on the
 * right. The text itself (example data, check the official notice) is unchanged.
 */
export function SourceNotice({ sourceMode = 'demo', sourceNotice, onReload, reloading = false, demoText }: SourceProps & { demoText: string }) {
  const demo = sourceMode === 'demo';
  const text = demo ? demoText : sourceNotice;
  if (!text) return null;

  return <View style={[st.banner, demo && st.demo]}>
    <View style={st.head}>
      <View accessible={false} importantForAccessibility="no" style={[st.dot, demo && st.demoDot]} />
      <Text accessibilityRole="header" style={[st.title, demo && st.demoTitle]}>{demo ? '예시 정보 안내' : '데이터 출처 안내'}</Text>
      {(demo || sourceNotice) && onReload && <Pressable accessibilityRole="button" accessibilityLabel={reloading ? '불러오는 중…' : '다시 불러오기'}
        accessibilityState={{ disabled: reloading }} disabled={reloading} onPress={onReload} hitSlop={8}
        style={({ pressed }) => [st.reload, pressed && st.reloadPressed]}>
        <Text style={[st.reloadText, reloading && st.reloadOff]}>{reloading ? '불러오는 중…' : '다시 불러오기'}</Text>
      </Pressable>}
    </View>
    <Text accessibilityLiveRegion="polite" style={st.body}>{text}</Text>
  </View>;
}

const st = StyleSheet.create({
  banner: { paddingVertical: 12, paddingHorizontal: 16, gap: 4, borderRadius: 16, backgroundColor: t.color.sunken },
  demo: { backgroundColor: t.tone.amber.bg },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: t.color.muted },
  demoDot: { backgroundColor: '#E39A1E' },
  title: { flex: 1, fontSize: 14, lineHeight: 20, fontWeight: '800', color: t.color.text },
  demoTitle: { color: t.tone.amber.fg },
  reload: { minHeight: 32, justifyContent: 'center', paddingHorizontal: 8, borderRadius: 10 },
  reloadPressed: { backgroundColor: 'rgba(138, 82, 0, 0.1)' },
  reloadText: { fontSize: 14, fontWeight: '800', color: t.color.primary },
  reloadOff: { color: t.color.muted },
  body: { fontSize: 13, lineHeight: 19, color: t.color.text },
});
