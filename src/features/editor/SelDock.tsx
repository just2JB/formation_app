import { memo, useEffect, useMemo, useState, type ReactNode } from "react";
import { Animated, Easing, Platform, ScrollView, StyleSheet, useWindowDimensions } from "react-native";
import { colors } from "@/lib/theme";

type Props = {
  open: boolean;
  /** 폰 가로(낮은 화면)에선 한 줄 띠 */
  strip: boolean;
  children: ReactNode;
};

const SLIDE_MS = 180;

/**
 * 폰: 고른 사람 메뉴를 편집기 맨 아래(재생 줄 · 타임라인 자리)에 덮어 띄우는 칸 (웹 .fmSelDock).
 * 무대 크기는 그대로라, 끄는 중에 고른 사람이 바뀌어도 무대가 줄었다 늘었다 하지 않는다.
 * 닫힐 때도 마지막 모습을 잠깐 남겨 아래로 내려가며 사라진다 (재생 줄이 툭 튀어나오지 않게).
 */
export const SelDock = memo(function SelDock({ open, strip, children }: Props) {
  const { height } = useWindowDimensions();
  const [last, setLast] = useState(children);
  const [shown, setShown] = useState(open);
  if (open && last !== children) setLast(children);
  if (open && !shown) setShown(true);

  const [anim] = useState(() => new Animated.Value(0));
  // 애니메이션 노드는 한 번만 만든다 (그릴 때마다 만들면 네이티브 쪽 연결을 매번 다시 잇는다)
  const [translateY] = useState(() => anim.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }));
  const box = useMemo(
    () => [
      strip ? styles.strip : [styles.dock, { minHeight: Math.min(240, height * 0.42), maxHeight: height * 0.62 }],
      { opacity: anim, transform: [{ translateY }] },
    ],
    [strip, height, anim, translateY],
  );
  useEffect(() => {
    const run = Animated.timing(anim, {
      toValue: open ? 1 : 0,
      duration: SLIDE_MS,
      easing: open ? Easing.out(Easing.ease) : Easing.in(Easing.ease),
      useNativeDriver: Platform.OS !== "web",
    });
    run.start(({ finished }) => {
      if (finished && !open) setShown(false);
    });
    return () => run.stop();
  }, [open, anim]);

  if (!open && !shown) return null;
  const body = open ? children : last;
  return (
    <Animated.View pointerEvents={open ? "auto" : "none"} style={box}>
      {strip ? (
        body
      ) : (
        <ScrollView bounces={false} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {body}
        </ScrollView>
      )}
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  // 아래에 붙은 둥근 칸 · 위로 번지는 그림자
  dock: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 30,
    backgroundColor: colors.bg,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    shadowColor: "#000",
    shadowOpacity: 0.5,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: -12 },
    elevation: 16,
  },
  // 52px 부터 필요한 만큼 위로
  strip: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 30,
    minHeight: 52,
    justifyContent: "center",
    backgroundColor: colors.bg,
    borderTopWidth: 1,
    borderColor: "rgba(236,236,238,0.1)",
  },
});
