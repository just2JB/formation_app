import { memo, useEffect, useState } from "react";
import { Animated, Platform, StyleSheet, Text } from "react-native";
import { coverEditor } from "@/features/helper/helper";
import { useEditorLayout } from "@/lib/hooks/useEditorLayout";
import { useBarInsets } from "@/lib/hooks/useKeyboardInset";
import { useReducedMotion } from "@/lib/hooks/useReducedMotion";
import { useSlow, WAKING } from "@/lib/hooks/useSlow";
import { colors } from "@/lib/theme";
import { t } from "@/model/i18n";
import { FIRST_POSE_MS, OpeningMark } from "./OpeningMark";

/** 위 막대의 높이. 그만큼 아래를 비우면 화면 한가운데에 놓인다 */
const BAR = 56;
/** 움직임 줄이기에서는 표시가 서 있기만 해서 이만큼만 보인다 */
const STILL_MS = 300;
const FADE = { toValue: 0, duration: 180, useNativeDriver: Platform.OS !== "web" };

type Props = {
  /** 서버의 답을 기다리는 중인지 */
  waiting: boolean;
  /** 이 덮개가 화면에 나왔는지 (useShown) */
  shown: boolean;
  /** 아래에 편집기를 그렸는지 */
  drawn: boolean;
};

/**
 * 대형을 여는 동안 편집기를 덮는 로딩 화면.
 * 편집기는 이 아래에서 그려지고, 다 그려지면 덮개가 걷힌다. 걷히기 시작하면 바로 편집기를 누를 수 있다.
 */
export const OpeningCover = memo(function OpeningCover({ waiting, shown, drawn }: Props) {
  const slow = useSlow(waiting);
  const still = useReducedMotion();
  const { wide } = useEditorLayout();
  const { bottom } = useBarInsets();
  const [{ seen, mark }] = useState(() => {
    const seen = new Animated.Value(1);
    // 무대가 비치기 시작하면 점이 사람들과 겹쳐 보여서, 표시는 덮개보다 먼저 사라진다
    return { seen, mark: seen.interpolate({ inputRange: [0.5, 1], outputRange: [0, 1], extrapolate: "clamp" }) };
  });
  const [posed, setPosed] = useState(false);
  const [gone, setGone] = useState(false);

  // 바로 열려도 번쩍이고 지나가지 않게, 첫 대형으로 설 때까지는 보인다
  useEffect(() => {
    if (!shown) return undefined;
    const timer = setTimeout(() => setPosed(true), still ? STILL_MS : FIRST_POSE_MS);
    return () => clearTimeout(timer);
  }, [shown, still]);

  const leaving = drawn && posed;
  useEffect(() => (leaving ? undefined : coverEditor()), [leaving]);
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

  if (gone) return null;
  const words = slow ? t(WAKING) : t("대형 여는 중");
  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.cover, { opacity: seen, paddingBottom: BAR + bottom }]}
      pointerEvents={leaving ? "none" : "auto"}
    >
      <Animated.View
        style={[styles.middle, { opacity: mark }]}
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={words}
        accessibilityLiveRegion="polite"
      >
        <OpeningMark dot={wide ? 14 : 12} moving={shown && !still} />
        <Text style={styles.words}>{words}</Text>
      </Animated.View>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  cover: { alignItems: "center", justifyContent: "center", backgroundColor: colors.bg },
  middle: { alignItems: "center", gap: 18 },
  words: { color: colors.textSub, fontSize: 14, fontWeight: "500" },
});
