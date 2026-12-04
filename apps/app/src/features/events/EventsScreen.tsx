import { useCallback, useEffect, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { SourceNotice, type SourceProps } from '../content/SourceNotice.tsx';
import { openPublicLink, publicLink } from '../../ui/external.ts';
import { eventSections, selectEvents } from '../content/selectors.ts';
import { useScreenBack } from '../../ui/useScreenBack.ts';
import type { ContentData, EventCategory, SchoolEvent } from '../content/types.ts';
import { CONTENT_NOTICE } from '../content/mock.ts';
import { eventDestination } from '../content/destinations.ts';
import { DestinationActions } from '../content/DestinationActions.tsx';
import { Badge, Body, Button, Card, Chips, Empty, Hero, Loading, Meta, Notice, Page, RowCard, SearchField, SectionHeader, Segmented, TimelineSlot } from '../../ui/kit.tsx';
import { theme as t, type Tone } from '../../ui/theme.ts';
import { eventClock, eventDate, eventStatus, eventTiming } from './eventTime.ts';

const CATEGORY_TONE: Record<EventCategory, Tone> = { 입학: 'blue', 설명회: 'green', 강연: 'navy', 행사: 'amber', 공지: 'navy' };
const DEMO_NOTICE = '서버에서 행사 정보를 불러오지 못해 예시 정보를 표시합니다. 실제 일정은 학교 공식 공지를 확인해 주세요.';
const CATEGORIES = ['전체', '입학', '설명회', '강연', '행사', '공지'] as const;

export function EventsScreen({ data, active = true, sourceMode = 'demo', sourceNotice = null, onReload, reloading = false }: { data: ContentData; active?: boolean } & SourceProps) {
  const [category, setCategory] = useState<'전체' | EventCategory>('전체');
  const [period, setPeriod] = useState<'전체' | '다가오는 행사'>('전체');
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = data.events.find((row) => row.id === selectedId);
  const items = selectEvents(data, category, query, period);
  const sections = eventSections(items);
  // 분류 칩 건수: 지금 고른 기간 + 검색어 기준. 칩마다 「그 분류를 고르면 보일 건수」(분류 자신은 기준에서 뺀다).
  const categoryLabels = Object.fromEntries(CATEGORIES.map((item) => [item, `${item} (${selectEvents(data, item, query, period).length})`]));
  const noEvents = sourceMode === 'live' && data.events.length === 0;
  const close = useCallback(() => setSelectedId(null), []);
  useScreenBack(active && !!selected, close);
  useEffect(() => {
    if (selectedId !== null && !selected) close();
  }, [selectedId, selected, close]);
  const open = (row: SchoolEvent) => setSelectedId(row.id);
  // Keep the list's ScrollView mounted while viewing a detail or navigating from it.
  const page = { quiet: true, title: '학교행사' };
  const notice = <SourceNotice sourceMode={sourceMode} sourceNotice={sourceNotice}
    onReload={onReload} demoText={sourceNotice ? DEMO_NOTICE : CONTENT_NOTICE} reloading={reloading} />;
  return <>
    <View style={selected ? st.hidden : st.pane}>
      <Page {...page}>
        {notice}
        <Segmented strong label="기간" labels={{ 전체: '전체 일정' }} values={['다가오는 행사', '전체'] as const} value={period} onChange={setPeriod} />
        <Chips wrap values={CATEGORIES} value={category} onChange={setCategory} labels={categoryLabels} />
        <SearchField clearLabel="행사 검색어 지우기" label="학교행사 검색" placeholder="행사·장소·주최" value={query} onChangeText={setQuery} />
        {items.length === 0 && reloading && <Loading />}
        {items.length === 0 && !reloading && <View style={st.section}>
          <Empty message={noEvents ? '공개된 학교행사가 아직 없습니다.' : '조건에 맞는 행사가 없습니다.'} />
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
    {selected && <Page {...page} key={selected.id} footer={<EventFooter event={selected} demo={sourceMode === 'demo'} />}>
      <EventDetail event={selected} demo={sourceMode === 'demo'} onBack={close} />
      {notice}
    </Page>}
  </>;
}

function EventDetail({ event, demo, onBack }: { event: SchoolEvent; demo: boolean; onBack: () => void }) {
  const [linkFeedback, setLinkFeedback] = useState<{ url: string; message: string } | null>(null);
  const link = publicLink(event.linkUrl);
  const canNavigate = Boolean(event.nodeId || event.placeLabel?.trim() || event.buildingCode?.trim());
  const status = demo ? null : eventStatus(event, Date.now());
  const eyebrow = [event.category, event.pinned ? '고정 공지' : status, demo ? '예시 정보' : null].filter(Boolean).join(' · ');
  return <>
    <View style={st.back}><Button compact tone="ghost" title="← 행사 목록으로" onPress={onBack} /></View>
    <Hero eyebrow={eyebrow} title={event.title} subtitle={eventTiming(event)} />
    <Card style={st.card}>
      <Text style={st.summary}>장소</Text>
      <Text style={st.title}>{event.placeLabel || event.buildingCode || '미정'}</Text>
      <Meta label="주최" value={event.host ?? '미정'} />
      {!canNavigate && <Text style={st.summary}>장소가 아직 공개되지 않았습니다.</Text>}
      {canNavigate && !event.nodeId && demo && <Text style={st.summary}>예시 장소는 실제 위치가 아닐 수 있습니다.</Text>}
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

/** The detail's thumb-zone bar: route to the place + favourite star. */
function EventFooter({ event, demo }: { event: SchoolEvent; demo: boolean }) {
  const canNavigate = Boolean(event.nodeId || event.placeLabel?.trim() || event.buildingCode?.trim());
  return <DestinationActions destination={eventDestination(event, demo)} canNavigate={canNavigate} star />;
}

function EventCard({ event, onOpen }: { event: SchoolEvent; onOpen: () => void }) {
  return <RowCard label="행사 상세 보기" onPress={onOpen}>
    <Badge label={event.category} tone={CATEGORY_TONE[event.category]} />
    <Text accessibilityRole="header" style={st.title}>{event.title}</Text>
    <Text style={st.place}>{[event.placeLabel ?? '장소 미정', event.host].filter(Boolean).join(' · ')}</Text>
  </RowCard>;
}

function PinnedCard({ event, onOpen }: { event: SchoolEvent; onOpen: () => void }) {
  return <RowCard label="행사 상세 보기" onPress={onOpen}>
    <View style={st.wrap}><Badge label="고정" tone="navy" solid /><Badge label={event.category} tone={CATEGORY_TONE[event.category]} /></View>
    <Text accessibilityRole="header" style={st.title}>{event.title}</Text>
    <Text style={st.place}>{event.allDay ? `${eventDate(event.startsAt)} · 종일` : `${eventDate(event.startsAt)} ${eventClock(event.startsAt)}`}{event.placeLabel ? ` · ${event.placeLabel}` : ''}</Text>
    {event.summary && <Text numberOfLines={2} style={st.summary}>{event.summary}</Text>}
  </RowCard>;
}

const st = StyleSheet.create({
  pane: { flex: 1 },
  hidden: { display: 'none' },
  back: { alignSelf: 'flex-start' },
  section: { gap: t.space.sm },
  cardList: { gap: 12 },
  card: { padding: t.space.md, gap: t.space.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: t.space.xs },
  title: { fontSize: t.type.heading, lineHeight: 25, fontWeight: '800', color: t.color.text, letterSpacing: -0.3 },
  place: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: t.color.text },
  summary: { fontSize: t.type.small, lineHeight: 19, color: t.color.muted },
});
