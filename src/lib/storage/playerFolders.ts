import { Platform } from "react-native";
import { byName, cleanPlayerFolders, folderName } from "@/model/playerFolder";
import { newMediaName } from "../media/pickMedia";
import { movePlayerItems, playerItemsIn, removePlayerItems } from "./playerShelf";
import { createSavedStore, useSaved } from "./savedStore";

/** 플레이어의 파일을 모아 두는 폴더 */
export type PlayerFolder = { id: string; name: string };

/** 이름순 */
const shelf = createSavedStore<PlayerFolder[]>({
  at: "yeogi.local.playerFolders.v1",
  read: cleanPlayerFolders,
  // 웹 빌드는 파일도 앱을 끄면 없어진다 (playerShelf)
  keep: Platform.OS !== "web",
});
const change = (fix: (folders: PlayerFolder[]) => PlayerFolder[]) => shelf.change((folders) => byName(fix(folders)));

/** 저장해 둔 폴더를 읽는다 (이미 읽었으면 바로 끝난다) */
export const loadPlayerFolders = shelf.load;

/** 폴더들 (아직 읽지 않았으면 null). 바뀌면 다시 그린다 */
export const usePlayerFolders = () => useSaved(shelf);

/** 새 폴더. 이름을 비웠거나 같은 이름이 있으면 다듬어 붙인다 */
export async function addPlayerFolder(name: string): Promise<PlayerFolder> {
  const folder = { id: newMediaName("folder", "x").replace(/\.x$/, ""), name };
  await change((folders) => {
    folder.name = folderName(name, folders);
    return [...folders, folder];
  });
  return folder;
}

export const renamePlayerFolder = (id: string, name: string) =>
  change((folders) => {
    const others = folders.filter((one) => one.id !== id);
    return folders.map((one) => (one.id === id ? { ...one, name: folderName(name, others) } : one));
  });

/** 폴더를 없앤다. withFiles 가 아니면 든 파일은 폴더 밖으로 나온다 */
export async function removePlayerFolder(id: string, withFiles: boolean): Promise<void> {
  const inside = playerItemsIn(id);
  // 하나씩 기다리면 든 파일이 잠깐 폴더 밖에 보인다
  await Promise.all([
    withFiles ? removePlayerItems(inside) : movePlayerItems(inside, null),
    change((folders) => folders.filter((one) => one.id !== id)),
  ]);
}
