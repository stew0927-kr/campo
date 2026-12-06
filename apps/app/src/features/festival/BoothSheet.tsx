// 메인 지도에서 축제 부스 블록을 누르면 뜨는 아래 시트.
// 날짜 칩(1일차·2일차·3일차, 처음은 오늘 또는 1일차) → 제목·운영일·위치. 상세(글·사진)가 있을 때만 ▾가 보이고,
// 누르면 시트가 커지며 블로그처럼 글과 사진을 스크롤해 읽는다. 고르는 규칙은 boothInfo.ts(Node 테스트).
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import type { ContentData } from '../content/types.ts';
import { theme as t } from '../../ui/theme.ts';
import { themedStyles } from '../../ui/themedStyles.ts';
import { boothInfoForDay, boothSheetModel, boothSheetTitles, localDateKey } from './boothInfo.ts';
import { BoothBody, BoothDayChips, BoothMeta } from './BoothDayParts.tsx';

export interface BoothSheetProps {
  boothId: string;
  name: string;
  location: string;
  color?: string | null;
  content: Pick<ContentData, 'festivals' | 'days' | 'boothEntries'> | null;
  maxWidth: number;
  /** 펼쳤을 때 시트 높이의 상한(px). */
  maxHeight: number;
  onClose: () => void;
}

export function BoothSheet({ boothId, name, location, color, content, maxWidth, maxHeight, onClose }: BoothSheetProps) {
  const today = localDateKey();
  const model = useMemo(() => boothSheetModel(content, boothId, today), [content, boothId, today]);
  const [dayId, setDayId] = useState<string | null>(model.defaultDayId);
  const [open, setOpen] = useState(false);
  // 다른 부스를 누르면 날짜·펼침을 처음으로 돌린다.
  useEffect(() => { setDayId(model.defaultDayId); setOpen(false); }, [boothId, model.defaultDayId]);
  const info = model.festival && dayId ? boothInfoForDay(content?.boothEntries ?? [], model.festival.id, boothId, dayId, model.chips) : null;
  const expanded = open && info?.hasDetail === true;
  const { title, sub } = boothSheetTitles(info, name);

  return <View style={[s.card, { maxWidth }, expanded && { maxHeight }]} accessibilityLabel="축제 부스">
    <View style={s.header}>
      <View style={[s.bar, { backgroundColor: color ?? t.color.sage }]} />
      <View style={s.text} accessibilityLiveRegion="polite">
        <Text accessibilityRole="header" numberOfLines={2} style={s.title}>{title}</Text>
        {/* 날짜 제목이 부스 이름과 다를 때(또는 쉬는 날)만 부스 이름을 아래에 한 번 더 적는다. 「번호. 」는 떼고 보인다. */}
        {sub && <Text numberOfLines={2} style={s.sub}>{sub}</Text>}
      </View>
      {info?.hasDetail && <Pressable accessibilityRole="button" accessibilityLabel={expanded ? '상세 접기' : '상세 펼치기'} accessibilityState={{ expanded }} hitSlop={8} onPress={() => setOpen((v) => !v)} style={({ pressed }) => [s.arrow, pressed && { opacity: 0.6 }]}>
        <Text style={s.arrowText}>{expanded ? '▴' : '▾'}</Text>
      </Pressable>}
      <Pressable accessibilityRole="button" accessibilityLabel="닫기" hitSlop={8} onPress={onClose} style={({ pressed }) => [s.close, pressed && { opacity: 0.6 }]}>
        <Text style={s.closeText}>닫기</Text>
      </Pressable>
    </View>
    <BoothDayChips chips={model.chips} dayId={dayId} onPick={setDayId} />
    <BoothMeta openDays={info ? info.openDaysText : model.chips.length > 0 ? '등록된 운영 정보가 없습니다' : '축제 일정이 아직 없습니다'} location={location} />
    {expanded && info && <ScrollView style={s.detail} contentContainerStyle={s.detailInner}>
      <BoothBody body={info.body} name={name} />
    </ScrollView>}
  </View>;
}

const s = themedStyles((t) => ({
  card: { width: '100%', alignSelf: 'center', gap: t.space.sm },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: t.space.sm },
  bar: { width: 6, alignSelf: 'stretch', minHeight: 36, borderRadius: 3 },
  text: { flex: 1, gap: 2 },
  title: { fontSize: 19, lineHeight: 25, fontWeight: '800', color: t.color.text, letterSpacing: -0.3 },
  sub: { fontSize: 13, color: t.color.muted },
  arrow: { minWidth: 40, minHeight: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: t.color.sunken },
  arrowText: { fontSize: 18, fontWeight: '900', color: t.color.text },
  close: { minHeight: 40, paddingHorizontal: 8, justifyContent: 'center' },
  closeText: { fontSize: 15, fontWeight: '700', color: t.color.primary },
  detail: { flexGrow: 0 },
  detailInner: { gap: t.space.md, paddingBottom: t.space.md },
}));
