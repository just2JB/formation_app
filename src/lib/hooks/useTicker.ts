import { useSyncExternalStore } from "react";
import type { Ticker } from "@/model/ticker";

/** pick 한 값이 바뀔 때만 다시 그린다 (예: 초가 바뀔 때만) */
export function useTicker<T extends string | number | boolean | null>(ticker: Ticker, pick: (value: number) => T): T {
  const read = () => pick(ticker.get());
  return useSyncExternalStore(ticker.subscribe, read, read);
}
