import { useCallback, useRef, useState } from "react";
import { errorMessage } from "@/api/client";
import { tell } from "../dialogs";

/** 하는 중이라고 보일 말. null 이면 감춘다: 브라우저 창이나 물음이 떠 있어 사람을 기다린다 */
type Doing = string | null;
export type RunJob = (job: (say: (doing: Doing) => void) => Promise<void>, failText: string, doing?: string) => Promise<void>;

/** 한 번에 하나씩: 하는 동안 버튼을 잠그고, 안 되면 까닭을 알린다. doing: 오래 걸리는 일이면 그동안 보일 말. 도중에 바꾸려면 say */
export function useJob() {
  const [job, setJob] = useState<{ doing: Doing } | null>(null);
  const running = useRef(false);
  const run = useCallback<RunJob>(async (work, failText, doing) => {
    if (running.current) return;
    running.current = true;
    setJob({ doing: doing ?? null });
    try {
      await work((now) => setJob({ doing: now }));
    } catch (error) {
      tell(errorMessage(error, failText));
    } finally {
      running.current = false;
      setJob(null);
    }
  }, []);
  return { busy: job != null, doing: job?.doing ?? null, run };
}
