import { useCallback, useEffect, useRef, useState } from "react";
import { Alert } from "react-native";
import { createBackup, fetchChoreography, saveChoreography } from "@/api/choreography";
import { isNetworkError } from "@/api/client";

export type SaveState = "saved" | "dirty" | "saving" | "error" | "offline" | "conflict" | "readonly";

export const SAVE_LABEL: Record<SaveState, string> = {
  saved: "저장됨",
  dirty: "저장 전",
  saving: "저장 중…",
  error: "저장 못 함",
  offline: "연결 끊김",
  conflict: "충돌",
  readonly: "보기 전용",
};

const AUTOSAVE_DELAY_MS = 1000;
const RETRY_MS = 5000;

type Options = {
  id: string;
  doc: unknown;
  canEdit: boolean;
  /** 서버에서 새로 받은 문서로 화면을 바꾸고, 그 문서를 돌려준다 (최신본 보기) */
  onReload: (choreography: Awaited<ReturnType<typeof fetchChoreography>>) => unknown;
};

/**
 * 웹 편집기와 같은 자동 저장: 바뀌고 1초 뒤 PUT, version 이 다르면 409.
 * 409 면 최신본을 볼지, 서버 것을 백업해 두고 내 것으로 덮을지 고르게 한다.
 */
export function useServerAutosave({ id, doc, canEdit, onReload }: Options) {
  const versionRef = useRef<number | null>(null);
  const savedRef = useRef<unknown>(null);
  const [state, setState] = useState<SaveState>(canEdit ? "saved" : "readonly");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlight = useRef(false);
  const docRef = useRef(doc);
  docRef.current = doc;

  /** 불러온 직후 / 최신본으로 바꾼 직후 */
  const markLoaded = useCallback((loadedDoc: unknown, version: number, editable: boolean) => {
    versionRef.current = version;
    savedRef.current = loadedDoc;
    setState(editable ? "saved" : "readonly");
  }, []);

  const saveNow = useCallback(async () => {
    if (!canEdit || inFlight.current || versionRef.current == null) return;
    const current = docRef.current;
    if (current === savedRef.current) {
      setState("saved");
      return;
    }
    inFlight.current = true;
    setState("saving");
    try {
      const result = await saveChoreography(id, { ...(current as object), version: versionRef.current });
      versionRef.current = result.version;
      savedRef.current = current;
      // 저장하는 사이에 또 고쳤으면 이어서
      setState(docRef.current === current ? "saved" : "dirty");
    } catch (error) {
      const status = (error as { response?: { status?: number } })?.response?.status;
      if (status === 409) {
        setState("conflict");
      } else {
        setState(isNetworkError(error) ? "offline" : "error");
      }
    } finally {
      inFlight.current = false;
    }
  }, [canEdit, id]);

  // 바뀌면 1초 뒤 저장
  useEffect(() => {
    if (!canEdit || versionRef.current == null || state === "conflict") return;
    if (doc === savedRef.current) return;
    setState((s) => (s === "saving" ? s : s === "offline" || s === "error" ? s : "dirty"));
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void saveNow(), AUTOSAVE_DELAY_MS);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [doc, canEdit, saveNow, state]);

  // 연결이 끊겼거나 실패했으면 몇 초마다 다시
  useEffect(() => {
    if (state !== "offline" && state !== "error") return;
    const t = setTimeout(() => void saveNow(), RETRY_MS);
    return () => clearTimeout(t);
  }, [state, saveNow]);

  const resolveConflict = useCallback(() => {
    Alert.alert("다른 사람이 먼저 고쳤어요", "어느 쪽으로 할지 골라 주세요.", [
      {
        text: "최신본 보기",
        onPress: async () => {
          try {
            const latest = await fetchChoreography(id);
            const loaded = onReload(latest);
            markLoaded(loaded, latest.choreography.version, Boolean(latest.canEdit));
          } catch {
            setState("error");
          }
        },
      },
      {
        text: "내 것으로 저장",
        style: "destructive",
        onPress: async () => {
          try {
            // 지금 서버에 있는 것을 먼저 백업으로 남겨 두고 덮는다
            await createBackup(id, "앱에서 덮어쓰기 전");
            const latest = await fetchChoreography(id);
            versionRef.current = latest.choreography.version;
            setState("dirty");
            await saveNow();
          } catch {
            setState("error");
          }
        },
      },
      { text: "나중에", style: "cancel" },
    ]);
  }, [id, onReload, saveNow, markLoaded]);

  useEffect(() => {
    if (state === "conflict") resolveConflict();
  }, [state, resolveConflict]);

  return { state, markLoaded, saveNow, resolveConflict };
}
