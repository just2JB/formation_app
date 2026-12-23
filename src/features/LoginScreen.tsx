import { useRouter } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, Text } from "react-native";
import type { Provider } from "@/api/auth";
import { errorMessage } from "@/api/client";
import { ProviderButton } from "@/components/ProviderButton";
import { useAuth } from "@/lib/AuthContext";
import { colors } from "@/lib/theme";
import { useBarInsets } from "@/lib/useKeyboardInset";

const PROVIDERS: Provider[] = ["kakao", "google"];

/** 클라우드를 쓸 때만 여는 로그인. 끝나면 보던 화면으로 돌아간다 */
export default function LoginScreen() {
  const router = useRouter();
  const { signIn } = useAuth();
  const bars = useBarInsets();
  const [busy, setBusy] = useState<Provider | null>(null);
  const [error, setError] = useState<string | null>(null);

  const start = async (provider: Provider) => {
    setBusy(provider);
    setError(null);
    let done = false;
    try {
      done = await signIn(provider);
    } catch (e) {
      setError(errorMessage(e, "로그인하지 못했어요."));
    }
    setBusy(null);
    if (!done) return;
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };

  return (
    <ScrollView style={[styles.screen, { marginBottom: bars.bottom }]} contentContainerStyle={styles.body}>
      <Text style={styles.sub}>
        대형을 클라우드에 올려 두고 다른 기기와 웹에서도 편집할 수 있어요. 기기에 저장한 대형은 로그인하지 않아도 쓸 수 있어요.
      </Text>
      {PROVIDERS.map((provider) => (
        <ProviderButton
          key={provider}
          provider={provider}
          busy={busy === provider}
          disabled={busy !== null}
          onPress={() => void start(provider)}
        />
      ))}
      {error ? (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      ) : null}
      {busy ? <Text style={styles.note}>한동안 쓰지 않은 서버는 깨어나는 데 1분쯤 걸릴 수 있어요.</Text> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { flexGrow: 1, justifyContent: "center", alignSelf: "center", width: "100%", maxWidth: 440, padding: 24, gap: 12 },
  sub: { color: colors.text, fontSize: 15, lineHeight: 23, marginBottom: 12 },
  error: { color: colors.danger, fontSize: 14, lineHeight: 20 },
  note: { color: colors.textSub, fontSize: 13, lineHeight: 19, marginTop: 4 },
});
