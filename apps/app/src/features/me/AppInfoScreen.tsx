import { useRef, useState } from 'react';
import Constants from 'expo-constants';
import { Linking, Pressable, Text, View } from 'react-native';
import { Body, Caption, Card, Heading, IconBubble, Notice, SectionHeader } from '../../ui/kit.tsx';
import { theme as t, type Tone } from '../../ui/theme.ts';
import { themedStyles } from '../../ui/themedStyles.ts';
import licenses from './licenses.json';
export const PRIVACY_URL = 'https://stew0927-kr.github.io/campo-legal/privacy.html';
export const TERMS_URL = 'https://stew0927-kr.github.io/campo-legal/terms.html';
export const CONTACT_EMAIL = 'campo@gmail.com';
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

function SettingRow({ title, value, glyph, tone = 'navy', first = false, external = false, expanded, error, onPress }: {
  title: string; value?: string; glyph?: string; tone?: Tone; first?: boolean; external?: boolean;
  expanded?: boolean; error?: string | null; onPress: () => void;
}) {
  const label = value ? `${title} ${value}` : external ? `${title} · 외부 링크 열기` : title;
  return <View style={!first && st.divider}>
    <Pressable accessibilityRole={external || value ? 'link' : 'button'} accessibilityLabel={label} accessibilityHint={value ? '이메일 앱을 엽니다.' : undefined} accessibilityState={expanded === undefined ? undefined : { expanded }} onPress={onPress} style={({ pressed }) => [st.press, pressed && st.pressed]}>
      {glyph && <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden><IconBubble glyph={glyph} tone={tone} size={32} /></View>}
      <View style={st.rowContent}>
        <Text style={st.title}>{title}</Text>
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
        <SettingRow first title="개인정보 처리방침" glyph="🔒" external error={linkError(PRIVACY_URL)} onPress={() => void open(PRIVACY_URL)} />
        <SettingRow title="이용약관" glyph="📄" external error={linkError(TERMS_URL)} onPress={() => void open(TERMS_URL)} />
        <SettingRow title="문의처" value={CONTACT_EMAIL} glyph="✉️" error={linkError(CONTACT_URL)} onPress={() => void open(CONTACT_URL)} />
      </Card>
    </View>

    <View style={st.section}>
      <SectionHeader title="지도 출처" />
      <Card style={st.card}>
        <Body>지도 배경은 OpenFreeMap의 벡터 타일을 사용합니다. © OpenStreetMap 기여자 · © OpenMapTiles</Body>
        <Body>캠퍼스 보행·실내 지도 데이터는 CAMPO 팀이 구축하고 관리합니다.</Body>
      </Card>
      <Card style={st.group}>
        {MAP_LINKS.map((link, index) => <SettingRow key={link.url} first={index === 0} title={link.name} external error={linkError(link.url)} onPress={() => void open(link.url)} />)}
      </Card>
    </View>
    <View style={st.section}>
      <SectionHeader title="오픈소스 라이브러리" />
      <Card style={st.group}>
        {LINKS.map((link, index) => <SettingRow key={link.url} first={index === 0} title={link.name} external error={linkError(link.url)} onPress={() => void open(link.url)} />)}
        <SettingRow title={showLicenses ? '라이선스 전문 접기' : '주요 사용 패키지 라이선스 전문 보기'} expanded={showLicenses} onPress={() => setShowLicenses((old) => !old)} />
      </Card>
      {showLicenses && <View style={st.licenseList}>
        {licenses.map((item) => <Card key={item.name} style={st.card}>
          <View style={st.licenseHeading}>
            <Heading>{item.name}</Heading>
            <Caption>버전 {item.version}</Caption>
          </View>
          <Text selectable textBreakStrategy="simple" style={st.licenseText}>{item.text}</Text>
        </Card>)}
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
  licenseList: { gap: t.space.md },
  licenseHeading: { gap: t.space.xs, paddingBottom: t.space.sm, borderBottomWidth: 1, borderColor: t.color.divider },
  licenseText: { fontSize: t.type.small, lineHeight: 21, color: t.color.text },
}));
