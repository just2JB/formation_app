import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { FlatList, StyleSheet } from "react-native";
import { HeaderButton, PageHeader } from "@/components/PageHeader";
import { PopMenu } from "@/components/PopMenu";
import { CARD_GAP, useCardGrid } from "@/lib/hooks/useCardGrid";
import { useJob } from "@/lib/hooks/useJob";
import type { MediaSource } from "@/lib/media/pickMedia";
import { addPlayerItem, loadPlayer, removePlayerItem, usePlayerItems, type PlayerItem } from "@/lib/storage/playerShelf";
import { PAGE } from "@/lib/theme";
import { EmptyPlayer } from "./EmptyPlayer";
import { MediaCard } from "./MediaCard";
import { useMediaMenu } from "./useMediaMenu";

/** 플레이어 탭: 넣어 둔 영상 · 음원. 최근에 연 것부터 */
export function PlayerHome() {
  const router = useRouter();
  const items = usePlayerItems();
  const { cols, card, pad, bottom } = useCardGrid();
  const { busy, run } = useJob();
  const [keeping, setKeeping] = useState(false);
  const [addMenu, setAddMenu] = useState<{ x: number; y: number } | null>(null);
  const menu = useMediaMenu((item) => void run(() => removePlayerItem(item), "지우지 못했어요."));

  useEffect(() => {
    void loadPlayer();
  }, []);

  const open = useCallback((item: PlayerItem) => router.push({ pathname: "/play/[id]", params: { id: item.id } }), [router]);
  const add = (from: MediaSource) =>
    run(async () => {
      try {
        const added = await addPlayerItem(from, () => setKeeping(true));
        if (added) open(added);
      } finally {
        setKeeping(false);
      }
    }, "파일을 넣지 못했어요. 저장 공간을 확인해 주세요.");

  const empty = items?.length === 0;
  return (
    <>
      <PageHeader title="플레이어" doing={keeping ? "파일을 넣는 중" : null}>
        {empty ? null : (
          <HeaderButton
            icon="add"
            text="추가"
            label="영상 · 음원 추가"
            busy={busy}
            onPress={(e) => setAddMenu({ x: e.nativeEvent.pageX, y: e.nativeEvent.pageY })}
          />
        )}
      </PageHeader>
      {empty ? (
        <EmptyPlayer busy={busy} onPick={(from) => void add(from)} />
      ) : (
        <FlatList
          // 한 줄에 놓는 수가 바뀌면 새로 짜야 한다
          key={cols}
          data={items ?? []}
          numColumns={cols}
          keyExtractor={(item) => item.id}
          contentContainerStyle={[styles.list, pad, { paddingBottom: bottom }]}
          columnWrapperStyle={styles.row}
          renderItem={({ item }) => <MediaCard item={item} width={card} onOpen={open} onMenu={menu.open} />}
        />
      )}
      {addMenu ? (
        <PopMenu
          {...addMenu}
          label="영상 · 음원 추가"
          onClose={() => setAddMenu(null)}
          items={[
            { key: "photos", icon: "images-outline", label: "사진 앱에서 고르기", onPress: () => void add("photos") },
            { key: "files", icon: "folder-open-outline", label: "파일에서 고르기", onPress: () => void add("files") },
          ]}
        />
      ) : null}
      {menu.element}
    </>
  );
}

const styles = StyleSheet.create({
  list: { width: "100%", maxWidth: PAGE.max, alignSelf: "center", paddingTop: 4 },
  row: { gap: CARD_GAP, marginBottom: 20 },
});
