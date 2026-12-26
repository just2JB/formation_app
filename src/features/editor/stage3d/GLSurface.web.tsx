import { useEffect, useRef, type CSSProperties } from "react";
import { useLatest } from "@/lib/hooks/useLatest";
import { t } from "@/model/i18n";
import type { GLSurfaceProps } from "./GLSurface";
import type { GLContext } from "./scene";

/** 3D 그림판 (웹 빌드: 보통 canvas) */
export function GLSurface({ onReady, onFail }: GLSurfaceProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const callsRef = useLatest({ onReady, onFail });
  useEffect(() => {
    const canvas = canvasRef.current;
    const gl = canvas?.getContext("webgl2", { alpha: true, antialias: true });
    if (!canvas || !gl) {
      callsRef.current.onFail();
      return;
    }
    try {
      callsRef.current.onReady(gl as GLContext, canvas);
    } catch (e) {
      console.warn(t("3D 보기를 시작하지 못했어요"), e);
      callsRef.current.onFail();
    }
  }, [callsRef]);
  return <canvas ref={canvasRef} style={FILL} />;
}

const FILL: CSSProperties = { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block", pointerEvents: "none" };
