import { useRouter } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import type { Account } from "@/api/client";
import { useAccountActions } from "@/features/auth/useAccountActions";
import { useAuth } from "@/lib/account/AuthContext";
import type { RunJob } from "@/lib/hooks/useJob";
import { colors } from "@/lib/theme";
import { DANCER_COLORS } from "@/model/formationModel";
import { k, t, type Words } from "@/model/i18n";
import { SettingsGroup, SettingsRow } from "./SettingsGroup";

const COMPANY: Record<string, Words> = { kakao: k("카카오"), google: k("Google"), apple: k("Apple") };

export function AccountGroup({ busy, run }: { busy: boolean; run: RunJob }) {
  const router = useRouter();
  const { user, ready } = useAuth();
  if (!ready) return null;
  if (user) return <SignedIn user={user} busy={busy} run={run} />;
  return (
    <SettingsGroup>
      <SettingsRow
        label={t("로그인")}
        sub={t("기기와 웹에서 이어서 편집")}
        lead={<View style={[styles.dot, styles.empty]} />}
        to="screen"
        onPress={() => router.push("/login")}
      />
    </SettingsGroup>
  );
}

function SignedIn({ user, busy, run }: { user: Account; busy: boolean; run: RunJob }) {
  const { unlinkClub, signOut, removeAccount } = useAccountActions(user, run);
  const companies = user.providers.map((name) => t(COMPANY[name] ?? name)).join(", ");
  return (
    <SettingsGroup title={t("계정")}>
      <SettingsRow label={user.name} sub={[user.email, companies].filter(Boolean).join(" · ")} lead={<AccountDot user={user} />} />
      {user.linked ? (
        <SettingsRow label={t("동아리 계정 연동 풀기")} value={user.linked.name} disabled={busy} onPress={unlinkClub} />
      ) : null}
      <SettingsRow label={t("로그아웃")} disabled={busy} onPress={() => void signOut()} />
      <SettingsRow label={t("계정 삭제")} danger disabled={busy} onPress={removeAccount} />
    </SettingsGroup>
  );
}

/** 무대 위 댄서 점처럼: 이름 첫 글자를 넣은 점. 색은 계정마다 늘 같다 */
function AccountDot({ user }: { user: Account }) {
  const sum = [...user._id].reduce((total, letter) => total + letter.charCodeAt(0), 0);
  return (
    <View style={[styles.dot, { backgroundColor: DANCER_COLORS[sum % DANCER_COLORS.length] }]}>
      <Text style={styles.initial}>{[...user.name.trim()][0] ?? "?"}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  dot: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  empty: { borderWidth: 1.5, borderStyle: "dashed", borderColor: colors.textMuted },
  initial: { color: colors.bg, fontSize: 16, fontWeight: "700" },
});
