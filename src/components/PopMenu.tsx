import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { MODAL_PROPS } from "@/lib/dialogs";
import { useBarInsets, useKeyboardInset } from "@/lib/hooks/useKeyboardInset";
import { colors } from "@/lib/theme";

export type PopMenuItem = {
  key: string;
  icon?: keyof typeof Ionicons.glyphMap;
  /** 그림 이름 대신 직접 그린 그림 */
  glyph?: ReactNode;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
  /** 지금 고른 값이면 오른쪽에 표시 */
  checked?: boolean;
};

type Props = {
  /** 누른 자리 (화면 기준) */
  x: number;
  y: number;
  label: string;
  title?: string;
  items: PopMenuItem[];
  /** 바깥을 눌러 닫을 때. 항목을 고르면 그 일을 먼저 하고 부른다 */
  onClose: () => void;
  children?: ReactNode;
};

const WIDTH = 220;
const EDGE = 8;
const GAP = 14;
const DISMISS_WAIT_MS = 400;
/** 메뉴 높이 어림: 테두리 · 안쪽 여백, 제목 줄, 항목 한 줄 */
const FRAME = 18;
const TITLE_H = 26;
const ITEM_H = 43;

/** 웹 StageMenu.jsx 이식: 누른 자리에 뜨는 메뉴. 손가락에 가리지 않게 누른 곳 위로, 자리가 없으면 아래로 */
export function PopMenu({ x, y, label, title, items, onClose, children }: Props) {
  const { width, height } = useWindowDimensions();
  const insets = useBarInsets();
  const keyboard = useKeyboardInset();
  const above = y > height * 0.45;
  // 메뉴 안 입력칸이 키보드에 가리지 않게 올린다
  const bottom = Math.max(height - y + GAP, keyboard > 0 ? keyboard + EDGE : 0);
  const left = Math.min(Math.max(EDGE + insets.left, x - WIDTH / 2), width - WIDTH - EDGE - insets.right);
  const room = above ? height - bottom - insets.top - EDGE : height - y - GAP - insets.bottom - EDGE;
  // 항목이 많아 누른 곳 위 · 아래 어느 한쪽에 다 안 들어가면, 숨은 항목이 생기지 않게 누른 곳을 덮더라도 화면 안에서 옮긴다
  const need = FRAME + (title ? TITLE_H : 0) + items.length * ITEM_H;
  const floor = height - insets.bottom - EDGE;
  const slid = !children && need > room ? Math.max(insets.top + EDGE, Math.min(y - need / 2, floor - need)) : null;
  const maxHeight = slid == null ? room : floor - slid;

  const pop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(pop, {
      toValue: 1,
      duration: 140,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: Platform.OS !== "web",
    }).start();
  }, [pop]);

  // iOS 는 창이 다 닫히기 전에 다른 창(파일 고르기 등)을 띄우면 같이 닫힌다 → 닫힌 뒤에 한다
  const [chosen, setChosen] = useState<PopMenuItem | null>(null);
  const done = useRef(false);
  const finish = (item: PopMenuItem) => {
    if (done.current) return;
    done.current = true;
    item.onPress();
    onClose();
  };
  const finishRef = useRef(finish);
  finishRef.current = finish;
  useEffect(() => {
    if (!chosen) return undefined;
    // 닫혔다는 알림(onDismiss)이 안 오는 경우에도 눌린 것은 한다
    const timer = setTimeout(() => finishRef.current(chosen), DISMISS_WAIT_MS);
    return () => clearTimeout(timer);
  }, [chosen]);

  return (
    <Modal
      visible={!chosen}
      transparent
      animationType="none"
      onRequestClose={onClose}
      onDismiss={() => chosen && finish(chosen)}
      {...MODAL_PROPS}
    >
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="닫기" />
      <Animated.View
        role="menu"
        accessibilityLabel={label}
        style={[
          styles.box,
          { left, maxHeight, opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) }] },
          slid != null ? { top: slid } : above ? { bottom } : { top: y + GAP },
        ]}
      >
        <ScrollView keyboardShouldPersistTaps="handled" bounces={false}>
          {title ? (
            <Text style={styles.title} numberOfLines={1}>
              {title}
            </Text>
          ) : null}
          {children}
          {items.map((item) => {
            const color = item.danger ? colors.danger : colors.text;
            return (
              <Pressable
                key={item.key}
                role="menuitem"
                accessibilityLabel={item.label}
                aria-checked={item.checked}
                disabled={item.disabled}
                onPress={() => (Platform.OS === "ios" ? setChosen(item) : finish(item))}
                style={({ pressed }) => [styles.item, pressed && styles.itemPressed, item.disabled && styles.off]}
              >
                {item.glyph ?? (item.icon ? <Ionicons name={item.icon} size={16} color={color} /> : null)}
                <Text style={[styles.text, { color }]} numberOfLines={1}>
                  {item.label}
                </Text>
                {item.checked ? <Ionicons name="checkmark" size={16} color={color} /> : null}
              </Pressable>
            );
          })}
        </ScrollView>
      </Animated.View>
    </Modal>
  );
}

// 05-timeline.css · 11-edit-polish.css (.fmMenu)
const styles = StyleSheet.create({
  box: {
    position: "absolute",
    width: WIDTH,
    padding: 8,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(236,236,238,0.08)",
    backgroundColor: colors.surface,
    boxShadow: "0px 18px 40px -14px rgba(0,0,0,0.6)",
  },
  title: { marginTop: 2, marginHorizontal: 8, marginBottom: 6, color: colors.textSub, fontSize: 12 },
  item: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 40, padding: 10, borderRadius: 10 },
  itemPressed: { backgroundColor: "rgba(236,236,238,0.08)" },
  off: { opacity: 0.4 },
  text: { flex: 1, fontSize: 14 },
});
