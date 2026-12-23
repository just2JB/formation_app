import { useCallback, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { willRetry } from "@/model/cloudDraft";
import { SaveError, type SaveFailure } from "./saveError";

export type SaveState = "saved" | "dirty" | "saving" | SaveFailure;

export const SAVE_LABEL: Record<SaveState, string> = {
  saved: "저장됨",
  dirty: "저장 전",
  saving: "저장 중…",
  error: "저장 못 함",
  // 클라우드 대형에서만
  offline: "기기에만 저장됨",
  signin: "로그인 필요",
  conflict: "다른 사람이 수정함",
  denied: "편집 권한 없음",
  gone: "지워진 대형",
  invalid: "저장 못 함",
};

/** 저장이 막힌 상태인지 (표시를 띄운다) */
export const isStuck = (state: SaveState) => state !== "saved" && state !== "dirty" && state !== "saving";

type Extra = {
  localAudioUri?: string | null;
  localAudioName?: string | null;
};

type Options = {
  id: string;
  doc: unknown;
  extra?: Extra;
  /** 저장하는 방법. 못 하면 오류를 던진다 (까닭을 알면 SaveError) */
  save: (id: string, doc: unknown, extra: Extra) => Promise<unknown>;
  /**
   * 앞의 저장이 아직 가는 중일 때 (느린 서버) 그사이 고친 것을 기기에 남긴다.
   * leaving: 화면을 떠나는 중이라 이 화면은 더 저장하지 않는다. 남긴 것을 보내는 일까지 맡는다
   */
  keep?: (id: string, doc: unknown, leaving: boolean) => void;
  /** 바뀐 뒤 이만큼 멈추면 저장한다 */
  delayMs: number;
  /** 연결이 끊겨 못 했으면 이만큼마다 다시 해 본다 (안 주면 다음 변경이나 다시 저장을 누를 때) */
  retryMs?: number;
  /** 끄는 중엔 저장하지 않는다 (웹 FormationEditor: if (dragging) return). 끝나면 그때 예약 */
  paused?: boolean;
};

/** 자동 저장: 바뀌고 잠깐 멈추면 저장한다. 어디에 저장할지(기기 · 클라우드)는 save 가 정한다 */
export function useAutosave({ id, doc, extra, save, keep, delayMs, retryMs, paused = false }: Options) {
  const keepRef = useRef(keep);
  keepRef.current = keep;
  const saveRef = useRef(save);
  saveRef.current = save;
  const loadedRef = useRef(false);
  const savedRef = useRef<unknown>(null);
  const savedExtraKeyRef = useRef<string>("");
  const [state, setState] = useState<SaveState>("saved");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** 가는 중인 저장. 성공하면 true (웹 savePromiseRef) */
  const running = useRef<Promise<boolean> | null>(null);
  const docRef = useRef(doc);
  docRef.current = doc;
  const extraRef = useRef(extra);
  extraRef.current = extra;
  const extraKey = JSON.stringify(extra ?? {});
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const mountedRef = useRef(true);

  /** unsaved: 불러온 문서에 아직 저장하지 못한 변경이 들어 있다 (이어서 저장한다) */
  const markLoaded = useCallback((loadedDoc: unknown, loadedExtra?: Extra, unsaved = false) => {
    loadedRef.current = true;
    savedRef.current = unsaved ? null : loadedDoc;
    savedExtraKeyRef.current = JSON.stringify(loadedExtra ?? {});
    setState(unsaved ? "dirty" : "saved");
  }, []);

  const hasUnsaved = useCallback(
    () =>
      loadedRef.current &&
      Boolean(docRef.current) &&
      (docRef.current !== savedRef.current || JSON.stringify(extraRef.current ?? {}) !== savedExtraKeyRef.current),
    [],
  );
  /** 지금 화면의 문서 (아직 저장하지 않은 것 포함) */
  const peek = useCallback(() => ({ doc: docRef.current, edited: hasUnsaved() }), [hasUnsaved]);

  /** 화면이 사라지는 중에 바뀐 문서(쓰다 만 이름)를 마지막 저장에 넣는다. 다시 그려지지 않아 docRef 가 저절로는 안 바뀐다 */
  const keepLatest = useCallback((next: unknown) => {
    docRef.current = next;
  }, []);

  const saveOnce = useCallback(async (): Promise<boolean> => {
    const current = docRef.current;
    const curExtra = extraRef.current;
    const curKey = JSON.stringify(curExtra ?? {});
    // 연결이 끊겨 되풀이하는 동안은 표시가 깜빡이지 않게 그대로 둔다
    setState((s) => (s === "offline" ? s : "saving"));
    let again = false;
    let ok = true;
    try {
      await saveRef.current(id, current, curExtra ?? {});
      savedRef.current = current;
      savedExtraKeyRef.current = curKey;
      // 저장하는 사이에 또 바뀌었으면 (그 사이 예약은 건너뛰었으니) 다시 예약한다
      again = docRef.current !== current || JSON.stringify(extraRef.current ?? {}) !== curKey;
      setState(again ? "dirty" : "saved");
    } catch (error) {
      ok = false;
      setState(error instanceof SaveError ? error.kind : "error");
    } finally {
      running.current = null;
    }
    if (again && mountedRef.current && !pausedRef.current) {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void saveNowRef.current(), delayMs);
    }
    return ok;
  }, [id, delayMs]);

  const saveNow = useCallback((): Promise<boolean> => {
    // 겹쳐 저장하지 않는다. 그사이 바뀐 것은 saveOnce 끝이나 flushSave 가 이어서 저장한다
    if (running.current) {
      if (hasUnsaved()) keepRef.current?.(id, docRef.current, false);
      return running.current;
    }
    if (!loadedRef.current || !docRef.current) return Promise.resolve(false);
    if (!hasUnsaved()) {
      setState("saved");
      return Promise.resolve(true);
    }
    running.current = saveOnce();
    return running.current;
  }, [id, saveOnce, hasUnsaved]);

  /** 가는 중인 저장을 기다렸다가 남은 변경까지 저장한다. 모두 저장됐으면 true (웹 flushSaves) */
  const flushSave = useCallback(async (): Promise<boolean> => {
    while (running.current) {
      if (!(await running.current)) return false;
    }
    return saveNow();
  }, [saveNow]);
  const saveNowRef = useRef(saveNow);
  saveNowRef.current = saveNow;

  useEffect(() => {
    if (!loadedRef.current || !doc) return;
    // 저장된 문서로 돌아왔으면 (예: 저장 뒤 바로 되돌리기) "저장 전" 표시를 거둔다 (웹 그대로)
    if (doc === savedRef.current && extraKey === savedExtraKeyRef.current) {
      setState((s) => (s === "dirty" ? "saved" : s));
      return;
    }
    // 막힌 까닭은 다음에 저장될 때까지 계속 보인다
    setState((s) => (s === "saved" || s === "error" || s === "invalid" ? "dirty" : s));
    if (timer.current) clearTimeout(timer.current);
    if (paused) return;
    timer.current = setTimeout(() => void saveNow(), delayMs);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [doc, extraKey, saveNow, paused, delayMs]);

  // 연결이 끊겨 못 한 저장을 다시 해 본다
  const retrying = retryMs != null && willRetry(state);
  useEffect(() => {
    if (!retrying) return undefined;
    const t = setInterval(() => void saveNowRef.current(), retryMs);
    return () => clearInterval(t);
  }, [retrying, retryMs]);

  // 앱을 내리면 기다리지 않고 저장한다 (내린 동안엔 예약이 멈춘다)
  useEffect(() => {
    const sub = AppState.addEventListener("change", (next) => {
      if (next !== "active" && !pausedRef.current) void saveNowRef.current();
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timer.current) clearTimeout(timer.current);
      const last = () => {
        if (hasUnsaved()) void saveRef.current(id, docRef.current, extraRef.current ?? {}).catch(() => {});
      };
      if (!running.current) last();
      else if (keepRef.current) {
        if (hasUnsaved()) keepRef.current(id, docRef.current, true);
      }
      // 가는 중인 저장과 겹치면 뒤바뀔 수 있다 → 끝난 뒤에
      else void running.current.then(last);
    };
  }, [id, hasUnsaved]);

  return { state, markLoaded, saveNow, flushSave, keepLatest, peek };
}
