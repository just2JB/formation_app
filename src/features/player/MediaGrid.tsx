import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FlatList, StyleSheet, View, type LayoutChangeEvent } from "react-native";
import { CARD_GAP, useCardGrid } from "@/lib/hooks/useCardGrid";
import { usePageLayout } from "@/lib/hooks/usePageLayout";
import type { PlayerItem } from "@/lib/storage/playerShelf";
import { PAGE } from "@/lib/theme";
import { cardAt } from "@/model/cardGrid";
import { DragLayer, SPOT, dropBarAt, dropBarRoom } from "./DragLayer";
import { FolderCard } from "./FolderCard";
import { MediaCard } from "./MediaCard";
import { useCardDrag } from "./useCardDrag";
import type { FolderView } from "./useShelf";

/** 첫 줄의 위 · 줄과 줄 사이 */
const TOP = 4;
const ROW_GAP = 20;
/** 들고 있는 그림의 크기 (카드의 몇 배) */
const COPY = 0.72;

type Cell = { folder: FolderView } | { item: PlayerItem };

type Props = {
  folders: FolderView[];
  items: PlayerItem[];
  /** 폴더 안의 목록인지 */
  inFolder: boolean;
  /** 고른 파일들 (고르는 중이 아니면 null) */
  picked: string[] | null;
  onOpenFolder: (folder: FolderView) => void;
  onFolderMenu: (folder: FolderView, x: number, y: number) => void;
  onOpen: (item: PlayerItem) => void;
  onMenu: (item: PlayerItem, x: number, y: number) => void;
  onPick: (item: PlayerItem) => void;
  /** 끌어다 놓았다. spot: 폴더의 id, 또는 SPOT */
  onDrop: (item: PlayerItem, spot: string) => void;
};

/** 폴더와 파일의 카드. 폴더가 앞에 온다. 파일은 꾹 눌러 폴더나 아래의 칸으로 옮긴다 */
export function MediaGrid({ folders, items, inFolder, picked, onOpenFolder, onFolderMenu, onOpen, onMenu, onPick, onDrop }: Props) {
  const { cols, card, pad, bottom } = useCardGrid();
  const { insets } = usePageLayout();
  const cells = useMemo<Cell[]>(() => [...folders.map((folder) => ({ folder })), ...items.map((item) => ({ item }))], [folders, items]);

  const list = useRef<FlatList<Cell>>(null);
  /** 스크롤한 만큼과 목록 전체의 높이 */
  const scrolled = useRef(0);
  const length = useRef(0);
  useEffect(() => {
    scrolled.current = 0;
  }, [cols]);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [cardH, setCardH] = useState(0);
  const measureCard = useCallback(({ nativeEvent: { layout } }: LayoutChangeEvent) => setCardH(layout.height), []);

  const floor = size.height - dropBarRoom(insets.bottom);
  const spotAt = (x: number, y: number) => {
    if (y > floor) return [inFolder ? SPOT.out : SPOT.make, SPOT.remove][dropBarAt(x, size.width)] ?? null;
    const left = Math.max(0, size.width - PAGE.max) / 2 + pad.paddingLeft;
    const grid = { cols, width: card, height: cardH, gap: CARD_GAP, rowGap: ROW_GAP, left, top: TOP };
    const cell = cells[cardAt(grid, cells.length, x, y + scrolled.current)];
    return cell && "folder" in cell ? cell.folder.id : null;
  };
  const scrollBy = (px: number) => {
    const offset = Math.min(Math.max(0, scrolled.current + px), Math.max(0, length.current - size.height));
    if (offset !== scrolled.current) list.current?.scrollToOffset({ offset, animated: false });
  };
  const drag = useCardDrag({ spotAt, floor, scrollBy, onMenu, onDrop });

  return (
    <View style={styles.box} {...drag.box} onLayout={(e) => setSize(e.nativeEvent.layout)}>
      <FlatList
        ref={list}
        // 한 줄에 놓는 수가 바뀌면 새로 짜야 한다
        key={cols}
        data={cells}
        numColumns={cols}
        scrollEnabled={drag.held == null}
        onScroll={(e) => {
          scrolled.current = e.nativeEvent.contentOffset.y;
        }}
        onContentSizeChange={(_width, height) => {
          length.current = height;
        }}
        scrollEventThrottle={16}
        keyExtractor={(cell) => ("folder" in cell ? cell.folder.id : cell.item.id)}
        contentContainerStyle={[styles.list, pad, { paddingBottom: bottom }]}
        columnWrapperStyle={styles.row}
        renderItem={({ item: cell, index }) =>
          "folder" in cell ? (
            <FolderCard
              folder={cell.folder}
              width={card}
              off={picked != null}
              over={drag.over === cell.folder.id}
              onOpen={onOpenFolder}
              onMenu={onFolderMenu}
              onLayout={index === 0 ? measureCard : undefined}
            />
          ) : (
            <MediaCard
              item={cell.item}
              first={index === folders.length}
              width={card}
              picked={picked && picked.includes(cell.item.id)}
              held={drag.held?.id === cell.item.id}
              onOpen={onOpen}
              onHold={drag.lift}
              onMenu={onMenu}
              onPick={onPick}
              onLayout={index === 0 ? measureCard : undefined}
            />
          )
        }
      />
      {drag.held ? (
        <DragLayer
          item={drag.held}
          pos={drag.pos}
          over={drag.over}
          inFolder={inFolder}
          width={card * COPY}
          room={size.width}
          bottom={insets.bottom}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flex: 1, minHeight: 0 },
  list: { width: "100%", maxWidth: PAGE.max, alignSelf: "center", paddingTop: TOP },
  row: { gap: CARD_GAP, marginBottom: ROW_GAP },
});
