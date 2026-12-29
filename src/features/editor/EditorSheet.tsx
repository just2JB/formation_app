import Ionicons from "@expo/vector-icons/Ionicons";
import type { ReactNode } from "react";
import { Animated, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { HelperWindow } from "@/features/helper/HelperWindow";
import { MODAL_PROPS } from "@/lib/dialogs";
import { useAppear } from "@/lib/hooks/useAppear";
import { landSheetSize, useEditorLayout } from "@/lib/hooks/useEditorLayout";
import { useBarInsets, useKeyboardInset } from "@/lib/hooks/useKeyboardInset";
import { colors } from "@/lib/theme";
import { t } from "@/model/i18n";
import { SheetScroll } from "./ui/SheetScroll";

type Props = {
  title: string;
  /** 제목 옆에 흐리게 붙는 수 */
  count?: number;
  /** 넓은 화면에서 붙는 벽 */
  side?: "left" | "right";
  /** 폰에서 늘 가장 높게: 찾기로 목록이 줄어도 입력칸 자리가 그대로다 */
  tall?: boolean;
  onClose: () => void;
  children: ReactNode;
};

/** 웹 EditorSheet.jsx 이식: 폰은 아래에서, 넓은 화면은 왼쪽(side="right" 면 오른쪽) 벽에서 열린다 */
export function EditorSheet({ title, count, side = "left", tall = false, onClose, children }: Props) {
  const { width, height, wide, land } = useEditorLayout();
  const insets = useBarInsets();
  const keyboard = useKeyboardInset();
  const right = side === "right";

  // 벽 쪽에서 24 만큼 밀려 들어온다 (fmSheetLeft / fmSheetRight 0.2s)
  const slide = useAppear(200, wide);

  const bottom = keyboard > 0 ? keyboard : insets.bottom;
  const panelStyle = wide
    ? [
        styles.wall,
        right ? styles.wallRight : styles.wallLeft,
        // 노치가 있는 벽이면 그만큼 안쪽으로
        { paddingTop: insets.top, paddingLeft: right ? 0 : insets.left, paddingRight: right ? insets.right : 0 },
        {
          opacity: slide,
          transform: [{ translateX: slide.interpolate({ inputRange: [0, 1], outputRange: [right ? 24 : -24, 0] }) }],
        },
      ]
    : [
        styles.sheet,
        { maxHeight: height * 0.8 },
        width >= 600 && styles.sheetMid,
        land && landSheetSize(width, height),
        tall && { height },
      ];

  return (
    <Modal visible transparent animationType={wide ? "fade" : "slide"} onRequestClose={onClose} {...MODAL_PROPS}>
      <HelperWindow>
        <View style={[styles.backdrop, wide ? (right ? styles.toRight : styles.toLeft) : styles.toBottom]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t("닫기")} />
          <Animated.View style={[panelStyle, { paddingBottom: bottom }]} accessibilityViewIsModal>
            {wide ? null : <View style={styles.handle} />}
            <View style={styles.head}>
              <Text style={styles.title} accessibilityRole="header">
                {title}
                {count == null ? null : <Text style={styles.count}> {count}</Text>}
              </Text>
              <Pressable
                onPress={onClose}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={t("닫기")}
                style={({ pressed }) => [styles.close, pressed && styles.closePressed]}
              >
                <Ionicons name="close" size={20} color={colors.text} />
              </Pressable>
            </View>
            <SheetScroll keyboard={keyboard} fill={wide || tall} style={styles.body}>
              {children}
            </SheetScroll>
          </Animated.View>
        </View>
      </HelperWindow>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)" },
  toBottom: { justifyContent: "flex-end" },
  toLeft: { flexDirection: "row", justifyContent: "flex-start" },
  toRight: { flexDirection: "row", justifyContent: "flex-end" },
  sheet: {
    width: "100%",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    backgroundColor: colors.surface,
    overflow: "hidden",
  },
  // 11-edit-polish.css (600–819px): 가운데 520
  sheetMid: { alignSelf: "center", width: 520 },
  wall: { width: 360, height: "100%", backgroundColor: colors.surface, overflow: "hidden" },
  wallLeft: { borderTopRightRadius: 22, borderBottomRightRadius: 22 },
  wallRight: { borderTopLeftRadius: 22, borderBottomLeftRadius: 22 },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    marginTop: 8,
    borderRadius: 999,
    backgroundColor: "rgba(236,236,238,0.2)",
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 10,
    paddingRight: 10,
    paddingBottom: 4,
    paddingLeft: 18,
  },
  title: { color: colors.text, fontSize: 16, fontWeight: "600" },
  count: { color: colors.textSub, fontWeight: "500" },
  close: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  closePressed: { backgroundColor: "rgba(236,236,238,0.1)" },
  body: { gap: 10, paddingTop: 6, paddingHorizontal: 12, paddingBottom: 14 },
});
