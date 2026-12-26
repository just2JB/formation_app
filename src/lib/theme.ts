/**
 * FormPlay 웹(`styles/06-theme.css`)의 심플 흑백 테마 그대로 이식.
 * 색을 빼고 흑백 대비로만: 강조는 흰색 바탕 + 검정 글씨, 바탕은 회색 단계.
 * 의미 색만 예외: 메모 점(빨강), 구간 반복(하늘), 박자 켜짐(초록), 템포 마커(보라).
 */
export const colors = {
  bg: "#0b0b0c",
  surface: "#18181a",
  surface2: "#232326",
  /** 고른 탭의 표시. 움직이는 것이 보이게 조금 더 밝다 */
  surface3: "#303034",
  border: "#3a3a3f",
  borderSub: "rgba(236, 236, 238, 0.12)",
  text: "#f2f2f3",
  textSub: "#9b9ba2",
  textMuted: "#71717a",
  accent: "#f2f2f3",
  danger: "#ef4444",
  /** 흰 글자를 얹는 빨간 바탕. 글자가 읽히게 danger 보다 조금 어둡다 */
  dangerFill: "#dc2626",
  ok: "#16a34a",
  loop: "#38bdf8",
  tempo: "#a78bfa",
  stage: "#151517",
  stageOutline: "rgba(255, 255, 255, 0.45)",
  stageGrid: "rgba(255, 255, 255, 0.07)",
  stageCenter: "rgba(255, 255, 255, 0.18)",
  stageLine: "rgba(255, 255, 255, 0.18)",
  floor: "#111113",
};

export const radius = { sm: 8, md: 12, lg: 16, pill: 999 };

/** 탭 화면의 좌우 여백과 가장 넓을 때의 폭. narrow: 한 줄씩 읽는 화면 (설정 · 휴지통) */
export const PAGE = { pad: 16, max: 1200, narrow: 720 };
