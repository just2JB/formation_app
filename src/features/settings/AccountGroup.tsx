import { useRouter } from "expo-router";
import { useCallback, type ComponentRef } from "react";
import { StyleSheet, Text, View } from "react-native";
import type { Account } from "@/api/client";
import { useAccountActions } from "@/features/auth/useAccountActions";
import { useSpot } from "@/features/helper/spots";
import { useAuth } from "@/lib/account/AuthContext";
import type { RunJob } from "@/lib/hooks/useJob";
import { colors } from "@/lib/theme";
import { DANCER_COLORS } from "@/model/formationModel";
import { t } from "@/model/i18n";
import { LoginsGroup } from "./LoginsGroup";
import { SettingsGroup, SettingsRow } from "./SettingsGroup";

export function AccountGroup({ busy, run }: { busy: boolean; run: RunJob }) {
  const { user, ready } = useAuth();
  if (!ready) return null;
  return user ? <SignedIn user={user} busy={busy} run={run} /> : <SignedOut />;
}

function SignedOut() {
  const router = useRouter();
  const accountRef = useSpot("account");
  // 로그인 방법을 물어도 로그인부터 해야 한다
  const loginsRef = useSpot("logins");
  const groupRef = useCallback(
    (node: ComponentRef<typeof View> | null) => {
      accountRef(node);
      loginsRef(node);
    },
    [accountRef, loginsRef],
  );
  return (
    <SettingsGroup ref={groupRef}>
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
  const accountRef = useSpot("account");
  return (
    <>
      <SettingsGroup ref={accountRef} title={t("계정")}>
        <SettingsRow label={user.name} sub={user.email ?? undefined} lead={<AccountDot user={user} />} />
        {user.linked ? (
          <SettingsRow label={t("동아리 계정 연동 풀기")} value={user.linked.name} disabled={busy} onPress={unlinkClub} />
        ) : null}
        <SettingsRow label={t("로그아웃")} disabled={busy} onPress={() => void signOut()} />
        <SettingsRow label={t("계정 삭제")} danger disabled={busy} onPress={removeAccount} />
      </SettingsGroup>
      <LoginsGroup user={user} busy={busy} run={run} />
    </>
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
