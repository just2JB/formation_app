import Constants from "expo-constants";
import { useRouter } from "expo-router";
import { openBrowserAsync } from "expo-web-browser";
import { useRef, type ComponentRef } from "react";
import { Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { contactUrl, privacyUrl, termsUrl } from "@/api/client";
import { PageHeader } from "@/components/PageHeader";
import { APP_NAME } from "@/lib/brand";
import { HelperSeat } from "@/features/helper/HelperSeat";
import { SpotScroll } from "@/features/helper/HelperWindow";
import { useJob } from "@/lib/hooks/useJob";
import { usePageLayout } from "@/lib/hooks/usePageLayout";
import { useSlow, WAKING } from "@/lib/hooks/useSlow";
import { colors, PAGE } from "@/lib/theme";
import { t } from "@/model/i18n";
import { AccessGroup } from "./AccessGroup";
import { AccountGroup } from "./AccountGroup";
import { BrandMark } from "./BrandMark";
import { HelperGroup } from "./HelperGroup";
import { LanguageGroup } from "./LanguageGroup";
import { SettingsGroup, SettingsRow } from "./SettingsGroup";
import { StorageGroup } from "./StorageGroup";

const isNative = Platform.OS !== "web";
const openWeb = (url: () => string) => () => void openBrowserAsync(url());

export function SettingsScreen() {
  const router = useRouter();
  const { insets } = usePageLayout();
  const { busy, doing, run } = useJob();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const slow = useSlow(doing != null);
  return (
    <>
      <PageHeader title={t("설정")} doing={doing && slow ? t(WAKING) : doing} max={PAGE.narrow}>
        <HelperSeat spot="seat-settings" />
      </PageHeader>
      <SpotScroll scroll={scrollRef}>
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={[
            styles.page,
            { paddingLeft: PAGE.pad + insets.left, paddingRight: PAGE.pad + insets.right, paddingBottom: 40 + insets.bottom },
          ]}
        >
          <AccountGroup busy={busy} run={run} />
          <LanguageGroup />
          <HelperGroup busy={busy} run={run} />
          {isNative ? <AccessGroup /> : null}
          {isNative ? <StorageGroup /> : null}
          <SettingsGroup title={t("정보")}>
            <SettingsRow label={t("개인정보 처리방침")} to="web" onPress={openWeb(privacyUrl)} />
            <SettingsRow label={t("이용약관")} to="web" onPress={openWeb(termsUrl)} />
            <SettingsRow label={t("오픈소스 라이선스")} to="screen" onPress={() => router.push("/licenses")} />
            <SettingsRow label={t("문의")} to="web" onPress={openWeb(contactUrl)} />
          </SettingsGroup>
          <View style={styles.foot}>
            <BrandMark size={28} color={colors.textMuted} />
            <Text style={styles.version}>
              {APP_NAME} {Constants.expoConfig?.version}
            </Text>
          </View>
        </ScrollView>
      </SpotScroll>
    </>
  );
}

const styles = StyleSheet.create({
  page: { width: "100%", maxWidth: PAGE.narrow, alignSelf: "center", paddingTop: 4, gap: 24 },
  foot: { alignItems: "center", gap: 8, paddingTop: 8 },
  version: { color: colors.textMuted, fontSize: 13 },
});
