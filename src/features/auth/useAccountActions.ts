import type { Provider } from "@/api/auth";
import type { Account } from "@/api/client";
import { useAuth } from "@/lib/account/AuthContext";
import { unsentIds } from "@/lib/cloud/cloudChoreo";
import { confirmAsk, confirmRemove, tell } from "@/lib/dialogs";
import { useHere } from "@/lib/hooks/useHere";
import type { RunJob } from "@/lib/hooks/useJob";
import { t } from "@/model/i18n";
import { providerName } from "./ProviderButton";

/** 로그인한 사람이 계정으로 하는 일. 연동은 동아리 웹에서만 하고, 여기서는 풀 수만 있다 */
export function useAccountActions(user: Account, run: RunJob) {
  const { connect, disconnect, unlink, logout, deleteAccount } = useAuth();
  const isHere = useHere();

  const connectLogin = (provider: Provider) => {
    const doing = t("연결하는 중이에요…");
    return run((say) => connect(provider, (waiting) => say(waiting ? doing : null), isHere), t("연결하지 못했어요."), doing);
  };

  const disconnectLogin = (provider: Provider) => {
    const name = providerName(provider);
    confirmAsk(
      t("{name} 연결 풀기", { name }),
      t("이제 {name} 로그인으로는 이 계정에 들어올 수 없어요. 다른 기기에서는 로그아웃돼요.", { name }),
      t("연결 풀기"),
      () => void run(() => disconnect(provider), t("연결을 풀지 못했어요."), t("연결을 푸는 중이에요…")),
    );
  };

  const unlinkClub = () =>
    confirmAsk(
      t("동아리 계정 연동 풀기"),
      t("동아리 팀 대형과 동아리 계정으로 만든 대형이 목록에서 빠져요. 다시 연동하는 것은 동아리 웹에서만 할 수 있어요."),
      t("연동 풀기"),
      () => void run(unlink, t("연동을 풀지 못했어요."), t("연동을 푸는 중이에요…")),
    );

  const signOut = async () => {
    const waiting = await unsentIds(user._id);
    const ask = waiting.length ? confirmRemove : confirmAsk;
    ask(
      t("로그아웃"),
      waiting.length
        ? t("클라우드에 저장하지 못한 변경이 있는 대형이 {n}개예요. 로그아웃하면 그 변경은 사라져요.", { n: waiting.length })
        : t("클라우드와 기기에 저장한 대형은 그대로 있어요."),
      t("로그아웃"),
      () => void run(logout, t("로그아웃하지 못했어요."), t("로그아웃하는 중이에요…")),
    );
  };

  const removeAccount = () =>
    confirmRemove(t("계정 삭제"), t("클라우드에 만든 내 대형과 음원이 모두 지워지고 되살릴 수 없어요. 기기에 저장한 대형은 남아요."), t("계정 삭제"), () =>
      void run(
        async () => {
          await deleteAccount();
          tell(t("계정을 지웠어요."));
        },
        t("계정을 지우지 못했어요."),
        t("계정을 지우는 중이에요…"),
      ),
    );

  return { connectLogin, disconnectLogin, unlinkClub, signOut, removeAccount };
}
