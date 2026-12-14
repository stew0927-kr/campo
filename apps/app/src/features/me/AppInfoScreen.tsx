import { useRef, useState } from 'react';
import Constants from 'expo-constants';
import { Linking, Pressable, Text, View } from 'react-native';
import { Body, Card, Heading, IconBubble, Notice, SectionHeader } from '../../ui/kit.tsx';
import type { IconName } from '../../ui/icons.tsx';
import { theme as t, type Tone } from '../../ui/theme.ts';
import { themedStyles } from '../../ui/themedStyles.ts';
import { tr } from '../../i18n/strings.ts';
import licenses from './licenses.json';
export const PRIVACY_URL = 'https://stew0927-kr.github.io/campo-legal/privacy.html';
export const TERMS_URL = 'https://stew0927-kr.github.io/campo-legal/terms.html';
export const CONTACT_EMAIL = 'stew0927@gmail.com';
const LINKS = [
  { name: 'Expo · MIT', url: 'https://github.com/expo/expo' },
  { name: 'React · MIT', url: 'https://github.com/facebook/react' },
  { name: 'React Native · MIT', url: 'https://github.com/facebook/react-native' },
  { name: 'MapLibre React Native · MIT', url: 'https://github.com/maplibre/maplibre-react-native' },
];
const MAP_LINKS = [
  { name: 'OpenStreetMap · ODbL 및 저작자 표시', url: 'https://www.openstreetmap.org/copyright' },
  { name: 'OpenFreeMap · 벡터 타일', url: 'https://openfreemap.org/' },
  { name: '© OpenMapTiles', url: 'https://openmaptiles.org/' },
];
const CONTACT_URL = `mailto:${CONTACT_EMAIL}`;

/** 작은 회색 링크(지도 출처·라이선스). 글자는 12px이지만 hitSlop으로 44dp 높이를 채운다. */
function FineLink({ title, expanded, onPress }: { title: string; expanded?: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole={expanded === undefined ? 'link' : 'button'} accessibilityLabel={expanded === undefined ? `${title} · 외부 링크 열기` : title}
    accessibilityState={expanded === undefined ? undefined : { expanded }} hitSlop={10} onPress={onPress} style={({ pressed }) => [st.fineLink, pressed && st.pressed]}>
    <Text style={st.fineLinkText}>{tr(title)}{expanded === undefined ? ' ↗' : ''}</Text>
  </Pressable>;
}

function SettingRow({ title, value, icon, tone = 'navy', first = false, external = false, expanded, error, onPress }: {
  title: string; value?: string; icon?: IconName; tone?: Tone; first?: boolean; external?: boolean;
  expanded?: boolean; error?: string | null; onPress: () => void;
}) {
  const label = value ? `${title} ${value}` : external ? `${title} · 외부 링크 열기` : title;
  return <View style={!first && st.divider}>
    <Pressable accessibilityRole={external || value ? 'link' : 'button'} accessibilityLabel={label} accessibilityHint={value ? '이메일 앱을 엽니다.' : undefined} accessibilityState={expanded === undefined ? undefined : { expanded }} onPress={onPress} style={({ pressed }) => [st.press, pressed && st.pressed]}>
      {icon && <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden><IconBubble icon={icon} tone={tone} size={32} /></View>}
      <View style={st.rowContent}>
        <Text style={st.title}>{tr(title)}</Text>
        {value && <Text style={st.caption}>{value}</Text>}
      </View>
      <Text importantForAccessibility="no" accessibilityElementsHidden allowFontScaling={false} style={st.chevron}>{external ? '↗' : expanded === undefined ? '›' : expanded ? '⌃' : '⌄'}</Text>
    </Pressable>
    {error && <View accessibilityRole="alert" style={st.error}><Notice>{error}</Notice></View>}
  </View>;
}

export function AppInfoScreen({ contentMode = 'demo' }: { contentMode?: 'demo' | 'live' }) {
  const [failedLink, setFailedLink] = useState<string | null>(null);
  const attempt = useRef(0);
  const [showLicenses, setShowLicenses] = useState(false);
  const version = Constants.expoConfig?.version;
  async function open(url: string) {
    const current = ++attempt.current;
    setFailedLink(null);
    try { await Linking.openURL(url); }
    catch { if (current === attempt.current) setFailedLink(url); }
  }
  function linkError(url: string) {
    if (failedLink !== url) return null;
    return url === CONTACT_URL ? '이메일 앱을 열지 못했습니다. 위 주소로 문의해 주세요.' : '링크를 열지 못했습니다. 인터넷 연결과 브라우저를 확인해 주세요.';
  }
  return <View style={st.sections}>
    <View style={st.section}>
      <SectionHeader title="앱 정보" />
      <Card style={st.card}>
        <View style={st.appHeading}><Heading>CAMPO</Heading><Text style={st.caption}>{version ? `버전 ${version}` : '버전 확인 불가'}</Text></View>
        <Body strong>한양대학교 서울캠퍼스 보행 길안내 앱</Body>
        <Body>{contentMode === 'live' ? '콘텐츠는 서버 공개 데이터입니다. ' : ''}논술·축제·학교행사 일정과 장소는 변경될 수 있으니 학교 공식 공지에서 확인해 주세요.</Body>
      </Card>
      <Card style={st.group}>
        <SettingRow first title="개인정보 처리방침" icon="lock" external error={linkError(PRIVACY_URL)} onPress={() => void open(PRIVACY_URL)} />
        <SettingRow title="이용약관" icon="doc" external error={linkError(TERMS_URL)} onPress={() => void open(TERMS_URL)} />
        <SettingRow title="문의처" value={CONTACT_EMAIL} icon="mail" error={linkError(CONTACT_URL)} onPress={() => void open(CONTACT_URL)} />
      </Card>
    </View>

    {/*
      * 지도 출처·오픈소스 라이브러리는 거의 보지 않는 법적 표시라 카드 없이 작은 회색 글씨로 둔다.
      * 링크는 글자는 작아도 hitSlop으로 누를 수 있는 높이(44dp)를 지킨다.
      */}
    <View style={st.fine}>
      <Text accessibilityRole="header" style={st.fineHeading}>{tr('지도 출처')}</Text>
      <Text style={st.fineText}>지도 배경은 OpenFreeMap의 벡터 타일을 사용합니다. © OpenStreetMap 기여자 · © OpenMapTiles</Text>
      <Text style={st.fineText}>{tr('캠퍼스 보행·실내 지도 데이터는 CAMPO 팀이 구축하고 관리합니다.')}</Text>
      <View style={st.fineLinks}>{MAP_LINKS.map((link) => <FineLink key={link.url} title={link.name} onPress={() => void open(link.url)} />)}</View>
      {MAP_LINKS.some((link) => failedLink === link.url) && <Notice>{linkError(failedLink!)}</Notice>}
    </View>
    <View style={st.fine}>
      <Text accessibilityRole="header" style={st.fineHeading}>{tr('오픈소스 라이브러리')}</Text>
      <View style={st.fineLinks}>
        {LINKS.map((link) => <FineLink key={link.url} title={link.name} onPress={() => void open(link.url)} />)}
        <FineLink title={showLicenses ? '라이선스 전문 접기' : '라이선스 전문 보기'} expanded={showLicenses} onPress={() => setShowLicenses((old) => !old)} />
      </View>
      {LINKS.some((link) => failedLink === link.url) && <Notice>{linkError(failedLink!)}</Notice>}
      {showLicenses && <View style={st.licenseList}>
        {licenses.map((item) => <View key={item.name} style={st.licenseItem}>
          <Text style={st.fineHeading}>{item.name} · 버전 {item.version}</Text>
          <Text selectable textBreakStrategy="simple" style={st.licenseText}>{item.text}</Text>
        </View>)}
      </View>}
    </View>
  </View>;
}

const st = themedStyles((t) => ({
  sections: { gap: t.space.md, paddingBottom: t.space.sm },
  section: { gap: t.space.sm },
  card: { padding: t.space.md, gap: t.space.sm },
  group: { padding: 0, gap: 0, overflow: 'hidden' },
  divider: { borderTopWidth: 1, borderColor: t.color.divider },
  press: { minHeight: 56, flexDirection: 'row', alignItems: 'center', paddingVertical: t.space.sm, paddingHorizontal: t.space.md, gap: t.space.sm },
  pressed: { backgroundColor: t.glass.track },
  rowContent: { flex: 1, minWidth: 0, gap: t.space.xs },
  appHeading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: t.space.sm },
  title: { fontSize: t.type.body, lineHeight: 22, fontWeight: '600', color: t.color.text },
  caption: { fontSize: t.type.small, lineHeight: 19, color: t.color.muted },
  chevron: { fontSize: t.type.heading, color: t.color.muted },
  error: { paddingBottom: t.space.sm, paddingHorizontal: t.space.md },
  licenseList: { gap: t.space.sm, paddingTop: 4 },
  licenseItem: { gap: 4, paddingTop: 8, borderTopWidth: 1, borderColor: t.color.divider },
  fine: { gap: 4, paddingHorizontal: 4 },
  fineHeading: { fontSize: 12, lineHeight: 18, fontWeight: '600', color: t.color.muted },
  fineText: { fontSize: 12, lineHeight: 18, color: t.color.muted },
  fineLinks: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12, rowGap: 2 },
  fineLink: { minHeight: 24, justifyContent: 'center', borderRadius: 4 },
  fineLinkText: { fontSize: 12, lineHeight: 18, color: t.color.muted, textDecorationLine: 'underline' },
  licenseHeading: { gap: t.space.xs, paddingBottom: t.space.sm, borderBottomWidth: 1, borderColor: t.color.divider },
  licenseText: { fontSize: 11, lineHeight: 16, color: t.color.muted },
}));
