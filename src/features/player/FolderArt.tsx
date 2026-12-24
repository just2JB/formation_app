import { StyleSheet, View } from "react-native";
import type { PlayerItem } from "@/lib/storage/playerShelf";
import { colors, radius } from "@/lib/theme";
import { MEDIA_ASPECT, MediaArt } from "./MediaArt";

const PAD = 10;
const GAP = 6;
const SLOTS = [0, 1, 2, 3];

/** 폴더 그림: 든 파일 네 개까지. 빈 칸도 보여서 파일 하나짜리 카드와 갈린다 */
export function FolderArt({ items, width }: { items: PlayerItem[]; width: number }) {
  const height = width / MEDIA_ASPECT;
  const tile = { width: (width - PAD * 2 - GAP) / 2, height: (height - PAD * 2 - GAP) / 2 };
  return (
    <View style={[styles.box, { width, height }]}>
      {SLOTS.map((i) => (
        <View key={i} style={[styles.tile, tile, !items[i] && styles.blank]}>
          {items[i] ? <MediaArt item={items[i]} {...tile} /> : null}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: "row", flexWrap: "wrap", gap: GAP, padding: PAD, borderRadius: radius.lg, backgroundColor: colors.surface },
  tile: { alignItems: "center", justifyContent: "center", borderRadius: 6, overflow: "hidden", backgroundColor: colors.surface2 },
  blank: { backgroundColor: "rgba(236,236,238,0.04)" },
});
