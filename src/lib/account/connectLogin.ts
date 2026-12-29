import { connectProvider } from "@/api/auth";
import { otherAccountOf, serverSaid, type Account, type OtherAccount } from "@/api/client";
import { t } from "@/model/i18n";
import { confirmed } from "../dialogs";

/** 서버의 답을 기다리기 시작하면 true, 창이나 물음이 떠 있어 사람을 기다리면 false 로 부른다 */
export type OnServer = (waiting: boolean) => void;

const askMerge = (said: string | undefined, { count, linked }: OtherAccount) =>
  confirmed(
    t("두 계정을 하나로 합칠까요?"),
    [
      said,
      count > 0 && t("그 계정의 대형 {n}개를 지금 계정으로 옮겨요.", { n: count }),
      linked && t("동아리 계정 연동도 함께 옮겨요."),
      t("되돌릴 수 없어요."),
    ]
      .filter(Boolean)
      .join(" "),
    t("합치기"),
  );

/**
 * 다른 회사로 로그인해 받아 온 표로 지금 계정에 연결한다 → 연결한 뒤의 계정.
 * 그 로그인으로 쓰던 계정이 따로 있으면 합칠지 묻고, 그만두면 아무것도 바꾸지 않는다 (null)
 */
export async function connectLogin(ticket: string, verifier: string, onServer: OnServer): Promise<Account | null> {
  const send = (merge: boolean) => {
    onServer(true);
    return connectProvider(ticket, verifier, merge);
  };
  try {
    return await send(false);
  } catch (error) {
    const other = otherAccountOf(error);
    if (!other) throw error;
    onServer(false);
    return (await askMerge(serverSaid(error), other)) ? send(true) : null;
  }
}
