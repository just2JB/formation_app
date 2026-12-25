import { statusOf } from "@/api/client";
import { saveFailure } from "@/model/cloudDraft";

export type SaveFailure = "offline" | "signin" | "conflict" | "gone" | "denied" | "invalid" | "error";

/** 저장하지 못한 까닭 (자동 저장이 표시와 다시 보내기를 정한다) */
export class SaveError extends Error {
  readonly kind: SaveFailure;
  constructor(kind: SaveFailure, message = "저장하지 못했어요.") {
    super(message);
    this.name = "SaveError";
    this.kind = kind;
  }
}

/** 서버에 보내다 난 오류를 SaveError 로 */
export function toSaveError(error: unknown): SaveError {
  if (error instanceof SaveError) return error;
  const status = statusOf(error);
  // 답이 없는 네트워크 오류가 아니라 우리 코드의 오류면 '연결 끊김'이라고 하지 않는다
  const kind = status == null && !(error as { isAxiosError?: boolean })?.isAxiosError ? "error" : saveFailure(status);
  const said = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
  return new SaveError(kind as SaveFailure, kind === "invalid" && said ? said : undefined);
}
