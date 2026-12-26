import { useMemo, useState } from "react";
import { playerQueue } from "@/model/playerQueue";
import { useShelf } from "./useShelf";

/** 트는 차례. inFolder: 폴더 안의 파일인지 */
export type Queue = { inFolder: boolean; ids: string[] };

const ALONE: Queue = { inFolder: false, ids: [] };

/** 지금 파일(now)과 같은 곳에 든 파일들을, 이 화면을 열 때(opened) 목록에 보이던 순서대로 */
export function useQueue(opened: string, now: string): Queue {
  const shelf = useShelf();
  const [seen, setSeen] = useState<{ opened: string; order: string[] } | null>(null);
  if (shelf && seen?.opened !== opened) {
    setSeen({ opened, order: [shelf.loose, ...shelf.folders.map((one) => one.items)].flat().map((item) => item.id) });
  }
  return useMemo(() => (shelf && seen ? playerQueue(shelf, seen.order, now) : ALONE), [shelf, seen, now]);
}
