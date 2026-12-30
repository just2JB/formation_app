import { useEffect, useRef, type ComponentRef } from "react";
import { Animated, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { useSquish } from "@/lib/hooks/useSquish";
import { SETTINGS, useSavedFlag } from "@/lib/storage/useSavedSetting";
import { colors, radius } from "@/lib/theme";
import { t } from "@/model/i18n";
import { RIDER } from "@/model/ring";
import { ask, useHelper } from "./helper";
import { JellyBody } from "./JellyBody";
import { useHelperLook } from "./look";
import { measureNode, useSpot, type Spot } from "./spots";

const SEAT = RIDER;

type Props = {
  spot: Extract<Spot, `seat-${string}`>;
  /** 재생하는 동안: 눈을 감고 납작하게 엎드린다 */
  asleep?: boolean;
  /** 그리지 않는다. 물어볼 수 없는 자리(연습 줄)면 "still" */
  still?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** 젤리가 앉아 있는 자리. 누르면 물어보는 창이 열린다 */
export function HelperSeat({ spot, asleep = false, still = false, style }: Props) {
  const [on] = useSavedFlag(SETTINGS.helper);
  const out = useHelper((now) => now.out);
  const hint = useHelper((now) => now.hint);
  const { ink, figure } = useHelperLook();
  const spotRef = useSpot(on || still ? spot : null);
  const viewRef = useRef<ComponentRef<typeof View>>(null);
  const { style: squish, press, release, bounce } = useSquish("icon");
  const wasOut = useRef(out);
  useEffect(() => {
    if (wasOut.current && !out) bounce();
    wasOut.current = out;
  }, [out, bounce]);
  if (!on && !still) return null;
  return (
    <View ref={spotRef} collapsable={false} style={[styles.seat, style]}>
      {hint && spot === "seat-editor" ? (
        <View style={styles.beside} pointerEvents="none">
          <View style={styles.hint}>
            <Text style={styles.hintText} numberOfLines={1}>
              {t("물어볼 때는 여기")}
            </Text>
          </View>
        </View>
      ) : null}
      <Pressable
        ref={viewRef}
        disabled={still || out}
        onPressIn={press}
        onPressOut={release}
        onPress={() => measureNode(viewRef.current, ask)}
        hitSlop={7}
        accessibilityRole="button"
        accessibilityLabel={t("도우미에게 물어보기")}
        accessibilityElementsHidden={still}
        importantForAccessibility={still ? "no-hide-descendants" : "auto"}
        style={out && styles.gone}
      >
        <Animated.View style={[styles.body, squish]}>
          <View style={asleep && styles.asleep}>
            <JellyBody size={SEAT} color={ink} figure={figure} asleep={asleep} />
          </View>
        </Animated.View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  seat: { width: SEAT, height: SEAT },
  body: { width: SEAT, height: SEAT, transformOrigin: "50% 95%" },
  asleep: { transformOrigin: "50% 95%", transform: [{ scaleX: 1.12 }, { scaleY: 0.62 }] },
  gone: { opacity: 0 },
  /** 네이티브에서는 떠 있는 것도 담은 뷰보다 넓어지지 않아서 폭을 따로 준다 */
  beside: { position: "absolute", right: SEAT + 6, top: 2, width: 240, alignItems: "flex-end", zIndex: 5 },
  hint: { height: 26, paddingHorizontal: 10, justifyContent: "center", borderRadius: radius.pill, backgroundColor: colors.text },
  hintText: { color: colors.bg, fontSize: 12, fontWeight: "700" },
});
