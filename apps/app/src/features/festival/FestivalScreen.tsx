import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SourceNotice, type SourceProps } from '../content/SourceNotice.tsx';
import type { ContentData, FestivalFlowGuide, FestivalPerformance, FestivalStall } from '../content/types.ts';
import { CONTENT_NOTICE } from '../content/mock.ts';
import { stageDestination, stallDestination } from '../content/destinations.ts';
import { DestinationActions } from '../content/DestinationActions.tsx';
import { useAppActions } from '../../state/AppState.tsx';
import { useScreenBack } from '../../ui/useScreenBack.ts';
import {
  Badge, Banner, Body, Bullets, Button, Caption, Card, Disclosure, Empty, Hero, HeroStat, HeroStats, IconBubble, Meta, Page,
  SearchField, SectionHeader, TimelineSlot,
} from '../../ui/kit.tsx';
import { theme as t, type Tone } from '../../ui/theme.ts';
import { themedStyles } from '../../ui/themedStyles.ts';
import { useFestivalCampus } from '../../hooks/useFestivalCampus.ts';
import { useFestivalOverlay } from '../../hooks/useFestivalOverlay.ts';
import { BoothMap } from './BoothMap.tsx';
import { BoothBody, BoothDayChips } from './BoothDayParts.tsx';
import { FestivalViewSwitch, type ViewGlyph } from './FestivalViewSwitch.tsx';
import { drawnOverlay } from './overlay.ts';
import {
  BOOTH_CATEGORIES, boothCategoryChips, boothCategoryLabel, boothDestination, boothDetailModel, boothNodeId, boothRowsForDay, boothZoneLabel, boothZones,
  categoryChipLabel, filterBoothRows, isFiltered, openRows, zoneChipLabel,
  type BoothRow, type BoothRowsInput,
} from './boothRows.ts';
import { flowDestination, gateDestination, guideFlowDestination, type StallFlow } from './flow.ts';
import {
  dayLabel, festivalClock, festivalGuide, festivalHours, flowKindLabel, groupRows, noticesForDay, shortDate,
  stallHasPosition, stallNumber, stallPerks, timetableSlots, won, zonesForDay, type NormalizedGuide,
} from './guide.ts';
import { boothDisplayName } from './boothName.ts';
import { FLOW_SWATCH } from './flowSwatch.ts';

const FLOW_LABEL: Record<StallFlow, string> = { enter: '입장 동선', queue: '대기 동선', exit: '퇴장 동선' };
const VIEWS = ['타임테이블', '입장·동선', '부스 찾기', '이용 안내'] as const;
const VIEW_LABELS: Record<(typeof VIEWS)[number], string> = { 타임테이블: '타임테이블', '입장·동선': '입장·동선', '부스 찾기': '부스', '이용 안내': '이용안내' };
const VIEW_GLYPHS: Record<(typeof VIEWS)[number], ViewGlyph> = { 타임테이블: 'clock', '입장·동선': 'route', '부스 찾기': 'booth', '이용 안내': 'info' };
const NOTICE_TONE: Record<string, { tone: Tone; icon: string }> = { traffic: { tone: 'amber', icon: '🚌' }, alert: { tone: 'red', icon: '⚠️' }, info: { tone: 'blue', icon: 'ℹ️' } };
/*
 * N2: 메뉴·분류(공연 그룹, 부스 종류, 동선 종류)마다 색을 나누지 않는다. 모두 한 계열(ink/navy)로 쓰고,
 * 구분은 글자(라벨)와 위계(solid·굵기)로 한다. 색이 남는 것은 상태뿐이다: 대기 동선 = 경고(amber), 비상 대피 = 위험(red).
 */
/** 타임테이블 그룹 배지. 아티스트만 solid로 한 단계 강조한다. */
const LINEUP_TONE: Tone = 'navy';
/** 부스 카드의 번호 타일과 분류 배지(주점·부스·공연·편의 모두 같다). 휴무만 neutral. */
const BOOTH_TONE: Tone = 'navy';
/** 동선 배지·색 막대의 상태색: 대기(경고)·대피(위험)만 색을 갖고, 입장·퇴장은 같은 ink. */
function flowStatusTone(kind: FestivalFlowGuide['kind']): Tone {
  return kind === 'evacuation' ? 'red' : kind === 'queue' ? 'amber' : 'navy';
}
const ITEM_GLYPH: Record<string, string> = { 카메라: '📷', 유리병: '🍾', 셀카봉: '🤳', '밀폐되지 않은 음료': '🥤', 우산: '☂️', '날카로운 물품': '🔪', '가연성·폭발성 물질': '💥', 주류: '🍶' };

export type FestivalView = (typeof VIEWS)[number];
/** `initialView`/`initialDayId` open a given section (deep links, tests); the user can switch freely afterwards. */
export function FestivalScreen({ data, active = true, sourceMode = 'demo', sourceNotice = null, onReload, reloading = false, initialView = '타임테이블', initialDayId }: { data: ContentData; active?: boolean; initialView?: FestivalView; initialDayId?: string } & SourceProps) {
  const { dispatch } = useAppActions();
  const demo = sourceMode === 'demo';
  const campus = useFestivalCampus();
  const festival = data.festivals[0];
  const guide = useMemo(() => festivalGuide(festival), [festival]);
  const days = data.days.filter((d) => d.festivalId === festival?.id).sort((a, b) => a.dayDate.localeCompare(b.dayDate) || a.sortOrder - b.sortOrder);
  const [dayId, setDayId] = useState(initialDayId ?? days[0]?.id ?? '');
  const [view, setView] = useState<FestivalView>(initialView);
  const [category, setCategory] = useState<(typeof BOOTH_CATEGORIES)[number]>('전체');
  const [area, setArea] = useState('전체');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  /** 고른 부스 블록(오버레이 booth id). 부스 목록·미니 지도에서 연다. */
  const [boothKey, setBoothKey] = useState<string | null>(null);
  const currentDay = days.find((d) => d.id === dayId) ?? days[0];
  const nodes = campus.graph?.nodes ?? null;
  // 이용 안내의 팔찌·굿즈 부스(서버 줄)는 지도 지점이 있을 때만 위치를 보인다.
  const hasPosition = useCallback((stall: FestivalStall) => stallHasPosition(stall, nodes), [nodes]);
  // 부스 목록·곳 수·구역 칩·미니 지도는 지도 탭과 같은 축제 오버레이 블록 + 날짜별 정보(festival_booth_entries)에서 만든다.
  const overlay = drawnOverlay(useFestivalOverlay());
  const boothInput: Omit<BoothRowsInput, 'dayId' | 'nodes'> = useMemo(() => ({ overlay, festival, days: data.days, entries: data.boothEntries }),
    [overlay, festival, data.days, data.boothEntries]);
  const dayRows = useMemo(() => boothRowsForDay({ ...boothInput, dayId: currentDay?.id, nodes }), [boothInput, currentDay?.id, nodes]);
  const dayOpen = openRows(dayRows);
  const zones = boothZones(dayRows);
  const currentZone = zones.includes(area) ? area : '전체';
  // 분류 칩은 그날 1곳 이상인 분류만 그린다. 고른 분류의 칩이 사라지면 구역과 같게 '전체'로 본다(목록이 비지 않게).
  const categories = boothCategoryChips(dayRows);
  const currentCategory = categories.includes(category) ? category : '전체';
  const filter = { category: currentCategory, zone: currentZone, query };
  const rows = filterBoothRows(dayRows, filter);
  const shownOpen = openRows(rows);
  const filtered = isFiltered(filter);
  const dayStalls = data.stalls.filter((row) => row.dayId === currentDay?.id);
  const performances = data.performances.filter((row) => row.dayId === currentDay?.id);
  const selected = dayStalls.find((row) => row.id === selectedId);
  const selectedBooth = boothKey !== null && overlay?.booths.some((booth) => booth.id === boothKey) ? boothKey : null;
  const closeDetail = useCallback(() => { setSelectedId(null); setBoothKey(null); }, []);
  useScreenBack(active && (!!selected || selectedBooth !== null), closeDetail);
  useEffect(() => {
    if ((selectedId !== null && !selected) || (boothKey !== null && selectedBooth === null)) closeDetail();
  }, [selectedId, selected, boothKey, selectedBooth, closeDetail]);
  const dayNotices = noticesForDay(guide, currentDay?.id);
  const firstShow = timetableSlots(performances)[0]?.startsAt;
  const dayHours = festivalHours(currentDay?.opensAt, currentDay?.closesAt);
  const hours = dayHours ?? guide.wristband?.hours ?? null;
  const pickDay = (id: string) => {
    setDayId(id);
    closeDetail();
    const nextRows = boothRowsForDay({ ...boothInput, dayId: id });
    if (!boothZones(nextRows).includes(area)) setArea('전체');
    if (!boothCategoryChips(nextRows).includes(category)) setCategory('전체');
  };
  const clearFilters = () => { setCategory('전체'); setArea('전체'); setQuery(''); };
  // 분류 칩에 그날 곳 수를 보인다(규칙은 boothRows.ts의 categoryChipLabel).
  const categoryLabels = useMemo(() => Object.fromEntries(BOOTH_CATEGORIES.map((item) => [item, categoryChipLabel(dayRows, item)])) as Record<(typeof BOOTH_CATEGORIES)[number], string>,
    [dayRows]);

  const notice = <SourceNotice sourceMode={sourceMode} sourceNotice={sourceNotice} onReload={onReload}
    reloading={reloading} demoText={CONTENT_NOTICE} />;

  return <Page quiet resetKey={selected?.id ?? selectedBooth} title="축제" subtitle={festival ? `${shortDate(festival.startsOn)} – ${shortDate(festival.endsOn)} · 한양대학교 서울캠퍼스` : ''}>
    {!festival ? <Empty message="공개된 축제 정보가 없습니다." /> : selectedBooth !== null ?
      <BoothDetail key={selectedBooth} input={boothInput} boothKey={selectedBooth} initialDayId={currentDay?.id ?? null} nodes={nodes} demo={demo}
        notice={notice} onBack={closeDetail} /> : selected ?
      <StallDetail stall={selected} demo={demo} hasPosition={hasPosition(selected)} fromServices={view === '이용 안내'}
        notice={notice} onBack={closeDetail} onFlow={(flow) => dispatch({ type: 'navigate', destination: flowDestination(selected, flow, demo) })} /> : <>
      <Hero eyebrow={currentDay ? dayLabel(currentDay, days.indexOf(currentDay)) : null} title={festival.name}>
        <View style={st.wrap}>
          {demo && <Badge label="예시 일정" />}
          {festival.endsOn && festival.endsOn < new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10) && <Badge label="종료된 일정" />}
        </View>
        <HeroStats>
          <HeroStat wrap value={firstShow ? festivalClock(firstShow) : '공지 전'} label="메인 무대 시작" />
          <HeroStat wrap value={`${dayOpen.length}곳`} label="부스·주점·편의" />
          <HeroStat wrap value={hours ?? '공지 전'} label={dayHours ? '운영 시간' : guide.wristband?.hours ? '팔찌 수령 운영 시간' : '운영 시간'} />
        </HeroStats>
      </Hero>
      {/* 긴급(alert) 공지는 놓치면 안 되므로 Hero 바로 아래에 펼친 채로 둔다. */}
      {dayNotices.filter((dayNotice) => dayNotice.tone === 'alert').map((dayNotice) =>
        <Banner key={dayNotice.id} tone={NOTICE_TONE.alert!.tone} icon={NOTICE_TONE.alert!.icon} title={dayNotice.title} body={dayNotice.body ?? null} />)}
      {notice}
      {days.length > 1 && <FestivalChoices label="축제 일차" values={days.map((d) => d.id)} value={currentDay?.id ?? ''} onChange={pickDay}
        labels={Object.fromEntries(days.map((d, i) => [d.id, dayLabel(d, i)]))} stretch />}
      <FestivalViewSwitch label="축제 안내 보기" values={VIEWS} value={view} onChange={setView} labels={VIEW_LABELS} glyphs={VIEW_GLYPHS} />
      {view === '타임테이블' && <Timetable performances={performances} guide={guide} demo={demo} />}
      {view === '입장·동선' && <EntryAndFlows guide={guide} dayId={currentDay?.id} demo={demo} onNavigate={(destination) => dispatch({ type: 'navigate', destination })} />}
      {view === '부스 찾기' && <>
        <FestivalChoices label="부스 분류" values={categories} value={currentCategory} onChange={setCategory} labels={categoryLabels} />
        {zones.length > 0 && <FestivalChoices label="부스 구역" values={['전체', ...zones]} value={currentZone} onChange={setArea}
          labels={Object.fromEntries(['전체', ...zones].map((item) => [item, zoneChipLabel(dayRows, item)]))} />}
        <SearchField label="축제 부스 검색" placeholder="부스·주점 이름, 구역 검색" value={query} onChangeText={setQuery} />
        {query.length > 0 && <Button compact tone="ghost" title="검색어 지우기" onPress={() => setQuery('')} />}
        <SectionHeader title={currentZone === '전체' ? '배치도와 목록' : `${boothZoneLabel(currentZone)} 배치`}
          caption={filtered ? '고른 부스만 지도에 진하게 표시합니다.' : '블록을 누르면 부스 상세를 엽니다.'} trailing={<Badge label={`${shownOpen.length}곳`} tone="navy" />} />
        {overlay && <BoothMap blocks focusBoothIds={filtered ? shownOpen.map((row) => row.boothKey) : null} onBooth={setBoothKey} />}
        {rows.length === 0 && <>
          <Empty message={dayRows.length === 0 ? '이 날짜에 지도에 표시된 부스가 아직 없습니다.' : '조건에 맞는 부스가 없습니다. 날짜·분류·구역·검색어를 바꿔 주세요.'} />
          {filtered && <Button secondary title="검색 및 필터 초기화" onPress={clearFilters} />}
        </>}
        {rows.map((row) => <BoothRowCard key={row.id} row={row} onOpen={() => setBoothKey(row.boothKey)} />)}
        {(currentCategory === '전체' || currentCategory === '부스') && guide.sponsors.length > 0 && <>
          <SectionHeader title="스폰서·샘플링" caption="참여 조건을 확인해 주세요." />
          {guide.sponsors.map((sponsor) => <Card raised={false} key={sponsor.id}>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}><Badge label="스폰서" tone="blue" solid /><Badge label={sponsor.locationLabel ?? '위치 공지 전'} tone="neutral" /></View>
            <Text style={st.cardTitle}>{sponsor.name} · {sponsor.title}</Text>
            {sponsor.condition && <Banner tone="green" icon="🎁" title="참여 조건" body={sponsor.condition} />}
            {sponsor.items?.map((item, index) => <View key={item.name} style={st.perk}><IconBubble glyph={String(index + 1)} tone="blue" size={30} /><View style={{ flex: 1 }}><Body strong>{item.name}</Body>{item.description && <Caption>{item.description}</Caption>}</View></View>)}
          </Card>)}
        </>}
        {currentCategory === '전체' && guide.unplacedBooths.length > 0 && <>
          <SectionHeader title="배치 위치 공지 전 부스" caption="운영일·위치가 공지되면 지도에 표시됩니다." />
          {guide.unplacedBooths.map((booth) => <Card raised={false} key={booth.name}><Text style={st.cardTitle}>{booth.name}</Text>{booth.description && <Body>{booth.description}</Body>}</Card>)}
        </>}
      </>}
      {view === '이용 안내' && <Services guide={guide} stalls={dayStalls} hasPosition={hasPosition} onOpen={(row) => setSelectedId(row.id)} />}
      {/* 교통·일반 공지와 축제 소개는 목적지(타임테이블·부스) 뒤로 내린다 — 첫 화면에 들어오는 경로를 줄이기 위해서다. 긴급(alert)은 위에 남는다. */}
      {dayNotices.filter((dayNotice) => dayNotice.tone !== 'alert').map((dayNotice) => {
        const { tone, icon } = NOTICE_TONE[dayNotice.tone ?? 'info'] ?? NOTICE_TONE.info!;
        return !dayNotice.body
          ? <Banner key={dayNotice.id} tone={tone} icon={icon} title={dayNotice.title} body={null} />
          : <Disclosure key={dayNotice.id} tone={tone} glyph={icon} title={dayNotice.title} caption={dayNotice.tone === 'traffic' ? '교통 안내' : null}><Body>{dayNotice.body}</Body></Disclosure>;
      })}
      {festival.summary && <Disclosure title="축제 소개" tone="navy"><Body>{festival.summary}</Body></Disclosure>}
    </>}
    {!festival && notice}
  </Page>;
}

function FestivalChoices<T extends string>({ label, values, value, labels, onChange, stretch = false }: {
  label: string; values: readonly T[]; value: T; labels?: Partial<Record<T, string>>; onChange: (value: T) => void; stretch?: boolean;
}) {
  const { width, fontScale } = useWindowDimensions();
  const minimum = values.length > 2 && (width <= 360 || fontScale > 1.3) ? '45%' : undefined;
  return <View accessibilityLabel={label} style={st.wrap}>
    {values.map((item) => {
      const selected = value === item;
      const title = labels?.[item] ?? item;
      return <Pressable key={item} accessibilityRole="button" accessibilityLabel={title} accessibilityState={{ selected }}
        onPress={() => onChange(item)} style={[st.choice, stretch && { flexGrow: 1, minWidth: minimum }, selected && st.choiceSelected]}>
        <Text style={[st.choiceText, selected && st.choiceTextSelected]}>{title}</Text>
      </Pressable>;
    })}
  </View>;
}

function Timetable({ performances, guide, demo }: { performances: FestivalPerformance[]; guide: NormalizedGuide; demo: boolean }) {
  const slots = timetableSlots(performances);
  const stage = performances.find((row) => row.stageLabel)?.stageLabel ?? null;
  return <>
    <SectionHeader title="메인 무대 타임테이블" caption={stage} trailing={slots.length > 0 ? <Badge label={`${performances.length}팀`} tone="blue" /> : null} />
    {slots.length === 0 && <Empty message="이 날짜의 공연 정보가 아직 공개되지 않았습니다." />}
    {slots.map((slot, index) => <TimelineSlot key={slot.startsAt} time={festivalClock(slot.startsAt)} caption="부터" last={index === slots.length - 1}>
      <Card raised={false} style={st.slotCard}>
        {groupRows(slot.rows).map((block, index) => <View key={block.rows[0]!.id} style={[st.lineup, index > 0 && st.rowDivider]}>
          {block.group && <Badge label={block.group} tone={LINEUP_TONE} solid={block.group === '아티스트'} />}
          {block.rows.map((row, rowIndex) => <View key={row.id}>
            <Text style={block.group === '아티스트' ? st.artist : st.act}>{row.artist}{row.endsAt ? ` · ~${festivalClock(row.endsAt)}` : ''}</Text>
            {row.description && !block.rows.slice(0, rowIndex).some((previous) => previous.description === row.description) &&
              <Caption>{row.description}</Caption>}
          </View>)}
        </View>)}
      </Card>
    </TimelineSlot>)}
    {guide.timetableNote && <Caption>※ {guide.timetableNote}</Caption>}
    {performances[0] && <Card raised={false}><Body strong>{stage ?? '메인 무대'}까지 안내받기</Body><DestinationActions destination={stageDestination(performances[0], demo)} /></Card>}
  </>;
}

function EntryAndFlows({ guide, dayId, demo, onNavigate }: { guide: NormalizedGuide; dayId: string | undefined; demo: boolean; onNavigate: (destination: ReturnType<typeof gateDestination>) => void }) {
  const zones = zonesForDay(guide, dayId);
  const byKind = (kinds: FestivalFlowGuide['kind'][]) => guide.flows.filter((flow) => kinds.includes(flow.kind));
  const nothing = zones.length === 0 && guide.gates.length === 0 && guide.flows.length === 0;
  return <>
    {nothing && <Empty message="입장 구역과 동선 안내가 아직 공개되지 않았습니다." />}
    {byKind(['evacuation']).length > 0 && <Banner tone="red" icon="⚠️" title="비상 대피 안내" body={byKind(['evacuation'])[0]?.description ?? null} />}
    {zones.length > 0 && <>
      <SectionHeader title="관람 구역" caption="구역마다 들어가는 게이트가 다릅니다." />
      <View style={st.zoneGrid}>{zones.map((zone, index) => <Card raised={false} key={zone.id} style={st.zoneCard} {...(index === 0 ? { tint: t.glass.tint } : {})}>
        <Text style={st.zoneName}>{zone.name}</Text>
        <View style={st.wrap}>{zone.gates?.map((gate) => <Badge key={gate} label={gate} tone={index === 0 ? 'blue' : 'navy'} />)}</View>
        {zone.note && <Caption>{zone.note}</Caption>}
      </Card>)}</View>
    </>}
    {guide.gates.length > 0 && <>
      <SectionHeader title="게이트 찾아가기" caption="관람 구역과 인근 건물을 확인해 주세요." />
      <Card raised={false}>{guide.gates.map((gate, index) => <View key={gate.id} style={[st.gateRow, index > 0 && st.rowDivider]}>
        <View style={st.gateIdentity}>
          <IconBubble glyph={gate.label.replace(/^GATE\s*/i, '')} tone={gate.zone === guide.zones[0]?.name ? 'blue' : 'navy'} size={40} />
          <View style={{ flex: 1, minWidth: 0 }}><Body strong>{gate.zone ? `${gate.zone} · ` : ''}{gate.label}</Body>{gate.nearBy && <Caption>{gate.nearBy} 쪽</Caption>}</View>
        </View>
        <Button compact secondary title={`${gate.label} 길찾기`} onPress={() => onNavigate(gateDestination(gate, demo))} />
      </View>)}</Card>
    </>}
    {byKind(['queue', 'enter', 'exit']).length > 0 && <>
      <SectionHeader title="대기·입퇴장 동선" caption="색은 공식 안내도의 선 색입니다. 실제 줄 모양은 현장 안내를 따라 주세요." />
      {byKind(['queue', 'enter', 'exit']).map((flow) => <FlowCard key={flow.id} flow={flow} onPress={() => onNavigate(guideFlowDestination(flow, demo))} />)}
    </>}
    {byKind(['evacuation']).length > 0 && <>
      <SectionHeader title="비상 대피" />
      {byKind(['evacuation']).map((flow) => <FlowCard key={flow.id} flow={flow} onPress={() => onNavigate(guideFlowDestination(flow, demo))} />)}
    </>}
  </>;
}

function FlowCard({ flow, onPress }: { flow: FestivalFlowGuide; onPress: () => void }) {
  const swatch = flow.colorName ? FLOW_SWATCH[flow.colorName] : undefined;
  const tone = flowStatusTone(flow.kind);
  return <Card raised={false}>
    <View style={st.flowHead}>
      <View style={[st.swatch, { backgroundColor: swatch ?? t.tone[tone].fg }]} />
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <View style={st.wrap}><Badge label={flowKindLabel(flow.kind)} tone={tone} />{flow.colorName && <Badge label={`${flow.colorName} 선`} tone="neutral" />}</View>
        <Body strong>{flow.title}</Body>
      </View>
    </View>
    {flow.description && <Body>{flow.description}</Body>}
    <Button compact secondary title={`${flowKindLabel(flow.kind)} 지도에서 보기`} onPress={onPress} />
  </Card>;
}

const ZONE_TONE: Tone = 'neutral';
/**
 * 오버레이 부스 블록의 그날 한 줄. 번호 타일은 그날 배치표 번호, 이름은 번호를 뗀 그날 이름. 휴무는 흐리게 「휴무」.
 * 카드 전체가 상세를 여는 버튼이다(목록에서 '상세 보기' 버튼을 따로 찾지 않아도 되고, 카드가 낮아 한 화면에 더 들어온다).
 */
function BoothRowCard({ row, onOpen }: { row: BoothRow; onOpen: () => void }) {
  const tone = t.tone[row.closed ? 'neutral' : BOOTH_TONE];
  // 화면 읽기가 카드마다 같은 이름을 읽지 않도록 이름·분류(휴무)를 넣는다: 「HVC 주점, 주점, 상세 보기」.
  return <Pressable accessibilityRole="button" accessibilityLabel={`${row.name}, ${row.closed ? '휴무' : boothCategoryLabel(row.category)}, 상세 보기`}
    onPress={onOpen} style={({ pressed }) => [st.stallCard, row.closed && st.closedCard, pressed && st.pressedCard]}>
    <View style={st.stallHead}>
      <View style={[st.number, { backgroundColor: tone.bg }]}><Text style={[st.numberText, { color: tone.fg }]}>{row.mapNumber ?? '·'}</Text></View>
      <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
        <Text style={st.cardTitle}>{row.name}</Text>
        <View style={st.wrap}>
          {row.closed ? <Badge label="휴무" tone="neutral" solid /> : <Badge label={boothCategoryLabel(row.category)} tone={BOOTH_TONE} />}
          {row.zone && row.zone !== row.name && <Badge label={boothZoneLabel(row.zone)} tone={ZONE_TONE} />}
          {row.closed && <Caption>이날은 운영하지 않습니다.</Caption>}
        </View>
      </View>
      <Text style={st.chevron}>›</Text>
    </View>
  </Pressable>;
}

/**
 * 축제 탭 부스 상세. 날짜 칩(Hero 바로 아래) → 소개(글·사진) → 위치(길찾기·즐겨찾기와 그 블록만 강조한 미니 지도) → 운영일.
 * 지도 탭 부스 시트(BoothSheet)와 날짜 칩·본문 조각(BoothDayParts)과 날짜 고르기 규칙은 같지만, 구성은 다르다:
 * 시트는 날짜 칩 아래 운영일·위치 두 줄을 먼저 보이고 본문은 펼쳐야 보이며, 길찾기·미니 지도는 없다.
 */
function BoothDetail({ input, boothKey, initialDayId, nodes, demo, notice, onBack }: {
  input: Omit<BoothRowsInput, 'dayId' | 'nodes'>; boothKey: string; initialDayId: string | null; nodes: BoothRowsInput['nodes'];
  demo: boolean; notice: ReactNode; onBack: () => void;
}) {
  const [dayId, setDayId] = useState(initialDayId);
  const model = useMemo(() => boothDetailModel(input, boothKey, dayId), [input, boothKey, dayId]);
  const nodeId = useMemo(() => boothNodeId(input.overlay, boothKey, nodes), [input.overlay, boothKey, nodes]);
  if (!model) return null;
  const booth = input.overlay?.booths.find((item) => item.id === boothKey);
  const name = model.closed ? model.sub ?? model.title : model.title;
  return <>
    <Button tone="ghost" title="← 부스 목록으로" onPress={onBack} />
    {notice}
    <Hero eyebrow={model.mapNumber !== null ? `${model.mapNumber}번` : null} title={model.title} subtitle={model.sub} />
    {/* 날짜 칩은 제목·소개·번호를 모두 바꾸므로 Hero 바로 아래에 둔다. 그 아래 세 블록: 소개 · 위치 · 운영일. */}
    <BoothDayChips chips={model.chips} dayId={model.dayId} onPick={setDayId} />
    <SectionHeader title="소개" />
    <Card raised={false}>
      {model.body.length > 0 ? <BoothBody body={model.body} name={name} />
        : <Body>{model.closed ? '이날은 운영하지 않습니다. 다른 날짜를 골라 주세요.' : '부스 소개가 아직 공개되지 않았습니다.'}</Body>}
    </Card>
    <SectionHeader title="위치" />
    <Card raised={false}>
      <Body>{model.location}</Body>
      <DestinationActions destination={boothDestination({ boothKey, name, nodeId, zone: booth?.zone ?? null }, demo)} star />
      <BoothMap blocks detail focusBoothIds={[boothKey]} />
    </Card>
    <SectionHeader title="운영일" />
    <Card raised={false}>
      <View accessibilityLiveRegion="polite"><Body>{model.openDaysText}</Body></View>
    </Card>
  </>;
}

function StallDetail({ stall, demo, hasPosition, fromServices, notice, onBack, onFlow }: {
  stall: FestivalStall; demo: boolean; hasPosition: boolean; fromServices: boolean; notice: ReactNode; onBack: () => void; onFlow: (flow: StallFlow) => void;
}) {
  const number = stallNumber(stall);
  const perks = stallPerks(stall);
  return <>
    <Button tone="ghost" title={fromServices ? '← 이용 안내로' : '← 부스 목록으로'} onPress={onBack} />
    {notice}
    <Hero eyebrow={number ? `${stall.category} ${number}번` : stall.category} title={boothDisplayName(stall.name)} subtitle={stall.kind !== stall.category ? stall.kind ?? null : null}>
      <HeroStat wrap value={festivalHours(stall.opensAt, stall.closesAt) ?? '공지 전'} label="운영 시간" />
      <HeroStat wrap value={stall.areaLabel ?? stall.buildingCode ?? '위치 공지 전'} label="구역" />
    </Hero>
    <Card raised={false}>
      {stall.description ? <Body>{stall.description}</Body> : <Body>부스 소개가 아직 공개되지 않았습니다.</Body>}
      {stall.condition && <Banner tone="green" icon="🎁" title="참여 조건" body={stall.condition} />}
      {perks.length > 0 && <><Body strong>받을 수 있는 것</Body><Bullets items={perks} /></>}
      {stall.queueNote && <Banner tone="amber" icon="⏳" title="대기 안내" body={stall.queueNote} />}
      {!hasPosition && <Caption>지도 위치가 아직 등록되지 않았습니다. 길찾기를 열어 목적지를 검색하거나 지도에서 직접 선택해 주세요.</Caption>}
      <DestinationActions destination={stallDestination(stall, demo)} star />
    </Card>
    <Card raised={false}><Text style={st.cardTitle}>동선 안내</Text><Caption>입장=파랑 · 대기=주황 · 퇴장=회색으로 지도에 표시합니다.</Caption>
      {(['enter', 'queue', 'exit'] as const).map((flow) => <Button key={flow} compact secondary title={FLOW_LABEL[flow]} onPress={() => onFlow(flow)} />)}
    </Card>
    <SectionHeader title="부스 위치" />
    <BoothMap detail stalls={[stall]} onSelect={() => undefined} />
  </>;
}

/**
 * 팔찌 수령 카드의 한 줄(라벨 · 값). 라벨 칸 폭을 고정해 값의 시작선이 줄마다 같고, 긴 값은 그 시작선에서 줄바꿈된다.
 * 큰 글씨(글자 크기 1.3배 초과)에서는 라벨을 값 위에 둔다(좁은 라벨 칸에서 라벨이 쪼개지지 않게).
 */
function BandFact({ label, value, divider = false }: { label: string; value: string; divider?: boolean }) {
  const { fontScale } = useWindowDimensions();
  const stacked = fontScale > 1.3;
  return <View accessible accessibilityLabel={`${label}, ${value}`} style={[stacked ? st.bandFactStacked : st.bandFact, divider && st.bandFactDivider]}>
    <Text style={[st.bandFactLabel, !stacked && st.bandFactLabelColumn]}>{label}</Text>
    <Text style={st.bandFactValue}>{value}</Text>
  </View>;
}

function Services({ guide, stalls, hasPosition, onOpen }: { guide: NormalizedGuide; stalls: FestivalStall[]; hasPosition: (stall: FestivalStall) => boolean; onOpen: (stall: FestivalStall) => void }) {
  const wristbandBooth = stalls.find((row) => row.kind?.includes('팔찌'));
  const goodsBooth = stalls.find((row) => row.kind?.includes('굿즈'));
  const band = guide.wristband;
  const evacuation = guide.flows.filter((flow) => flow.kind === 'evacuation').map((flow) => `${flow.title}: ${flow.description ?? ''}`.trim());
  const pending = '아직 공지되지 않았습니다. 학교·축제기획단 공식 안내를 확인해 주세요.';
  return <>
    <SectionHeader title="팔찌 수령" caption="무대 입장 전에 받아 두세요." />
    {band ? <Card style={st.bandCard}>
      {(band.audience || band.magicPass) && <View style={st.wrap}>{band.audience && <Badge label={band.audience} tone="blue" solid />}{band.magicPass && <Badge label={`매직패스 · ${band.magicPass}`} tone="green" />}</View>}
      {(band.locationLabel || band.hours) && <View style={st.bandFacts}>
        {band.locationLabel && <BandFact label="수령 위치" value={band.locationLabel} />}
        {band.hours && <BandFact label="운영 시간" value={band.hours} divider={Boolean(band.locationLabel)} />}
      </View>}
      {band.steps && band.steps.length > 0 && <View style={st.bandSteps}>
        <Text style={st.bandStepsTitle}>수령 방법</Text>
        {band.steps.map((step, index) => <View key={`${index}:${step}`} style={st.bandStep}>
          <Text style={st.bandStepMark}>•</Text><Text style={st.bandStepText}>{step}</Text>
        </View>)}
      </View>}
      {band.cautions && band.cautions.length > 0 && <Banner tone="red" icon="⚠️" title="부정 수령 주의" body={band.cautions.join('\n')} />}
      {(!wristbandBooth || !hasPosition(wristbandBooth)) && <Caption>팔찌 부스의 지도 위치가 아직 등록되지 않았습니다.</Caption>}
      {wristbandBooth && <Button compact title={hasPosition(wristbandBooth) ? '팔찌 부스 위치 보기' : '팔찌 부스 정보 보기'} onPress={() => onOpen(wristbandBooth)} />}
    </Card> : <Empty message={`팔찌 수령 안내가 ${pending}`} />}

    <SectionHeader title="굿즈 현장 판매" trailing={guide.goods.length > 0 ? <Badge label={`${guide.goods.length}종`} tone="navy" /> : null} />
    {guide.goods.length === 0 && <Empty message={`굿즈 판매 안내가 ${pending}`} />}
    {guide.goods.map((item) => <Card raised={false} key={item.id}>
      <View style={st.goodsHead}>
        <View style={{ flex: 1, minWidth: 0 }}><Text style={st.cardTitle}>{item.name}</Text>{item.subtitle && <Caption>{item.subtitle}</Caption>}</View>
        {won(item.price) && <Text style={st.price}>{won(item.price)}</Text>}
      </View>
      {item.sizes && item.sizes.length > 0 && <View style={st.wrap}>{item.sizes.map((size) => <View key={size} style={st.size}><Text style={st.sizeText}>{size}</Text></View>)}</View>}
      {item.boothLabel && <Meta label="판매 부스" value={item.boothLabel} />}
      {item.hours && <Meta label="운영 시간" value={item.hours} />}
      {goodsBooth && <Button compact secondary title="굿즈 부스 위치 보기" onPress={() => onOpen(goodsBooth)} />}
    </Card>)}
    {guide.goodsNotes.length > 0 && <Disclosure title="결제·환불 유의사항" glyph="💳" tone="amber"><Bullets items={guide.goodsNotes} /></Disclosure>}

    <SectionHeader title="노천극장 이용 안내" caption="눌러서 펼쳐 보세요." />
    <Disclosure title="반입 금지 물품" caption={guide.prohibitedItems.length ? `${guide.prohibitedItems.length}종 · 입장 전 확인` : null} glyph="⛔" tone="red" defaultOpen={guide.prohibitedItems.length > 0}>
      {guide.prohibitedItems.length === 0 ? <Body>{pending}</Body> : <View style={st.itemGrid}>{guide.prohibitedItems.map((item) => <View key={item} style={st.itemCell}>
        <View style={st.itemIcon}><Text style={st.itemGlyph}>{ITEM_GLYPH[item] ?? '⛔'}</Text><View style={st.itemSlash} /></View>
        <Text style={st.itemLabel}>{item}</Text>
      </View>)}</View>}
    </Disclosure>
    {guide.stageRules.length > 0 && <Disclosure title="노천극장 유의사항" glyph="🎟️" tone="blue"><Bullets items={guide.stageRules} /></Disclosure>}
    <Disclosure title="안전사고·비상 대피 요령" caption={evacuation.length ? '비상구 위치 포함' : guide.safety.length ? null : '아직 공지되지 않았습니다'} glyph="🚨" tone="red" defaultOpen={evacuation.length + guide.safety.length > 0}>
      {guide.safety.length + evacuation.length === 0 ? <Body>{pending}</Body> : <Bullets items={[...evacuation, ...guide.safety]} />}
    </Disclosure>
    <Disclosure title="분실물·미수령 안내" caption={guide.afterCare.length ? `${guide.afterCare.length}건` : '아직 공지되지 않았습니다'} glyph="🧳" tone="neutral">
      {guide.afterCare.length === 0 ? <Body>{pending}</Body> : <Bullets items={guide.afterCare} />}
    </Disclosure>
  </>;
}

const st = themedStyles((t) => ({
  cardTitle: { fontSize: 16, lineHeight: 22, fontWeight: '800', color: t.color.text, letterSpacing: -0.2 },
  choice: { minHeight: 44, maxWidth: '100%', paddingHorizontal: 12, paddingVertical: 8, justifyContent: 'center',
    borderWidth: 1, borderColor: t.color.border, borderRadius: t.radii.button, backgroundColor: t.color.surface },
  choiceSelected: { backgroundColor: t.color.text, borderColor: t.color.text },
  choiceText: { color: t.color.text, fontSize: t.type.small, fontWeight: '700', textAlign: 'center' },
  // 선택은 배경·테두리 색으로만 구분한다(체크 문자·굵기 변화 없음 — 칩 폭이 고를 때마다 흔들리지 않게).
  choiceTextSelected: { color: t.color.surface },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  // 팔찌 수령 카드: 배지 → 사실(수령 위치·운영 시간) 상자 → 수령 방법 목록 → 주의. 덩어리 사이 간격을 넉넉히 둔다.
  bandCard: { gap: 14 },
  bandFacts: { borderRadius: 12, backgroundColor: t.color.sunken, paddingHorizontal: 14 },
  bandFact: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 12 },
  bandFactStacked: { gap: 2, paddingVertical: 12 },
  bandFactDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.color.border },
  // 라벨은 작고 옅게, 값은 크고 진하게. 둘의 첫 줄이 같은 높이에 오도록 lineHeight를 맞춘다(라벨 13/22, 값 15/22).
  bandFactLabel: { fontSize: 13, lineHeight: 22, color: t.color.muted, fontWeight: '600' },
  bandFactLabelColumn: { width: 68, flexShrink: 0 },
  bandFactValue: { flex: 1, minWidth: 0, fontSize: 15, lineHeight: 22, color: t.color.text, fontWeight: '700' },
  bandSteps: { gap: 6 },
  bandStepsTitle: { fontSize: 13, lineHeight: 18, color: t.color.muted, fontWeight: '700', marginBottom: 2 },
  // 불릿은 고정 폭 칸에 두고 본문은 그 오른쪽 한 시작선에서 줄바꿈(매달린 들여쓰기).
  bandStep: { flexDirection: 'row', alignItems: 'flex-start' },
  bandStepMark: { width: 16, fontSize: 14, lineHeight: 22, color: t.color.primary, fontWeight: '800' },
  bandStepText: { flex: 1, minWidth: 0, fontSize: 14, lineHeight: 22, color: t.color.text },
  perk: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  slotCard: { padding: 14, gap: 8 },
  lineup: { gap: 4 },
  act: { fontSize: 15, lineHeight: 22, fontWeight: '700', color: t.color.text },
  artist: { fontSize: 18, lineHeight: 25, fontWeight: '800', color: t.color.text, letterSpacing: -0.3 },
  zoneGrid: { flexDirection: 'row', gap: 10 },
  zoneCard: { flex: 1, minWidth: 0, padding: 14, gap: 8 },
  zoneName: { fontSize: 18, lineHeight: 24, fontWeight: '800', color: t.color.text },
  gateRow: { gap: 8 },
  gateIdentity: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  closedCard: { opacity: 0.78 },
  rowDivider: { borderTopWidth: 1, borderColor: t.color.divider, paddingTop: 10 },
  flowHead: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  swatch: { width: 6, alignSelf: 'stretch', borderRadius: 3, minHeight: 40 },
  stallDescription: { fontSize: t.type.small, lineHeight: 19, color: t.color.muted },
  stallCard: { padding: 12, gap: 6, borderWidth: 1, borderColor: t.color.divider, borderRadius: t.radii.card, backgroundColor: t.color.surface },
  pressedCard: { backgroundColor: t.color.sunken },
  chevron: { fontSize: 22, color: t.color.muted, alignSelf: 'center' },
  stallHead: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  number: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  numberText: { fontSize: 16, fontWeight: '800' },
  goodsHead: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  price: { fontSize: 20, lineHeight: 26, fontWeight: '800', color: t.color.primary },
  size: { minWidth: 44, minHeight: 32, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: t.color.border, backgroundColor: t.glass.control, alignItems: 'center', justifyContent: 'center' },
  sizeText: { fontSize: 13, fontWeight: '700', color: t.color.text },
  itemGrid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 },
  itemCell: { width: '33.33%', alignItems: 'center', gap: 6, paddingHorizontal: 2 },
  itemIcon: { width: 52, height: 52, borderRadius: 26, backgroundColor: t.color.text, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  itemGlyph: { fontSize: 24 },
  itemSlash: { position: 'absolute', width: 60, height: 3, backgroundColor: t.color.end, transform: [{ rotate: '-45deg' }] },
  itemLabel: { fontSize: 12, lineHeight: 16, color: t.color.text, fontWeight: '600', textAlign: 'center' },
}));
