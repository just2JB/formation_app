import { useMemo } from "react";
import { FlatList, StyleSheet } from "react-native";
import { CARD_GAP, useCardGrid } from "@/lib/hooks/useCardGrid";
import type { PlayerItem } from "@/lib/storage/playerShelf";
import { PAGE } from "@/lib/theme";
import { FolderCard } from "./FolderCard";
import { MediaCard } from "./MediaCard";
import type { FolderView } from "./useShelf";

type Cell = { folder: FolderView } | { item: PlayerItem };

type Props = {
  folders: FolderView[];
  items: PlayerItem[];
  /** 고른 파일들 (고르는 중이 아니면 null) */
  picked: string[] | null;
  onOpenFolder: (folder: FolderView) => void;
  onFolderMenu: (folder: FolderView, x: number, y: number) => void;
  onOpen: (item: PlayerItem) => void;
  onMenu: (item: PlayerItem, x: number, y: number) => void;
  onPick: (item: PlayerItem) => void;
};

/** 폴더와 파일의 카드. 폴더가 앞에 온다 */
export function MediaGrid({ folders, items, picked, onOpenFolder, onFolderMenu, onOpen, onMenu, onPick }: Props) {
  const { cols, card, pad, bottom } = useCardGrid();
  const cells = useMemo<Cell[]>(() => [...folders.map((folder) => ({ folder })), ...items.map((item) => ({ item }))], [folders, items]);
  return (
    <FlatList
      // 한 줄에 놓는 수가 바뀌면 새로 짜야 한다
      key={cols}
      data={cells}
      numColumns={cols}
      keyExtractor={(cell) => ("folder" in cell ? cell.folder.id : cell.item.id)}
      contentContainerStyle={[styles.list, pad, { paddingBottom: bottom }]}
      columnWrapperStyle={styles.row}
      renderItem={({ item: cell }) =>
        "folder" in cell ? (
          <FolderCard folder={cell.folder} width={card} off={picked != null} onOpen={onOpenFolder} onMenu={onFolderMenu} />
        ) : (
          <MediaCard
            item={cell.item}
            width={card}
            picked={picked && picked.includes(cell.item.id)}
            onOpen={onOpen}
            onMenu={onMenu}
            onPick={onPick}
          />
        )
      }
    />
  );
}

const styles = StyleSheet.create({
  list: { width: "100%", maxWidth: PAGE.max, alignSelf: "center", paddingTop: 4 },
  row: { gap: CARD_GAP, marginBottom: 20 },
});
