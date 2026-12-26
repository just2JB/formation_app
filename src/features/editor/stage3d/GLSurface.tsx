import { GLView, type ExpoWebGLRenderingContext, type GLViewProps } from "expo-gl";
import { StyleSheet } from "react-native";
import { t } from "@/model/i18n";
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

/** expo-gl 이 만들어 둔 그림판 (번호 → 그림판) */
const surfaces = () => (globalThis as { __EXGLContexts?: Record<string, unknown> }).__EXGLContexts;

/**
 * 안드로이드는 화면을 돌리거나 끌 때 그림판을 만들자마자 없애기도 하는데, 만들었다는 소식은 그 뒤에 온다.
 * expo-gl 은 그 소식에 오류를 내고 앱이 꺼지므로 먼저 버린다. 화면이 다시 붙으면 새 그림판으로 또 알려 온다
 */
class SafeGLView extends GLView {
  constructor(props: GLViewProps) {
    super(props);
    const onCreate = this._onSurfaceCreate;
    this._onSurfaceCreate = (event) => {
      if (surfaces()?.[event.nativeEvent.exglCtxId]) onCreate(event);
    };
  }
}

/** 그림판이 없어졌는지. 없어진 그림판은 무엇을 물어도 답하지 않는다 */
const isGone = (gl: ExpoWebGLRenderingContext) => gl.getParameter(gl.VERSION) == null;

/** 3D 그림판 (네이티브: expo-gl) */
export function GLSurface({ onReady, onFail }: GLSurfaceProps) {
  return (
    <SafeGLView
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      onContextCreate={(gl) => {
        if (isGone(gl)) return;
        try {
          onReady(quiet(gl), null);
        } catch (e) {
          // 준비하는 사이에 없어졌으면 못 쓰는 기기가 아니다
          if (isGone(gl)) return;
          console.warn(t("3D 보기를 시작하지 못했어요"), e);
          onFail();
        }
      }}
    />
  );
}
