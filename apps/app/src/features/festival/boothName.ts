// 부스 이름을 화면에 보일 때 쓰는 순수 함수. React를 import하지 않는다(Node 테스트: test/boothDisplayName.test.ts).
//
// 서버 표(festival_booth_entries.title, festival_stalls.name)나 오버레이 부스 이름에 배치표 번호가 「12. HVC 주점」처럼
// 붙어 들어온 적이 있다. 번호는 날짜마다 달라 혼란스러우므로 이름에서는 떼고, 번호는 mapNumber 숫자 타일·배지로만 보인다.

/** 맨 앞의 「번호. 」 프리픽스. */
const LEADING_NUMBER = /^\s*\d+\.\s*/;
/** 오버레이의 합친 이름(「1일차 11. 20학번이즈백 · 2일차 9. 20학번이즈백」) 안의 「N일차 번호. 」. */
const DAY_NUMBER = /(\d+일차\s+)\d+\.\s*/g;

/** '12. HVC 주점' → 'HVC 주점'. 번호만 있거나 비면 원래 이름(앞뒤 공백 제거)을 그대로 돌려준다. */
export function boothDisplayName(name: string): string;
export function boothDisplayName(name: string | null | undefined): string | null;
export function boothDisplayName(name: string | null | undefined): string | null {
  if (typeof name !== 'string') return null;
  const trimmed = name.trim();
  const stripped = trimmed.replace(LEADING_NUMBER, '').replace(DAY_NUMBER, '$1').trim();
  return stripped || trimmed;
}
