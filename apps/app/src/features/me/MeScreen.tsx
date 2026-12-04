import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Location from 'expo-location';
import { useAppActions, useAppSelector } from '../../state/AppState.tsx';
import type { DefaultMode, Destination } from '../../state/model.ts';
import { ActionCell, ActionRow, Badge, Body, Button, Caption, Card, Chips, Empty, IconBubble, Notice, Page, SectionHeader, s } from '../../ui/kit.tsx';
import { theme as t, type Tone } from '../../ui/theme.ts';
import { AppInfoScreen } from './AppInfoScreen.tsx';

const PROFILES: { mode: DefaultMode; title: string; description: string; glyph: string }[] = [
  { mode: 'shortest', title: '일반 보행', description: '가장 빠른 길 · 계단 포함', glyph: '🚶' },
  { mode: 'step_free', title: '계단 회피', description: '계단 없는 길 우선', glyph: '↗' },
  { mode: 'wheelchair', title: '휠체어 보행', description: '계단·단차 회피, 경사 고려 · 현장 여건 확인 필요', glyph: '♿' },
];
type Permission = { label: string; tone: Tone; detail: string };
const CHECKING: Permission = { label: '확인 중', tone: 'neutral', detail: '위치 권한 상태를 확인하고 있습니다.' };
const UNAVAILABLE: Permission = { label: '확인 불가', tone: 'neutral', detail: '위치 권한을 확인하지 못했습니다. 다시 확인해 주세요.' };
const KIND: Record<string, { label: string; glyph: string; tone: Tone }> = {
  place: { label: '장소', glyph: '📍', tone: 'blue' }, stall: { label: '부스', glyph: '🎪', tone: 'amber' }, event: { label: '행사', glyph: '📅', tone: 'green' },
};
const kindOf = (kind: string) => KIND[kind] ?? { label: '기타', glyph: '⭐', tone: 'navy' as Tone };
const CATEGORIES = ['전체', '장소', '부스', '행사', '기타'] as const;

export function MeScreen({ active = true, contentMode = 'demo' }: { active?: boolean; contentMode?: 'demo' | 'live' }) {
  const { dispatch } = useAppActions();
  const defaultMode = useAppSelector((s) => s.defaultMode);
  const allFavorites = useAppSelector((s) => s.favorites);
  const [permission, setPermission] = useState(CHECKING);
  const checking = useRef(false);
  const [settingsError, setSettingsError] = useState(false);
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('전체');
  const [removed, setRemoved] = useState<Destination | null>(null);
  const checkPermission = useCallback(async () => {
    if (checking.current) return;
    checking.current = true;
    setPermission(CHECKING);
    setSettingsError(false);
    try {
      const result = await Location.getForegroundPermissionsAsync();
      const onDemand = '지도에서 현재 위치 기능을 이용할 때 권한을 요청합니다.';
      if (result.granted) {
        setPermission({ label: '허용됨', tone: 'green', detail: '지도에서 현재 위치 안내를 사용할 수 있습니다.' });
      } else if (result.status === 'undetermined') {
        setPermission({ label: '미허용', tone: 'amber', detail: onDemand });
      } else {
        setPermission({ label: '거절됨', tone: 'red', detail: result.canAskAgain ? onDemand : '현재 위치 안내를 이용하려면 기기 설정에서 위치 권한을 허용해 주세요.' });
      }
    } catch {
      setPermission(UNAVAILABLE);
    } finally {
      checking.current = false;
    }
  }, []);
  useEffect(() => {
    if (!active) return;
    void checkPermission();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void checkPermission();
    });
    return () => subscription.remove();
  }, [active, checkPermission]);
  async function openSettings() {
    setSettingsError(false);
    try { await Linking.openSettings(); }
    catch { setSettingsError(true); }
  }
  const favorites = allFavorites.filter((item) => category === '전체' || kindOf(item.kind).label === category);
  const currentProfile = PROFILES.find((profile) => profile.mode === defaultMode) ?? PROFILES[0]!;
  const canUndo = removed && !allFavorites.some((item) => item.key === removed.key);
  useEffect(() => {
    if (removed && !canUndo) setRemoved(null);
  }, [removed, canUndo]);
  return <Page quiet title="내정보">
    <View style={[s.hero, st.summary]}>
      <Text style={st.summaryLabel}>기본 이동 방식</Text>
      <Text accessibilityRole="header" style={st.summaryTitle}>{currentProfile.title}</Text>
      <View style={st.summaryMeta}>
        <View style={st.summaryCell}><View style={st.summaryFigure}><Text style={st.summaryValue}>{allFavorites.length}</Text><Text style={st.summaryUnit}>개</Text></View><Text style={st.summaryLabel}>즐겨찾기</Text></View>
        <View style={st.summaryCell}><Text numberOfLines={1} style={st.summaryValue}>{permission.label}</Text><Text style={st.summaryLabel}>위치 권한</Text></View>
      </View>
    </View>

    <View style={st.section}>
      <SectionHeader title="기본 이동 방식" />
      <View accessibilityRole="radiogroup" style={st.section}>{PROFILES.map((profile) => {
        const on = defaultMode === profile.mode;
        return <Pressable key={profile.mode} accessibilityRole="radio" accessibilityLabel={profile.title} accessibilityHint={profile.description} accessibilityState={{ checked: on }} onPress={() => { if (!on) dispatch({ type: 'mode', mode: profile.mode }); }} style={({ pressed }) => [st.mode, on && st.modeOn, pressed && st.pressed]}>
          <IconBubble glyph={profile.glyph} tone={on ? 'blue' : 'neutral'} size={44} />
          <View style={st.rowContent}><Text style={st.rowTitle}>{profile.title}</Text><Text style={st.modeDesc}>{profile.description}</Text></View>
          <View importantForAccessibility="no-hide-descendants" style={[st.radio, on && st.radioOn]}>{on && <View style={st.radioDot} />}</View>
        </Pressable>;
      })}</View>
    </View>

    <View style={st.section}>
      <SectionHeader title="즐겨찾기" trailing={<Badge label={`전체 ${allFavorites.length}개`} tone="navy" />} />
      <Chips values={CATEGORIES} value={category} onChange={setCategory} />
      {category !== '전체' && <Text style={st.secondaryText}>{category} {favorites.length}개</Text>}
      <View accessibilityLiveRegion="polite" style={st.section}>
        {canUndo && <>
          <Text style={st.secondaryText}>{removed.name} 즐겨찾기를 해제했습니다.</Text>
          <View style={st.inlineAction}><Button compact secondary title="실행 취소" onPress={() => {
            dispatch({ type: 'setFavorite', destination: removed, saved: true });
            setRemoved(null);
          }} /></View>
        </>}
      </View>
      {allFavorites.length === 0 ? <Empty message="아직 담은 항목이 없습니다. 지도 장소나 부스·행사 상세에서 즐겨찾기를 추가해 주세요." />
        : favorites.length === 0 ? <>
          <Empty message="선택한 분류에 담은 즐겨찾기가 없습니다." />
          <Button compact secondary title="전체 보기" onPress={() => setCategory('전체')} />
        </> : <Card style={st.favCard}>
          {favorites.map((item, index) => <FavoriteRow key={item.key} item={item} first={index === 0} onGo={() => dispatch({ type: 'navigate', destination: item })} onRemove={() => {
            dispatch({ type: 'setFavorite', destination: item, saved: false });
            setRemoved(item);
          }} />)}
        </Card>}
    </View>

    <View style={st.section}>
      <SectionHeader title="위치 권한" />
      <Card style={st.card}>
        <View accessibilityLiveRegion="polite" style={st.section}>
          <Badge label={permission.label} tone={permission.tone} />
          <Text style={st.secondaryText}>{permission.detail}</Text>
        </View>
        <Body>지도에서 현재 위치를 사용하거나 위치 안내를 시작할 때 위치 권한을 요청합니다. 지도에서 읽은 GPS 좌표는 파일에 저장하지 않습니다. 위치 안내 중인 앱을 백그라운드로 보내면 실행 중인 위치 추적을 일시 중지합니다.</Body>
        <ActionRow>
          <ActionCell><Button compact secondary title="권한 다시 확인" disabled={permission === CHECKING} onPress={() => void checkPermission()} /></ActionCell>
          <ActionCell><Button compact tone="ghost" title="기기 앱 설정 열기" onPress={() => void openSettings()} /></ActionCell>
        </ActionRow>
        {settingsError && <View accessibilityRole="alert"><Notice>기기 설정을 열지 못했습니다. 휴대전화의 설정 앱에서 권한을 확인해 주세요.</Notice></View>}
      </Card>
    </View>

    <AppInfoScreen contentMode={contentMode} />
  </Page>;
}

function FavoriteRow({ item, first, onGo, onRemove }: { item: Destination; first: boolean; onGo: () => void; onRemove: () => void }) {
  const kind = kindOf(item.kind);
  const location = item.locationLabel || (item.searchTerm !== item.name ? item.searchTerm : null);
  return <View style={[st.fav, !first && st.favDivider]}>
    <View style={st.favHead}>
      <IconBubble glyph={kind.glyph} tone={kind.tone} size={40} />
      <View style={st.rowContent}>
        <Text style={st.rowTitle}>{item.name}</Text>
        <Text style={st.secondaryText}>{[kind.label, item.campus === 'festival' ? '축제 지도' : '일반 지도', item.demo && '예시', location].filter(Boolean).join(' · ')}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`${item.name} 즐겨찾기 해제`} onPress={onRemove} style={({ pressed }) => [st.starButton, pressed && st.pressed]}>
        <Text allowFontScaling={false} style={st.star}>★</Text>
      </Pressable>
    </View>
    <View style={st.inlineAction}><Button compact title="여기까지 길찾기" onPress={onGo} /></View>
  </View>;
}

const st = StyleSheet.create({
  section: { gap: t.space.sm },
  summary: { gap: 2 },
  summaryTitle: { fontSize: 28, lineHeight: 35, fontWeight: '800', color: '#FFFFFF', letterSpacing: -0.6 },
  summaryLabel: { color: t.glass.onHero, fontSize: t.type.small, lineHeight: 18 },
  summaryMeta: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 28, rowGap: t.space.sm, marginTop: 14 },
  summaryCell: { gap: 2, minWidth: 72, flexShrink: 0 },
  summaryValue: { color: t.color.surface, fontSize: 22, lineHeight: 28, fontWeight: '800' },
  summaryFigure: { flexDirection: 'row', alignItems: 'baseline', gap: 2 },
  summaryUnit: { fontSize: 14, fontWeight: '700', color: t.glass.onHero },
  card: { padding: 20, gap: 12 },
  mode: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16, paddingHorizontal: 18, borderRadius: t.radii.card, borderWidth: 2, borderColor: 'transparent', backgroundColor: t.color.surface,
    shadowColor: '#0B1F3A', shadowOpacity: 0.06, shadowRadius: 20, shadowOffset: { width: 0, height: 6 }, elevation: 2 },
  modeOn: { borderColor: t.color.primary, backgroundColor: '#F7F9FF' },
  rowContent: { flex: 1, minWidth: 0, gap: t.space.xs },
  pressed: { backgroundColor: t.color.soft },
  rowTitle: { fontSize: 18, lineHeight: 24, fontWeight: '800', color: t.color.text },
  secondaryText: { fontSize: t.type.small, lineHeight: 19, color: t.color.muted },
  modeDesc: { fontSize: t.type.small, lineHeight: 18, color: t.color.muted },
  radio: { width: 24, height: 24, borderRadius: t.radii.pill, borderWidth: 2, borderColor: t.color.muted, alignItems: 'center', justifyContent: 'center' },
  radioOn: { borderColor: t.color.primary }, radioDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: t.color.primary },
  favCard: { padding: 0, gap: 0 },
  fav: { padding: t.space.md, gap: t.space.sm },
  favDivider: { borderTopWidth: 1, borderColor: t.color.divider },
  favHead: { flexDirection: 'row', gap: t.space.sm, alignItems: 'flex-start' },
  inlineAction: { alignSelf: 'flex-start', maxWidth: '100%' },
  starButton: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: t.color.border, borderRadius: t.radii.button, backgroundColor: t.color.surface },
  star: { color: t.color.primary, fontSize: 24, lineHeight: 30 },
});
