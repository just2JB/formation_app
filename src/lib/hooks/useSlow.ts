import { useEffect, useState } from "react";
import { k } from "@/model/i18n";

/** 기다리는 일이 이만큼 길어졌는지. 한동안 쓰지 않은 서버가 깨어나는 동안에만 안내를 보이려고 쓴다 */
export function useSlow(waiting: boolean, afterMs = 4000) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!waiting) return undefined;
    const timer = setTimeout(() => setSlow(true), afterMs);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [waiting, afterMs]);
  return waiting && slow;
}

export const WAKING = k("서버를 깨우는 중 · 최대 1분");
