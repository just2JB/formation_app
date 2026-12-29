import { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, { cancelAnimation, Easing, useAnimatedProps, useAnimatedReaction, useSharedValue, withRepeat, withSequence, withTiming, type SharedValue } from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";
import { scheduleOnRN } from "react-native-worklets";
import { useReducedMotion } from "@/lib/hooks/useReducedMotion";
import { colors } from "@/lib/theme";
import { CLIP_H, CLIP_W, clipStep, type Clip, type ClipLayer, type ClipTone } from "@/model/helperClips";
import { t } from "@/model/i18n";

const Shape = Animated.createAnimatedComponent(Path);

/** 그림에 쓰는 색. one ~ four 는 사람 */
const TONES: Record<ClipTone, string> = {
  floor: colors.surface2,
  edge: "rgba(236,236,238,0.26)",
  faint: "rgba(236,236,238,0.12)",
  soft: "rgba(236,236,238,0.42)",
  white: colors.text,
  one: "#ff655c",
  two: "#ffa64d",
  three: "#5cc3ff",
  four: "#6fdc9c",
  deep: "#c9423b",
  blue: colors.loop,
  ink: colors.bg,
};

type Props = {
  clip: Clip;
  width: number;
  /** 고른 단계. no 가 바뀔 때마다 그 단계의 처음으로 */
  jump: { step: number; no: number };
  /** 지금 보이는 단계 */
  onStep: (step: number) => void;
};

/** 사용법 영상 하나. 모양은 화면을 그리는 쪽이 프레임마다 정한다 (model/helperClips.js) */
export function ClipView({ clip, width, jump, onStep }: Props) {
  const still = useReducedMotion();
  const ms = useSharedValue(0);
  const { ms: length, steps, layers, words = [] } = clip;
  useEffect(() => {
    const { at, still: frame } = steps[jump.step];
    cancelAnimation(ms);
    if (still) {
      ms.set(frame);
      return undefined;
    }
    ms.set(at);
    const run = (from: number) => withTiming(length, { duration: length - from, easing: Easing.linear });
    // 고른 단계부터 끝까지 간 다음, 처음부터 되풀이한다
    ms.set(withSequence(run(at), withTiming(0, { duration: 0 }), withRepeat(run(0), -1)));
    return () => cancelAnimation(ms);
  }, [jump, length, ms, steps, still]);

  const tellRef = useRef(onStep);
  useEffect(() => {
    tellRef.current = onStep;
  }, [onStep]);
  const [tell] = useState(() => (step: number) => tellRef.current(step));
  useAnimatedReaction(
    () => clipStep({ steps }, ms.get()),
    (step, before) => {
      if (step !== before) scheduleOnRN(tell, step);
    },
  );

  const scale = width / CLIP_W;
  return (
    <View style={{ width, height: CLIP_H * scale }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden>
      <Svg width={width} height={CLIP_H * scale} viewBox={`0 0 ${CLIP_W} ${CLIP_H}`}>
        {layers.map((layer, i) => (typeof layer.d === "string" ? <Path key={i} d={layer.d} {...pen(layer)} /> : <Moving key={i} layer={layer} draw={layer.d} ms={ms} />))}
      </Svg>
      {words.map(({ text, x, y, w }) => (
        <View key={t(text)} style={[styles.word, { left: (x - w / 2) * scale, top: (y - 6) * scale, width: w * scale, height: 12 * scale }]}>
          <Text style={[styles.wordText, { fontSize: Math.min(13, 5.4 * scale) }]} allowFontScaling={false} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
            {t(text)}
          </Text>
        </View>
      ))}
    </View>
  );
}

function Moving({ layer, draw, ms }: { layer: ClipLayer; draw: (ms: number) => string; ms: SharedValue<number> }) {
  const props = useAnimatedProps(() => ({ d: draw(ms.get()) }));
  return <Shape animatedProps={props} {...pen(layer)} />;
}

const pen = ({ fill, stroke, width, dash }: ClipLayer) => ({
  fill: fill ? TONES[fill] : "none",
  stroke: stroke ? TONES[stroke] : "none",
  strokeWidth: width,
  strokeDasharray: dash,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
});

const styles = StyleSheet.create({
  word: { position: "absolute", alignItems: "center", justifyContent: "center" },
  wordText: { color: colors.text, fontWeight: "700" },
});
