import { memo, useEffect, useMemo, useState } from "react";
import { Animated, Platform, StyleSheet, Text, View } from "react-native";
import { useBoxSize } from "@/lib/hooks/useBoxSize";
import { useEditorLayout } from "@/lib/hooks/useEditorLayout";
import { useBarInsets } from "@/lib/hooks/useKeyboardInset";
import { useReducedMotion } from "@/lib/hooks/useReducedMotion";
import { useSlow, WAKING } from "@/lib/hooks/useSlow";
import { colors } from "@/lib/theme";
import type { Preview } from "@/model/choreoShelf";
import { t } from "@/model/i18n";
import type { EditorMode } from "../types";
import { GATHER_MS, Gathering } from "./Gathering";

/** 편집기가 무대 둘레에 놓는 것들의 크기: 걷힐 때 무대가 움직여 보이지 않게 맞춰 둔다 */
const AROUND = {
  tall: { top: 45, bottom: 257, right: 0 },
  wideEdit: { top: 45, bottom: 216, right: 0 },
  widePlay: { top: 0, bottom: 231, right: 320 },
  landEdit: { top: 37, bottom: 85, right: 0 },
  landPlay: { top: 0, bottom: 55, right: 0 },
};
/** 흩어져 선 사람들이 화면 끝에서 떨어지는 만큼 · 맨 아래에 비워 두는 만큼 (서버를 깨우는 중이라는 글의 자리) */
const EDGE = 30;
const FOOT = 56;
const FADE = { toValue: 0, duration: 180, useNativeDriver: Platform.OS !== "web" };

type Props = {
  /** 무대와 첫 대형. 주소로 바로 열었으면 받을 때까지 null */
  preview: Preview | null;
  mode: EditorMode;
  /** 서버의 답을 기다리는 중인지 */
  waiting: boolean;
  /** 이 덮개가 화면에 나왔는지 (useShown) */
  shown: boolean;
  /** 아래에 편집기를 그렸는지 */
  drawn: boolean;
};

/**
 * 대형을 여는 동안 편집기를 덮는 화면: 온 화면에 흩어져 있던 사람들이 첫 대형으로 모인다.
 * 편집기는 이 아래에서 그려지고, 다 서면 덮개가 걷힌다. 걷히기 시작하면 바로 편집기를 누를 수 있다.
 */
export const OpeningCover = memo(function OpeningCover({ preview, mode, waiting, shown, drawn }: Props) {
  const slow = useSlow(waiting);
  const still = useReducedMotion();
  const { size, box } = useBoxSize();
  const [seen] = useState(() => new Animated.Value(1));
  const [stood, setStood] = useState(false);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    if (waiting || !shown) return undefined;
    const timer = setTimeout(() => setStood(true), GATHER_MS);
    return () => clearTimeout(timer);
  }, [shown, waiting]);

  const leaving = drawn && (stood || still);
  useEffect(() => {
    if (!leaving) return undefined;
    const fade = Animated.timing(seen, FADE);
    // 편집기가 화면에 나온 다음에
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => fade.start(({ finished }) => finished && setGone(true)));
    });
    return () => {
      cancelAnimationFrame(frame);
      fade.stop();
    };
  }, [leaving, seen]);

  const { open, slot, foot } = usePlaces(mode, size);
  if (gone) return null;
  return (
    <Animated.View style={[StyleSheet.absoluteFill, styles.cover, { opacity: seen }]} pointerEvents={leaving ? "none" : "auto"}>
      <View {...box} style={styles.scene} accessible accessibilityRole="progressbar" accessibilityLabel={t("대형 여는 중")}>
        {size.w > 0 ? <Gathering preview={preview} w={size.w} h={size.h} open={open} slot={slot} waiting={waiting} shown={shown} still={still} /> : null}
      </View>
      {slow ? (
        <Text style={[styles.waking, { bottom: foot }]} accessibilityLiveRegion="polite">
          {t(WAKING)}
        </Text>
      ) : null}
    </Animated.View>
  );
});

/** 덮개(w × h) 안에서 사람들이 흩어져 서는 곳(open)과 편집기의 무대가 놓일 칸(slot) */
function usePlaces(mode: EditorMode, { w, h }: { w: number; h: number }) {
  const { wide, land } = useEditorLayout();
  const bars = useBarInsets();
  const edit = mode === "edit";
  const { top, bottom, right } = land
    ? AROUND[edit ? "landEdit" : "landPlay"]
    : wide
      ? AROUND[edit ? "wideEdit" : "widePlay"]
      : AROUND.tall;
  const barLeft = land ? bars.left : 0;
  const barRight = land ? bars.right : 0;
  const barBottom = bars.bottom;
  return useMemo(() => {
    const across = w - barLeft - barRight;
    return {
      open: { x: barLeft + EDGE, y: EDGE, w: across - EDGE * 2, h: h - barBottom - EDGE - FOOT },
      slot: { x: barLeft, y: top, w: across - right, h: h - barBottom - top - bottom },
      foot: barBottom + 20,
    };
  }, [w, h, top, bottom, right, barLeft, barRight, barBottom]);
}

const styles = StyleSheet.create({
  cover: { backgroundColor: colors.bg },
  scene: { flex: 1, overflow: "hidden" },
  waking: { position: "absolute", left: 0, right: 0, color: colors.textSub, fontSize: 13, textAlign: "center" },
});
