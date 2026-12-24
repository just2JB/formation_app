import { useState } from "react";
import {
  alignSelection,
  defaultSpacingAnchor,
  evenSpacing,
  rotateSelection,
  selectionLineup,
  selectionSpacing,
  setSpacing,
} from "@/model/formationModel";
import type { ChoreoDoc } from "@/model/types";

export type ToolKind = "spacing" | "rotate" | "align";

type ToolState = {
  kind: ToolKind;
  /** 간격(m) 또는 회전 칸 수. 1칸 = 시계 방향 다음 사람 자리 */
  value: number;
  /** 열었을 때의 문서. 값은 늘 이 문서에 적용한다 */
  base: ChoreoDoc;
  /** 마지막으로 적용한 문서. 다른 곳에서 문서가 바뀌면(되돌리기 등) 닫힌다 */
  last: ChoreoDoc;
  /** 슬라이더를 끄는 중이면 끌기 전 문서 */
  slidFrom: ChoreoDoc | null;
  /** 열 때의 대형 · 고른 사람 */
  key: string;
  /** 간격 기준 사람 (제자리에 둔다) */
  anchor: string | null;
};

type Options = {
  doc: ChoreoDoc;
  index: number;
  ids: string[];
  /** 슬라이더를 끄는 동안. 되돌리기에는 뗄 때 한 번만 남는다 */
  onSlide: (next: ChoreoDoc) => void;
  onSlideEnd: () => void;
  /** 자리가 부드럽게 옮겨지는 바뀜 */
  onChange: (next: ChoreoDoc) => void;
  /** 다음 바뀜은 자리 이동을 부드럽게 보여 준다 */
  onAnimate: () => void;
};

/** formationModel.js 의 기본값(anchorId = null) 때문에 TS 가 null 만 받는다고 추론해서 타입만 넓힌다 */
const spaceTo = setSpacing as (doc: ChoreoDoc, index: number, ids: string[], target: number, anchorId?: string | null) => ChoreoDoc;

/** 간격 슬라이더의 눈금(0.05m)에 맞춘 지금 간격 */
const spacingNow = (doc: ChoreoDoc, index: number, ids: string[], otherwise: number) =>
  Math.round((selectionSpacing(doc, index, ids) ?? otherwise) * 20) / 20;

/** 회전 칸 수는 -n ~ n 안에서 돈다 (n칸 = 한 바퀴 = 제자리) */
function wrapSteps(steps: number, n: number) {
  let v = steps;
  while (v > n) v -= 2 * n;
  while (v < -n) v += 2 * n;
  return v;
}

function valueLabel({ kind, value }: ToolState) {
  if (kind === "spacing") return `${value.toFixed(2)}m`;
  const steps = Math.round(value);
  return steps === 0 ? "제자리" : `${steps > 0 ? "시계" : "반시계"} ${Math.abs(steps)}칸`;
}

export type SelectionTool = ReturnType<typeof useSelectionTool>;

/**
 * 고른 사람들의 세부 조절: 간격 · 회전 · 정렬 가운데 하나를 연다.
 * 슬라이더는 열었을 때의 대형에 값을 바로 적용하고, 한 번 끌기가 되돌리기 한 칸이다.
 * 대형이나 고른 사람이 바뀌었거나 다른 곳에서 문서가 바뀌면 닫힌다.
 */
export function useSelectionTool({ doc, index, ids, onSlide, onSlideEnd, onChange, onAnimate }: Options) {
  const count = ids.length;
  const key = `${index}:${ids.join(",")}`;
  const [tool, setTool] = useState<ToolState | null>(null);
  // 끄는 동안 doc 은 끌기 전 문서 그대로다 (타임라인을 다시 그리지 않으려고 편집 화면이 멈춰 둔다)
  const active = tool && tool.key === key && (tool.slidFrom ?? tool.last) === doc && count >= 2 ? tool : null;
  if (tool && !active) setTool(null);

  const toggle = (kind: ToolKind) => {
    if (active?.kind === kind) return setTool(null);
    const spacing = kind === "spacing";
    return setTool({
      kind,
      value: spacing ? spacingNow(doc, index, ids, 1) : 0,
      base: doc,
      last: doc,
      slidFrom: null,
      key,
      anchor: spacing ? defaultSpacingAnchor(doc, index, ids) : null,
    });
  };

  const applied = (t: ToolState, value: number): ChoreoDoc =>
    t.kind === "spacing" ? spaceTo(t.base, index, ids, value, t.anchor) : rotateSelection(t.base, index, ids, value);

  const slide = (value: number) => {
    if (!active) return;
    const next = applied(active, value);
    onSlide(next);
    setTool({ ...active, value, last: next, slidFrom: active.slidFrom ?? doc });
  };
  const slideEnd = () => {
    if (!active?.slidFrom) return;
    if (active.kind === "rotate") {
      // 놓으면 가장 가까운 칸(사람 자리)에 딱 맞춘다
      const value = Math.round(active.value);
      const next = applied(active, value);
      onAnimate();
      onSlide(next);
      setTool({ ...active, value, last: next, slidFrom: null });
    } else setTool({ ...active, slidFrom: null });
    onSlideEnd();
  };
  /** 단추로 값 바꾸기 */
  const setValue = (value: number) => {
    if (!active) return;
    const next = applied(active, value);
    onChange(next);
    setTool({ ...active, value, last: next });
  };
  /** 회전 한 칸: 시계(+1) · 반시계(-1) */
  const turn = (by: 1 | -1) => active && setValue(wrapSteps(Math.round(active.value) + by, count));
  /** 지금 자리에서 바꾸고, 그 자리를 새 기준으로 */
  const rebase = (next: ChoreoDoc) => {
    if (!active || next === doc) return;
    onChange(next);
    const value = active.kind === "spacing" ? spacingNow(next, index, ids, active.value) : active.value;
    setTool({ ...active, value, base: next, last: next });
  };

  return {
    active,
    label: active ? valueLabel(active) : "",
    /** 가로줄로 섰을 때만: 같은 간격이면 even, 다르면 uneven */
    lineup: active?.kind === "spacing" ? selectionLineup(doc, index, ids) : null,
    toggle,
    slide,
    slideEnd,
    setValue,
    turn,
    /** 간격 고르게 (기준 사람은 제자리) */
    evenOut: () => active && rebase(evenSpacing(doc, index, ids, active.anchor)),
    align: (mode: string) => rebase(alignSelection(doc, index, ids, mode)),
    pickAnchor: (anchor: string) => active && setTool({ ...active, anchor }),
  };
}
