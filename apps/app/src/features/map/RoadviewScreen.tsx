// Campus roadview: split screen (photo ≈61% on top, mini map below with the photo's field-of-view cone, info card at
// the bottom) and a full-screen mode. The photo pick, the other-direction list and the arrow come from the pure
// roadview model (core choosePhotoForStep / photosForPoint / arrowFor), so the screen only draws them.
import { Image } from 'expo-image';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { RoutePhoto, RoutePoint } from '../../contracts.ts';
import { ArrowOverlay } from '../../photos/PhotoArrowOverlay.tsx';
import { headingLabel } from '../../photos/demoPhotoArt.ts';
import { PHOTO_LOAD_FAILED_TEXT, arrowSentence } from '../../photos/photoText.ts';
import { framePhoto, roadviewCardLine, type RoadviewFrame } from '../../photos/roadviewModel.ts';
import { turnGuide } from '../../photos/turnGuide.ts';
import { RoadviewMiniMap } from './RoadviewMiniMap.tsx';
import { theme as t } from '../../ui/theme.ts';
import { themedStyles } from '../../ui/themedStyles.ts';

/** Photo/roadview overlay colors (theme.photo). */
const p = t.photo;
/** Photo share of the split view. On a 360×800 screen this leaves ≈312dp for the mini map + the slim card (≥150dp of map above it). */
const SPLIT_PHOTO_HEIGHT = '61%';

export interface RoadviewScreenProps {
  visible: boolean;
  frames: readonly RoadviewFrame[];
  initialIndex?: number;
  /** Route line for the mini map. */
  route?: readonly RoutePoint[] | null;
  onClose: (lastIndex: number) => void;
}

export function RoadviewScreen({ visible, frames, initialIndex = 0, route = null, onClose }: RoadviewScreenProps) {
  const insets = useSafeAreaInsets();
  const start = Math.min(Math.max(0, initialIndex), Math.max(0, frames.length - 1));
  const [index, setIndex] = useState(start);
  const [chosen, setChosen] = useState<Record<string, RoutePhoto>>({});
  const [othersOpen, setOthersOpen] = useState(false);
  const [full, setFull] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => { if (visible) { setIndex(start); setChosen({}); setOthersOpen(false); setFull(false); } }, [visible, start]);

  const frame = frames[index];
  const shown = useMemo(() => (frame ? (chosen[frame.key] ? framePhoto(frame, chosen[frame.key]!) : frame.step) : null), [frame, chosen]);
  const photo = shown?.photo ?? null;
  // "앞으로 25m 직진" / "25m 직진 후 왼쪽": the route's straight run from this point plus the shown photo's own angle.
  const guide = useMemo(() => (shown?.arrow ? turnGuide(frame?.run ?? null, shown.deltaDeg ?? shown.arrow.rotateDeg) : null), [frame, shown]);
  useEffect(() => setFailed(false), [photo?.fullUrl]);
  const stops = useMemo(() => frames.map((f) => f.lngLat).filter((p): p is [number, number] => p !== null), [frames]);
  const go = (to: number) => { if (to >= 0 && to < frames.length) { setIndex(to); setOthersOpen(false); } };
  const pick = (p: RoutePhoto) => { if (frame) setChosen((c) => ({ ...c, [frame.key]: p })); };
  // A point without a photo shows the map alone, quietly (no "no photo" message); the photo returns on top at the next point
  // that has one. A photo that fails to load keeps its place and says so (PHOTO_LOAD_FAILED_TEXT).
  const hasPhoto = photo !== null;
  const split = hasPhoto && !full;
  const cardLine = frame ? roadviewCardLine(frame.place, hasPhoto) : null;
  const chrome = frame ? <>
    <View style={[s.top, { paddingTop: insets.top + 8 }]} pointerEvents="box-none">
      <RvButton label="로드뷰 닫기" onPress={() => onClose(index)}><Text style={s.btnText}>✕</Text></RvButton>
      <View style={s.titlePill} pointerEvents="none">
        <Text numberOfLines={1} style={s.titleText}>{frame.place.name}</Text>
        {frame.counter && <Text numberOfLines={1} style={s.counterText}>{frame.counter}</Text>}
      </View>
    </View>
    {frames.length > 1 && <>
      <View style={[s.side, { left: 8 }]} pointerEvents="box-none"><RvButton label="이전 단계" disabled={index === 0} onPress={() => go(index - 1)}><Text style={s.sideGlyph}>‹</Text></RvButton></View>
      <View style={[s.side, { right: 8 }]} pointerEvents="box-none"><RvButton label="다음 단계" disabled={index >= frames.length - 1} onPress={() => go(index + 1)}><Text style={s.sideGlyph}>›</Text></RvButton></View>
    </>}
  </> : null;

  return <Modal visible={visible} animationType="fade" presentationStyle="fullScreen" onRequestClose={() => (full ? setFull(false) : onClose(index))} supportedOrientations={['portrait', 'landscape']}>
    <View style={s.root}>
      {!frame || !shown ? <View style={[s.empty, { paddingTop: insets.top + 24 }]}>
        <RvButton label="로드뷰 닫기" onPress={() => onClose(0)}><Text style={s.btnText}>✕</Text></RvButton>
      </View> : <>
        {hasPhoto && <View style={[s.photoArea, full ? { flex: 1 } : { height: SPLIT_PHOTO_HEIGHT }]}>
          {!failed
            ? <Image source={{ uri: photo.fullUrl }} placeholder={{ uri: photo.thumbUrl }} contentFit={full ? 'contain' : 'cover'} cachePolicy="memory-disk" style={s.fill}
              onError={() => setFailed(true)} accessibilityLabel={`${frame.place.name}, ${headingLabel(photo.heading_deg)} 방향 사진`} />
            : <View style={[s.fill, s.noPhoto]}><Text style={s.emptyText}>{PHOTO_LOAD_FAILED_TEXT}</Text></View>}
          {shown.arrow && <ArrowOverlay arrow={shown.arrow} guide={guide} />}
          {chrome}

          <View style={s.bottomBar} pointerEvents="box-none">
            <View style={{ flex: 1, gap: 8 }} pointerEvents="box-none">
              {othersOpen && <ScrollView horizontal contentContainerStyle={s.dirRow} accessibilityLabel="이 지점 다른 방향 사진 목록">
                {frame.photos.map((p) => {
                  const on = p.photoId === photo?.photoId;
                  return <Pressable key={p.photoId} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${headingLabel(p.heading_deg)} 방향 사진`} onPress={() => pick(p)} style={[s.dirChip, on && s.dirChipOn]}>
                    <Image source={{ uri: p.thumbUrl }} contentFit="cover" style={s.dirThumb} />
                    <Text style={[s.dirText, on && s.dirTextOn]}>{headingLabel(p.heading_deg)}</Text>
                  </Pressable>;
                })}
              </ScrollView>}
              {frame.photos.length > 1 && <Pressable accessibilityRole="button" accessibilityState={{ expanded: othersOpen }} accessibilityLabel={`이 지점 다른 방향 사진 ${frame.photos.length - 1}장`} onPress={() => setOthersOpen((o) => !o)} style={s.otherBtn}>
                <Text style={s.otherText}>이 지점 다른 방향 사진({frame.photos.length - 1})</Text>
              </Pressable>}
            </View>
            <RvButton label={full ? '분할 화면으로 돌아가기' : '전체화면으로 보기'} onPress={() => setFull((f) => !f)}><ExpandGlyph inward={full} /></RvButton>
          </View>
        </View>}

        {(split || !hasPhoto) && <View style={s.lower}>
          <RoadviewMiniMap lngLat={frame.lngLat} headingDeg={photo?.heading_deg ?? null} {...(photo?.hfov_deg ? { hfovDeg: photo.hfov_deg } : {})} route={route} stops={stops} label={`${frame.place.name} 미니 지도`} />
          <View style={[s.card, { marginBottom: insets.bottom + 10 }]} accessible accessibilityLiveRegion="polite">
            <View style={s.cardHead}>
              <Text style={s.cardTitle} numberOfLines={1}>{frame.place.name}</Text>
              <View style={[s.tag, frame.place.indoor ? s.tagIndoor : s.tagOutdoor]}><Text style={s.tagText}>{frame.place.indoor ? '실내' : '실외'}</Text></View>
            </View>
            {cardLine && <Text style={s.cardLine} numberOfLines={1}>{cardLine}</Text>}
            <Text style={s.cardStep}>{frame.stepText}</Text>
            {shown.arrow && <Text style={s.cardGuide}>{arrowSentence(shown.arrow, guide)}</Text>}
            {shown.badge && <Text style={s.badge}>! {shown.badge}</Text>}
          </View>
          {!hasPhoto && chrome}
        </View>}
      </>}
    </View>
  </Modal>;
}

function RvButton({ label, onPress, disabled = false, children }: { label: string; onPress: () => void; disabled?: boolean; children: ReactNode }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} hitSlop={6} onPress={onPress}
    style={({ pressed }) => [s.btn, pressed && { backgroundColor: p.pressedStrong }, disabled && { opacity: 0.3 }]}>{children}</Pressable>;
}
/** ↗↙ (expand) or ↙↗ pointing inward (back to the split view). */
function ExpandGlyph({ inward }: { inward: boolean }) {
  return <View style={{ width: 26, height: 26 }}>
    <Text style={[s.expand, { right: 0, top: -4 }]}>{inward ? '↙' : '↗'}</Text>
    <Text style={[s.expand, { left: 0, bottom: -4 }]}>{inward ? '↗' : '↙'}</Text>
  </View>;
}

const s = themedStyles(({ photo: p }) => ({
  root: { flex: 1, backgroundColor: p.darkBg },
  fill: { width: '100%', height: '100%' },
  empty: { flex: 1, paddingHorizontal: 12 },
  emptyText: { color: p.white, fontSize: 17, lineHeight: 25, textAlign: 'center' },
  noPhoto: { alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: p.darkRaised },
  photoArea: { width: '100%', backgroundColor: p.black, overflow: 'hidden' },
  top: { position: 'absolute', left: 0, right: 0, top: 0, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12 },
  titlePill: { flexShrink: 1, paddingHorizontal: 16, paddingVertical: 8, borderRadius: 22, backgroundColor: p.pill },
  titleText: { color: p.white, fontSize: 16, fontWeight: '800' },
  counterText: { color: p.darkSub, fontSize: 12, fontWeight: '600' },
  side: { position: 'absolute', top: '42%' },
  sideGlyph: { color: p.white, fontSize: 30, lineHeight: 32, fontWeight: '700' },
  bottomBar: { position: 'absolute', left: 12, right: 12, bottom: 12, flexDirection: 'row', alignItems: 'flex-end', gap: 10 },
  otherBtn: { alignSelf: 'flex-start', minHeight: 40, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 20, backgroundColor: p.pill, borderWidth: 1, borderColor: p.edge },
  otherText: { color: p.white, fontSize: 14, fontWeight: '800' },
  dirRow: { gap: 8 },
  dirChip: { width: 92, borderRadius: 10, overflow: 'hidden', borderWidth: 2, borderColor: p.edgeSoft, backgroundColor: p.pillStrong },
  dirChipOn: { borderColor: t.color.sage, borderWidth: 3 },
  dirThumb: { width: '100%', height: 56 },
  dirText: { color: p.white, fontSize: 11, fontWeight: '700', paddingHorizontal: 6, paddingVertical: 4 },
  dirTextOn: { color: p.darkAccent },
  btn: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: p.control },
  btnText: { color: p.white, fontSize: 18, fontWeight: '800' },
  expand: { position: 'absolute', color: p.white, fontSize: 18, fontWeight: '900' },
  lower: { flex: 1, backgroundColor: t.color.mapFrame },
  card: { position: 'absolute', left: 12, right: 12, bottom: 0, backgroundColor: t.color.surface, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, gap: 2, shadowColor: t.color.shadow, shadowOpacity: 0.18, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 6 },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardTitle: { flexShrink: 1, fontSize: 16, fontWeight: '900', color: t.color.text, letterSpacing: -0.3 },
  tag: { paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6 },
  // 실내·실외는 색이 아니라 글자(「실내」「실외」)로 구분한다(N2: 분류별 색 없음).
  tagIndoor: { backgroundColor: t.color.ink }, tagOutdoor: { backgroundColor: t.color.ink },
  tagText: { color: t.color.onSolid, fontSize: 11, fontWeight: '800' },
  cardLine: { fontSize: 12, color: t.color.muted, lineHeight: 16 },
  cardGuide: { fontSize: 13, color: t.color.text, fontWeight: '800', lineHeight: 17 },
  cardStep: { fontSize: 13, color: t.color.text, fontWeight: '700', lineHeight: 17 },
  badge: { alignSelf: 'flex-start', fontSize: 12, fontWeight: '800', color: p.black, backgroundColor: p.marker, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 6, overflow: 'hidden' },
}));
