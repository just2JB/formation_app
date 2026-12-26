import { uniqueName } from "./uniqueName.js";
import { t } from "./i18n.js";

/** 플레이어의 폴더: 이름만 들고 있다. 어느 폴더에 들었는지는 파일 쪽에 적는다 (playerItem 의 folder) */

export const FOLDER_NAME_MAX = 30;

/** 이름순. 숫자는 크기대로: "2주차" 다음에 "10주차" */
export const byName = (folders) => [...folders].sort((a, b) => a.name.localeCompare(b.name, "ko", { numeric: true }));

/** 저장해 둔 폴더들을 쓸 수 있는 모양으로 */
export function cleanPlayerFolders(raw) {
  const seen = new Set();
  const folders = (Array.isArray(raw) ? raw : []).flatMap((one) => {
    if (typeof one?.id !== "string" || !one.id || seen.has(one.id)) return [];
    seen.add(one.id);
    return [{ id: one.id, name: (typeof one.name === "string" && one.name.trim()) || t("새 폴더") }];
  });
  return byName(folders);
}

/** 적은 이름을 폴더 이름으로: 비었으면 "새 폴더", 다른 폴더와 같으면 뒤에 번호 */
export function folderName(typed, others) {
  const name = typed.trim().slice(0, FOLDER_NAME_MAX).trim() || t("새 폴더");
  return uniqueName(name, others.map((one) => one.name), FOLDER_NAME_MAX);
}

/** 파일을 폴더별로 나눈다 (순서는 그대로). 없어진 폴더를 가리키는 파일은 폴더 밖에 있는 것으로 본다 */
export function groupByFolder(items, folders) {
  const inside = new Map(folders.map((folder) => [folder.id, []]));
  const loose = [];
  for (const item of items) (inside.get(item.folder) ?? loose).push(item);
  return { loose, folders: folders.map((folder) => ({ ...folder, items: inside.get(folder.id) })) };
}
