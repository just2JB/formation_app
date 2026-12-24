import Constants from "expo-constants";
import { useRouter } from "expo-router";
import { openBrowserAsync } from "expo-web-browser";
import { Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { CONTACT_URL, PRIVACY_URL, TERMS_URL } from "@/api/client";
import { PageHeader } from "@/components/PageHeader";
import { APP_NAME } from "@/lib/brand";
import { useJob } from "@/lib/hooks/useJob";
import { usePageLayout } from "@/lib/hooks/usePageLayout";
import { useSlow, WAKING } from "@/lib/hooks/useSlow";
import { colors, PAGE } from "@/lib/theme";
import { AccessGroup } from "./AccessGroup";
import { AccountGroup } from "./AccountGroup";
import { BrandMark } from "./BrandMark";
import { SettingsGroup, SettingsRow } from "./SettingsGroup";
import { StorageGroup } from "./StorageGroup";

const isNative = Platform.OS !== "web";
const openWeb = (url: string) => () => void openBrowserAsync(url);

export function SettingsScreen() {
  const router = useRouter();
  const { insets } = usePageLayout();
  const { busy, doing, run } = useJob();
  const slow = useSlow(busy);
  return (
    <>
      <PageHeader title="설정" doing={doing && slow ? WAKING : doing} max={PAGE.narrow} />
      <ScrollView
        contentContainerStyle={[
          styles.page,
          { paddingLeft: PAGE.pad + insets.left, paddingRight: PAGE.pad + insets.right, paddingBottom: 40 + insets.bottom },
        ]}
      >
        <AccountGroup busy={busy} run={run} />
        {isNative ? <AccessGroup /> : null}
        {isNative ? <StorageGroup /> : null}
        <SettingsGroup title="정보">
          <SettingsRow label="개인정보 처리방침" to="web" onPress={openWeb(PRIVACY_URL)} />
          <SettingsRow label="이용약관" to="web" onPress={openWeb(TERMS_URL)} />
          <SettingsRow label="오픈소스 라이선스" to="screen" onPress={() => router.push("/licenses")} />
          <SettingsRow label="문의" to="web" onPress={openWeb(CONTACT_URL)} />
        </SettingsGroup>
        <View style={styles.foot}>
          <BrandMark size={28} color={colors.textMuted} />
          <Text style={styles.version}>
            {APP_NAME} {Constants.expoConfig?.version}
          </Text>
        </View>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  page: { width: "100%", maxWidth: PAGE.narrow, alignSelf: "center", paddingTop: 4, gap: 24 },
  foot: { alignItems: "center", gap: 8, paddingTop: 8 },
  version: { color: colors.textMuted, fontSize: 13 },
});
