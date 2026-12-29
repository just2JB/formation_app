import { useRef, type ComponentRef } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Jelly } from "@/components/Jelly";
import { APP_NAME } from "@/lib/brand";
import { usePageLayout } from "@/lib/hooks/usePageLayout";
import { colors, radius } from "@/lib/theme";
import { t } from "@/model/i18n";
import { sitFrom } from "./helper";
import { JellyBody } from "./JellyBody";
import { useHelperLook } from "./look";
import { measureNode } from "./spots";

const BODY = 48;

/** 처음 켰을 때 연습을 권하는 카드. 건너뛰면 젤리는 위 막대의 제자리로 간다 */
export function WelcomeCard({ busy, onStart, onSkip }: { busy: boolean; onStart: () => void; onSkip: () => void }) {
  const { insets } = usePageLayout();
  const { ink, figure } = useHelperLook();
  const bodyRef = useRef<ComponentRef<typeof View>>(null);
  const skip = () =>
    measureNode(bodyRef.current, (rect) => {
      sitFrom(rect);
      onSkip();
    });
  return (
    <View style={[styles.wrap, { paddingLeft: 16 + insets.left, paddingRight: 16 + insets.right, paddingBottom: 16 + insets.bottom }]}>
      <View style={styles.card}>
        <View ref={bodyRef} collapsable={false}>
          <JellyBody size={BODY} color={ink} figure={figure} />
        </View>
        <View style={styles.body}>
          <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}>
            {t("{app} 연습", { app: APP_NAME })}
          </Text>
          <Text style={styles.sub} numberOfLines={2}>
            {t("옮기기 · 인원 추가 · 여러 명 고르기 · 재생")}
          </Text>
        </View>
        <Jelly feel="chip" style={styles.button} onPress={skip} disabled={busy} accessibilityRole="button">
          <Text style={styles.text}>{t("건너뛰기")}</Text>
        </Jelly>
        <Jelly feel="chip" style={[styles.button, styles.primary]} onPress={onStart} disabled={busy} dim={busy} accessibilityRole="button">
          <Text style={[styles.text, styles.primaryText]}>{t("시작")}</Text>
        </Jelly>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: "100%", maxWidth: 520, alignSelf: "center" },
  card: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 76, paddingVertical: 12, paddingLeft: 14, paddingRight: 12, borderRadius: 22, backgroundColor: colors.surface },
  body: { flex: 1, minWidth: 0, gap: 2, paddingLeft: 6 },
  title: { color: colors.text, fontSize: 15, lineHeight: 21, fontWeight: "700" },
  sub: { color: colors.textSub, fontSize: 12, lineHeight: 17 },
  button: { height: 36, paddingHorizontal: 12, borderRadius: radius.pill, justifyContent: "center" },
  primary: { paddingHorizontal: 16, backgroundColor: colors.text },
  text: { color: colors.textSub, fontSize: 13, fontWeight: "700" },
  primaryText: { color: colors.bg },
});
