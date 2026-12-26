import Ionicons from "@expo/vector-icons/Ionicons";
import { memo, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { Animated, Easing, Platform, Pressable, StyleSheet, View, type LayoutChangeEvent, type ViewStyle } from "react-native";
import { colors } from "@/lib/theme";
import { t } from "@/model/i18n";
import { FOLD_HANDLE_H } from "./hooks/useLandscape";
import { DismissZone } from "./ui/DismissZone";

type Props = {
  /** 고른 사람 띠가 떠 있는 동안: 서서히 감추고 누름도 받지 않는다 */
  hidden: boolean;
  /** 아래에서 띄울 거리 (재생 줄의 높이) */
  bottom: number;
  folded: boolean;
  onToggleFold: () => void;
  /** 타임라인의 높이가 정해지거나 바뀌면 */
  onHeight: (height: number) => void;
  onDismiss: () => void;
  children: ReactNode;
};

const EASE = Easing.bezier(0.25, 0.1, 0.25, 1);
// react-native-web 은 pointerEvents "none" 안의 "box-none" 자식이 다시 눌리므로, 다 사라지면 웹에선 아예 감춘다
const WEB_HIDDEN = Platform.OS === "web" ? ({ visibility: "hidden" } as unknown as ViewStyle) : null;

/** 폰 가로: 재생 줄 바로 위에 떠 있는 타임라인. 접으면 아래로 숨고 손잡이만 남는다 (웹 .fmTlDock) */
export const TimelineDock = memo(function TimelineDock({
  hidden,
  bottom,
  folded,
  onToggleFold,
  onHeight,
  onDismiss,
  children,
}: Props) {
  // 접힘(0~1) × 타임라인 높이만큼 아래로 내려 재생 줄 뒤로 숨긴다. 노드는 한 번만 만든다
  const [fold] = useState(() => new Animated.Value(folded ? 1 : 0));
  const [height] = useState(() => new Animated.Value(0));
  const [slide] = useState(() => ({ transform: [{ translateY: Animated.multiply(fold, height) }] }));
  useEffect(() => {
    const run = Animated.timing(fold, {
      toValue: folded ? 1 : 0,
      duration: 240,
      easing: EASE,
      useNativeDriver: Platform.OS !== "web",
    });
    run.start();
    return () => run.stop();
  }, [folded, fold]);
  const onLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const h = e.nativeEvent.layout.height;
      height.setValue(h);
      onHeight(Math.round(h));
    },
    [height, onHeight],
  );

  const [shade] = useState(() => new Animated.Value(hidden ? 0 : 1));
  const [gone, setGone] = useState(hidden);
  if (gone && !hidden) setGone(false);
  const box = useMemo(() => [styles.dock, { bottom, opacity: shade }, gone ? WEB_HIDDEN : null], [bottom, shade, gone]);
  useEffect(() => {
    const run = Animated.timing(shade, {
      toValue: hidden ? 0 : 1,
      duration: 200,
      easing: EASE,
      useNativeDriver: Platform.OS !== "web",
    });
    run.start(({ finished }) => {
      if (finished && hidden) setGone(true);
    });
    return () => run.stop();
  }, [hidden, shade]);

  return (
    <Animated.View style={box} pointerEvents={hidden ? "none" : "box-none"} aria-hidden={hidden}>
      <Animated.View style={slide} pointerEvents="box-none">
        <View style={styles.handleRow} pointerEvents="box-none">
          <DismissZone onDismiss={onDismiss}>
            <Pressable
              style={styles.handle}
              onPress={onToggleFold}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={folded ? t("타임라인 올리기") : t("타임라인 내리기")}
              accessibilityState={{ expanded: !folded }}
            >
              <Ionicons name={folded ? "chevron-up" : "chevron-down"} size={14} color={colors.textSub} />
            </Pressable>
          </DismissZone>
        </View>
        <DismissZone onDismiss={onDismiss}>
          <View style={styles.body} onLayout={onLayout} aria-hidden={folded}>
            {children}
          </View>
        </DismissZone>
      </Animated.View>
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  dock: { position: "absolute", left: 0, right: 0, zIndex: 20, overflow: "hidden" },
  handleRow: { height: FOLD_HANDLE_H, alignItems: "center", justifyContent: "flex-end" },
  // 위만 둥글게 · 옅은 테두리 (아래 없음)
  handle: {
    width: 52,
    height: FOLD_HANDLE_H,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: "rgba(236,236,238,0.08)",
    borderTopLeftRadius: 10,
    borderTopRightRadius: 10,
    backgroundColor: "rgba(11,11,12,0.9)",
  },
  body: { borderTopWidth: 1, borderColor: "rgba(236,236,238,0.08)", backgroundColor: "rgba(11,11,12,0.9)" },
});
