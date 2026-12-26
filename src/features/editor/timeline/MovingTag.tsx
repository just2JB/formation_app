import { useEffect, useState } from "react";
import { Animated, Easing, Platform, StyleSheet, Text } from "react-native";
import { colors } from "@/lib/theme";
import { t } from "@/model/i18n";

/** '이동 중' 작은 알약 (웹 .fmMovingTag: 1.2초마다 은은하게 깜빡인다) */
export function MovingTag() {
  const [a] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const step = (toValue: number) =>
      Animated.timing(a, { toValue, duration: 600, easing: Easing.inOut(Easing.ease), useNativeDriver: Platform.OS !== "web" });
    const run = Animated.loop(Animated.sequence([step(1), step(0)]));
    run.start();
    return () => run.stop();
  }, [a]);
  return (
    <Animated.View style={[styles.tag, { opacity: a.interpolate({ inputRange: [0, 1], outputRange: [1, 0.55] }) }]}>
      <Text style={styles.text}>{t("이동 중")}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  tag: { paddingVertical: 1, paddingHorizontal: 7, borderRadius: 999, backgroundColor: "rgba(236,236,238,0.1)" },
  text: { color: colors.textSub, fontSize: 11, fontWeight: "700" },
});
