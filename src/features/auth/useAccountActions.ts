import type { Account } from "@/api/client";
import { useAuth } from "@/lib/account/AuthContext";
import { unsentIds } from "@/lib/cloud/cloudChoreo";
import { confirmAsk, tell } from "@/lib/dialogs";
import type { RunJob } from "@/lib/hooks/useJob";

/** 로그인한 사람이 계정으로 하는 일. onChange: 연동이 바뀌어 보이는 대형이 달라졌을 때 */
export function useAccountActions(user: Account, run: RunJob, onChange?: () => Promise<void>) {
  const { link, unlink, logout, deleteAccount } = useAuth();

  /** 동아리 웹을 브라우저 창으로 열어 연동한다 */
  const linkClub = () =>
    run(
      async () => {
        if (!(await link())) return;
        await onChange?.();
        tell("동아리 계정과 연동했어요.");
      },
      "동아리 계정과 연동하지 못했어요.",
      "연동 화면을 여는 중이에요…",
    );

  const unlinkClub = () =>
    confirmAsk("동아리 계정 연동 풀기", "동아리 팀 대형과 동아리 계정으로 만든 대형이 목록에서 빠져요.", "연동 풀기", () =>
      void run(
        async () => {
          await unlink();
          await onChange?.();
        },
        "연동을 풀지 못했어요.",
        "연동을 푸는 중이에요…",
      ),
    );

  const signOut = async () => {
    const waiting = await unsentIds(user._id);
    confirmAsk(
      "로그아웃",
      waiting.length
        ? `클라우드에 저장하지 못한 변경이 있는 대형이 ${waiting.length}개예요. 로그아웃하면 그 변경은 사라져요.`
        : "클라우드와 기기에 저장한 대형은 그대로 있어요.",
      "로그아웃",
      () => void run(logout, "로그아웃하지 못했어요.", "로그아웃하는 중이에요…"),
    );
  };

  const removeAccount = () =>
    confirmAsk("계정 삭제", "클라우드에 만든 내 대형과 음원이 모두 지워지고 되살릴 수 없어요. 기기에 저장한 대형은 남아요.", "계정 삭제", () =>
      void run(
        async () => {
          await deleteAccount();
          tell("계정을 지웠어요.");
        },
        "계정을 지우지 못했어요.",
        "계정을 지우는 중이에요…",
      ),
    );

  return { linkClub, unlinkClub, signOut, removeAccount };
}
