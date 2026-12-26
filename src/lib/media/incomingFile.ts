import { Directory, File, Paths } from "expo-file-system";
import { clearSharedPayloads, getSharedPayloads } from "expo-sharing";
import { useSyncExternalStore } from "react";
import { Platform } from "react-native";
import { t } from "@/model/i18n";
import { incomingKind, uriName } from "@/model/incoming";
import { newMediaName, type PickedMedia } from "./pickMedia";

/**
 * 다른 앱에서 "열기" 나 "공유" 로 받은 영상 · 음원.
 * 주소는 화면 주소(파라미터)에 싣지 않고 여기 맡아 둔다: yeogi://open 링크로는 어떤 파일을 열지 정할 수 없다.
 */
export type IncomingFile = { uri: string };

let waiting: IncomingFile | null = null;
const listeners = new Set<() => void>();

function sharedUri(): string | null {
  try {
    const shared = getSharedPayloads();
    if (shared.length > 0) clearSharedPayloads();
    return shared.find(({ value }) => incomingKind(value, Platform.OS) === "file")?.value ?? null;
  } catch {
    return null;
  }
}

/**
 * 밖에서 온 주소가 파일이면 맡아 두고 true.
 * 안드로이드는 뒤에서 꺼진 앱을 공유로 다시 켤 때 공유 주소를 주지 않는다. 그래서 켤 때(initial)는 공유받은 것이 있는지도 본다
 */
export function catchIncoming(url: string, initial: boolean): boolean {
  const kind = incomingKind(url, Platform.OS);
  const shared = kind === "shared" || (initial && !kind && Platform.OS === "android");
  const uri = shared ? sharedUri() : kind && url;
  if (!kind && !uri) return false;
  waiting = uri ? { uri } : null;
  listeners.forEach((fn) => fn());
  return true;
}

/** 다 넣은 파일은 잊는다 (그사이 온 다른 파일은 그대로 둔다) */
export function forgetIncoming(file: IncomingFile) {
  if (waiting === file) waiting = null;
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
const read = () => waiting;

/** 맡아 둔 파일 (없으면 null) */
export const useIncoming = () => useSyncExternalStore(subscribe, read, read);

const BOX = "yeogi-incoming";
let receiving = 0;

/**
 * 받은 파일을 앱 안으로 가져와 keep 에 넘긴다.
 * 안드로이드가 주는 주소에는 파일 이름이 없다. 폴더로 복사하면 본래 이름으로 저장되므로, 빈 폴더에 받아 이름을 알아낸다.
 */
export async function receiveIncoming<T>(uri: string, keep: (file: PickedMedia) => Promise<T>): Promise<T> {
  const source = new File(uri);
  const mime = source.type ?? "";
  const received = (file: string) => ({ uri: file, name: uriName(file), mime, aspect: null, durationMs: 0 });
  // iOS 는 이미 앱 폴더에 본래 이름으로 넣어 주었다
  if (uri.startsWith("file:")) return keep(received(uri));

  const all = new Directory(Paths.document, BOX);
  // 받다가 앱이 꺼져 남은 것
  if (receiving === 0) dropFolder(all);
  receiving += 1;
  const box = new Directory(all, newMediaName("in", "d"));
  try {
    box.create({ intermediates: true });
    await source.copy(box);
    const file = box.list().find((one) => one instanceof File);
    if (!file) throw new Error(t("받은 파일이 없습니다"));
    return await keep(received(file.uri));
  } finally {
    receiving -= 1;
    dropFolder(box);
  }
}

/** 남은 저장 공간보다 큰 파일인지 (크기를 모르면 false) */
export function lacksRoom(uri: string): boolean {
  try {
    return new File(uri).size > Paths.availableDiskSpace;
  } catch {
    return false;
  }
}

function dropFolder(folder: Directory) {
  try {
    if (folder.exists) folder.delete();
  } catch {
    /* 다음에 받을 때 다시 지운다 */
  }
}
