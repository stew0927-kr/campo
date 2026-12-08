// 축제 탭 안내 전환 줄(타임테이블 / 입장·동선 / 부스 / 이용안내). 낮은 트랙 안의 작은 세그먼트로, 고른 칸만 CAMPO 네이비로 채운다.
// 날짜(DAY) 버튼(흰 바탕·테두리·44dp)과 모양이 달라 「무엇을 볼지」와 「어느 날인지」가 섞여 보이지 않는다.
// 크기는 viewSwitch.ts가 정한다: 한 줄에 들어가면 칸을 고르게 늘리고, 좁은 화면·큰 글자면 제 너비로 가로 스크롤.
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { screenLayout } from '../../ui/layout.ts';
import { theme as t } from '../../ui/theme.ts';
import { themedStyles } from '../../ui/themedStyles.ts';
import { VIEW_SWITCH, viewSwitchHeight, viewSwitchLayout } from './viewSwitch.ts';

export type ViewGlyph = 'clock' | 'route' | 'booth' | 'info';

export function FestivalViewSwitch<T extends string>({ label, values, value, labels, glyphs, onChange }: {
  label: string; values: readonly T[]; value: T; labels: Record<T, string>; glyphs: Record<T, ViewGlyph>; onChange: (value: T) => void;
}) {
  const window = useWindowDimensions();
  const { padding } = screenLayout(window.width, window.height, window.fontScale);
  const titles = values.map((item) => labels[item]);
  const layout = viewSwitchLayout(titles, window.width - padding * 2, window.fontScale);
  const height = viewSwitchHeight(window.fontScale);
  return <View style={s.track}>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" accessibilityLabel={label}
      contentContainerStyle={[s.row, layout.fits && s.rowFill]}>
      {values.map((item, index) => {
        const on = item === value;
        const color = on ? t.color.onSolid : t.color.text;
        return <Pressable key={item} accessibilityRole="tab" accessibilityLabel={labels[item]} accessibilityState={{ selected: on }}
          hitSlop={{ top: VIEW_SWITCH.hitSlop, bottom: VIEW_SWITCH.hitSlop }} onPress={() => onChange(item)}
          style={({ pressed }) => [s.cell, { minHeight: height, minWidth: layout.cellWidths[index] }, layout.fits && s.cellFill, on && s.cellOn, pressed && !on && s.cellPressed]}>
          <Glyph kind={glyphs[item]} color={color} />
          <Text numberOfLines={1} style={[s.text, on && s.textOn]}>{labels[item]}</Text>
        </Pressable>;
      })}
    </ScrollView>
  </View>;
}

/** 14dp 선 아이콘(1.6 굵기). 글꼴·이모지에 기대지 않고 View로 그린다. */
function Glyph({ kind, color }: { kind: ViewGlyph; color: string }) {
  const line = { backgroundColor: color, position: 'absolute' as const, borderRadius: 1 };
  return <View accessible={false} importantForAccessibility="no" style={g.box}>
    {kind === 'clock' && <>
      <View style={[g.ring, { borderColor: color }]} />
      <View style={[line, { width: 1.6, height: 4.5, left: 6.2, top: 3 }]} />
      <View style={[line, { width: 3.6, height: 1.6, left: 6.2, top: 6.4 }]} />
    </>}
    {kind === 'route' && <>
      <View style={[g.dot, { borderColor: color, left: 0, top: 9 }]} />
      <View style={[line, { width: 1.6, height: 7, left: 2, top: 3 }]} />
      <View style={[line, { width: 8, height: 1.6, left: 2, top: 2.2 }]} />
      <View style={[g.head, { borderColor: color }]} />
    </>}
    {kind === 'booth' && <>
      <View style={[line, { width: 14, height: 3.6, left: 0, top: 2, borderRadius: 1.5 }]} />
      <View style={[g.stall, { borderColor: color }]} />
    </>}
    {kind === 'info' && <>
      <View style={[g.ring, { borderColor: color }]} />
      <View style={[line, { width: 1.8, height: 1.8, left: 6.1, top: 3.2, borderRadius: 1 }]} />
      <View style={[line, { width: 1.8, height: 4.6, left: 6.1, top: 6 }]} />
    </>}
  </View>;
}

const s = themedStyles((t) => ({
  track: { borderRadius: t.radii.button + VIEW_SWITCH.trackPad, backgroundColor: t.glass.track, padding: VIEW_SWITCH.trackPad },
  row: { gap: VIEW_SWITCH.gap, alignItems: 'stretch' },
  rowFill: { flexGrow: 1 },
  cell: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: VIEW_SWITCH.iconGap, paddingHorizontal: VIEW_SWITCH.padX,
    borderRadius: t.radii.button, flexShrink: 0 },
  cellFill: { flexGrow: 1 },
  cellOn: { backgroundColor: t.color.brand },
  cellPressed: { backgroundColor: t.glass.fill },
  text: { fontSize: VIEW_SWITCH.fontSize, fontWeight: '700', color: t.color.text },
  textOn: { color: t.color.onSolid, fontWeight: '800' },
}));
const g = themedStyles(() => ({
  box: { width: VIEW_SWITCH.icon, height: VIEW_SWITCH.icon },
  ring: { position: 'absolute', left: 0, top: 0, width: 14, height: 14, borderRadius: 7, borderWidth: 1.6 },
  dot: { position: 'absolute', width: 5, height: 5, borderRadius: 2.5, borderWidth: 1.6 },
  head: { position: 'absolute', left: 8, top: 0, width: 6, height: 6, borderTopWidth: 1.6, borderRightWidth: 1.6, transform: [{ rotate: '45deg' }] },
  stall: { position: 'absolute', left: 1.5, top: 5, width: 11, height: 8.5, borderWidth: 1.6, borderTopWidth: 0, borderBottomLeftRadius: 1.5, borderBottomRightRadius: 1.5 },
}));
