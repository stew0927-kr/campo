import { useCallback, useEffect, useState } from 'react';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import { SourceNotice, type SourceProps } from '../content/SourceNotice.tsx';
import { selectEssays } from '../content/selectors.ts';
import type { ContentData, EssaySession } from '../content/types.ts';
import { essayDestination } from '../content/destinations.ts';
import { STAR_SIZE } from '../content/DestinationActions.tsx';
import { campusScopeOf } from '../../campus/scope.ts';
import { useAppActions, useAppSelector } from '../../state/AppState.tsx';
import { useScreenBack } from '../../ui/useScreenBack.ts';
import { Badge, Body, Bullets, Button, Caption, Divider, Empty, Glass, Hero, HeroStat, HeroStats, Page, SearchField, SectionHeader, s } from '../../ui/kit.tsx';
import { screenLayout } from '../../ui/layout.ts';
import { theme as t } from '../../ui/theme.ts';
import { themedStyles } from '../../ui/themedStyles.ts';
import { shortDate } from '../festival/guide.ts';
import { EssayChecklist } from './EssayChecklist.tsx';
import { checkInSchedule, essayClock } from './time.ts';

const EMPTY_CHECKS: readonly string[] = [];

export function EssayScreen({ data, active = true, sourceMode = 'demo', sourceNotice = null, onReload, reloading = false }: {
  data: ContentData; active?: boolean;
} & SourceProps) {
  const lastEstimate = useAppSelector((s) => s.lastEstimate);
  const [date, setDate] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [checks, setChecks] = useState<Record<string, readonly string[]>>({});
  const dates = [...new Set(data.essays.map((row) => row.examDate))].sort();
  const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
  const currentDate = date && dates.includes(date) ? date : dates.find((value) => value >= today) ?? dates[0];
  const dayItems = currentDate ? selectEssays(data, currentDate, '') : [];
  const items = currentDate ? selectEssays(data, currentDate, query) : [];
  const firstCheckIn = dayItems.flatMap((row) => row.checkInBy ? [row.checkInBy] : []).sort()[0];
  const selected = data.essays.find((row) => row.id === selectedId);
  const demo = sourceMode === 'demo';
  const back = useCallback(() => setSelectedId(null), []);
  useScreenBack(active && !!selected, back);
  useEffect(() => {
    if (selectedId !== null && !selected) back();
  }, [selectedId, selected, back]);
  const destination = selected ? essayDestination(selected, demo) : null;
  const travel = destination?.nodeId && lastEstimate?.nodeId === destination.nodeId && lastEstimate.campus === campusScopeOf(destination)
    ? lastEstimate.timeSec : null;
  // Scope checks to the source, exam, date and room so data refreshes cannot transfer checks to a different session.
  const scope = selected ? JSON.stringify([sourceMode, selected.id, selected.examDate, selected.startsAt, selected.buildingCode, selected.roomLabel, selected.destinationNodeId]) : '';
  function toggle(id: string) {
    setChecks((old) => {
      const current = old[scope] ?? EMPTY_CHECKS;
      return { ...old, [scope]: current.includes(id) ? current.filter((value) => value !== id) : [...current, id] };
    });
  }
  return <Page quiet resetKey={selected?.id ?? null} eyebrow={selected?.seasonLabel ?? dayItems[0]?.seasonLabel ?? ''} title="논술 안내"
    subtitle={selected ? '' : '시험 시간·입실 마감·고사장 길찾기'}>
    {selected && <View style={st.back}><Pressable accessibilityRole="button" accessibilityLabel="시험 목록으로" onPress={back} style={st.backButton}>
      <Text style={s.link}>←  시험 목록으로</Text>
    </Pressable></View>}
    <SourceNotice sourceMode={sourceMode} sourceNotice={sourceNotice} onReload={onReload} reloading={reloading}
      demoText={`${sourceNotice ?? '예시 정보를 표시합니다.'} 실제 시험 일정·고사장·준비물은 학교 공식 공지를 확인해 주세요.`} />
    {selected ? <EssayDetail key={scope} exam={selected} demo={demo} past={selected.examDate < today} travel={travel}
      checked={checks[scope] ?? EMPTY_CHECKS} onToggle={toggle} /> : <>
      {dates.length > 0 && <View style={st.group}>
        <SectionHeader title="시험 날짜" />
        <View style={st.wrap}>{dates.map((value) => {
          const on = value === currentDate;
          return <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setDate(value)}
            style={[s.chip, on && s.selected]}>
            <Text style={[s.chipText, on && s.chipTextSelected]}>{shortDate(value)}</Text>
          </Pressable>;
        })}</View>
        <Caption>{currentDate}{currentDate && currentDate < today ? ' · 지난 시험일' : ''}</Caption>
        <Hero eyebrow={currentDate ? `${shortDate(currentDate)} 시험` : null} title={`${dayItems.length}개 시험이 있습니다`}>
          <HeroStats>
            <HeroStat value={firstCheckIn ? essayClock(firstCheckIn) : '공지 전'} label="가장 이른 입실 마감" />
            <HeroStat value={`${dayItems.length}개`} label="이날 시험" />
          </HeroStats>
        </Hero>
      </View>}
      <SearchField label="시험·고사장 검색" placeholder="계열·건물·호실을 입력해 주세요" value={query} onChangeText={setQuery} />
      {items.length === 0 ? <View style={st.group}>
        <Empty message={!data.essays.length ? (demo ? '표시할 예시 시험이 없습니다.' : '서버에 공개된 논술 일정이 없습니다.')
          : query.trim() ? '검색어와 일치하는 시험이 없습니다.' : '선택한 날짜에 시험이 없습니다.'} />
        {query !== '' && <Button compact secondary title="검색어 초기화" onPress={() => setQuery('')} />}
      </View> : <View style={st.group}>
        <SectionHeader title="시험 목록" trailing={<Badge label={`${items.length}개`} />} />
        <View style={st.list}>{items.map((item, index) => <ExamRow key={item.id} exam={item} first={index === 0} onOpen={() => setSelectedId(item.id)} />)}</View>
      </View>}
    </>}
  </Page>;
}

/** 시험 한 줄(목록 카드 안). 줄 전체가 상세를 여는 버튼이다(별도 버튼을 찾지 않아도 된다). */
function ExamRow({ exam, first, onOpen }: { exam: EssaySession; first: boolean; onOpen: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel="고사장 상세 보기" accessibilityHint={`${exam.trackLabel} 상세`}
    onPress={onOpen} style={({ pressed }) => [st.row, !first && st.rowDivider, pressed && st.pressedCard]}>
    <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
      <View style={st.rowHead}>
        <Text accessibilityRole="header" style={st.rowTitle}>{exam.trackLabel}</Text>
        <Text style={[st.deadline, exam.checkInBy ? st.deadlineOn : null]}>입실 마감 {exam.checkInBy ? essayClock(exam.checkInBy) : '미정'}</Text>
      </View>
      <Text style={st.rowMeta}>{[exam.buildingCode, exam.roomLabel].filter(Boolean).join(' · ') || '고사장 미정'} · {essayClock(exam.startsAt)}–{essayClock(exam.endsAt)}</Text>
      {exam.items.length > 0 && <Caption>준비물 {exam.items.slice(0, 2).join(' · ')}{exam.items.length > 2 ? ` 외 ${exam.items.length - 2}개` : ''}</Caption>}
    </View>
    <Text style={st.rowMore}>›</Text>
  </Pressable>;
}

function EssayDetail({ exam, demo, past, travel, checked, onToggle }: {
  exam: EssaySession; demo: boolean; past: boolean; travel: number | null;
  checked: readonly string[]; onToggle: (id: string) => void;
}) {
  const window = useWindowDimensions();
  const stack = screenLayout(window.width, window.height, window.fontScale).stackActions;
  const schedule = checkInSchedule(exam.examDate, exam.checkInBy, travel);
  const hasSchedule = typeof schedule !== 'string';
  const entries = hasSchedule ? [
    ...(schedule.departure ? [{ id: `depart:${schedule.departure}`, time: schedule.departure, label: '출발하기 (권장 시각)' }] : []),
    { id: `arrival:${schedule.arrival}`, time: schedule.arrival, label: '고사장 건물 도착 (마감 30분 전)' },
    { id: `room:${schedule.room}`, time: schedule.room, label: '고사실·준비물 확인 (마감 10분 전)' },
  ] : [];
  return <>
    <View style={st.venue}>
      <View style={st.wrap}>
        {demo && <Badge label="예시" tone="amber" />}
        {past && <Badge label="지난 시험" />}
      </View>
      <Text accessibilityRole="header" style={st.venueTitle}>{[exam.buildingCode, exam.roomLabel].filter(Boolean).join(' · ') || '고사장 미정'}</Text>
      <View style={[st.venueTimes, stack && st.stacked]}>
        <View style={st.timeCell}><Text style={st.venueMeta}>입실 마감</Text><Text style={[st.venueTime, st.venueDeadline]}>{hasSchedule && exam.checkInBy ? essayClock(exam.checkInBy) : '공지 확인'}</Text></View>
        <View style={st.timeCell}><Text style={st.venueMeta}>시험 시간</Text><Text style={st.venueTime}>{essayClock(exam.startsAt)}–{essayClock(exam.endsAt)}</Text></View>
      </View>
      <Text style={st.venueMeta}>{exam.examDate} · {exam.trackLabel}</Text>
    </View>
    <View style={st.warning}>
      <Text accessible={false} importantForAccessibility="no" style={st.redText}>!</Text>
      <Text style={[st.redText, st.warningCopy]}>{hasSchedule
        ? `${demo ? '예시 · ' : ''}${essayClock(exam.checkInBy ?? '')} 이후에는 입실이 제한될 수 있습니다.`
        : '입실 마감 시각은 공식 공지를 확인해 주세요.'}</Text>
    </View>
    <EssayActions exam={exam} demo={demo} />
    <EssayChecklist title="준비물·유의사항" entries={exam.items.map((label, index) => ({ id: `item:${index}:${label}`, label }))}
      checked={checked} onToggle={onToggle} completion="준비물을 모두 확인하셨습니다."
      before={!exam.items.length && <Body>준비물 안내가 아직 없습니다.</Body>}>
      {exam.notices.length > 0 && <><Divider /><Bullets items={exam.notices} /></>}
    </EssayChecklist>
    <EssayChecklist title="입실 동선 체크리스트" entries={entries} checked={checked} onToggle={onToggle}
      completion="입실 동선을 모두 확인하셨습니다."
      before={<Caption>{hasSchedule ? (schedule.departure
        ? `예상 이동 시간 약 ${Math.ceil((travel ?? 0) / 60)}분을 반영했습니다. 여유를 두고 출발해 주세요.`
        : '출발지를 선택하고 길찾기를 완료하면 권장 출발 시각을 확인할 수 있습니다.') : schedule}</Caption>}>
      {hasSchedule && <><Divider /><Text style={st.redText}>{schedule.deadline} · 입실 마감{demo ? ' 예시' : ''}</Text></>}
    </EssayChecklist>
  </>;
}

function EssayActions({ exam, demo }: { exam: EssaySession; demo: boolean }) {
  const { dispatch } = useAppActions();
  const destination = essayDestination(exam, demo);
  const favorite = useAppSelector((state) => state.favorites.some(({ key }) => key === destination.key));
  const [favoriteChanged, setFavoriteChanged] = useState(false);
  return <Glass raised={false} strength="strong" radius={t.radii.card} style={st.card}>
    {/* One row on every width: the route button takes the rest, the star keeps a fixed square (same as DestinationActions). */}
    <View style={st.actions}>
      <View style={st.routeAction}>
        <Button title="고사장 길찾기" onPress={() => dispatch({ type: 'navigate', destination })} />
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={favorite ? '즐겨찾기 해제' : '즐겨찾기 추가'}
        accessibilityState={{ selected: favorite }} style={[s.button, s.secondary, st.favorite]} onPress={() => {
          dispatch({ type: 'favorite', destination });
          setFavoriteChanged(true);
        }}>
        <Text style={st.star}>{favorite ? '★' : '☆'}</Text>
      </Pressable>
    </View>
    <Caption>{exam.destinationNodeId ? '지도에서 고사장 문 앞까지 안내합니다.' : '지도에서 고사장 이름으로 목적지를 검색합니다.'}</Caption>
    <View accessibilityLiveRegion="polite">
      {favoriteChanged && <Caption>{favorite ? '내정보의 즐겨찾기에 저장했습니다.' : '즐겨찾기를 해제했습니다.'}</Caption>}
    </View>
  </Glass>;
}

const st = themedStyles((t) => ({
  group: { gap: t.space.sm },
  card: { padding: 14, gap: t.space.sm, borderRadius: t.radii.card, backgroundColor: t.color.surface },
  list: { borderRadius: t.radii.card, backgroundColor: t.color.surface, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 14 },
  rowDivider: { borderTopWidth: 1, borderTopColor: t.color.divider },
  rowHead: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 2 },
  rowMeta: { fontSize: t.type.small, lineHeight: 19, color: t.color.muted },
  deadline: { fontSize: 12, lineHeight: 16, fontWeight: '600', color: t.color.muted, backgroundColor: t.color.sunken, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 1, overflow: 'hidden' },
  deadlineOn: { color: t.tone.red.fg, backgroundColor: t.tone.red.bg },
  pressedCard: { backgroundColor: t.color.sunken },
  rowMore: { fontSize: 20, color: t.color.faint },
  rowTitle: { color: t.color.text, fontSize: t.type.body, fontWeight: '700' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm },
  back: { alignSelf: 'flex-start' },
  backButton: { minHeight: 48, justifyContent: 'center', paddingHorizontal: t.space.sm },
  venue: { backgroundColor: t.color.surface, borderRadius: t.radii.hero, padding: t.space.md, gap: t.space.sm },
  venueTitle: { fontSize: 20, lineHeight: 27, fontWeight: '700', color: t.color.text },
  venueTimes: { flexDirection: 'row', gap: t.space.sm },
  timeCell: { flexGrow: 1, flexShrink: 1, minWidth: 0, backgroundColor: t.color.sunken, borderRadius: t.radii.field, padding: t.space.sm, gap: 2 },
  venueMeta: { color: t.color.muted, fontSize: t.type.small },
  venueTime: { color: t.color.text, fontSize: t.type.heading, fontWeight: '700' },
  venueDeadline: { color: t.tone.red.fg },
  warning: { flexDirection: 'row', alignItems: 'flex-start', padding: 12, gap: t.space.sm, borderRadius: t.radii.field, backgroundColor: t.tone.red.bg },
  warningCopy: { flex: 1, lineHeight: 20 },
  redText: { color: t.tone.red.fg, fontWeight: '700' },
  actions: { flexDirection: 'row', alignItems: 'stretch', gap: t.space.sm },
  stacked: { flexDirection: 'column' },
  routeAction: { flex: 1, minWidth: 0 },
  favorite: { width: STAR_SIZE, flexShrink: 0, paddingHorizontal: 0, paddingVertical: 4 },
  star: { fontSize: 25, color: t.color.primary },
}));
