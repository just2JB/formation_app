import { useLocalSearchParams, useRouter } from "expo-router";
import { useDeferredValue, useState } from "react";
import { useAuth } from "@/lib/account/AuthContext";
import { peekCloudSummary } from "@/lib/cloud/cloudList";
import { useLeave } from "@/lib/hooks/useLeave";
import { peekSummary } from "@/lib/storage/choreoShelf";
import type { ChoreoSummary } from "@/model/choreoShelf";
import { isCloudId } from "@/model/cloudDraft";
import { Editor } from "./Editor";
import { useCloudOpening, useDeviceOpening, type Opening } from "./hooks/useOpening";
import { OpeningView, ProblemView } from "./OpeningView";
import type { EditorMode } from "./types";

type Target = { id: string; mode: EditorMode };

/** 대형을 열어 편집기에 넘긴다 */
export function EditorScreen() {
  const { id, mode } = useLocalSearchParams<{ id: string; mode?: string }>();
  const target: Target = { id, mode: mode === "play" ? "play" : "edit" };
  // key: 다른 대형이면 처음부터 다시 연다
  return isCloudId(id) ? <CloudEditor key={id} {...target} /> : <DeviceEditor key={id} {...target} />;
}

function DeviceEditor(target: Target) {
  const { opening, retry } = useDeviceOpening(target.id);
  const [summary] = useState(() => peekSummary(target.id));
  return <Gate {...target} opening={opening} summary={summary} onRetry={retry} />;
}

function CloudEditor(target: Target) {
  const { user } = useAuth();
  const { opening, retry, lose } = useCloudOpening(target.id);
  const [summary] = useState(() => (user ? peekCloudSummary(user._id, target.id) : null));
  return <Gate {...target} opening={opening} summary={summary} onRetry={retry} onLost={lose} />;
}

type GateProps = Target & {
  opening: Opening;
  summary: ChoreoSummary | null;
  onRetry: () => void;
  onLost?: (problem: string) => void;
};

function Gate({ id, mode, opening, summary, onRetry, onLost }: GateProps) {
  const router = useRouter();
  const leave = useLeave();
  // 편집기는 그릴 것이 많다: 누르자마자 가벼운 화면으로 넘어가고, 편집기는 이어서 그린다
  const settled = useDeferredValue(true, false);
  if (opening.phase === "signin") {
    return <ProblemView text="로그인이 필요한 대형이에요" button="로그인" onPress={() => router.push("/login")} />;
  }
  if (opening.phase === "error") {
    const { problem, again } = opening;
    return <ProblemView text={problem} button={again ? "다시 불러오기" : "목록으로"} onPress={again ? onRetry : leave} />;
  }
  if (opening.phase === "ready" && settled) return <Editor id={id} initialMode={mode} opened={opening.opened} onLost={onLost} />;
  return <OpeningView summary={summary} mode={mode} waiting={opening.phase === "loading"} />;
}
