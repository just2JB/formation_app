import { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { CardTitle } from "@/components/CardTitle";
import { colors } from "@/lib/theme";
import { FolderArt } from "./FolderArt";
import type { FolderView } from "./useShelf";

type Props = {
  folder: FolderView;
  /** 카드 폭 */
  width: number;
  /** 파일을 고르는 중: 흐리게 두고 열지 않는다 */
  off: boolean;
  onOpen: (folder: FolderView) => void;
  onMenu: (folder: FolderView, x: number, y: number) => void;
};

/** 목록의 폴더 하나 */
export const FolderCard = memo(function FolderCard({ folder, width, off, onOpen, onMenu }: Props) {
  const { name, items } = folder;
  const open = () => {
    if (!off) onOpen(folder);
  };
  return (
    <View style={[{ width }, off && styles.off]}>
      <Pressable
        style={({ pressed }) => pressed && styles.pressed}
        onPress={open}
        onLongPress={off ? undefined : (e) => onMenu(folder, e.nativeEvent.pageX, e.nativeEvent.pageY)}
        disabled={off}
        accessibilityRole="button"
        accessibilityLabel={`${name} 폴더 열기`}
      >
        <FolderArt items={items} width={width} />
      </Pressable>
      <CardTitle title={name} onPress={open} onMenu={off ? undefined : (x, y) => onMenu(folder, x, y)} />
      <Text style={styles.meta} numberOfLines={1}>
        폴더 · {items.length}개
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({
  off: { opacity: 0.35 },
  pressed: { opacity: 0.6 },
  meta: { marginTop: 4, paddingLeft: 2, color: colors.textSub, fontSize: 12, lineHeight: 18 },
});
