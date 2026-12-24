import { useMemo, useState } from "react";
import { Animated, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Path } from "react-native-svg";

type Props = {
  /** 양 끝 (useGum) */
  start: Animated.Value;
  end: Animated.Value;
  /** 멈춰 있을 때의 길이와 두께, 모서리 */
  length: number;
  thick: number;
  corner: number;
  color: string;
  /** 바탕색: 늘어난 허리를 이 색으로 파낸다 */
  ground: string;
  style?: StyleProp<ViewStyle>;
};

/** 늘이고 줄여 쓸 몸통의 원래 길이 */
const BODY = 160;
/** 0 배율은 그리지 못하는 기기가 있다 */
const NONE = 0.001;

/** 가운데로 갈수록 깊게 파인 모양 (폭 100, 깊이 100). 가장자리가 비치지 않게 바깥으로 SPILL 만큼 넘친다 */
const SPILL = 20;
const TOP = { box: `0 ${-SPILL} 100 ${100 + SPILL}`, path: "M0 -20H100V0C68 0 82 100 50 100S32 0 0 0Z" };
const BOTTOM = { box: `0 0 100 ${100 + SPILL}`, path: "M0 120H100V100C68 100 82 0 50 0S32 100 0 100Z" };

/**
 * 길게 늘어나는 알약 모양 표시 (가로로 놓인다). 폭을 바꾸면 네이티브가 혼자 움직이지 못해서,
 * 모서리가 둥근 두 끝과 늘어나는 몸통으로 나눠 옮기기와 늘이기만으로 만든다.
 */
export function Gum({ start, end, length, thick, corner, color, ground, style }: Props) {
  const [{ long, mid }] = useState(() => ({ long: Animated.subtract(end, start), mid: Animated.multiply(Animated.add(start, end), 0.5) }));
  const cap = corner * 2;
  const depth = thick / 2;
  const motion = useMemo(() => {
    const from = (inputRange: number[], outputRange: number[]) => long.interpolate({ inputRange, outputRange, extrapolate: "clamp" });
    /** 가운데에서 두 끝까지. 두 끝이 겹치면 더 다가가지 않는다 */
    const reach = long.interpolate({ inputRange: [cap, cap + 2], outputRange: [0, 1], extrapolateLeft: "clamp" });
    const scaleX = long.interpolate({ inputRange: [cap, cap + BODY], outputRange: [NONE, 1], extrapolateLeft: "clamp" });
    const waist = from([length + thick / 4, length + thick * 2.8], [NONE, 0.62]);
    /** 얕게 파일 때도 알약의 가장자리에 붙어 있게 */
    const hang = waist.interpolate({ inputRange: [0, 1], outputRange: [(depth * (100 - SPILL)) / 200, 0] });
    return {
      // 늘어나면 얇아지고, 찌그러지면 두꺼워진다
      whole: { transform: [{ translateX: mid }, { scaleX: from([cap / 2, cap], [0.5, 1]) }, { scaleY: from([length / 2, length, length + thick * 3.5], [1.2, 1, 0.72]) }] },
      head: { transform: [{ translateX: Animated.multiply(reach, -1) }] },
      tail: { transform: [{ translateX: reach }] },
      body: { transform: [{ scaleX }] },
      top: { transform: [{ scaleX }, { translateY: Animated.multiply(hang, -1) }, { scaleY: waist }] },
      bottom: { transform: [{ scaleX }, { translateY: hang }, { scaleY: waist }] },
    };
  }, [long, mid, cap, depth, length, thick]);

  const round = { width: cap, height: thick, borderRadius: corner, backgroundColor: color };
  const body = { left: corner - BODY / 2, width: BODY };
  const bite = (depth * (100 + SPILL)) / 100;
  return (
    <View style={[style, { height: thick }]} pointerEvents="none">
      <Animated.View style={[styles.part, { left: -corner, width: cap, height: thick }, motion.whole]}>
        <Animated.View style={[styles.part, round, motion.head]} />
        <Animated.View style={[styles.part, round, motion.tail]} />
        <Animated.View style={[styles.part, body, { height: thick, backgroundColor: color }, motion.body]} />
        <Animated.View style={[styles.part, body, { top: depth - bite, height: bite }, motion.top]}>
          <Bite {...TOP} color={ground} />
        </Animated.View>
        <Animated.View style={[styles.part, body, { top: depth, height: bite }, motion.bottom]}>
          <Bite {...BOTTOM} color={ground} />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

function Bite({ box, path, color }: typeof TOP & { color: string }) {
  return (
    <Svg width="100%" height="100%" viewBox={box} preserveAspectRatio="none">
      <Path d={path} fill={color} />
    </Svg>
  );
}

const styles = StyleSheet.create({ part: { position: "absolute", top: 0, left: 0 } });
