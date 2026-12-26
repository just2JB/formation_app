import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AppState, PixelRatio, Platform, StyleSheet, Text, View, type LayoutChangeEvent, type ViewStyle } from "react-native";
import type { Texture } from "three";
import { useEvent } from "@/lib/hooks/useEvent";
import { usePan } from "@/lib/hooks/usePan";
import { colors } from "@/lib/theme";
import { t } from "@/model/i18n";
import { useFlash, type Flash } from "../stage/useStageFrame";
import type { AtlasMap } from "./crowd";
import { GLSurface } from "./GLSurface";
import { RingPanel } from "./RingPanel";
import { StageScene, type GLContext } from "./scene";
import { stageTexts } from "./stageMesh";
import { TextAtlas } from "./TextAtlas";
import type { AreaMark, Formation3DProps } from "./types";
import { createViewGestures } from "./viewGestures";

const NO_IDS: string[] = [];

/** 장면을 버린다. 그림판이 먼저 사라졌으면(안드로이드) 정리 명령이 실패할 수 있다 */
function drop(scene: StageScene | null) {
  try {
    scene?.dispose();
  } catch {
    /* 그림판과 함께 이미 사라졌다 */
  }
}

/** 3D 보기: 무대 위 인원을 사람 모양으로 세워 본다. 무대를 돌려 봐도 3D 는 늘 앞(관객 쪽)에서 본다 */
const Formation3D = memo(function Formation3D(props: Formation3DProps) {
  const { stage, dancers, frames, selectedIds, ghost, curves, nextGhost, nextFrom, nextCurves, facingRing, facingPanel, flash } = props;
  const handles = Boolean(props.onCurveMove);

  const sceneRef = useRef<StageScene | null>(null);
  const sizeRef = useRef({ w: 0, h: 0 });
  const [failed, setFailed] = useState(false);

  /* ───────── 장면에 값 넣기 ───────── */

  const applyStage = useEvent(() => sceneRef.current?.setStage(stage));
  const applyPeople = useEvent(() => sceneRef.current?.setPeople(dancers, frames.get().positions, selectedIds));
  const applyRing = useEvent(() =>
    sceneRef.current?.setRing(facingRing?.ids ?? null, facingRing?.facing ?? null, frames.get().positions),
  );
  const applyTrails = useEvent(() =>
    sceneRef.current?.setTrails({
      dancers,
      positions: frames.get().positions,
      ghost: ghost ?? null,
      curves: curves ?? null,
      nextGhost: nextGhost ?? null,
      nextFrom: nextFrom ?? null,
      nextCurves: nextCurves ?? null,
      handles,
    }),
  );
  const applySize = useEvent(() => {
    const { w, h } = sizeRef.current;
    const ratio = Platform.OS === "web" ? Math.min(2, PixelRatio.get()) : PixelRatio.get();
    if (w > 0 && h > 0) sceneRef.current?.resize(w, h, ratio);
  });
  /** 재생 · 이동 중 한 프레임. 동선은 지금 자리에서 시작하거나 끝나는 것만 (이동 중 동선은 출발 → 도착이라 그대로) */
  const applyFrame = useEvent(() => {
    applyPeople();
    applyRing();
    if (ghost || (nextGhost && !nextFrom)) applyTrails();
    sceneRef.current?.flush();
  });

  // 무대는 값이 같으면 다시 만들지 않는다 (사람을 옮겨도 문서가 새로 만들어진다)
  const stageKey = useMemo(() => JSON.stringify(stage), [stage]);
  const ringIds = facingRing?.ids ?? NO_IDS;
  const ringFacing = facingRing?.facing ?? null;
  useLayoutEffect(() => void applyStage(), [applyStage, stageKey]);
  useLayoutEffect(() => void applyPeople(), [applyPeople, dancers, frames, selectedIds, stageKey]);
  useLayoutEffect(
    () => void applyTrails(),
    [applyTrails, dancers, frames, ghost, curves, nextGhost, nextFrom, nextCurves, handles, stageKey],
  );
  useLayoutEffect(() => void applyRing(), [applyRing, ringIds, ringFacing, frames, stageKey]);
  // 위에서 넣은 값을 한 번에 그린다 (바뀐 게 없으면 아무 일도 안 한다)
  useLayoutEffect(() => sceneRef.current?.flush());
  useLayoutEffect(() => {
    let shown = frames.get().positions;
    return frames.subscribe(() => {
      const { positions } = frames.get();
      if (positions === shown) return;
      shown = positions;
      applyFrame();
    });
  }, [applyFrame, frames]);

  /* ───────── 글자 그림판: 이름 · 인원수 · 무대 숫자가 바뀔 때만 다시 ───────── */

  const textKey = useMemo(
    () => JSON.stringify([[...new Set([...stageTexts(stage), ...dancers.map((d) => d.name)])], dancers.length]),
    [stage, dancers],
  );
  const [labels, numbers] = useMemo(() => JSON.parse(textKey) as [string[], number], [textKey]);
  // 그림판이 새로 만들어지면(안드로이드) 글자도 다시 올린다
  const [surface, setSurface] = useState(0);
  const wanted = `${surface}|${textKey}`;
  const [made, setMade] = useState("");
  const onAtlas = useEvent((texture: Texture, map: AtlasMap) => {
    const scene = sceneRef.current;
    if (scene) {
      scene.setAtlas(texture, map, wanted);
      applyPeople();
      applyTrails();
    } else texture.dispose();
    setMade(wanted);
  });

  /* ───────── 그림판 준비 · 정리 ───────── */

  const followRef = useRef<(() => void) | null>(null);
  const boxOf = useEvent(() => {
    const box = sceneRef.current?.ringBox();
    return box ? { box, host: sizeRef.current } : null;
  });
  const onReady = useEvent((gl: GLContext, canvas: HTMLCanvasElement | null) => {
    drop(sceneRef.current);
    const scene = new StageScene(gl, canvas);
    sceneRef.current = scene;
    scene.afterFrame = () => followRef.current?.();
    applySize();
    applyStage();
    applyPeople();
    applyTrails();
    applyRing();
    setSurface((n) => n + 1);
  });
  const onFail = useEvent(() => setFailed(true));
  const onLayout = (e: LayoutChangeEvent) => {
    const { width: w, height: h } = e.nativeEvent.layout;
    sizeRef.current = { w, h };
    applySize();
  };
  useEffect(() => {
    const sub = AppState.addEventListener("change", (s) => sceneRef.current?.setPaused(s === "background"));
    return () => {
      sub.remove();
      drop(sceneRef.current);
      sceneRef.current = null;
    };
  }, []);

  /* ───────── 손짓 ───────── */

  const [area, setArea] = useState<AreaMark>(null);
  const getScene = useEvent(() => sceneRef.current);
  const getProps = useEvent(() => props);
  const getSize = useEvent(() => sizeRef.current);
  const [gestures] = useState(() => createViewGestures(getScene, getProps, getSize, setArea));
  const pan = usePan(gestures.pan);
  useEffect(() => gestures.dispose, [gestures]);
  /** 웹 빌드: 마우스 휠로 확대 */
  const onWheel = useEvent((e: { deltaY: number }) => sceneRef.current?.zoom(Math.pow(0.95, e.deltaY * 0.01)));

  if (failed) {
    return (
      <View style={[styles.wrap, styles.center]}>
        <Text style={styles.fail}>{t("이 기기에서는 3D 보기를 쓸 수 없어요")}</Text>
      </View>
    );
  }
  return (
    <View style={styles.wrap} onLayout={onLayout}>
      <GLSurface onReady={onReady} onFail={onFail} />
      {surface > 0 && made !== wanted ? <TextAtlas key={wanted} labels={labels} numbers={numbers} onReady={onAtlas} /> : null}
      <View
        style={[StyleSheet.absoluteFill, WEB_NO_SELECT]}
        accessibilityLabel={t("3D 무대")}
        {...pan}
        {...(Platform.OS === "web" ? ({ onWheel } as object) : null)}
      />
      {area && "armed" in area ? (
        <View style={[styles.armed, { left: area.armed.x - 22, top: area.armed.y - 22 }]} pointerEvents="none" />
      ) : null}
      {area && "from" in area ? (
        <View
          pointerEvents="none"
          style={[
            styles.area,
            {
              left: Math.min(area.from.x, area.to.x),
              top: Math.min(area.from.y, area.to.y),
              width: Math.abs(area.from.x - area.to.x),
              height: Math.abs(area.from.y - area.to.y),
            },
          ]}
        />
      ) : null}
      {facingRing && facingPanel ? (
        <RingPanel boxOf={boxOf} followRef={followRef}>
          {facingPanel}
        </RingPanel>
      ) : null}
      {flash ? <FlashBorder flash={flash} /> : null}
    </View>
  );
});

function FlashBorder({ flash }: { flash: Flash }) {
  return useFlash(flash) ? <View style={styles.flash} pointerEvents="none" /> : null;
}

const WEB_NO_SELECT =
  Platform.OS === "web" ? ({ touchAction: "none", userSelect: "none", cursor: "grab" } as unknown as ViewStyle) : null;

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg, overflow: "hidden" },
  center: { alignItems: "center", justifyContent: "center" },
  fail: { color: colors.textMuted, fontSize: 14 },
  armed: {
    position: "absolute",
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: colors.accent,
    backgroundColor: "rgba(242, 242, 243, 0.15)",
  },
  area: {
    position: "absolute",
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.accent,
    backgroundColor: "rgba(242, 242, 243, 0.12)",
  },
  flash: { ...StyleSheet.absoluteFill, borderWidth: 3, borderColor: colors.text },
});

export default Formation3D;
