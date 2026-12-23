import { useCallback, useEffect, useState } from "react";
import type { StageMotion } from "@/model/stageFrames";
import { createTicker } from "@/model/ticker";

/** 누른 대형으로 옮겨 가기 · 고친 자리로 옮겨 가기에 걸리는 시간 (웹 FormationEditor.jsx) */
const MOTION_MS = { jump: 350, tween: 380 };

/**
 * 멈춰 있을 때 무대의 점이 새 자리로 미끄러지는 움직임.
 * 시작할 때와 끝날 때만 화면을 다시 그리고, 그 사이는 무대가 progress 를 구독해 점만 옮긴다.
 */
export function useStageMotion() {
  const [motion, setMotion] = useState<StageMotion | null>(null);

  useEffect(() => {
    if (!motion) return undefined;
    // 첫 프레임부터 잰다: 누른 직후 화면을 그리느라 늦어져도 중간부터 튀어나오지 않는다
    let startedAt = 0;
    let raf = requestAnimationFrame(function step() {
      const now = performance.now();
      if (!startedAt) startedAt = now;
      const p = Math.min(1, (now - startedAt) / MOTION_MS[motion.kind]);
      motion.progress.set(p);
      if (p < 1) raf = requestAnimationFrame(step);
      else setMotion((m) => (m === motion ? null : m));
    });
    return () => cancelAnimationFrame(raf);
  }, [motion]);

  // 움직임마다 자기 progress 를 갖는다 (같이 쓰면 새 움직임을 그리기 전 한 프레임 동안 옛 움직임이 처음으로 돌아가 보인다)
  const jumpFrom = useCallback(
    (from: StageMotion["from"], curves: StageMotion["curves"]) =>
      setMotion({ kind: "jump", from, curves, progress: createTicker(0) }),
    [],
  );
  const tweenFrom = useCallback(
    (from: StageMotion["from"]) => setMotion({ kind: "tween", from, curves: null, progress: createTicker(0) }),
    [],
  );
  const stopMotion = useCallback(() => setMotion(null), []);

  return { motion, jumpFrom, tweenFrom, stopMotion };
}
