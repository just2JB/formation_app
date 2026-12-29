import { useFocusEffect } from "expo-router";
import { useCallback } from "react";
import type { Provider } from "@/api/auth";
import type { Account } from "@/api/client";
import { ProviderTile, providerName } from "@/features/auth/ProviderButton";
import { useAccountActions } from "@/features/auth/useAccountActions";
import { useProviders } from "@/features/auth/useProviders";
import { useSpot } from "@/features/helper/spots";
import { useAuth } from "@/lib/account/AuthContext";
import type { RunJob } from "@/lib/hooks/useJob";
import { t } from "@/model/i18n";
import { SettingsGroup, SettingsRow } from "./SettingsGroup";

const ORDER: Provider[] = ["kakao", "google", "apple"];

/** 이 계정에 로그인하는 방법들. 연결한 회사면 어느 것으로 로그인해도 같은 계정이다 */
export function LoginsGroup({ user, busy, run }: { user: Account; busy: boolean; run: RunJob }) {
  const { refreshAccount } = useAuth();
  const { connectLogin, disconnectLogin } = useAccountActions(user, run);
  const offered = useProviders();
  const mine = user.providers;
  const loginsRef = useSpot("logins");

  useFocusEffect(
    useCallback(() => {
      // 다른 기기나 웹에서 바꿨을 수 있다. 못 받으면 지난번 것을 그대로 보인다
      refreshAccount().catch(() => {});
    }, [refreshAccount]),
  );

  return (
    <SettingsGroup ref={loginsRef} title={t("로그인 방법")}>
      {ORDER.filter((provider) => offered.includes(provider) || mine.includes(provider)).map((provider) => {
        const row = { label: providerName(provider), lead: <ProviderTile provider={provider} />, disabled: busy };
        if (!mine.includes(provider)) {
          return <SettingsRow key={provider} {...row} act={t("연결")} onPress={() => void connectLogin(provider)} />;
        }
        const sub = user.logins?.[provider];
        // 하나 남은 것을 풀면 다시 들어올 길이 없다
        if (mine.length === 1) return <SettingsRow key={provider} {...row} sub={sub} value={t("사용 중")} />;
        return <SettingsRow key={provider} {...row} sub={sub} value={t("연결 풀기")} onPress={() => disconnectLogin(provider)} />;
      })}
    </SettingsGroup>
  );
}
