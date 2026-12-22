import { GLView, type ExpoWebGLRenderingContext } from "expo-gl";
import { StyleSheet } from "react-native";
import type { GLContext } from "./scene";

export type GLSurfaceProps = {
  /** 그릴 준비가 됐다. 안드로이드는 화면이 다시 붙으면 새 그림판으로 또 불린다 */
  onReady: (gl: GLContext, canvas: HTMLCanvasElement | null) => void;
  onFail: () => void;
};

/** expo-gl 이 모르는 설정은 건너뛴다 (three.js 가 매번 불러 경고가 쌓인다) */
function quiet(gl: ExpoWebGLRenderingContext): GLContext {
  const set = gl.pixelStorei.bind(gl);
  gl.pixelStorei = (name: number, value: number | boolean) => {
    if (name === gl.UNPACK_FLIP_Y_WEBGL || name === gl.UNPACK_ALIGNMENT) set(name, value);
  };
  return gl as unknown as GLContext;
}

/** 3D 그림판 (네이티브: expo-gl) */
export function GLSurface({ onReady, onFail }: GLSurfaceProps) {
  return (
    <GLView
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      onContextCreate={(gl) => {
        try {
          onReady(quiet(gl), null);
        } catch (e) {
          console.warn("3D 보기를 시작하지 못했어요", e);
          onFail();
        }
      }}
    />
  );
}
