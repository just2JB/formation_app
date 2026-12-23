import AsyncStorage from "@react-native-async-storage/async-storage";
import { Directory, File, Paths } from "expo-file-system";
import { useSyncExternalStore } from "react";
import { Platform } from "react-native";
import { cleanPlayerItem, fileTitle } from "@/model/playerItem";
import { isVideoFile } from "@/model/videoSound";
import { dirSize } from "./dirSize";
import { dropFile, keepMedia, mediaExt, newMediaName, pickMediaFile, pickVideoFromPhotos, type MediaSource } from "./pickMedia";
import { videoShot } from "./videoShot";

/** 플레이어에 넣어 둔 영상 · 음원. 대형과 상관없이 이 기기에만 둔다 */
type Stored = NonNullable<ReturnType<typeof cleanPlayerItem>>;
export type PlayerItem = Stored & {
  /** 지금 쓸 수 있는 주소 */
  uri: string;
  thumbUri: string | null;
};
export type PlayerPatch = Partial<Omit<Stored, "id" | "file" | "video">>;

const STORAGE_KEY = "yeogi.local.player.v1";
const DIR = "yeogi-player";
const isWeb = Platform.OS === "web";

const playerDir = () => new Directory(Paths.document, DIR);
/** 플레이어에 넣은 파일이 차지하는 크기 */
export const playerBytes = () => dirSize(playerDir());

/** 저장은 파일 이름만 한다: iOS 는 앱을 업데이트하면 앱 폴더 주소가 바뀐다 */
const uriOf = (file: string) => (isWeb ? file : new File(playerDir(), file).uri);

function toItem(raw: unknown): PlayerItem | null {
  const stored = cleanPlayerItem(raw);
  return stored && { ...stored, uri: uriOf(stored.file), thumbUri: stored.thumb ? uriOf(stored.thumb) : null };
}

/** 최근에 연 것부터. 화면을 옮겨 다닐 때 기다리지 않게 한 번 읽은 것을 들고 있는다 (아직이면 null) */
let shelf: PlayerItem[] | null = null;
const listeners = new Set<() => void>();

function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
const read = () => shelf;

/** 목록 (아직 읽지 않았으면 null). 바뀌면 다시 그린다 */
export const usePlayerItems = () => useSyncExternalStore(subscribe, read, read);

/** 목록의 하나 (없거나 아직 읽지 않았으면 null) */
export function usePlayerItem(id: string): PlayerItem | null {
  const readOne = () => shelf?.find((item) => item.id === id) ?? null;
  return useSyncExternalStore(subscribe, readOne, readOne);
}

function put(items: PlayerItem[]) {
  shelf = items.sort((a, b) => b.openedAt - a.openedAt);
  listeners.forEach((fn) => fn());
}

/** 저장해 둔 목록을 읽는다 (이미 읽었으면 바로 끝난다) */
export async function loadPlayer(): Promise<PlayerItem[]> {
  if (shelf) return shelf;
  let found: PlayerItem[] = [];
  // 웹 빌드의 파일 주소(blob:)는 새로고침하면 사라진다 → 저장하지 않는다
  if (!isWeb) {
    try {
      const parsed: unknown = JSON.parse((await AsyncStorage.getItem(STORAGE_KEY)) ?? "[]");
      if (Array.isArray(parsed)) found = parsed.map(toItem).filter((item) => item != null);
    } catch {
      /* 읽을 수 없으면 없는 것으로 */
    }
  }
  if (!shelf) put(found);
  return shelf ?? found;
}

/** 읽고 고쳐 쓰는 일이 겹치지 않게 차례로 */
let queue: Promise<unknown> = Promise.resolve();
function change(fix: (items: PlayerItem[]) => PlayerItem[]): Promise<void> {
  const run = queue.then(async () => {
    put(fix(await loadPlayer()));
    if (isWeb) return;
    const stored = (shelf ?? []).map(({ uri: _uri, thumbUri: _thumbUri, ...rest }) => rest);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
  });
  queue = run.catch(() => {});
  return run;
}

export const patchPlayerItem = (id: string, patch: PlayerPatch) =>
  change((items) => items.map((item) => (item.id === id ? (toItem({ ...item, ...patch }) ?? item) : item)));

export async function removePlayerItem({ id }: PlayerItem): Promise<void> {
  let gone: PlayerItem | undefined;
  await change((items) => {
    gone = items.find((item) => item.id === id);
    return items.filter((item) => item.id !== id);
  });
  if (!gone) return;
  dropFile(gone.uri);
  if (gone.thumbUri) dropFile(gone.thumbUri);
}

/** 골라서 앱에 넣는다 (고르지 않았으면 null). onKeep: 다 골라서 넣기 시작할 때 (오래 걸릴 수 있다) */
export async function addPlayerItem(from: MediaSource, onKeep: () => void): Promise<PlayerItem | null> {
  const picked = await (from === "photos" ? pickVideoFromPhotos() : pickMediaFile(["audio/*", "video/*"], ""));
  if (!picked) return null;
  onKeep();
  const video = from === "photos" || isVideoFile(picked.mime, picked.name);
  let file = picked.uri;
  let bytes = 0;
  if (!isWeb) {
    const kept = await keepMedia(picked.uri, playerDir(), newMediaName("media", mediaExt(picked.name, picked.uri) ?? (video ? "mp4" : "m4a")));
    file = kept.name;
    bytes = kept.size ?? 0;
  }
  const { aspect, durationMs } = picked;
  const id = newMediaName("item", "p").replace(/\.p$/, "");
  const item = toItem({ id, file, video, bytes, aspect, durationMs, name: fileTitle(picked.name), openedAt: Date.now() });
  if (!item) return null;
  await change((items) => [item, ...items]);
  if (video) void addShot(item);
  return item;
}

/** 목록에 보일 장면은 넣은 뒤에 따로 뽑는다 (바로 틀 수 있게) */
async function addShot({ id, uri, durationMs }: PlayerItem) {
  // 맨 앞은 검은 화면이나 카메라를 놓는 장면일 때가 많다
  const shot = await videoShot(uri, durationMs > 0 ? Math.min(10, durationMs / 10_000) : 1);
  if (!shot) return;
  try {
    const kept = await keepMedia(shot.uri, playerDir(), newMediaName("thumb", "jpg"));
    // 뽑는 사이에 지웠으면 그림도 남기지 않는다
    if (shelf?.some((item) => item.id === id)) await patchPlayerItem(id, { thumb: kept.name, aspect: shot.aspect });
    else dropFile(kept.uri);
  } catch {
    /* 그림이 없어도 쓸 수 있다 */
  }
}
