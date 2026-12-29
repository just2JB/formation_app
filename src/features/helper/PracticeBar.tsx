import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, radius } from "@/lib/theme";
import { t } from "@/model/i18n";
import { showClip } from "./helper";
import { HelperSeat } from "./HelperSeat";
import type { Practice } from "./usePractice";

/** 연습하는 동안 무대 위 도구 줄 자리에 놓는 안내 줄. 도구 줄과 높이가 같아 무대가 움직이지 않는다 */
export function PracticeBar({ practice, asleep }: { practice: Practice; asleep: boolean }) {
  const { text, note, clip, done, count, ended, finish } = practice;
  return (
    <View style={styles.bar}>
      <HelperSeat spot="seat-practice" still asleep={asleep} />
      <View style={styles.body}>
        <Text style={styles.text} numberOfLines={1} accessibilityLiveRegion="polite" adjustsFontSizeToFit minimumFontScale={0.8}>
          {t(text)}
        </Text>
        {note ? (
          <Text style={styles.note} numberOfLines={1} accessibilityLiveRegion="polite" adjustsFontSizeToFit minimumFontScale={0.8}>
            {t(note)}
          </Text>
        ) : null}
      </View>
      {clip ? (
        <Pressable style={styles.clip} onPress={() => showClip(clip)} hitSlop={6} accessibilityRole="button" accessibilityLabel={t("사용법 영상")}>
          <Ionicons name="play" size={13} color={colors.text} />
        </Pressable>
      ) : null}
      <Pressable style={[styles.button, ended && styles.primary]} onPress={finish} hitSlop={6} accessibilityRole="button">
        <Text style={[styles.buttonText, ended && styles.primaryText]}>{ended ? t("이어서 만들기") : t("건너뛰기")}</Text>
      </Pressable>
      <View style={styles.dots} accessibilityLabel={`${done} / ${count}`}>
        {Array.from({ length: count }, (_, i) => (
          <View key={i} style={[styles.dot, i < done && styles.past, i === done && styles.now]} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { height: 44, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 12 },
  body: { flex: 1, minWidth: 0 },
  text: { color: colors.text, fontSize: 14, lineHeight: 18, fontWeight: "700" },
  note: { color: colors.textSub, fontSize: 12, lineHeight: 16 },
  clip: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(236,236,238,0.07)" },
  dots: { position: "absolute", left: 12, right: 12, bottom: 0, flexDirection: "row", gap: 3 },
  dot: { flex: 1, height: 2, borderRadius: 1, backgroundColor: colors.surface3 },
  past: { backgroundColor: colors.textSub },
  now: { backgroundColor: colors.text },
  button: { height: 30, paddingHorizontal: 12, borderRadius: radius.pill, justifyContent: "center", backgroundColor: "rgba(236,236,238,0.07)" },
  buttonText: { color: colors.textSub, fontSize: 12, fontWeight: "700" },
  primary: { backgroundColor: colors.text },
  primaryText: { color: colors.bg },
});
