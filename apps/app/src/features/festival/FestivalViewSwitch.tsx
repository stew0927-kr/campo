// 축제 탭 안내 전환 줄(타임테이블 / 입장·동선 / 부스 / 이용안내). 밑줄 탭: 아래 1px 선 위에 칸을 두고, 고른 칸만 진한 글자와
// 2px 밑줄로 표시한다(색을 채운 버튼은 쓰지 않는다). 날짜(DAY) 세그먼트와 모양이 달라 「무엇을 볼지」와 「어느 날인지」가 섞이지 않는다.
// 크기는 viewSwitch.ts가 정한다: 한 줄에 들어가면 칸을 고르게 늘리고, 좁은 화면·큰 글자면 제 너비로 가로 스크롤.
import { Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { screenLayout } from '../../ui/layout.ts';
import { useBand } from '../../ui/kit.tsx';
import { tr } from '../../i18n/strings.ts';
import { themedStyles } from '../../ui/themedStyles.ts';
import { VIEW_SWITCH, viewSwitchHeight, viewSwitchLayout } from './viewSwitch.ts';

export type ViewGlyph = 'clock' | 'route' | 'booth' | 'info';

export function FestivalViewSwitch<T extends string>({ label, values, value, labels, onChange }: {
  /** `glyphs` is kept for callers; the underline tabs show labels only. */
  label: string; values: readonly T[]; value: T; labels: Record<T, string>; glyphs?: Record<T, ViewGlyph>; onChange: (value: T) => void;
}) {
  const window = useWindowDimensions();
  const { padding } = screenLayout(window.width, window.height, window.fontScale);
  // 언어가 바뀌면 탭 이름도 바꾼다(폭 계산도 바뀐 이름으로).
  labels = Object.fromEntries(values.map((item) => [item, tr(labels[item])])) as Record<T, string>;
  const titles = values.map((item) => labels[item]);
  const layout = viewSwitchLayout(titles, window.width - padding * 2, window.fontScale);
  const height = viewSwitchHeight(window.fontScale);
  // 색 띠(축제 탭 위쪽) 안이면 띠 색에 맞춘 글자·밑줄 색을 쓴다.
  const band = useBand();
  return <View style={[s.track, band && { borderBottomColor: band.line }]}>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" accessibilityLabel={label}
      contentContainerStyle={[s.row, layout.fits && s.rowFill]}>
      {values.map((item, index) => {
        const on = item === value;
        return <Pressable key={item} accessibilityRole="tab" accessibilityLabel={labels[item]} accessibilityState={{ selected: on }}
          hitSlop={{ top: VIEW_SWITCH.hitSlop, bottom: VIEW_SWITCH.hitSlop }} onPress={() => onChange(item)}
          style={({ pressed }) => [s.cell, { minHeight: height, minWidth: layout.cellWidths[index] }, layout.fits && s.cellFill, on && s.cellOn,
            on && band && { borderBottomColor: band.accent }, pressed && !on && (band ? { backgroundColor: band.track } : s.cellPressed)]}>
          <Text numberOfLines={1} style={[s.text, band && { color: band.tabOff }, on && s.textOn, on && band && { color: band.accent }]}>{labels[item]}</Text>
        </Pressable>;
      })}
    </ScrollView>
  </View>;
}

const s = themedStyles((t) => ({
  track: { borderBottomWidth: 1, borderBottomColor: t.color.border },
  row: { alignItems: 'stretch' },
  rowFill: { flexGrow: 1 },
  cell: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: VIEW_SWITCH.padX, flexShrink: 0,
    borderBottomWidth: 2, borderBottomColor: 'transparent', marginBottom: -1 },
  cellFill: { flexGrow: 1 },
  cellOn: { borderBottomColor: t.color.text },
  cellPressed: { backgroundColor: t.color.sunken },
  text: { fontSize: 14, fontWeight: '500', color: t.color.muted },
  textOn: { color: t.color.text, fontWeight: '700' },
}));
