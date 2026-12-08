// 축제 탭 실기기(Android 360dp) 피드백 5가지: 부스 이름 번호 · 미매핑 부스 · 미니 지도 · 구역 칩 개수 · 길찾기+☆ 한 줄.
// 순수 함수는 직접 부르고, 화면(React Native) 배치는 소스 문자열로 확인한다(이 저장소의 다른 화면 테스트와 같은 방식).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEMO_CONTENT } from '../src/features/content/mock.ts';
import type { FestivalStall } from '../src/features/content/types.ts';
import { boothDisplayName } from '../src/features/festival/boothName.ts';
import { boothHeader, boothSheetTitles } from '../src/features/festival/boothInfo.ts';
import { areaChipLabel, stallAreas, stallHasPosition } from '../src/features/festival/guide.ts';
import { screenLayout } from '../src/ui/layout.ts';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const FESTIVAL = read('../src/features/festival/FestivalScreen.tsx');
const BOOTH_MAP = read('../src/features/festival/BoothMap.tsx');
const MAP = read('../src/features/map/CampusMap.tsx');
const OVERLAY_SRC = read('../src/features/festival/overlay.ts');
const ACTIONS = read('../src/features/content/DestinationActions.tsx');
const ESSAY = read('../src/features/essay/EssayScreen.tsx');

const stall = (id: string, over: Partial<FestivalStall> = {}): FestivalStall => ({
  id, dayId: 'd1', name: id, category: '주점', buildingCode: null, nodeId: null, entranceNodeId: null, exitNodeId: null,
  opensAt: null, closesAt: null, queueNote: null, description: null, isPublished: true, sortOrder: 0, ...over,
});

describe('[1] 부스 이름 앞 「번호. 」 떼기 (boothDisplayName)', () => {
  it('맨 앞의 번호와 점, 앞뒤 공백을 뗀다', () => {
    expect(boothDisplayName('12. HVC 주점')).toBe('HVC 주점');
    expect(boothDisplayName('  3.애국한양풍물패연합 ')).toBe('애국한양풍물패연합');
    expect(boothDisplayName('1. TIME')).toBe('TIME');
  });
  it('번호가 아닌 숫자·가운데 번호·번호만 있는 이름은 그대로 둔다', () => {
    expect(boothDisplayName('20학번이즈백')).toBe('20학번이즈백');
    expect(boothDisplayName('2026 애국한양응원제')).toBe('2026 애국한양응원제');
    expect(boothDisplayName('HVC 12. 주점')).toBe('HVC 12. 주점');
    expect(boothDisplayName('7.')).toBe('7.');
    expect(boothDisplayName(null)).toBeNull();
  });
  it('오버레이의 합친 이름은 날짜마다의 번호만 뗀다', () => {
    expect(boothDisplayName('1일차 11. 20학번이즈백 · 2일차 9. 20학번이즈백')).toBe('1일차 20학번이즈백 · 2일차 20학번이즈백');
    expect(boothDisplayName('1일차 7. 15ers · 2일차 휴무')).toBe('1일차 15ers · 2일차 휴무');
  });
  it('부스 시트 제목: 이미 DB에 들어간 「번호. 」 제목도 떼고, 같은 이름이면 아래 줄을 두 번 적지 않는다', () => {
    expect(boothSheetTitles({ closed: false, title: '12. HVC 주점' }, '한마당 주점')).toEqual({ title: 'HVC 주점', sub: '한마당 주점' });
    expect(boothSheetTitles({ closed: false, title: '12. HVC 주점' }, 'HVC 주점')).toEqual({ title: 'HVC 주점', sub: null });
    expect(boothSheetTitles({ closed: true, title: null }, '7. 15ers')).toEqual({ title: '이날은 운영하지 않습니다', sub: '15ers' });
    expect(boothSheetTitles(null, '말랑하냥')).toEqual({ title: '말랑하냥', sub: null });
    expect(boothSheetTitles({ closed: false, title: null }, '말랑하냥')).toEqual({ title: '말랑하냥', sub: null });
  });
  it('오버레이 부스 머리(boothHeader)·목록·지도 라벨·상세 제목이 같은 헬퍼를 쓴다(번호 타일은 그대로)', () => {
    const overlay = { booths: [{ id: 'b', name: '12. HVC 주점', number: 12, zone: '한마당 주점' }], gates: [] };
    expect(boothHeader(overlay, 'b')).toEqual({ name: 'HVC 주점', location: '한마당 주점 · 12번' });
    // 부스 목록은 오버레이 블록 줄(boothRows.ts, 이름은 boothDisplayName으로 번호를 뗀 것)이고 번호는 타일로만 보인다.
    expect(FESTIVAL).toContain('<Text numberOfLines={2} style={st.boothName}>{row.name}</Text>');
    expect(FESTIVAL).toContain('title={boothDisplayName(stall.name)}');
    expect(FESTIVAL).toContain("{row.mapNumber ?? '·'}");
    expect(BOOTH_MAP).toContain('const name = boothDisplayName(stall.name);');
    expect(BOOTH_MAP).toContain('`${number}번 ${name}`');
  });
});

describe('[2] 지도 위치가 없는 부스는 목록·개수·칩에 넣지 않는다', () => {
  const nodes = new Set(['n1', 'n2', 'n3']);
  it('nodeId가 축제 지도 그래프에 있어야 위치가 있다. 그래프를 받기 전에는 nodeId만 본다(깜빡임 없음)', () => {
    expect(stallHasPosition(stall('a', { nodeId: 'n1' }), nodes)).toBe(true);
    expect(stallHasPosition(stall('b', { nodeId: 'gone' }), nodes)).toBe(false);
    expect(stallHasPosition(stall('c'), nodes)).toBe(false);
    expect(stallHasPosition(stall('d', { nodeId: 'gone' }), null)).toBe(true);
    expect(stallHasPosition(stall('e'), null)).toBe(false);
  });
  it('구역 칩은 위치가 있는 부스의 구역만, 개수도 그 부스만 센다', () => {
    const data = { ...DEMO_CONTENT, stalls: [
      stall('a', { nodeId: 'n1', areaLabel: '한마당', sortOrder: 1 }),
      stall('b', { nodeId: 'n2', areaLabel: '한마당', sortOrder: 2 }),
      stall('c', { nodeId: 'n3', areaLabel: '국제관 옆', sortOrder: 3 }),
      stall('d', { areaLabel: '경영대학', sortOrder: 4 }),
      stall('e', { nodeId: 'n1', areaLabel: '한마당', dayId: 'd2' }),
    ] };
    const keep = (row: FestivalStall) => stallHasPosition(row, nodes);
    expect(stallAreas(data, 'd1')).toEqual(['한마당', '국제관 옆', '경영대학']);
    expect(stallAreas(data, 'd1', keep)).toEqual(['한마당', '국제관 옆']);
    const mapped = data.stalls.filter((row) => row.dayId === 'd1' && keep(row));
    expect(areaChipLabel(mapped, '전체')).toBe('전체 (3)');
    expect(areaChipLabel(mapped, '한마당')).toBe('한마당 (2)');
    expect(areaChipLabel(mapped, '국제관 옆')).toBe('국제관 옆 (1)');
  });
  it('예시(mock) 부스는 모두 지도 위치가 없어 목록에 나오지 않는다', () => {
    expect(DEMO_CONTENT.stalls.filter((row) => stallHasPosition(row, nodes))).toEqual([]);
  });
  it('화면: 부스 목록·HeroStat·섹션 배지·구역 칩은 서버 부스 줄이 아니라 축제 오버레이 블록(boothRows)에서 만든다', () => {
    // festival_stalls 줄은 node_id가 비어 있어 0곳이 됐다. 지도 탭과 같은 블록 + 날짜별 정보로 센다(test/festivalBoothRows.test.ts).
    expect(FESTIVAL).toContain("const dayRows = useMemo(() => boothRowsForDay({ ...boothInput, dayId: currentDay?.id, nodes }), [boothInput, currentDay?.id, nodes]);");
    expect(FESTIVAL).toContain('value={`${dayOpen.length}곳`}');
    expect(FESTIVAL).toContain('trailing={<Badge label={`${shownOpen.length}곳`} tone="navy" />}');
    expect(FESTIVAL).not.toContain('selectStalls(');
    expect(FESTIVAL).not.toContain('지도 위치 미등록');
    // 이용 안내의 팔찌·굿즈 부스(서버 줄)는 그대로 지도 지점이 있을 때만 위치를 보인다.
    expect(FESTIVAL).toContain('const hasPosition = useCallback((stall: FestivalStall) => stallHasPosition(stall, nodes), [nodes]);');
  });
});

describe('[3] 축제 미니 지도: 고른 부스로 맞추고 손으로 움직일 수 있다', () => {
  it('게이트는 전체 배치도(오버레이 부스 블록이 있을 때)일 때만 맞춤 범위에 들어간다', () => {
    // 게이트·블록 점은 순수 함수 festivalInlinePoints가 만든다(동작은 festivalBoothRows.test.ts에서 직접 확인).
    expect(OVERLAY_SRC).toContain('const gates = overlay.booths.length\n');
    expect(MAP).not.toContain('!places.length || blocks.length');
    expect(BOOTH_MAP).toContain("overlay: blocks || showLayout ? overlay : { ...overlay, booths: [] }");
    // 축제 탭 부스 목록·상세(blocks): 핀 없이 블록을 그리고, 고른 블록(focusBoothIds)에만 맞춘다(게이트는 넣지 않는다).
    expect(MAP).toContain('festivalInlinePoints(festival?.overlay, festival?.focusBoothIds)');
    expect(BOOTH_MAP).toContain('focusBoothIds: blocks && focusKey ? focusKey.split(\'|\') : null,');
  });
  it('맞춤은 범위가 바뀔 때만 다시 한다(사용자가 움직인 카메라를 되돌리지 않는다)', () => {
    expect(MAP).toContain("const inlineKey = inlineBounds ? inlineBounds.join(',') : '';");
    expect(MAP).toContain('}, [inline, inlineSize.width, inlineSize.height, loaded, inlineKey]);');
  });
  it('interactive(기본 false): 드래그·핀치·두 번 탭 확대만 켜고 회전·기울이기는 끈다. 축제 미니 지도만 켠다', () => {
    expect(MAP).toContain("inline = false, interactive = false }: ViewProps)");
    expect(MAP).toContain("dragPan: interactive, touchZoom: interactive, touchRotate: false, touchPitch: false,");
    expect(MAP).toContain('doubleTapZoom: interactive, doubleTapHoldZoom: false,');
    expect(BOOTH_MAP).toContain('<MapCanvas inline interactive center={center}');
    // 마커를 눌러 상세로 들어가는 동작은 그대로.
    expect(BOOTH_MAP).toContain('if (stall) onSelect?.(stall);');
    expect(BOOTH_MAP).toContain('{...(onBooth ? { onFestivalBooth: onBooth } : {})}');
  });
});

describe('[4] 구역 칩 라벨에 부스 수', () => {
  it('「전체」와 각 구역 칩이 그날 위치가 있는 부스 수를 보인다', () => {
    expect(FESTIVAL).toContain("labels={Object.fromEntries(['전체', ...zones].map((item) => [item, zoneChipLabel(dayRows, item)]))}");
  });
});

describe('[5] 길찾기 + ☆ 은 360dp에서도 가로 한 줄', () => {
  it('360dp는 ActionRow가 세로로 쌓이는 폭이므로 별 버튼 쪽은 ActionRow를 쓰지 않는다', () => {
    expect(screenLayout(360, 800).stackActions).toBe(true);
    expect(ACTIONS).toContain("inlineRow: { flexDirection: 'row', alignItems: 'stretch', gap: t.space.sm }");
    expect(ACTIONS).toContain('routeCell: { flex: 1, minWidth: 0 }');
    expect(ACTIONS).toContain('starButton: { width: STAR_SIZE, minHeight: 48, flexShrink: 0');
    expect(ACTIONS).toMatch(/\{star\s*\? <View style=\{st\.inlineRow\}>/);
  });
  it('논술 탭 「고사장 길찾기」 + ☆ 도 같은 가로 배치(세로로 쌓지 않는다)', () => {
    expect(ESSAY).toContain('<EssayActions exam={exam} demo={demo} />');
    expect(ESSAY).toContain('<View style={st.actions}>\n      <View style={st.routeAction}>');
    expect(ESSAY).toContain("favorite: { width: STAR_SIZE, flexShrink: 0");
  });
});
