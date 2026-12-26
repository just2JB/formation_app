import { memo } from "react";
import { StyleSheet, Text, View, type GestureResponderEvent, type ViewProps } from "react-native";
import { CardTitle } from "@/components/CardTitle";
import { Jelly } from "@/components/Jelly";
import { colors, radius } from "@/lib/theme";
import { t } from "@/model/i18n";
import { FolderArt } from "./FolderArt";
import type { FolderView } from "./useShelf";

type Props = {
  folder: FolderView;
  /** 카드 폭 */
  width: number;
  /** 파일을 고르는 중: 흐리게 두고 열지 않는다 */
  off: boolean;
  /** 들고 있는 파일이 이 위에 있다: 놓으면 들어간다 */
  over: boolean;
  onOpen: (folder: FolderView) => void;
  onMenu: (folder: FolderView, x: number, y: number) => void;
  onLayout?: ViewProps["onLayout"];
};

/** 목록의 폴더 하나 */
export const FolderCard = memo(function FolderCard({ folder, width, off, over, onOpen, onMenu, onLayout }: Props) {
  const { name, items } = folder;
  const open = () => {
    if (!off) onOpen(folder);
  };
  const hold = off ? undefined : (e: GestureResponderEvent) => onMenu(folder, e.nativeEvent.pageX, e.nativeEvent.pageY);
  return (
    <View style={[{ width }, off && styles.off]} onLayout={onLayout}>
      <Jelly
        feel="card"
        onPress={open}
        onLongPress={hold}
        disabled={off}
        accessibilityRole="button"
        accessibilityLabel={t("{name} 폴더 열기", { name })}
      >
        <FolderArt items={items} width={width} />
        {over ? <View style={styles.ring} /> : null}
      </Jelly>
      <CardTitle title={name} onPress={open} onLongPress={hold} onMenu={off ? undefined : (x, y) => onMenu(folder, x, y)} />
      <Text style={styles.meta} numberOfLines={1} onPress={open} onLongPress={hold}>
        {t("폴더 · {n}개", { n: items.length })}
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({
  off: { opacity: 0.35 },
  ring: { ...StyleSheet.absoluteFill, borderWidth: 2, borderColor: colors.text, borderRadius: radius.lg, backgroundColor: "rgba(236,236,238,0.12)" },
  meta: { marginTop: 4, paddingLeft: 2, color: colors.textSub, fontSize: 12, lineHeight: 18 },
});
