import { StyleSheet, Text, View } from 'react-native';
import { Button } from '../../ui/kit.tsx';
import { theme as t } from '../../ui/theme.ts';
import type { AppContentState } from './useAppContent.ts';

export interface SourceProps { sourceMode?: AppContentState['mode']; sourceNotice?: string | null; onReload?: (() => void) | undefined; reloading?: boolean }

export function SourceNotice({ sourceMode = 'demo', sourceNotice, onReload, reloading = false, demoText }: SourceProps & { demoText: string }) {
  const demo = sourceMode === 'demo';
  const text = demo ? demoText : sourceNotice;
  if (!text) return null;

  return <View style={[st.banner, demo && st.demo]}>
    <View style={st.copy} accessibilityLiveRegion="polite">
      <Text accessibilityRole="header" style={[st.title, demo && st.demoTitle]}>{demo ? '예시 정보 안내' : '데이터 출처 안내'}</Text>
      <Text style={st.body}>{text}</Text>
    </View>
    {(demo || sourceNotice) && onReload && <View style={st.action}><Button compact tone="ghost" disabled={reloading}
      title={reloading ? '불러오는 중…' : '다시 불러오기'} onPress={onReload} /></View>}
  </View>;
}

const st = StyleSheet.create({
  // Compact: a status note, not a card that competes with the tab's content. The reload action sits left-aligned at its own width.
  banner: { paddingVertical: t.space.smd, paddingHorizontal: t.space.md, gap: t.space.sm, borderRadius: t.radii.card, borderWidth: 1, borderColor: t.color.border, backgroundColor: t.color.sunken },
  action: { alignSelf: 'flex-start' },
  demo: { backgroundColor: t.tone.amber.bg, borderColor: 'rgba(138, 82, 0, 0.16)' },
  copy: { gap: t.space.xs },
  title: { fontSize: 14, lineHeight: 20, fontWeight: '800', color: t.color.text },
  demoTitle: { color: t.tone.amber.fg },
  body: { fontSize: t.type.small, lineHeight: 20, color: t.color.text },
});
