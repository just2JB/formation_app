import { Directory, File, Paths } from "expo-file-system";
import { useSyncExternalStore } from "react";
import { Platform } from "react-native";
import { t } from "@/model/i18n";
import { cleanPlayerItem, fileTitle } from "@/model/playerItem";
import { isVideoFile } from "@/model/videoSound";
import { receiveIncoming } from "../media/incomingFile";
import {
  dropFile,
  keepMedia,
  mediaExt,
  newMediaName,
  pickMediaFile,
  pickVideoFromPhotos,
  type MediaSource,
  type PickedMedia,
} from "../media/pickMedia";
import { videoShot } from "../media/videoShot";
import { dirSize } from "./dirSize";
import { createSavedStore, useSaved } from "./savedStore";

/** 플레이어에 넣어 둔 영상 · 음원. 대형과 상관없이 이 기기에만 둔다 */
type Stored = NonNullable<ReturnType<typeof cleanPlayerItem>>;
export type PlayerItem = Stored & {
  /** 지금 쓸 수 있는 주소 */
  uri: string;
  thumbUri: string | null;
};
export type PlayerPatch = Partial<Omit<Stored, "id" | "file" | "video">>;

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

const recentFirst = (items: PlayerItem[]) => [...items].sort((a, b) => b.openedAt - a.openedAt);

/** 최근에 연 것부터 */
const shelf = createSavedStore<PlayerItem[]>({
  at: "yeogi.local.player.v1",
  read: (raw) => recentFirst(Array.isArray(raw) ? raw.map(toItem).filter((item) => item != null) : []),
  write: (items) => items.map(({ uri: _uri, thumbUri: _thumbUri, ...rest }) => rest),
  keep: !isWeb,
});
const change = (fix: (items: PlayerItem[]) => PlayerItem[]) => shelf.change((items) => recentFirst(fix(items)));

/** 저장해 둔 목록을 읽는다 (이미 읽었으면 바로 끝난다) */
export const loadPlayer = shelf.load;

/** 목록 (아직 읽지 않았으면 null). 바뀌면 다시 그린다 */
export const usePlayerItems = () => useSaved(shelf);

/** 목록의 하나 (없거나 아직 읽지 않았으면 null) */
export function usePlayerItem(id: string): PlayerItem | null {
  const read = () => shelf.get()?.find((item) => item.id === id) ?? null;
  return useSyncExternalStore(shelf.subscribe, read, read);
}

export const patchPlayerItem = (id: string, patch: PlayerPatch) =>
  change((items) => items.map((item) => (item.id === id ? (toItem({ ...item, ...patch }) ?? item) : item)));

/** 폴더에 든 파일들의 id */
export const playerItemsIn = (folder: string) => (shelf.get() ?? []).filter((item) => item.folder === folder).map((item) => item.id);

/** 폴더로 옮긴다 (null: 폴더 밖으로) */
export const movePlayerItems = (ids: string[], folder: string | null) =>
  change((items) => items.map((item) => (ids.includes(item.id) ? { ...item, folder } : item)));

export async function removePlayerItems(ids: string[]): Promise<void> {
  let gone: PlayerItem[] = [];
  await change((items) => {
    gone = items.filter((item) => ids.includes(item.id));
    return items.filter((item) => !ids.includes(item.id));
  });
  for (const { uri, thumbUri } of gone) {
    dropFile(uri);
    if (thumbUri) dropFile(thumbUri);
  }
}

/** 골라서 앱에 넣는다 (고르지 않았으면 null). onKeep: 다 골라서 넣기 시작할 때 (오래 걸릴 수 있다) */
export async function addPlayerItem(from: MediaSource, folder: string | null, onKeep: () => void): Promise<PlayerItem | null> {
  const picked = await (from === "photos" ? pickVideoFromPhotos() : pickMediaFile(["audio/*", "video/*"], ""));
  if (!picked) return null;
  onKeep();
  return shelve(picked, { folder, video: from === "photos" || isVideoFile(picked.mime, picked.name) });
}

/** 다른 앱에서 연 파일을 넣는다 (폴더 밖에). 이미 넣은 파일이면 그것을 돌려준다 */
export async function openIncoming(uri: string): Promise<PlayerItem> {
  const size = new File(uri).size;
  // 같은 주소를 또 열었으면 다시 받지 않는다. 읽을 권한이 없어 크기를 모를 때도 넣어 둔 것을 튼다
  const again = (await shelf.load()).find((item) => item.from === uri && (!size || item.bytes === size));
  if (again) return again;
  return receiveIncoming(uri, async (file) => {
    const video = isVideoFile(file.mime, file.name);
    const name = fileTitle(file.name);
    const bytes = new File(file.uri).size;
    const same = shelf.get()?.find((item) => item.bytes === bytes && item.video === video && item.name === name);
    if (same) {
      dropFile(file.uri);
      return same;
    }
    const item = await shelve(file, { folder: null, video, from: uri });
    if (!item) throw new Error(t("파일을 넣지 못했습니다"));
    return item;
  });
}

/** 받은 파일을 앱 폴더로 옮기고 목록 맨 앞에 올린다 */
async function shelve(picked: PickedMedia, about: Pick<Stored, "folder" | "video"> & { from?: string }): Promise<PlayerItem | null> {
  let file = picked.uri;
  let bytes = 0;
  if (!isWeb) {
    // 받은 크기를 적는다: 같은 파일을 또 열었는지 이것으로 견주는데(openIncoming), 앱에 두면서 차례표를 붙인 파일은 조금 커진다
    const received = new File(picked.uri).size;
    const kept = await keepMedia(picked.uri, playerDir(), newMediaName("media", mediaExt(picked.name, picked.uri) ?? (about.video ? "mp4" : "m4a")));
    file = kept.name;
    bytes = received || kept.size || 0;
  }
  const { aspect, durationMs } = picked;
  const id = newMediaName("item", "p").replace(/\.p$/, "");
  const item = toItem({ ...about, id, file, bytes, aspect, durationMs, name: fileTitle(picked.name), openedAt: Date.now() });
  if (!item) return null;
  await change((items) => [item, ...items]);
  if (item.video) void addShot(item);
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
    if (shelf.get()?.some((item) => item.id === id)) await patchPlayerItem(id, { thumb: kept.name, aspect: shot.aspect });
    else dropFile(kept.uri);
  } catch {
    /* 그림이 없어도 쓸 수 있다 */
  }
}
