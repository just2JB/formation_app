import { useEffect, useMemo } from "react";
import { loadPlayerFolders, usePlayerFolders, type PlayerFolder } from "@/lib/storage/playerFolders";
import { loadPlayer, usePlayerItems, type PlayerItem } from "@/lib/storage/playerShelf";
import { groupByFolder } from "@/model/playerFolder";

export type FolderView = PlayerFolder & { items: PlayerItem[] };
export type Shelf = { folders: FolderView[]; loose: PlayerItem[] };

/** 플레이어에 넣어 둔 것을 폴더별로 (아직 읽지 않았으면 null) */
export function useShelf(): Shelf | null {
  const items = usePlayerItems();
  const folders = usePlayerFolders();
  useEffect(() => {
    void loadPlayer();
    void loadPlayerFolders();
  }, []);
  return useMemo(() => (items && folders ? (groupByFolder(items, folders) as Shelf) : null), [items, folders]);
}
