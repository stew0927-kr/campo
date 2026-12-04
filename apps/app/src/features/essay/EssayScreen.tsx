import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SourceNotice, type SourceProps } from '../content/SourceNotice.tsx';
import { selectEssays } from '../content/selectors.ts';
import type { ContentData, EssaySession } from '../content/types.ts';
import { essayDestination } from '../content/destinations.ts';
import { STAR_SIZE } from '../content/DestinationActions.tsx';
import { campusScopeOf } from '../../campus/scope.ts';
import { useAppActions, useAppSelector } from '../../state/AppState.tsx';
import { useScreenBack } from '../../ui/useScreenBack.ts';
import { Badge, Body, Bullets, Button, Caption, Divider, Empty, Hero, HeroStat, HeroStats, Page, RowCard, SearchField, SectionHeader, s } from '../../ui/kit.tsx';
import { screenLayout } from '../../ui/layout.ts';
import { theme as t } from '../../ui/theme.ts';
import { shortDate } from '../festival/guide.ts';
import { EssayChecklist } from './EssayChecklist.tsx';
import { checkInSchedule } from './time.ts';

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
  // The detail's route + favourite pair sits in the thumb-zone bar under the page (see Page footer).
  const exam = selected;
  return <Page quiet resetKey={selected?.id ?? null} title="논술"
    footer={exam ? <EssayActions exam={exam} demo={demo} /> : undefined}>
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
        <Hero title={currentDate ? `${shortDate(currentDate)} 시험` : '시험'} subtitle={currentDate && currentDate < today ? '지난 시험일' : null}>
          <HeroStats>
            <HeroStat value={firstCheckIn ?? '공지 전'} label="가장 이른 입실 마감" />
            <HeroStat value={`${dayItems.length}개`} label="시험" />
          </HeroStats>
        </Hero>
      </View>}
      <SearchField label="시험·고사장 검색" placeholder="계열·건물·호실을 입력해 주세요" value={query} onChangeText={setQuery} />
      {items.length === 0 ? <View style={st.group}>
        <Empty message={!data.essays.length ? (demo ? '표시할 예시 시험이 없습니다.' : '서버에 공개된 논술 일정이 없습니다.')
          : query.trim() ? '검색어와 일치하는 시험이 없습니다.' : '선택한 날짜에 시험이 없습니다.'} />
        {query !== '' && <Button compact secondary title="검색어 초기화" onPress={() => setQuery('')} />}
      </View> : <View style={st.group}>
        <SectionHeader title="시험 목록" />
        {items.map((item) => <ExamRow key={item.id} exam={item} onOpen={() => setSelectedId(item.id)} />)}
      </View>}
    </>}
  </Page>;
}

/** One exam as a whole-card button: track, room, then the two times (deadline in red). Opens the venue detail. */
function ExamRow({ exam, onOpen }: { exam: EssaySession; onOpen: () => void }) {
  return <RowCard label="고사장 상세 보기" onPress={onOpen}>
    <Text accessibilityRole="header" style={st.rowTitle}>{exam.trackLabel}</Text>
    <Text style={st.rowPlace}>{[exam.buildingCode, exam.roomLabel].filter(Boolean).join(' · ') || '고사장 미정'}</Text>
    <View style={st.rowTimes}>
      <Text style={st.rowTime}>{exam.startsAt}–{exam.endsAt}</Text>
      <Text style={[st.rowTime, exam.checkInBy && st.redText]}>입실 {exam.checkInBy ?? '미정'}</Text>
    </View>
  </RowCard>;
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
        {past && <Badge label="지난 시험" />}
      </View>
      <Text accessibilityRole="header" style={st.venueTitle}>{[exam.buildingCode, exam.roomLabel].filter(Boolean).join(' · ') || '고사장 미정'}</Text>
      <View style={[st.venueTimes, stack && st.stacked]}>
        <View style={st.timeCell}><Text style={st.venueMeta}>입실 마감</Text><Text style={[st.venueTime, st.venueDeadline]}>{hasSchedule ? exam.checkInBy : '공지 확인'}</Text></View>
        <View style={st.timeCell}><Text style={st.venueMeta}>시험 시간</Text><Text style={st.venueTime}>{exam.startsAt}–{exam.endsAt}</Text></View>
      </View>
      <Text style={st.venueMeta}>{exam.examDate} · {exam.trackLabel}</Text>
    </View>
    <View style={st.warning}>
      <Text accessible={false} importantForAccessibility="no" style={st.redText}>!</Text>
      <Text style={[st.redText, st.warningCopy]}>{hasSchedule
        ? `${demo ? '예시 · ' : ''}${exam.checkInBy} 이후에는 입실이 제한될 수 있습니다.`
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
      before={hasSchedule ? (schedule.departure ? <Caption>{`예상 이동 약 ${Math.ceil((travel ?? 0) / 60)}분 반영`}</Caption> : null) : <Caption>{schedule}</Caption>}>
      {hasSchedule && <><Divider /><Text style={st.redText}>{schedule.deadline} · 입실 마감{demo ? ' 예시' : ''}</Text></>}
    </EssayChecklist>
  </>;
}

function EssayActions({ exam, demo }: { exam: EssaySession; demo: boolean }) {
  const { dispatch } = useAppActions();
  const destination = essayDestination(exam, demo);
  const favorite = useAppSelector((state) => state.favorites.some(({ key }) => key === destination.key));
  const [favoriteChanged, setFavoriteChanged] = useState(false);
  return <View>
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
    <View accessibilityLiveRegion="polite" style={favoriteChanged && st.feedback}>
      {favoriteChanged && <Caption>{favorite ? '내정보의 즐겨찾기에 저장했습니다.' : '즐겨찾기를 해제했습니다.'}</Caption>}
    </View>
  </View>;
}

const st = StyleSheet.create({
  group: { gap: t.space.sm },
  card: { padding: 14, gap: t.space.sm, borderRadius: t.radii.card, borderWidth: 1, borderColor: t.color.border, backgroundColor: t.color.surface },
  rowTitle: { color: t.color.text, fontSize: t.type.heading, lineHeight: 25, fontWeight: '800', letterSpacing: -0.3 },
  rowPlace: { color: t.color.text, fontSize: 15, lineHeight: 21, fontWeight: '600' },
  rowTimes: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 2, marginTop: 2 },
  rowTime: { color: t.color.muted, fontSize: 15, lineHeight: 21, fontWeight: '700' },
  feedback: { marginTop: t.space.xs },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.sm },
  back: { alignSelf: 'flex-start' },
  backButton: { minHeight: 48, justifyContent: 'center', paddingHorizontal: t.space.sm },
  venue: { backgroundColor: t.color.text, borderRadius: t.radii.hero, padding: 22, gap: 12 },
  venueTitle: { fontSize: t.type.title, fontWeight: '800', color: '#FFFFFF' },
  venueTimes: { flexDirection: 'row', gap: 20 },
  timeCell: { flexGrow: 1, flexShrink: 1, minWidth: 0, gap: 2 },
  venueMeta: { color: t.glass.onHero, fontSize: t.type.small, lineHeight: 18 },
  venueTime: { color: '#FFFFFF', fontSize: 26, lineHeight: 32, fontWeight: '800', letterSpacing: -0.6 },
  venueDeadline: { color: '#FFD0CF' },
  warning: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 14, paddingHorizontal: 16, gap: t.space.sm, borderRadius: 16, backgroundColor: t.tone.red.bg },
  warningCopy: { flex: 1, lineHeight: 20 },
  redText: { color: t.tone.red.fg, fontWeight: '800' },
  actions: { flexDirection: 'row', alignItems: 'stretch', gap: t.space.sm },
  stacked: { flexDirection: 'column' },
  routeAction: { flex: 1, minWidth: 0 },
  favorite: { width: STAR_SIZE, flexShrink: 0, paddingHorizontal: 0, paddingVertical: 4 },
  star: { fontSize: 25, color: t.color.primary },
});
