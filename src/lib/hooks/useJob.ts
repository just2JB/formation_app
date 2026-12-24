import { useCallback, useRef, useState } from "react";
import { errorMessage } from "@/api/client";
import { tell } from "../dialogs";

export type RunJob = (job: () => Promise<void>, failText: string, doing?: string) => Promise<void>;

/** 한 번에 하나씩: 하는 동안 버튼을 잠그고, 안 되면 까닭을 알린다. doing: 오래 걸리는 일이면 그동안 보일 말 */
export function useJob() {
  const [job, setJob] = useState<{ doing: string | null } | null>(null);
  const running = useRef(false);
  const run = useCallback<RunJob>(async (work, failText, doing) => {
    if (running.current) return;
    running.current = true;
    setJob({ doing: doing ?? null });
    try {
      await work();
    } catch (error) {
      tell(errorMessage(error, failText));
    } finally {
      running.current = false;
      setJob(null);
    }
  }, []);
  return { busy: job != null, doing: job?.doing ?? null, run };
}
