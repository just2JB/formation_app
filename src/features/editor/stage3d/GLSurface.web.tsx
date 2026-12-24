import { createElement, useEffect, useRef } from "react";
import type { GLSurfaceProps } from "./GLSurface";
import type { GLContext } from "./scene";

/** 3D 그림판 (웹 빌드: 보통 canvas) */
export function GLSurface({ onReady, onFail }: GLSurfaceProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const cb = useRef({ onReady, onFail });
  cb.current = { onReady, onFail };
  useEffect(() => {
    const canvas = ref.current;
    const gl = canvas?.getContext("webgl2", { alpha: true, antialias: true });
    if (!canvas || !gl) {
      cb.current.onFail();
      return;
    }
    try {
      cb.current.onReady(gl as GLContext, canvas);
    } catch (e) {
      console.warn("3D 보기를 시작하지 못했어요", e);
      cb.current.onFail();
    }
  }, []);
  return createElement("canvas", {
    ref,
    style: { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block", pointerEvents: "none" },
  });
}
