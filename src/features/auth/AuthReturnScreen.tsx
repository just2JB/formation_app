import { useLocalSearchParams, useRouter } from "expo-router";
import { maybeCompleteAuthSession } from "expo-web-browser";
import { useEffect, useRef } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { errorMessage } from "@/api/client";
import { useAuth } from "@/lib/account/AuthContext";
import type { ReturnParams } from "@/lib/account/authReturn";
import { tell } from "@/lib/dialogs";
import { HOME } from "@/lib/hooks/useLeave";
import { colors } from "@/lib/theme";
import { t } from "@/model/i18n";

// 웹 빌드: 이 화면은 작은 창에서 열린다. 창을 연 쪽에 주소를 넘기고 닫는다
const { type: handedOver } = maybeCompleteAuthSession();

/** 창을 연 쪽이 기다리지 않는 사이에 로그인하고 돌아왔을 때 (app/+native-intent.tsx): 이어서 마치고 홈이나 설정으로 */
export default function AuthReturnScreen() {
  const router = useRouter();
  const { ready, finishReturn } = useAuth();
  const params = useLocalSearchParams<ReturnParams>();
  const connecting = params.connect != null;
  const started = useRef(false);

  useEffect(() => {
    if (!ready || started.current || handedOver === "success") return;
    started.current = true;
    finishReturn(params)
      .catch((error) => tell(connecting ? t("연결하지 못했어요.") : t("로그인하지 못했어요."), errorMessage(error)))
      .finally(() => router.dismissTo(connecting ? "/settings" : HOME));
  }, [ready, finishReturn, params, connecting, router]);

  return (
    <View style={styles.wait}>
      <ActivityIndicator color={colors.text} />
      <Text style={styles.text} accessibilityLiveRegion="polite">
        {connecting ? t("연결하는 중이에요…") : t("로그인하는 중이에요…")}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wait: { flex: 1, alignItems: "center", justifyContent: "center", gap: 14, backgroundColor: colors.bg },
  text: { color: colors.textSub, fontSize: 14 },
});
