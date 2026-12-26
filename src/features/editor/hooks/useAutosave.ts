import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { SaveError, type SaveFailure } from "@/lib/cloud/saveError";
import { useLatest } from "@/lib/hooks/useLatest";
import { willRetry } from "@/model/cloudDraft";
import { k, type Words } from "@/model/i18n";

export type SaveState = "saved" | "dirty" | "saving" | SaveFailure;

export const SAVE_LABEL: Record<SaveState, Words> = {
  saved: k("저장됨"),
  dirty: k("저장 전"),
  saving: k("저장 중…"),
  error: k("저장 못 함"),
  // 클라우드 대형에서만
  offline: k("기기에만 저장됨"),
  signin: k("로그인 필요"),
  conflict: k("다른 사람이 수정함"),
  denied: k("편집 권한 없음"),
  gone: k("지워진 대형"),
  invalid: k("저장 못 함"),
};

/** 저장이 막힌 상태인지 (표시를 띄운다) */
export const isStuck = (state: SaveState) => state !== "saved" && state !== "dirty" && state !== "saving";

type Extra = {
  localAudioUri?: string | null;
  localAudioName?: string | null;
};
const keyOf = (extra?: Extra) => JSON.stringify(extra ?? {});

type Options = {
  id: string;
  doc: unknown;
  extra?: Extra;
  /** 처음 받은 문서에 아직 저장하지 못한 변경이 들어 있다 (이어서 저장한다) */
  unsaved?: boolean;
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
export function useAutosave({ id, doc, extra, unsaved = false, save, keep, delayMs, retryMs, paused = false }: Options) {
  const extraKey = keyOf(extra);
  const saveRef = useLatest(save);
  const keepRef = useLatest(keep);
  const docRef = useLatest(doc);
  const extraRef = useLatest(extra);
  const pausedRef = useLatest(paused);
  /** 저장돼 있는 문서. 모르면 null */
  const savedRef = useRef<unknown>(unsaved ? null : doc);
  const savedExtraKeyRef = useRef(extraKey);
  const [state, setState] = useState<SaveState>(unsaved ? "dirty" : "saved");
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** 가는 중인 저장. 성공하면 true (웹 savePromiseRef) */
  const runningRef = useRef<Promise<boolean> | null>(null);
  const saveNowRef = useRef<() => Promise<boolean>>(async () => false);
  const mountedRef = useRef(true);

  /** 이 문서를 저장된 것으로 친다 (백업으로 되돌렸을 때 · 서버 것으로 바꿨을 때) */
  const markLoaded = useCallback((loadedDoc: unknown, loadedExtra?: Extra) => {
    savedRef.current = loadedDoc;
    savedExtraKeyRef.current = keyOf(loadedExtra);
    setState("saved");
  }, []);

  const hasUnsaved = useCallback(
    () => docRef.current !== savedRef.current || keyOf(extraRef.current) !== savedExtraKeyRef.current,
    [docRef, extraRef],
  );
  /** 지금 화면의 문서 (아직 저장하지 않은 것 포함) */
  const peek = useCallback(() => ({ doc: docRef.current, edited: hasUnsaved() }), [docRef, hasUnsaved]);

  /** 화면이 사라지는 중에 바뀐 문서(쓰다 만 이름)를 마지막 저장에 넣는다. 다시 그려지지 않아 docRef 가 저절로는 안 바뀐다 */
  const keepLatest = useCallback(
    (next: unknown) => {
      docRef.current = next;
    },
    [docRef],
  );

  /** 잠깐 멈추면 저장한다. 앞의 예약은 없앤다 */
  const schedule = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => void saveNowRef.current(), delayMs);
  }, [delayMs]);

  const saveOnce = useCallback(async (): Promise<boolean> => {
    const current = docRef.current;
    const curExtra = extraRef.current ?? {};
    const curKey = keyOf(curExtra);
    // 연결이 끊겨 되풀이하는 동안은 표시가 깜빡이지 않게 그대로 둔다
    setState((s) => (s === "offline" ? s : "saving"));
    let ok = true;
    try {
      await saveRef.current(id, current, curExtra);
      savedRef.current = current;
      savedExtraKeyRef.current = curKey;
    } catch (error) {
      ok = false;
      // 기기에만 남았거나 서버가 받고 답만 못 왔을 수 있다. 되돌려서 앞의 것과 같아져도 다시 저장하게 한다
      savedRef.current = null;
      setState(error instanceof SaveError ? error.kind : "error");
    }
    runningRef.current = null;
    if (!ok) return false;
    // 저장하는 사이에 또 바뀌었으면 (그 사이 예약은 건너뛰었으니) 다시 예약한다
    const again = hasUnsaved();
    setState(again ? "dirty" : "saved");
    if (again && mountedRef.current && !pausedRef.current) schedule();
    return true;
  }, [id, docRef, extraRef, saveRef, pausedRef, hasUnsaved, schedule]);

  const saveNow = useCallback((): Promise<boolean> => {
    // 겹쳐 저장하지 않는다. 그사이 바뀐 것은 saveOnce 끝이나 flushSave 가 이어서 저장한다
    if (runningRef.current) {
      if (hasUnsaved()) keepRef.current?.(id, docRef.current, false);
      return runningRef.current;
    }
    if (!hasUnsaved()) {
      setState("saved");
      return Promise.resolve(true);
    }
    runningRef.current = saveOnce();
    return runningRef.current;
  }, [id, docRef, keepRef, saveOnce, hasUnsaved]);
  useLayoutEffect(() => {
    saveNowRef.current = saveNow;
  }, [saveNow]);

  /** 가는 중인 저장을 기다렸다가 남은 변경까지 저장한다. 모두 저장됐으면 true (웹 flushSaves) */
  const flushSave = useCallback(async (): Promise<boolean> => {
    while (runningRef.current) {
      if (!(await runningRef.current)) return false;
    }
    return saveNow();
  }, [saveNow]);

  useEffect(() => {
    // 저장된 문서로 돌아왔으면 (예: 저장 뒤 바로 되돌리기) "저장 전" 표시를 거둔다 (웹 그대로)
    const same = doc === savedRef.current && extraKey === savedExtraKeyRef.current;
    // 막힌 까닭은 다음에 저장될 때까지 계속 보인다
    setState((s) => (same ? (s === "dirty" ? "saved" : s) : s === "saved" || s === "error" || s === "invalid" ? "dirty" : s));
    if (same) return undefined;
    if (timerRef.current) clearTimeout(timerRef.current);
    if (paused) return undefined;
    schedule();
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [doc, extraKey, schedule, paused]);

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
  }, [pausedRef]);

  /** 화면을 떠날 때: 남은 변경을 저장한다 */
  const leave = useCallback(() => {
    mountedRef.current = false;
    if (timerRef.current) clearTimeout(timerRef.current);
    const last = () => {
      if (hasUnsaved()) void saveRef.current(id, docRef.current, extraRef.current ?? {}).catch(() => {});
    };
    if (!runningRef.current) last();
    else if (keepRef.current) {
      if (hasUnsaved()) keepRef.current(id, docRef.current, true);
    }
    // 가는 중인 저장과 겹치면 뒤바뀔 수 있다 → 끝난 뒤에
    else void runningRef.current.then(last);
  }, [id, docRef, extraRef, saveRef, keepRef, hasUnsaved]);
  useEffect(() => {
    mountedRef.current = true;
    return leave;
  }, [leave]);

  return { state, markLoaded, saveNow, flushSave, keepLatest, peek };
}
