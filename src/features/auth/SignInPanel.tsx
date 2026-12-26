import { openBrowserAsync } from "expo-web-browser";
import { useEffect, useState } from "react";
import { Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { wakeServer, type Provider } from "@/api/auth";
import { errorMessage, privacyUrl, termsUrl } from "@/api/client";
import { Jelly } from "@/components/Jelly";
import { useAuth } from "@/lib/account/AuthContext";
import { warmBrowser } from "@/lib/account/authReturn";
import type { PageLayout } from "@/lib/hooks/usePageLayout";
import { useSlow, WAKING } from "@/lib/hooks/useSlow";
import { colors, radius } from "@/lib/theme";
import { k, t } from "@/model/i18n";
import { DancingStage } from "./DancingStage";
import { ProviderButton } from "./ProviderButton";

const LEGAL = [
  { text: k("이용약관"), url: termsUrl },
  { text: k("개인정보 처리방침"), url: privacyUrl },
];

/** 로그인 버튼들과 무대. 로그인 화면과, 로그인하지 않은 클라우드 탭이 같이 쓴다 */
export function SignInPanel({ layout: { width, height, insets }, onDone }: { layout: PageLayout; onDone?: () => void }) {
  const { signIn } = useAuth();
  /** 넓은 화면 · 폰 가로: 무대와 버튼을 나란히 */
  const split = width >= 700;
  /** 누른 버튼. waking: 서버를 깨우는 중 (그 뒤에 창에서 로그인하는 시간은 서버를 기다리는 시간이 아니다) */
  const [busy, setBusy] = useState<{ provider: Provider; waking: boolean } | null>(null);
  const slow = useSlow(busy?.waking ?? false);
  const [error, setError] = useState<string | null>(null);
  /** iOS 에서는 늘 둔다 (App Store 심사 지침 4.8). 다른 곳에서는 서버에 키를 넣은 뒤에만 */
  const [apple, setApple] = useState(Platform.OS === "ios");
  const providers: Provider[] = apple ? ["kakao", "google", "apple"] : ["kakao", "google"];

  useEffect(() => {
    // 버튼을 누르기 전에 잠든 서버도, 창을 띄울 브라우저도 깨워 둔다
    wakeServer().then(
      (ready) => ready.includes("apple") && setApple(true),
      () => {},
    );
    return warmBrowser();
  }, []);

  const start = async (provider: Provider) => {
    setBusy({ provider, waking: true });
    setError(null);
    let done = false;
    try {
      await wakeServer();
      setBusy({ provider, waking: false });
      done = await signIn(provider);
    } catch (e) {
      setError(errorMessage(e, t("로그인하지 못했어요.")));
    }
    setBusy(null);
    if (done) onDone?.();
  };

  const stage = <DancingStage style={split ? styles.stageSide : [styles.stageTop, { height: Math.min(300, Math.max(160, height * 0.3)) }]} />;
  return (
    <View style={[styles.page, split && styles.pageSplit, { paddingLeft: 16 + insets.left, paddingRight: 16 + insets.right, paddingBottom: insets.bottom }]}>
      {split ? stage : null}
      <ScrollView style={split ? styles.columnSide : styles.column} contentContainerStyle={styles.body} alwaysBounceVertical={false}>
        {split ? null : stage}
        <Text style={styles.title} accessibilityRole="header">
          {t("기기와 웹에서 이어서 편집")}
        </Text>
        {providers.map((provider) => (
          <ProviderButton
            key={provider}
            provider={provider}
            busy={busy?.provider === provider}
            disabled={busy !== null}
            onPress={() => void start(provider)}
          />
        ))}
        {error ? (
          <Text style={styles.error} accessibilityRole="alert">
            {error}
          </Text>
        ) : null}
        {slow ? (
          <Text style={styles.note} accessibilityLiveRegion="polite">
            {t(WAKING)}
          </Text>
        ) : null}
        <View style={styles.legal}>
          {LEGAL.map(({ text, url }) => (
            <Jelly key={String(text)} feel="chip" accessibilityRole="link" onPress={() => void openBrowserAsync(url())}>
              <Text style={styles.link}>{t(text)}</Text>
            </Jelly>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
  pageSplit: { flexDirection: "row", alignItems: "stretch", gap: 16 },
  stageSide: { flex: 1, marginBottom: 16, borderRadius: radius.lg },
  stageTop: { width: "100%", marginBottom: 16, borderRadius: radius.lg },
  column: { flex: 1 },
  columnSide: { flex: 1, maxWidth: 440 },
  body: { flexGrow: 1, justifyContent: "center", alignSelf: "center", width: "100%", maxWidth: 440, paddingVertical: 8, gap: 12 },
  title: { marginBottom: 8, color: colors.text, fontSize: 20, lineHeight: 28, fontWeight: "700", textAlign: "center" },
  error: { color: colors.danger, fontSize: 14, lineHeight: 20, textAlign: "center" },
  note: { color: colors.textSub, fontSize: 13, textAlign: "center" },
  legal: { flexDirection: "row", justifyContent: "center" },
  link: { paddingVertical: 12, paddingHorizontal: 8, color: colors.textSub, fontSize: 13 },
});
