/*
 * 앱 화면용 선 아이콘. 이모지 대신 쓴다(기기마다 그림이 다르고 "AI가 만든 화면"처럼 보여서).
 * 지도 글리프(MapGlyphs.tsx)와 같이 아이콘 폰트나 SVG 없이 View만으로 그린다: 24×24 격자 위의 선(Line)·원(Ring/Dot)·
 * 사각형(Box)을 겹치고, `size`가 24가 아니면 통째로 확대·축소한다. 선 두께는 격자 기준 2(24px일 때 2px).
 */
import type { ReactNode } from 'react';
import { View, type ViewStyle } from 'react-native';

export type IconName =
  | 'bus' | 'alert' | 'info' | 'gift' | 'card' | 'ban' | 'ticket' | 'siren' | 'bag'
  | 'lock' | 'doc' | 'mail' | 'walk' | 'ramp' | 'wheelchair' | 'pin' | 'tent' | 'calendar' | 'star' | 'clock';

const W = 2;

/** 격자 좌표 (x1,y1)→(x2,y2)의 선분. 가운데를 기준으로 회전한 얇은 사각형이고 끝은 둥글다. */
function Line({ x1, y1, x2, y2, c, w = W }: { x1: number; y1: number; x2: number; y2: number; c: string; w?: number }) {
  const length = Math.hypot(x2 - x1, y2 - y1) + w;
  const angle = Math.atan2(y2 - y1, x2 - x1) * 180 / Math.PI;
  const style: ViewStyle = { position: 'absolute', left: (x1 + x2) / 2 - length / 2, top: (y1 + y2) / 2 - w / 2, width: length, height: w,
    borderRadius: w / 2, backgroundColor: c, transform: [{ rotate: `${angle}deg` }] };
  return <View style={style} />;
}
/** 속이 빈 원(중심, 반지름). */
function Ring({ cx, cy, r, c, w = W }: { cx: number; cy: number; r: number; c: string; w?: number }) {
  return <View style={{ position: 'absolute', left: cx - r, top: cy - r, width: r * 2, height: r * 2, borderRadius: r, borderWidth: w, borderColor: c }} />;
}
/** 채운 원(중심, 반지름). */
function Dot({ cx, cy, r, c }: { cx: number; cy: number; r: number; c: string }) {
  return <View style={{ position: 'absolute', left: cx - r, top: cy - r, width: r * 2, height: r * 2, borderRadius: r, backgroundColor: c }} />;
}
/** 테두리만 있는 사각형. `open`에 적은 변은 그리지 않는다(자물쇠 고리·가방 손잡이). */
function Box({ x, y, w, h, r = 2, c, open, top }: { x: number; y: number; w: number; h: number; r?: number; c: string; open?: 'bottom'; top?: boolean }) {
  return <View style={{ position: 'absolute', left: x, top: y, width: w, height: h, borderWidth: W, borderColor: c,
    ...(top ? { borderTopLeftRadius: r, borderTopRightRadius: r } : { borderRadius: r }),
    ...(open === 'bottom' ? { borderBottomWidth: 0 } : null) }} />;
}

function shapes(name: IconName, c: string): ReactNode {
  switch (name) {
    case 'bus': return <>
      <Box x={5} y={3} w={14} h={15} r={3} c={c} />
      <Line x1={6} y1={11} x2={18} y2={11} c={c} />
      <Dot cx={8.5} cy={14.5} r={1.2} c={c} /><Dot cx={15.5} cy={14.5} r={1.2} c={c} />
      <Line x1={8} y1={18} x2={8} y2={21} c={c} /><Line x1={16} y1={18} x2={16} y2={21} c={c} />
    </>;
    case 'alert': return <>
      <Line x1={12} y1={3.5} x2={21} y2={19.5} c={c} /><Line x1={21} y1={19.5} x2={3} y2={19.5} c={c} /><Line x1={3} y1={19.5} x2={12} y2={3.5} c={c} />
      <Line x1={12} y1={9.5} x2={12} y2={13.5} c={c} /><Dot cx={12} cy={16.5} r={1.2} c={c} />
    </>;
    case 'info': return <>
      <Ring cx={12} cy={12} r={9} c={c} />
      <Line x1={12} y1={11} x2={12} y2={16} c={c} /><Dot cx={12} cy={7.8} r={1.2} c={c} />
    </>;
    case 'gift': return <>
      <Box x={4} y={10} w={16} h={11} r={1.5} c={c} />
      <Box x={3} y={7} w={18} h={4} r={1.5} c={c} />
      <Line x1={12} y1={7} x2={12} y2={21} c={c} />
      <Ring cx={9.5} cy={5} r={2.2} c={c} /><Ring cx={14.5} cy={5} r={2.2} c={c} />
    </>;
    case 'card': return <>
      <Box x={3} y={5.5} w={18} h={13} r={2} c={c} />
      <Line x1={3.5} y1={10} x2={20.5} y2={10} c={c} w={2.5} />
      <Line x1={6.5} y1={14.5} x2={10} y2={14.5} c={c} />
    </>;
    case 'ban': return <>
      <Ring cx={12} cy={12} r={9} c={c} />
      <Line x1={5.8} y1={18.2} x2={18.2} y2={5.8} c={c} />
    </>;
    case 'ticket': return <>
      <Box x={3} y={6.5} w={18} h={11} r={2} c={c} />
      <Dot cx={14.5} cy={9.5} r={0.9} c={c} /><Dot cx={14.5} cy={12} r={0.9} c={c} /><Dot cx={14.5} cy={14.5} r={0.9} c={c} />
      <Line x1={6.5} y1={10.5} x2={11} y2={10.5} c={c} /><Line x1={6.5} y1={13.5} x2={10} y2={13.5} c={c} />
    </>;
    case 'siren': return <>
      <Box x={6.5} y={9} w={11} h={10} r={5.5} c={c} top open="bottom" />
      <Line x1={4} y1={19.5} x2={20} y2={19.5} c={c} />
      <Line x1={12} y1={2.5} x2={12} y2={5} c={c} />
      <Line x1={4.5} y1={6} x2={6.3} y2={7.6} c={c} /><Line x1={19.5} y1={6} x2={17.7} y2={7.6} c={c} />
      <Line x1={12} y1={13} x2={12} y2={16} c={c} />
    </>;
    case 'bag': return <>
      <Box x={4} y={8} w={16} h={12.5} r={2} c={c} />
      <Box x={8.5} y={4} w={7} h={5} r={2} c={c} top open="bottom" />
      <Line x1={4.5} y1={13} x2={19.5} y2={13} c={c} />
    </>;
    case 'lock': return <>
      <Box x={8} y={3.5} w={8} h={8.5} r={4} c={c} top open="bottom" />
      <Box x={5} y={11} w={14} h={10} r={2} c={c} />
      <Dot cx={12} cy={15.5} r={1.3} c={c} />
    </>;
    case 'doc': return <>
      <Box x={5} y={3} w={14} h={18} r={2} c={c} />
      <Line x1={8.5} y1={8.5} x2={15.5} y2={8.5} c={c} /><Line x1={8.5} y1={12} x2={15.5} y2={12} c={c} /><Line x1={8.5} y1={15.5} x2={12.5} y2={15.5} c={c} />
    </>;
    case 'mail': return <>
      <Box x={3} y={5.5} w={18} h={13} r={2} c={c} />
      <Line x1={4.5} y1={7.5} x2={12} y2={13} c={c} /><Line x1={12} y1={13} x2={19.5} y2={7.5} c={c} />
    </>;
    case 'walk': return <>
      <Dot cx={13.5} cy={4.2} r={2} c={c} />
      <Line x1={12.5} y1={8} x2={11} y2={14} c={c} />
      <Line x1={11} y1={14} x2={8} y2={20.5} c={c} />
      <Line x1={11} y1={14} x2={14} y2={16.5} c={c} /><Line x1={14} y1={16.5} x2={15} y2={20.5} c={c} />
      <Line x1={12.2} y1={9.5} x2={8.5} y2={12} c={c} /><Line x1={12.2} y1={9.5} x2={15.5} y2={12} c={c} />
    </>;
    case 'ramp': return <>
      <Line x1={3} y1={19} x2={21} y2={8} c={c} />
      <Line x1={3} y1={19} x2={21} y2={19} c={c} />
      <Line x1={21} y1={8} x2={21} y2={19} c={c} />
      <Line x1={7} y1={10} x2={12} y2={7} c={c} /><Line x1={12} y1={7} x2={10.5} y2={10} c={c} />
    </>;
    case 'wheelchair': return <>
      <Dot cx={9} cy={4} r={2} c={c} />
      <Line x1={9} y1={8} x2={9} y2={13.5} c={c} />
      <Line x1={9} y1={13.5} x2={15} y2={13.5} c={c} />
      <Line x1={15} y1={13.5} x2={18} y2={19.5} c={c} />
      <Line x1={9} y1={10.5} x2={13} y2={10.5} c={c} />
      <Ring cx={9.5} cy={16} r={5} c={c} />
    </>;
    case 'pin': return <>
      <Ring cx={12} cy={9.5} r={6.5} c={c} />
      <Line x1={7.6} y1={14.4} x2={12} y2={21} c={c} /><Line x1={16.4} y1={14.4} x2={12} y2={21} c={c} />
      <Dot cx={12} cy={9.5} r={2} c={c} />
    </>;
    case 'tent': return <>
      <Line x1={3} y1={10} x2={12} y2={4} c={c} /><Line x1={12} y1={4} x2={21} y2={10} c={c} />
      <Box x={5} y={10} w={14} h={10.5} r={1} c={c} />
      <Line x1={12} y1={14} x2={12} y2={20} c={c} />
    </>;
    case 'calendar': return <>
      <Box x={4} y={5} w={16} h={15.5} r={2} c={c} />
      <Line x1={4.5} y1={10} x2={19.5} y2={10} c={c} />
      <Line x1={8.5} y1={3} x2={8.5} y2={7} c={c} /><Line x1={15.5} y1={3} x2={15.5} y2={7} c={c} />
      <Dot cx={9} cy={14.5} r={1.1} c={c} /><Dot cx={12} cy={14.5} r={1.1} c={c} /><Dot cx={15} cy={14.5} r={1.1} c={c} />
    </>;
    case 'clock': return <>
      <Ring cx={12} cy={12} r={9} c={c} />
      <Line x1={12} y1={7} x2={12} y2={12} c={c} /><Line x1={12} y1={12} x2={15.5} y2={14} c={c} />
    </>;
    case 'star': {
      // 다섯 꼭짓점을 하나 건너 이은 별(선 다섯 개).
      const p = [0, 1, 2, 3, 4].map((i) => ({ x: 12 + 9 * Math.sin(i * 2 * Math.PI / 5), y: 12.8 - 9 * Math.cos(i * 2 * Math.PI / 5) }));
      return <>{[0, 2, 4, 1, 3].map((from, i, order) => {
        const a = p[from]!; const b = p[order[(i + 1) % 5]!]!;
        return <Line key={from} x1={a.x} y1={a.y} x2={b.x} y2={b.y} c={c} w={1.8} />;
      })}</>;
    }
  }
}

/** 선 아이콘 하나. 장식이므로 화면 읽기에서 빠진다(옆 글자가 뜻을 말한다). */
export function Icon({ name, color, size = 24 }: { name: IconName; color: string; size?: number }) {
  const scale = size / 24;
  return <View accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden pointerEvents="none"
    style={{ width: size, height: size }}>
    <View style={{ position: 'absolute', width: 24, height: 24, left: (size - 24) / 2, top: (size - 24) / 2, transform: [{ scale }] }}>{shapes(name, color)}</View>
  </View>;
}
