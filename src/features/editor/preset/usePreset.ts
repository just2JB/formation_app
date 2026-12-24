import { useMemo, useState } from "react";
import { presetCatalog, spotsSpacingEven } from "@/model/formationModel";
import { findPreset, placePreset } from "@/model/presetPlace";
import type { ChoreoDoc, Positions, XY } from "@/model/types";

export type PresetItem = { key: string; presetLabel: string; label?: string; spots: XY[] };
export type PresetCategory = { id: string; label: string; items: PresetItem[] };

/** 간격 (%): 100 이 프리셋 그대로 */
const PERCENT = { min: 10, max: 300, step: 10 };
const ORIGINAL = { percent: 100, gap: null };

type Options = {
  doc: Pick<ChoreoDoc, "stage" | "dancers">;
  /** 앞 대형의 자리 (고른 사람만 옮길 때는 지금 대형) */
  base: Positions;
  /** 고른 사람만 배치할 때 그 사람들. 아니면 null */
  onlyIds: string[] | null;
};

export type PresetDraft = ReturnType<typeof usePreset>;

/** 프리셋 창에서 고르고 있는 것: 참여하는 사람 · 배치 · 센터 · 간격과, 그대로 넣었을 때의 자리(positions) */
export function usePreset({ doc, base, onlyIds }: Options) {
  const { stage, dancers } = doc;
  const only = onlyIds != null;
  const [pickedIds, setPickedIds] = useState(() => dancers.map((d) => d.id));
  const [choice, setChoice] = useState<{ categoryId: string | null; itemKey: string | null }>({ categoryId: null, itemKey: null });
  const [centerPick, setCenterPick] = useState<string | null>(null);
  /** gap: 옆 사람과의 가로 간격(m). 정하면 % 대신 쓴다 */
  const [spacing, setSpacing] = useState<{ percent: number; gap: number | null }>(ORIGINAL);

  const joinedIds = useMemo(() => new Set(onlyIds ?? pickedIds), [onlyIds, pickedIds]);
  const joined = useMemo(() => dancers.filter((d) => joinedIds.has(d.id)), [dancers, joinedIds]);
  const rest = useMemo(() => dancers.filter((d) => !joinedIds.has(d.id)), [dancers, joinedIds]);
  const withSides = !only && rest.length > 0 && joined.length > 0;
  const catalog = useMemo<PresetCategory[]>(
    () => presetCatalog(joined.length, stage, { withSides }),
    [joined.length, stage, withSides],
  );
  const { item, category } = useMemo<{ item: PresetItem | null; category: PresetCategory | null }>(
    () => findPreset(catalog, choice),
    [catalog, choice],
  );
  const centerId = centerPick && joinedIds.has(centerPick) ? centerPick : null;
  const { percent, gap } = spacing;
  const positions = useMemo<Positions>(
    () => placePreset({ item, stage, base, joined, rest, centerId, spread: percent / 100, gap, only }),
    [item, stage, base, joined, rest, centerId, percent, gap, only],
  );

  const allJoined = rest.length === 0;
  return {
    only,
    joined,
    allJoined,
    isJoined: (id: string) => joinedIds.has(id),
    toggleJoined: (id: string) => setPickedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id])),
    toggleAll: () => setPickedIds(allJoined ? [] : dancers.map((d) => d.id)),

    catalog,
    item,
    category,
    pickCategory: (c: PresetCategory) => setChoice({ categoryId: c.id, itemKey: c.items[0].key }),
    pickItem: (itemKey: string) => setChoice((prev) => ({ ...prev, itemKey })),

    center: centerId ? (joined.find((d) => d.id === centerId) ?? null) : null,
    /** 무대 가운데 앞에 세울 사람. 참여하지 않는 사람이나 빈 곳(null)이면 푼다 */
    pickCenter: (id: string | null) => setCenterPick(id && joinedIds.has(id) ? id : null),

    positions,
    spacing: {
      label: gap ? `${gap}m` : `${percent}%`,
      original: percent === 100 && !gap,
      canNarrow: gap != null || percent > PERCENT.min,
      canWiden: gap != null || percent < PERCENT.max,
      step: (by: 1 | -1) =>
        setSpacing({ percent: Math.min(PERCENT.max, Math.max(PERCENT.min, (gap ? 100 : percent) + by * PERCENT.step)), gap: null }),
      reset: () => setSpacing(ORIGINAL),
      gap,
      setGap: (next: number | null) => setSpacing((prev) => ({ ...prev, gap: next })),
      /** 옆 사람과의 간격이 고른 배치만 가로 간격을 정할 수 있다 */
      even: item != null && spotsSpacingEven(item.spots),
    },
  };
}
