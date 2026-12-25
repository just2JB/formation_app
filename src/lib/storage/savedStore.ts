import AsyncStorage from "@react-native-async-storage/async-storage";
import { useSyncExternalStore } from "react";
import { latestOnly } from "./inLine";

/** 기기에 적어 두는 작은 값 하나. 한 번 읽으면 들고 있다가, 바뀌면 보고 있는 화면에 알린다 */
export type SavedStore<T> = {
  /** 지금 값 (아직 읽지 않았으면 null) */
  get: () => T | null;
  /** 기기에서 읽는다 (이미 읽었으면 바로 끝난다) */
  load: () => Promise<T>;
  /** 고친다. 읽은 뒤에는 바로 바뀌고, 기기에 다 적으면 끝난다 */
  change: (fix: (now: T) => T) => Promise<void>;
  subscribe: (fn: () => void) => () => void;
};

/** 값을 적어 두는 자리. AsyncStorage 의 열쇠, 또는 읽고 적는 방법 */
type Place = string | { read: () => Promise<string | null>; write: (text: string) => Promise<void> };

type Options<T> = {
  at: Place;
  /** 적혀 있던 것을 쓸 수 있는 값으로. 없거나 깨졌으면 raw 가 null */
  read: (raw: unknown) => T;
  /** 적을 모양 (기본: 값 그대로) */
  write?: (value: T) => unknown;
  /** false: 적지 않고 들고만 있는다. 웹 빌드의 파일 주소(blob:)처럼 앱을 끄면 쓸 수 없는 것 */
  keep?: boolean;
};

const parse = (raw: string | null): unknown => {
  try {
    return JSON.parse(raw ?? "null");
  } catch {
    return null;
  }
};

export function createSavedStore<T>({ at, read, write = (value) => value, keep = true }: Options<T>): SavedStore<T> {
  const place =
    typeof at === "string" ? { read: () => AsyncStorage.getItem(at), write: (text: string) => AsyncStorage.setItem(at, text) } : at;
  let value: T | null = null;
  let loading: Promise<T> | null = null;
  const listeners = new Set<() => void>();

  const put = (next: T) => {
    value = next;
    listeners.forEach((fn) => fn());
  };
  const save = latestOnly(async () => {
    if (keep && value != null) await place.write(JSON.stringify(write(value)));
  });
  const load = async () => {
    if (value != null) return value;
    loading ??= (keep ? place.read() : Promise.resolve(null))
      .then((raw) => {
        if (value == null) put(read(parse(raw)));
        return value as T;
      })
      .finally(() => {
        loading = null;
      });
    return loading;
  };

  return {
    get: () => value,
    load,
    async change(fix) {
      const now = value ?? (await load());
      // 읽기를 기다리는 사이 다른 것이 먼저 고쳤을 수 있다
      const next = fix(value ?? now);
      if (next === value) return;
      put(next);
      await save();
    },
    subscribe(fn) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
  };
}

/** 화면에서 쓴다 (아직 읽지 않았으면 null) */
export const useSaved = <T>(store: SavedStore<T>): T | null => useSyncExternalStore(store.subscribe, store.get, store.get);
