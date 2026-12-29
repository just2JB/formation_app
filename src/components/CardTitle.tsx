import Ionicons from "@expo/vector-icons/Ionicons";
import type { ComponentRef, Ref } from "react";
import { StyleSheet, Text, View, type GestureResponderEvent } from "react-native";
import { colors } from "@/lib/theme";
import { t, type Words } from "@/model/i18n";
import { Jelly } from "./Jelly";

export type CardTag = {
  icon: keyof typeof Ionicons.glyphMap;
  text: Words;
  /** 알고 있어야 하는 상태: 그림만 두지 않고 글로도 보인다 */
  strong?: boolean;
};

type Props = {
  title: string;
  tag?: CardTag | null;
  onPress: () => void;
  /** 꾹 눌렀을 때. 그림과 같은 일을 한다 */
  onLongPress?: (e: GestureResponderEvent) => void;
  /** 없으면 메뉴 버튼을 두지 않는다 */
  onMenu?: (x: number, y: number) => void;
  /** 메뉴 버튼 */
  menuRef?: Ref<ComponentRef<typeof View>>;
};

/** 목록 카드의 제목 줄: 이름 · 상태 그림 · 메뉴 버튼 */
export function CardTitle({ title, tag, onPress, onLongPress, onMenu, menuRef }: Props) {
  return (
    <View style={styles.row}>
      <Text style={styles.title} numberOfLines={1} onPress={onPress} onLongPress={onLongPress}>
        {title}
      </Text>
      {tag ? <Ionicons name={tag.icon} size={14} color={colors.textSub} accessibilityLabel={t(tag.text)} /> : null}
      {onMenu ? (
        <Jelly
          ref={menuRef}
          feel="icon"
          style={styles.more}
          onPress={(e) => onMenu(e.nativeEvent.pageX, e.nativeEvent.pageY)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={t("{title} 메뉴", { title })}
        >
          <Ionicons name="ellipsis-horizontal" size={17} color={colors.textSub} />
        </Jelly>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 4, height: 24, marginTop: 8, paddingLeft: 2 },
  title: { flex: 1, minWidth: 0, color: colors.text, fontSize: 15, lineHeight: 22, fontWeight: "600" },
  more: { width: 28, height: 24, alignItems: "center", justifyContent: "center" },
});
