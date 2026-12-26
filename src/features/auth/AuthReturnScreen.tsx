import { useLocalSearchParams, useRouter } from "expo-router";
import { maybeCompleteAuthSession } from "expo-web-browser";
import { useEffect, useRef } from "react";
import { ActivityIndicator, StyleSheet } from "react-native";
import { errorMessage } from "@/api/client";
import { useAuth } from "@/lib/account/AuthContext";
import type { ReturnParams } from "@/lib/account/authReturn";
import { tell } from "@/lib/dialogs";
import { HOME } from "@/lib/hooks/useLeave";
import { colors } from "@/lib/theme";
import { t } from "@/model/i18n";

// 웹 빌드: 이 화면은 작은 창에서 열린다. 창을 연 쪽에 주소를 넘기고 닫는다
const { type: handedOver } = maybeCompleteAuthSession();

/** 로그인하러 간 사이 앱이 꺼졌다가 돌아온 주소로 켜졌을 때: 이어서 마치고 홈으로 */
export default function AuthReturnScreen() {
  const router = useRouter();
  const { ready, finishReturn } = useAuth();
  const params = useLocalSearchParams<ReturnParams>();
  const started = useRef(false);

  useEffect(() => {
    if (!ready || started.current || handedOver === "success") return;
    started.current = true;
    finishReturn(params)
      .catch((error) => tell(t("로그인하지 못했어요."), errorMessage(error)))
      .finally(() => router.dismissTo(HOME));
  }, [ready, finishReturn, params, router]);

  return <ActivityIndicator style={styles.wait} color={colors.text} />;
}

const styles = StyleSheet.create({ wait: { flex: 1, backgroundColor: colors.bg } });
