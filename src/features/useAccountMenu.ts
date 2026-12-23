import { useRouter } from "expo-router";
import { openBrowserAsync } from "expo-web-browser";
import { PRIVACY_URL, type Account } from "@/api/client";
import type { PopMenuItem } from "@/components/PopMenu";
import { useAuth } from "@/lib/AuthContext";
import { unsentIds } from "@/lib/cloudChoreo";
import { confirmAsk, tell } from "@/lib/dialogs";
import type { RunJob } from "@/lib/useJob";

/** 계정 메뉴에서 하는 일: 동아리 계정 연동 · 차단한 사람 · 로그아웃 · 계정 삭제 */
export function useAccountMenu(user: Account, run: RunJob, reload: () => Promise<void>) {
  const router = useRouter();
  const { link, unlink, logout, deleteAccount } = useAuth();

  /** 동아리 웹을 브라우저 창으로 열어 연동한다 */
  const linkClub = () =>
    run(async () => {
      if (!(await link())) return;
      await reload();
      tell("동아리 계정과 연동했어요.", "동아리 팀의 대형도 여기에서 볼 수 있어요.");
    }, "동아리 계정과 연동하지 못했어요.");

  const unlinkClub = () =>
    confirmAsk(
      "동아리 계정 연동 풀기",
      "동아리 팀의 대형과 동아리 계정으로 만든 내 대형이 보이지 않아요. 이 계정으로 만든 대형은 그대로 있어요.",
      "연동 풀기",
      () =>
        void run(async () => {
          await unlink();
          await reload();
        }, "연동을 풀지 못했어요."),
    );

  const signOut = async () => {
    const waiting = await unsentIds(user._id);
    confirmAsk(
      "로그아웃",
      waiting.length
        ? `클라우드에 저장하지 못한 변경이 있는 대형이 ${waiting.length}개예요. 로그아웃하면 그 변경은 사라져요.`
        : "이 기기에 받아 둔 클라우드 대형을 지워요. 클라우드와 기기 탭의 대형은 그대로 있어요.",
      "로그아웃",
      () => void run(logout, "로그아웃하지 못했어요."),
    );
  };

  const removeAccount = () =>
    confirmAsk(
      "계정 삭제",
      "이 계정으로 클라우드에 만든 내 대형과 음원, 남긴 댓글이 모두 지워지고 되살릴 수 없어요. 기기 탭의 대형과 연동한 동아리 계정은 그대로 있어요.",
      "계정 삭제",
      () =>
        void run(async () => {
          await deleteAccount();
          tell("계정을 지웠어요.");
        }, "계정을 지우지 못했어요."),
    );

  const items: PopMenuItem[] = [
    user.linked
      ? { key: "unlink", icon: "unlink-outline", label: "동아리 계정 연동 풀기", onPress: unlinkClub }
      : { key: "link", icon: "link-outline", label: "동아리 계정 연동하기", onPress: () => void linkClub() },
    { key: "blocks", icon: "person-remove-outline", label: "차단한 사람", onPress: () => router.push("/blocks") },
    { key: "privacy", icon: "document-text-outline", label: "개인정보 처리방침", onPress: () => void openBrowserAsync(PRIVACY_URL) },
    { key: "logout", icon: "log-out-outline", label: "로그아웃", onPress: () => void signOut() },
    { key: "delete", icon: "trash-outline", label: "계정 삭제", danger: true, onPress: removeAccount },
  ];
  return { items, linkClub };
}
