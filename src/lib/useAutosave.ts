import { useCallback, useEffect, useRef, useState } from "react";
import { saveChoreography } from "@/lib/localChoreo";

export type SaveState = "saved" | "dirty" | "saving" | "error";

export const SAVE_LABEL: Record<SaveState, string> = {
  saved: "저장됨",
  dirty: "저장 전",
  saving: "저장 중…",
  error: "저장 못 함",
};

const AUTOSAVE_DELAY_MS = 400;

type Extra = {
  localAudioUri?: string | null;
  localAudioName?: string | null;
};

type Options = {
  id: string;
  doc: unknown;
  extra?: Extra;
  /** 끄는 중엔 저장하지 않는다 (웹 FormationEditor: if (dragging) return). 끝나면 그때 예약 */
  paused?: boolean;
};

/**
 * 로컬 자동 저장: 바뀌고 400ms 뒤 기기 저장소(AsyncStorage)에 저장한다.
 */
export function useAutosave({ id, doc, extra, paused = false }: Options) {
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

  const markLoaded = useCallback((loadedDoc: unknown, loadedExtra?: Extra) => {
    loadedRef.current = true;
    savedRef.current = loadedDoc;
    savedExtraKeyRef.current = JSON.stringify(loadedExtra ?? {});
    setState("saved");
  }, []);

  /** 화면이 사라지는 중에 바뀐 문서(쓰다 만 이름)를 마지막 저장에 넣는다. 다시 그려지지 않아 docRef 가 저절로는 안 바뀐다 */
  const keepLatest = useCallback((next: unknown) => {
    docRef.current = next;
  }, []);

  const saveOnce = useCallback(async (): Promise<boolean> => {
    const current = docRef.current;
    const curExtra = extraRef.current;
    const curKey = JSON.stringify(curExtra ?? {});
    setState("saving");
    let again = false;
    let ok = true;
    try {
      await saveChoreography(id, { ...(current as Record<string, unknown>), ...(curExtra ?? {}) });
      savedRef.current = current;
      savedExtraKeyRef.current = curKey;
      // 저장하는 사이에 또 바뀌었으면 (그 사이 예약은 건너뛰었으니) 다시 예약한다
      again = docRef.current !== current || JSON.stringify(extraRef.current ?? {}) !== curKey;
      setState(again ? "dirty" : "saved");
    } catch {
      ok = false;
      setState("error");
    } finally {
      running.current = null;
    }
    if (again && mountedRef.current && !pausedRef.current) {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void saveNowRef.current(), AUTOSAVE_DELAY_MS);
    }
    return ok;
  }, [id]);

  const saveNow = useCallback((): Promise<boolean> => {
    // 겹쳐 저장하지 않는다. 그사이 바뀐 것은 saveOnce 끝이나 flushSave 가 이어서 저장한다
    if (running.current) return running.current;
    if (!loadedRef.current || !docRef.current) return Promise.resolve(false);
    if (docRef.current === savedRef.current && JSON.stringify(extraRef.current ?? {}) === savedExtraKeyRef.current) {
      setState("saved");
      return Promise.resolve(true);
    }
    running.current = saveOnce();
    return running.current;
  }, [saveOnce]);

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
    setState((s) => (s === "saving" ? s : "dirty"));
    if (timer.current) clearTimeout(timer.current);
    if (paused) return;
    timer.current = setTimeout(() => void saveNow(), AUTOSAVE_DELAY_MS);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [doc, extraKey, saveNow, paused]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timer.current) clearTimeout(timer.current);
      if (
        loadedRef.current &&
        docRef.current &&
        (docRef.current !== savedRef.current || JSON.stringify(extraRef.current ?? {}) !== savedExtraKeyRef.current)
      ) {
        void saveChoreography(id, { ...(docRef.current as Record<string, unknown>), ...(extraRef.current ?? {}) });
      }
    };
  }, [id]);

  return { state, markLoaded, saveNow, flushSave, keepLatest };
}
