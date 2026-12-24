import { memo, useEffect, useState } from "react";
import {
  Animated,
  Easing,
  Platform,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Svg, { Line } from "react-native-svg";
import { useReducedMotion } from "@/lib/hooks/useReducedMotion";
import { colors } from "@/lib/theme";
import { DANCER_COLORS } from "@/model/formationModel";

/** 일곱 명이 서는 대형들. 가로 120 × 세로 64 에 그렸다 (웹 LoginStage.jsx) */
const SHAPES = [
  // V
  [[24, 12], [36, 22], [48, 32], [60, 42], [72, 32], [84, 22], [96, 12]],
  // 두 줄 엇갈림
  [[30, 20], [41, 42], [52, 20], [63, 42], [74, 20], [85, 42], [96, 20]],
  // 원
  [[40, 36], [43, 18], [51, 50], [60, 10], [69, 50], [77, 18], [80, 36]],
  // 사선
  [[22, 12], [34, 18], [46, 24], [58, 30], [70, 36], [82, 42], [94, 48]],
  // 한 줄
  [[18, 32], [32, 32], [46, 32], [60, 32], [74, 32], [88, 32], [102, 32]],
];
const DOTS = [0, 1, 2, 4, 6, 7, 8].map((i) => DANCER_COLORS[i]);
const COUNT = SHAPES.length;
const GRID = 28;
const HOLD_MS = 1000;
const MOVE_MS = 1100;
const nativeDriver = Platform.OS !== "web";

type Size = { w: number; h: number };

/** 그림 1칸이 화면에서 몇 px 인지. 아주 큰 화면에서도 대형이 흩어져 보이지 않게 한다 */
const scaleOf = ({ w, h }: Size) => Math.min(w / 120, h / 64, 6) * 0.94;

function place([x, y]: number[], size: Size) {
  const k = scaleOf(size);
  return { x: size.w / 2 + (x - 60) * k, y: size.h / 2 + (y - 32) * k };
}

const Grid = memo(function Grid({ w, h }: Size) {
  const across = Math.floor(w / 2 / GRID);
  const down = Math.floor(h / 2 / GRID);
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
      {Array.from({ length: across * 2 + 1 }, (_, i) => w / 2 + (i - across) * GRID).map((x) => (
        <Line key={`x${x}`} x1={x} y1={0} x2={x} y2={h} stroke={colors.stageGrid} strokeWidth={1} />
      ))}
      {Array.from({ length: down * 2 + 1 }, (_, i) => h / 2 + (i - down) * GRID).map((y) => (
        <Line key={`y${y}`} x1={0} y1={y} x2={w} y2={y} stroke={colors.stageGrid} strokeWidth={1} />
      ))}
    </Svg>
  );
});

/** 로그인 화면의 무대: 점선으로 갈 길을 먼저 보이고, 그 길을 따라 다음 대형으로 움직인다. 동작 줄이기면 멈춰 있다 */
export function DancingStage({ style }: { style?: StyleProp<ViewStyle> }) {
  const [size, setSize] = useState<Size | null>(null);
  const [step, setStep] = useState(0);
  const still = useReducedMotion();
  /** 몇 번째 대형까지 갔는지 */
  const [at] = useState(() => new Animated.Value(0));
  const [trail] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (still) return undefined;
    at.setValue(step);
    trail.setValue(0);
    const moving = Animated.sequence([
      Animated.timing(trail, { toValue: 1, duration: 300, delay: HOLD_MS - 300, useNativeDriver: nativeDriver }),
      Animated.timing(at, { toValue: step + 1, duration: MOVE_MS, easing: Easing.inOut(Easing.cubic), useNativeDriver: nativeDriver }),
    ]);
    moving.start(({ finished }) => {
      if (finished) setStep((now) => (now + 1) % COUNT);
    });
    return () => moving.stop();
  }, [step, still, at, trail]);

  const onLayout = (e: LayoutChangeEvent) => {
    const { width: w, height: h } = e.nativeEvent.layout;
    setSize((now) => (now?.w === w && now.h === h ? now : { w, h }));
  };

  const inputRange = Array.from({ length: COUNT + 1 }, (_, i) => i);
  const dot = size ? Math.round(Math.max(14, Math.min(24, scaleOf(size) * 5.4))) : 0;
  return (
    <View style={[styles.stage, style]} onLayout={onLayout} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {size ? (
        <>
          <Grid {...size} />
          <Animated.View
            style={[
              StyleSheet.absoluteFill,
              { opacity: Animated.multiply(trail, at.interpolate({ inputRange: [step, step + 1], outputRange: [0.8, 0], extrapolate: "clamp" })) },
            ]}
          >
            <Svg width={size.w} height={size.h}>
              {DOTS.map((color, i) => {
                const from = place(SHAPES[step][i], size);
                const to = place(SHAPES[(step + 1) % COUNT][i], size);
                return (
                  <Line
                    key={color}
                    x1={from.x}
                    y1={from.y}
                    x2={to.x}
                    y2={to.y}
                    stroke={color}
                    strokeWidth={dot * 0.16}
                    strokeLinecap="round"
                    strokeDasharray={[0.1, dot * 0.42]}
                  />
                );
              })}
            </Svg>
          </Animated.View>
          {DOTS.map((color, i) => {
            const spots = inputRange.map((k) => place(SHAPES[k % COUNT][i], size));
            return (
              <Animated.View
                key={color}
                style={[
                  styles.dot,
                  {
                    width: dot,
                    height: dot,
                    borderRadius: dot / 2,
                    backgroundColor: color,
                    transform: [
                      { translateX: at.interpolate({ inputRange, outputRange: spots.map((p) => p.x - dot / 2) }) },
                      { translateY: at.interpolate({ inputRange, outputRange: spots.map((p) => p.y - dot / 2) }) },
                    ],
                  },
                ]}
              />
            );
          })}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { overflow: "hidden", backgroundColor: colors.stage },
  dot: { position: "absolute", left: 0, top: 0 },
});
