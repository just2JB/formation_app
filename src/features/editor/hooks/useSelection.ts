import { useCallback, useMemo, useState } from "react";
import type { Dancer } from "@/model/types";

const NOBODY: string[] = [];
const same = (a: string[], b: string[]) => a.length === b.length && a.every((id, i) => id === b[i]);

export type Selection = ReturnType<typeof useSelection>;

/** 고른 사람들. 되돌리기로 사라진 사람은 저절로 빠진다 */
export function useSelection(dancers: Dancer[]) {
  const [picked, setPicked] = useState(NOBODY);
  /** 다중 선택: 누를 때마다 더하고 뺀다 */
  const [adding, setAdding] = useState(false);
  const ids = useMemo(() => {
    const alive = new Set(dancers.map((d) => d.id));
    const next = picked.filter((id) => alive.has(id));
    return next.length === picked.length ? picked : next;
  }, [dancers, picked]);
  // 달라지지 않았으면 같은 배열을 둔다 (무대 · 막대가 다시 그려지지 않게)
  const set = useCallback((next: string[]) => setPicked((now) => (same(now, next) ? now : next)), []);
  const clear = useCallback(() => setPicked((now) => (now.length > 0 ? NOBODY : now)), []);
  const toggleAdding = useCallback(() => setAdding((on) => !on), []);
  return useMemo(() => ({ ids, set, clear, adding, toggleAdding }), [ids, set, clear, adding, toggleAdding]);
}
