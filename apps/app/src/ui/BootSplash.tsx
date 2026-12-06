// 앱 실행 로딩 화면. 네이티브 스플래시(네이비 + 아이콘)를 그대로 이어받아, 아이콘은 같은 자리에 둔 채 아래에 CAMPO 워드마크·슬로건과
// 가는 진행 막대를 띄운다. 콘텐츠가 준비되면(bootSplash.ts 규칙) 서서히 사라지고, 그 아래에서 이미 그려진 지도 탭이 보인다.
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { BOOT_COPY, BOOT_SPLASH, bootSplashWaitMs } from './bootSplash.ts';
import { theme as t } from './theme.ts';
import { themedStyles } from './themedStyles.ts';

// 모듈을 읽는 순간(첫 화면을 그리기 전) 네이티브 스플래시가 저절로 사라지지 않게 잡아 둔다.
void SplashScreen.preventAutoHideAsync().catch(() => undefined);

const ICON = require('../../assets/icon.png');
const BAR = { width: 112, segment: 36, height: 3 } as const;

export function BootSplash({ ready }: { ready: boolean }) {
  const { fontScale } = useWindowDimensions();
  const [gone, setGone] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const shownAt = useRef<number | null>(null);
  const fade = useRef(new Animated.Value(1)).current;
  const reveal = useRef(new Animated.Value(0)).current;
  const slide = useRef(new Animated.Value(0)).current;

  useEffect(() => { void AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion, () => undefined); }, []);

  // 첫 배치가 끝나면(아이콘이 네이티브 스플래시와 같은 자리에 그려진 뒤) 네이티브 스플래시를 숨기고 글자를 띄운다.
  const onLayout = () => {
    if (shownAt.current !== null) return;
    shownAt.current = Date.now();
    void SplashScreen.hideAsync().catch(() => undefined);
    Animated.timing(reveal, { toValue: 1, duration: reduceMotion ? 0 : BOOT_SPLASH.revealMs, easing: Easing.out(Easing.exp), useNativeDriver: true }).start();
  };

  useEffect(() => {
    if (reduceMotion) return;
    const loop = Animated.loop(Animated.timing(slide, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [reduceMotion, slide]);

  useEffect(() => {
    if (gone) return;
    const elapsed = shownAt.current === null ? 0 : Date.now() - shownAt.current;
    const timer = setTimeout(() => {
      Animated.timing(fade, { toValue: 0, duration: reduceMotion ? 0 : BOOT_SPLASH.fadeMs, easing: Easing.out(Easing.quad), useNativeDriver: true })
        .start(() => setGone(true));
    }, bootSplashWaitMs(ready, elapsed));
    return () => clearTimeout(timer);
  }, [ready, gone, fade, reduceMotion]);

  if (gone) return null;
  const rise = reveal.interpolate({ inputRange: [0, 1], outputRange: [8, 0] });
  const travel = slide.interpolate({ inputRange: [0, 1], outputRange: [-BAR.segment, BAR.width] });
  return <Animated.View style={[s.root, { opacity: fade }]} onLayout={onLayout} accessibilityRole="progressbar"
    accessibilityLabel={`${BOOT_COPY.wordmark}, ${BOOT_COPY.loading}`} accessibilityState={{ busy: true }}>
    <StatusBar style="light" />
    {/* 아이콘은 화면 한가운데(네이티브 스플래시와 같은 자리·크기). 글자는 그 아래에 따로 놓아 아이콘이 움직이지 않는다. */}
    <Image accessible={false} source={ICON} style={s.icon} contentFit="contain" />
    <Animated.View style={[s.copy, { opacity: reveal, transform: [{ translateY: rise }] }]}>
      <Text accessible={false} style={[s.wordmark, { letterSpacing: fontScale > 1.3 ? 4 : 6 }]} maxFontSizeMultiplier={1.6}>{BOOT_COPY.wordmark}</Text>
      <Text accessible={false} style={s.slogan} maxFontSizeMultiplier={1.6}>{BOOT_COPY.slogan}</Text>
      <View style={s.track}>
        {reduceMotion ? <View style={[s.segment, { left: (BAR.width - BAR.segment) / 2 }]} />
          : <Animated.View style={[s.segment, { transform: [{ translateX: travel }] }]} />}
      </View>
    </Animated.View>
    <Animated.Text accessible={false} style={[s.campus, { opacity: reveal }]} maxFontSizeMultiplier={1.6}>{BOOT_COPY.campus}</Animated.Text>
  </Animated.View>;
}

const s = themedStyles((t) => ({
  root: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, zIndex: 100, elevation: 100, backgroundColor: BOOT_SPLASH.background, alignItems: 'center', justifyContent: 'center' },
  icon: { width: BOOT_SPLASH.iconSize, height: BOOT_SPLASH.iconSize },
  // 아이콘(200) 아래 절반 + 여백: 아이콘 그림의 아래 끝(핀 끝)에서 조금 떨어져 시작한다.
  copy: { position: 'absolute', top: '50%', marginTop: BOOT_SPLASH.iconSize / 2 + 4, left: 24, right: 24, alignItems: 'center', gap: 8 },
  wordmark: { color: t.color.onSolid, fontSize: 30, lineHeight: 36, fontWeight: '900', textAlign: 'center' },
  slogan: { color: t.color.onBrandSlogan, fontSize: 15, lineHeight: 21, fontWeight: '600', textAlign: 'center' },
  track: { width: BAR.width, height: BAR.height, marginTop: 14, borderRadius: BAR.height, backgroundColor: t.color.onBrandTrack, overflow: 'hidden' },
  segment: { position: 'absolute', top: 0, width: BAR.segment, height: BAR.height, borderRadius: BAR.height, backgroundColor: t.color.brandAccent },
  campus: { position: 'absolute', bottom: 40, left: 24, right: 24, color: t.color.onBrandCaption, fontSize: 13, lineHeight: 18, fontWeight: '600', textAlign: 'center' },
}));
