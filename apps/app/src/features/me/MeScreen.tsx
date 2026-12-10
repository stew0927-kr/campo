import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Pressable, Text, View } from 'react-native';
import * as Location from 'expo-location';
import { useAppActions, useAppSelector } from '../../state/AppState.tsx';
import type { A11ySettings } from '../../state/deviceA11y.ts';
import type { DefaultMode, Destination } from '../../state/model.ts';
import { ActionCell, ActionRow, Badge, Body, Button, Caption, Card, Chips, Empty, IconBubble, Notice, Page, SectionHeader, SwitchRow, s } from '../../ui/kit.tsx';
import type { IconName } from '../../ui/icons.tsx';
import { theme as t, type Tone } from '../../ui/theme.ts';
import { themedStyles } from '../../ui/themedStyles.ts';
import { LANGS, LANG_NAMES, tr } from '../../i18n/strings.ts';
import { AppInfoScreen } from './AppInfoScreen.tsx';

const PROFILES: { mode: DefaultMode; title: string; description: string; icon: IconName }[] = [
  { mode: 'shortest', title: '일반 보행', description: '예상 이동 시간이 짧은 길을 찾습니다. 계단이 포함될 수 있습니다.', icon: 'walk' },
  { mode: 'step_free', title: '계단 회피', description: '계단 없는 길을 먼저 찾습니다. 찾지 못하면 계단을 줄인 길을 안내할 수 있습니다.', icon: 'ramp' },
  { mode: 'wheelchair', title: '휠체어 보행', description: '지도에 표시된 계단과 단차를 피하고 경사를 고려합니다. 현장 여건을 확인해 주세요.', icon: 'wheelchair' },
];
// 앱 전체 설정: App 루트가 이 값으로 테마 모드를 바꾼다(화면별 예외 없음). 보이는 부가 설명은 두지 않고(글씨 양 줄이기),
// 화면 읽기용 힌트만 붙인다.
type SwitchKey = Exclude<keyof A11ySettings, 'language'>;
const A11Y_OPTIONS: { key: SwitchKey; label: string; hint: string }[] = [
  { key: 'largeText', label: '큰 글씨', hint: '앱 전체 글자를 15% 키웁니다.' },
  { key: 'highContrast', label: '고대비', hint: '글자와 경계를 더 진하게 그립니다.' },
  { key: 'reduceMotion', label: '동작 줄이기', hint: '화면 전환과 시트 움직임을 끕니다.' },
];
function a11yPatch(key: SwitchKey, value: boolean): Partial<A11ySettings> {
  const patch: Partial<A11ySettings> = {};
  patch[key] = value;
  return patch;
}
type Permission = { label: string; tone: Tone; detail: string };
const CHECKING: Permission = { label: '확인 중', tone: 'neutral', detail: '위치 권한 상태를 확인하고 있습니다.' };
const UNAVAILABLE: Permission = { label: '확인 불가', tone: 'neutral', detail: '위치 권한을 확인하지 못했습니다. 다시 확인해 주세요.' };
const KIND: Record<string, { label: string; icon: IconName; tone: Tone }> = {
  // N2: 즐겨찾기 종류는 색이 아니라 글리프·라벨로 구분한다(모두 navy).
  place: { label: '장소', icon: 'pin', tone: 'navy' }, stall: { label: '부스', icon: 'tent', tone: 'navy' }, event: { label: '행사', icon: 'calendar', tone: 'navy' },
};
const kindOf = (kind: string) => KIND[kind] ?? { label: '기타', icon: 'star' as IconName, tone: 'navy' as Tone };
const CATEGORIES = ['전체', '장소', '부스', '행사', '기타'] as const;

export function MeScreen({ active = true, contentMode = 'demo' }: { active?: boolean; contentMode?: 'demo' | 'live' }) {
  const { dispatch } = useAppActions();
  const defaultMode = useAppSelector((s) => s.defaultMode);
  const allFavorites = useAppSelector((s) => s.favorites);
  const a11y = useAppSelector((s) => s.a11y);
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
      // 상태 줄은 지금 상태만 말한다. 언제 권한을 요청하는지는 아래 안내 문단이 한 번 말한다(같은 문장을 두 번 보이지 않는다).
      if (result.granted) {
        setPermission({ label: '허용됨', tone: 'green', detail: '지도에서 현재 위치 안내를 사용할 수 있습니다.' });
      } else if (result.status === 'undetermined') {
        setPermission({ label: '미허용', tone: 'amber', detail: '아직 위치 권한을 요청하지 않았습니다.' });
      } else {
        setPermission({ label: '거절됨', tone: 'red', detail: result.canAskAgain ? '위치 권한이 허용되지 않았습니다. 현재 위치 기능을 누르면 다시 요청합니다.' : '현재 위치 안내를 이용하려면 기기 설정에서 위치 권한을 허용해 주세요.' });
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
      <Text style={st.summaryLabel}>{tr('현재 기본 이동 방식')}</Text>
      <Text accessibilityRole="header" style={s.heroTitle}>{tr(currentProfile.title)}</Text>
      <View style={st.summaryMeta}>
        <Text style={st.summaryLabel}>{tr('즐겨찾기')} <Text style={st.summaryValue}>{tr(`${allFavorites.length}개`)}</Text></Text>
        <Text style={st.summaryLabel}>{tr('위치 권한')} <Text style={st.summaryValue}>{tr(permission.label)}</Text></Text>
      </View>
    </View>

    <View style={st.section}>
      <SectionHeader title="기본 이동 방식" caption="길찾기 결과가 이 방식으로 먼저 계산됩니다." />
      <View accessibilityRole="radiogroup" style={st.section}>{PROFILES.map((profile) => {
        const on = defaultMode === profile.mode;
        return <Pressable key={profile.mode} accessibilityRole="radio" accessibilityLabel={profile.title} accessibilityHint={profile.description} accessibilityState={{ checked: on }} onPress={() => { if (!on) dispatch({ type: 'mode', mode: profile.mode }); }} style={({ pressed }) => [st.mode, on && st.modeOn, pressed && st.pressed]}>
          <IconBubble icon={profile.icon} tone={on ? 'blue' : 'neutral'} size={44} />
          <View style={st.rowContent}><Text style={st.rowTitle}>{tr(profile.title)}</Text><Text style={st.modeDesc}>{tr(profile.description)}</Text></View>
          <View importantForAccessibility="no-hide-descendants" style={[st.radio, on && st.radioOn]}>{on && <View style={st.radioDot} />}</View>
        </Pressable>;
      })}</View>
    </View>

    <View style={st.section}>
      <SectionHeader title="화면" />
      <Card style={st.card}>
        <SwitchRow label="다크 모드" hint="어두운 바탕에 밝은 글자로 바꿉니다. 고대비를 켜면 고대비가 먼저 적용됩니다." value={a11y.darkMode}
          onChange={(next) => dispatch({ type: 'a11y', a11y: { darkMode: next } })} />
        <View style={st.languageRow}>
          <Text style={st.languageLabel}>{tr('언어') === 'Language' ? 'Language' : `${tr('언어')} · Language`}</Text>
          {/* 언어 이름은 각 언어로 쓴다(번역하지 않는다). 지도 이름·공지 같은 서버 콘텐츠와 길안내 문장은 한국어로 남는다. */}
          <View accessibilityRole="radiogroup" accessibilityLabel="Language" style={st.languages}>{LANGS.map((lang) => {
            const on = a11y.language === lang;
            return <Pressable key={lang} accessibilityRole="radio" accessibilityLabel={LANG_NAMES[lang]} accessibilityState={{ checked: on }} hitSlop={4}
              onPress={() => { if (!on) dispatch({ type: 'a11y', a11y: { language: lang } }); }} style={[st.language, on && st.languageOn]}>
              <Text style={[st.languageText, on && st.languageTextOn]}>{LANG_NAMES[lang]}</Text>
            </Pressable>;
          })}</View>
        </View>
      </Card>
    </View>

    <View style={st.section}>
      <SectionHeader title="접근성" />
      <Card style={st.card}>
        {A11Y_OPTIONS.map((option) => <SwitchRow key={option.key} label={option.label} hint={option.hint} value={a11y[option.key]}
          onChange={(next) => dispatch({ type: 'a11y', a11y: a11yPatch(option.key, next) })} />)}
      </Card>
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
        <Body>위치 권한 없이도 출발지와 도착지를 직접 선택할 수 있습니다.</Body>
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
      <IconBubble icon={kind.icon} tone={kind.tone} size={40} />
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

const st = themedStyles((t) => ({
  section: { gap: t.space.sm },
  summary: { padding: t.space.md, gap: t.space.xs },
  summaryLabel: { color: t.color.muted, fontSize: t.type.small, lineHeight: 19 },
  summaryMeta: { flexDirection: 'row', flexWrap: 'wrap', columnGap: t.space.md, rowGap: t.space.xs, marginTop: t.space.sm, borderTopWidth: 1, borderColor: t.color.divider, paddingTop: t.space.sm },
  summaryValue: { color: t.color.text, fontWeight: '700' },
  card: { padding: t.space.md, gap: t.space.sm },
  mode: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: t.space.sm, padding: t.space.md, borderRadius: t.radii.card, borderWidth: 1.5, borderColor: t.color.surface, backgroundColor: t.color.surface },
  modeOn: { borderColor: t.color.primary },
  rowContent: { flex: 1, minWidth: 0, gap: t.space.xs },
  pressed: { backgroundColor: t.color.soft },
  rowTitle: { fontSize: 15, lineHeight: 21, fontWeight: '700', color: t.color.text },
  languageRow: { gap: 8, paddingTop: 12, marginTop: 4, borderTopWidth: 1, borderTopColor: t.color.divider },
  languageLabel: { fontSize: 15, lineHeight: 21, fontWeight: '600', color: t.color.text },
  languages: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  language: { minHeight: 36, paddingHorizontal: 12, justifyContent: 'center', borderRadius: t.radii.pill, borderWidth: 1, borderColor: t.color.border, backgroundColor: t.color.surface },
  languageOn: { backgroundColor: t.color.text, borderColor: t.color.text },
  languageText: { fontSize: 14, fontWeight: '500', color: t.color.text },
  languageTextOn: { color: t.color.surface, fontWeight: '700' },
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
}));
