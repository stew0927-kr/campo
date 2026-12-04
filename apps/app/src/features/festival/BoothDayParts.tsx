// 부스 날짜별 정보의 공용 조각: 날짜 칩 줄 · 운영일/위치 · 본문(글·사진).
// 지도 탭 BoothSheet(아래 시트)와 축제 탭 부스 상세가 같은 조각을 써서, 같은 부스가 두 곳에서 같은 모양·문구로 보인다.
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { BoothBlock } from '../content/types.ts';
import { theme as t } from '../../ui/theme.ts';
import type { BoothDayChip } from './boothInfo.ts';

/** 1일차·2일차… 칩. 좁은 화면·큰 글자에서는 가로로 넘긴다. */
export function BoothDayChips({ chips, dayId, onPick }: { chips: readonly BoothDayChip[]; dayId: string | null; onPick: (dayId: string) => void }) {
  if (chips.length === 0) return null;
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.chips} accessibilityLabel="부스 운영 날짜">
    {chips.map((chip) => {
      const on = chip.dayId === dayId;
      return <Pressable key={chip.dayId} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${chip.label} ${chip.date}`}
        hitSlop={{ top: 6, bottom: 6 }} onPress={() => onPick(chip.dayId)} style={[s.chip, on && s.chipOn]}>
        <Text style={[s.chipText, on && s.chipTextOn]}>{chip.label}</Text>
      </Pressable>;
    })}
  </ScrollView>;
}

/** 「운영일 …」·「위치 …」 두 줄. */
export function BoothMeta({ openDays, location }: { openDays: string; location: string }) {
  return <View style={s.meta}>
    <View style={s.metaRow}><Text style={s.metaKey}>운영일</Text><Text style={s.metaLine}>{openDays}</Text></View>
    <View style={s.metaRow}><Text style={s.metaKey}>위치</Text><Text style={s.metaLine}>{location}</Text></View>
  </View>;
}

/** 상세 본문: 글 문단과 사진(비율 유지, 설명). */
export function BoothBody({ body, name }: { body: readonly BoothBlock[]; name: string }) {
  return <>
    {body.map((block, i) => block.type === 'text'
      ? <Text key={i} style={s.para}>{block.text}</Text>
      : <View key={i} style={s.figure}>
        <Image source={{ uri: block.url }} resizeMode="cover" accessibilityLabel={block.caption ?? `${name} 사진`}
          style={[s.photo, { aspectRatio: block.width && block.height ? block.width / block.height : 4 / 3 }]} />
        {block.caption ? <Text style={s.photoCaption}>{block.caption}</Text> : null}
      </View>)}
  </>;
}

const s = StyleSheet.create({
  chips: { gap: 8, paddingVertical: 2 },
  chip: { minHeight: 36, paddingHorizontal: 14, borderRadius: 18, justifyContent: 'center', backgroundColor: t.color.sunken },
  chipOn: { backgroundColor: t.color.brand },
  chipText: { fontSize: 14, fontWeight: '700', color: t.color.text },
  chipTextOn: { color: 'white' },
  // Label column + value: the label is the quieter tier (faint, 13), the value the readable one (text, 14, semibold).
  meta: { gap: t.space.xs },
  metaRow: { flexDirection: 'row', gap: t.space.smd, alignItems: 'flex-start' },
  metaLine: { flex: 1, minWidth: 0, fontSize: 14, lineHeight: 20, color: t.color.text, fontWeight: '600' },
  metaKey: { width: 48, fontSize: 13, lineHeight: 20, fontWeight: '600', color: t.color.faint },
  para: { fontSize: 15, lineHeight: 23, color: t.color.text },
  figure: { gap: 4 },
  photo: { width: '100%', borderRadius: 12, backgroundColor: t.color.sunken },
  photoCaption: { fontSize: 12, color: t.color.muted },
});
