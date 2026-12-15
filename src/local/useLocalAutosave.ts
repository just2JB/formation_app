import { useCallback, useEffect, useRef, useState } from "react";
import { saveLocal } from "./store";

export type LocalSaveState = "saved" | "dirty" | "error";

export const LOCAL_SAVE_LABEL: Record<LocalSaveState, string> = {
  saved: "폰에 저장됨",
  dirty: "저장 중…",
  error: "저장 못 함",
};

const DELAY_MS = 500;

/** 바뀌고 0.5초 뒤 폰에 저장. 화면을 떠날 때 남은 것도 저장 */
export function useLocalAutosave(id: string, doc: object | null) {
  const savedRef = useRef<object | null>(null);
  const docRef = useRef(doc);
  docRef.current = doc;
  const [state, setState] = useState<LocalSaveState>("saved");

  const markLoaded = useCallback((loaded: object) => {
    savedRef.current = loaded;
    setState("saved");
  }, []);

  const flush = useCallback(async () => {
    const current = docRef.current;
    if (!current || current === savedRef.current) return;
    try {
      await saveLocal(id, current as never);
      savedRef.current = current;
      setState(docRef.current === current ? "saved" : "dirty");
    } catch {
      setState("error");
    }
  }, [id]);

  useEffect(() => {
    if (!doc || savedRef.current == null || doc === savedRef.current) return;
    setState("dirty");
    const t = setTimeout(() => void flush(), DELAY_MS);
    return () => clearTimeout(t);
  }, [doc, flush]);

  // 뒤로 가기로 나갈 때 기다리던 저장
  useEffect(() => () => void flush(), [flush]);

  return { state, markLoaded, flush };
}
