import { useCallback, useEffect, useMemo, useState } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { SourceNotice, type SourceProps } from '../content/SourceNotice.tsx';
import { openPublicLink, publicLink } from '../../ui/external.ts';
import { eventSections, selectEvents } from '../content/selectors.ts';
import { useScreenBack } from '../../ui/useScreenBack.ts';
import type { ContentData, EventCategory, SchoolEvent } from '../content/types.ts';
import { CONTENT_NOTICE } from '../content/mock.ts';
import { eventDestination } from '../content/destinations.ts';
import { DestinationActions } from '../content/DestinationActions.tsx';
import { Badge, Body, Button, Card, Chips, Empty, Hero, Loading, Meta, Notice, Page, SearchField, SectionHeader, Segmented, TimelineSlot } from '../../ui/kit.tsx';
import { theme as t, type Tone } from '../../ui/theme.ts';
import { themedStyles } from '../../ui/themedStyles.ts';
import { eventClock, eventDate, eventStatus, eventTiming } from './eventTime.ts';
import { EVENT_CATEGORIES, eventCategoryChipLabels } from './eventCategories.ts';

/** 행사 분류 배지. N2: 분류마다 색을 나누지 않는다(입학·설명회·강연·행사·공지 모두 같은 navy, 글자로 구분). */
const EVENT_BADGE_TONE: Tone = 'navy';
const DEMO_NOTICE = '서버에서 행사 정보를 불러오지 못해 예시 정보를 표시합니다. 실제 일정은 학교 공식 공지를 확인해 주세요.';

export function EventsScreen({ data, active = true, sourceMode = 'demo', sourceNotice = null, onReload, reloading = false }: { data: ContentData; active?: boolean } & SourceProps) {
  const [category, setCategory] = useState<'전체' | EventCategory>('전체');
  const [period, setPeriod] = useState<'전체' | '다가오는 행사'>('전체');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = data.events.find((row) => row.id === selectedId);
  const items = selectEvents(data, category, query, period);
  const sections = eventSections(items);
  // 분류 칩의 수: 분류만 빼고 지금 기간·검색어로 거른 행사 수(누르면 보일 수와 같다).
  const categoryLabels = useMemo(() => eventCategoryChipLabels(selectEvents(data, '전체', query, period)), [data, query, period]);
  const pinnedCount = items.filter((event) => event.pinned).length;
  const noEvents = sourceMode === 'live' && data.events.length === 0;
  const close = useCallback(() => setSelectedId(null), []);
  useScreenBack(active && !!selected, close);
  useEffect(() => {
    if (selectedId !== null && !selected) close();
  }, [selectedId, selected, close]);
  const open = (row: SchoolEvent) => setSelectedId(row.id);
  // Keep the list's ScrollView mounted while viewing a detail or navigating from it.
  const page = { quiet: true, title: '학교행사', subtitle: '설명회·특강·행사 안내' };
  const notice = <SourceNotice sourceMode={sourceMode} sourceNotice={sourceNotice}
    onReload={onReload} demoText={sourceNotice ? DEMO_NOTICE : CONTENT_NOTICE} reloading={reloading} />;
  return <>
    <View style={selected ? st.hidden : st.pane}>
      <Page {...page}>
        {notice}
        <Segmented strong label="기간" labels={{ 전체: '전체 일정' }} values={['다가오는 행사', '전체'] as const} value={period} onChange={setPeriod} />
        <Chips wrap values={EVENT_CATEGORIES} labels={categoryLabels} value={category} onChange={setCategory} />
        <SearchField clearLabel="행사 검색어 지우기" label="학교행사 검색" placeholder="행사·장소·주최를 입력해 주세요" value={query} onChangeText={setQuery} />
        <View style={st.results}>
          <Text style={st.filters}>{`기간 ${period === '전체' ? '전체 일정' : period} · 분류 ${category}`}</Text>
          <View accessibilityLiveRegion="polite">
            <Text style={st.count}>{`행사 ${items.length}건입니다.`}</Text>
            <Text style={st.filters}>{`고정 공지 ${pinnedCount}건 · 일반 행사 ${items.length - pinnedCount}건`}</Text>
          </View>
        </View>
        {items.length === 0 && reloading && <Loading />}
        {items.length === 0 && !reloading && <View style={st.section}>
          <Empty message={noEvents ? '공개된 학교행사가 아직 없습니다.' : '조건에 맞는 행사가 없습니다. 기간, 분류 또는 검색어를 바꿔 주세요.'} />
          {!noEvents && <Button compact secondary title="전체 일정 보기" onPress={() => { setPeriod('전체'); setCategory('전체'); setQuery(''); }} />}
        </View>}
        {sections.map((section) => section.title === '고정 공지'
          ? <View key={section.title} style={st.section}>
            <SectionHeader title="고정 공지" trailing={<Badge label={`${section.data.length}건`} tone="navy" />} />
            <View style={st.cardList}>
              {section.data.map((row) => <PinnedCard key={row.id} event={row} onOpen={() => open(row)} />)}
            </View>
          </View>
          : <View key={section.title} style={st.section}>
            <SectionHeader title={section.title} trailing={<Badge label={`${section.data.length}건`} tone="navy" />} />
            <View>
              {section.data.map((row, index) => {
                return <TimelineSlot key={row.id} time={eventDate(row.startsAt)} caption={row.allDay ? '종일' : eventClock(row.startsAt)} last={index === section.data.length - 1}>
                  <EventCard event={row} onOpen={() => open(row)} />
                </TimelineSlot>;
              })}
            </View>
          </View>)}
      </Page>
    </View>
    {selected && <Page {...page} key={selected.id}>
      <EventDetail event={selected} demo={sourceMode === 'demo'} onBack={close} />
      {notice}
    </Page>}
  </>;
}

function EventDetail({ event, demo, onBack }: { event: SchoolEvent; demo: boolean; onBack: () => void }) {
  const [linkFeedback, setLinkFeedback] = useState<{ url: string; message: string } | null>(null);
  const link = publicLink(event.linkUrl);
  const canNavigate = Boolean(event.nodeId || event.placeLabel?.trim() || event.buildingCode?.trim());
  const actionAppearance = { star: true }; // Uses the shared star control after the festival update.
  const status = demo ? null : eventStatus(event, Date.now());
  const eyebrow = [event.category, event.pinned ? '고정 공지' : status, demo ? '예시 정보' : null].filter(Boolean).join(' · ');
  return <>
    <View style={st.back}><Button compact tone="ghost" title="← 행사 목록으로" onPress={onBack} /></View>
    <Hero eyebrow={eyebrow} title={event.title} subtitle={eventTiming(event)} />
    <Card style={st.card}>
      <Text style={st.summary}>장소</Text>
      <Text style={st.title}>{event.placeLabel || event.buildingCode || '미정'}</Text>
      <Meta label="주최" value={event.host ?? '미정'} />
      <DestinationActions destination={eventDestination(event, demo)} canNavigate={canNavigate} {...actionAppearance} />
      {!canNavigate && <Text style={st.summary}>장소가 공개되면 길찾기를 이용할 수 있습니다.</Text>}
      {canNavigate && !event.nodeId && <Text style={st.summary}>{demo ? '예시 장소는 실제 위치가 아닐 수 있습니다.' : '등록된 지점이 없으면 장소 검색으로 이어집니다.'}</Text>}
    </Card>
    <Card style={st.card}>
      <SectionHeader title="상세 안내" />
      <Body>{event.summary ?? '상세 안내가 아직 없습니다.'}</Body>
      {link ? <View style={st.back}>
        <Button compact secondary title="원문 보기 · 외부 브라우저" onPress={() => {
          setLinkFeedback(null);
          void openPublicLink(link, Linking.openURL).then((message) => {
            if (message) setLinkFeedback({ url: link, message });
          });
        }} />
      </View> : <Text style={st.summary}>등록된 공식 원문 링크가 없습니다.</Text>}
      {linkFeedback && linkFeedback.url === link && <Notice>{linkFeedback.message}</Notice>}
    </Card>
  </>;
}

function EventCard({ event, onOpen }: { event: SchoolEvent; onOpen: () => void }) {
  // 카드 전체가 상세를 연다(버튼을 따로 찾지 않아도 되고, 카드가 낮다).
  return <Pressable accessibilityRole="button" accessibilityLabel="행사 상세 보기" accessibilityHint={`${event.title} 상세`}
    onPress={onOpen} style={({ pressed }) => [st.card, pressed && st.pressedCard]}>
    <Text accessibilityRole="header" style={st.title}>{event.title}</Text>
    <View style={st.wrap}><Badge label={event.category} tone={EVENT_BADGE_TONE} />{event.host && <Text style={st.summary}>{event.host}</Text>}</View>
    <Text style={st.summary}>{event.placeLabel ?? '장소 미정'}</Text>
    <Text style={st.more}>상세 보기 ›</Text>
  </Pressable>;
}

function PinnedCard({ event, onOpen }: { event: SchoolEvent; onOpen: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel="행사 상세 보기" accessibilityHint={`${event.title} 상세`}
    onPress={onOpen} style={({ pressed }) => [st.card, pressed && st.pressedCard]}>
    <View style={st.wrap}><Badge label="고정" tone="navy" solid /><Badge label={event.category} tone={EVENT_BADGE_TONE} /></View>
    <Text accessibilityRole="header" style={st.title}>{event.title}</Text>
    <Text style={st.summary}>{event.placeLabel ?? '장소 미정'}</Text>
    <Text style={st.summary}>{event.allDay ? `${eventDate(event.startsAt)} · 종일` : `${eventDate(event.startsAt)} ${eventClock(event.startsAt)} (한국시간)`}</Text>
    {event.summary && <Text numberOfLines={2} style={st.summary}>{event.summary}</Text>}
    <Text style={st.more}>상세 보기 ›</Text>
  </Pressable>;
}

const st = themedStyles((t) => ({
  pane: { flex: 1 },
  hidden: { display: 'none' },
  back: { alignSelf: 'flex-start' },
  section: { gap: t.space.sm },
  cardList: { gap: t.space.md },
  card: { padding: t.space.md, gap: t.space.sm, borderRadius: t.radii.card, borderWidth: 1, borderColor: t.color.border, backgroundColor: t.color.surface },
  pressedCard: { backgroundColor: t.color.sunken },
  more: { fontSize: t.type.small, fontWeight: '700', color: t.color.primary },
  results: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: t.space.xs,
    padding: t.space.md,
    borderRadius: t.radii.card,
    backgroundColor: t.color.soft,
  },
  filters: { fontSize: t.type.small, lineHeight: 19, color: t.color.muted },
  count: { fontSize: t.type.heading, lineHeight: 24, fontWeight: '800', color: t.color.text },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.xs },
  title: { fontSize: t.type.heading, lineHeight: 24, fontWeight: '800', color: t.color.text },
  summary: { fontSize: t.type.small, lineHeight: 19, color: t.color.muted },
}));
