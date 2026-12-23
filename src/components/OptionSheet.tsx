import { useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { MODAL_PROPS } from "@/lib/dialogs";
import { colors } from "@/lib/theme";
import { useEditorLayout } from "@/lib/useEditorLayout";
import { useBarInsets } from "@/lib/useKeyboardInset";

type Props = {
  title: string;
  onClose: () => void;
  /** 넓은 화면에서 위쪽 단추 아래에 뜨는 창의 맨 위 자리 (화면 기준). 없으면 늘 아래에서 올라온다 */
  dropTop?: number;
  /** 넓은 화면에서 이 단추(화면 기준) 바로 위에 뜬다. dropTop 과 같이 쓰지 않는다 */
  above?: { left: number; top: number; width: number };
  children: ReactNode;
};

/** 웹 OptionTiles.jsx OptionSheet 이식: 폰은 아래에서 올라오는 시트, 넓은 화면은 누른 단추 옆에 뜨는 창 (폭 400) */
export function OptionSheet({ title, onClose, dropTop, above, children }: Props) {
  const { width, height, wide, land } = useEditorLayout();
  const insets = useBarInsets();
  const pop = wide && (dropTop != null || above != null);
  /** 창이 그려지는 칸의 크기 (단추 위에 띄울 때만 쓴다) */
  const [host, setHost] = useState<{ w: number; h: number } | null>(null);

  // 떠오르기 (fmPopUp 0.18s)
  const rise = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!pop) return;
    Animated.timing(rise, {
      toValue: 1,
      duration: 180,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: Platform.OS !== "web",
    }).start();
  }, [pop, rise]);

  const panel = pop
    ? [
        styles.pop,
        {
          ...(above
            ? {
                left: Math.min(Math.max(above.left + above.width / 2 - POP_W / 2, 12), (host?.w ?? width) - POP_W - 12),
                bottom: (host?.h ?? height) - above.top + 8,
                maxHeight: above.top - 16,
              }
            : {
                top: dropTop,
                right: 12 + insets.right,
                maxHeight: Math.min(640, height - (dropTop ?? 0) - 16 - insets.bottom),
              }),
          opacity: rise,
          transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
        },
      ]
    : [
        styles.sheet,
        // 아래 시스템 막대는 스크롤 밖에서 비킨다: 안(contentContainer)에 두면 넘칠 때 버튼이 막대 뒤로 지나간다
        { paddingBottom: insets.bottom, maxHeight: land ? height - 8 : height * 0.86 + insets.bottom },
        (width >= 600 || land) && { width: land ? Math.min(560, width - 24) : 460 },
      ];

  return (
    <Modal visible transparent animationType={pop ? "none" : "slide"} onRequestClose={onClose} {...MODAL_PROPS}>
      <View
        style={[styles.host, !pop && styles.scrim]}
        onLayout={above ? (e) => setHost({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height }) : undefined}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="닫기" />
        <Animated.View style={panel} accessibilityViewIsModal accessibilityLabel={title}>
          {pop || land ? null : <View style={styles.handle} />}
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={pop ? styles.popBody : styles.body}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

/** 제목 + 둥근 카드. line: 창에서 앞 카드와 나누는 줄 */
export function OptionCard({ title, line = false, children }: { title: string; line?: boolean; children: ReactNode }) {
  const { wide } = useEditorLayout();
  return (
    <View style={[styles.card, wide ? styles.cardPop : styles.cardSheet, wide && line && styles.cardLine]}>
      <Text style={styles.cardTitle}>{title}</Text>
      {children}
    </View>
  );
}

/** 켜고 끄기 (웹 .fmPill 40×24) */
export function PillSwitch({ label, value, onChange }: { label: string; value: boolean; onChange: (on: boolean) => void }) {
  return (
    <Pressable
      style={styles.pill}
      onPress={() => onChange(!value)}
      hitSlop={4}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: value }}
      aria-checked={value}
    >
      <Text style={[styles.pillText, value && { color: colors.text }]}>{label}</Text>
      <View style={[styles.track, value && { backgroundColor: colors.text }]}>
        <View style={[styles.thumb, value && styles.thumbOn]} />
      </View>
    </Pressable>
  );
}

/** 창 폭 */
const POP_W = 400;

const ink = (a: number) => `rgba(236,236,238,${a})`;

// 10-sheets.css · 14-focus.css (창) · 18-motion.css (시트) · 21-landscape.css
const styles = StyleSheet.create({
  host: { flex: 1, justifyContent: "flex-end" },
  scrim: { backgroundColor: "rgba(0,0,0,0.5)" },
  sheet: {
    alignSelf: "center",
    width: "100%",
    paddingTop: 10,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    backgroundColor: colors.surface,
    overflow: "hidden",
  },
  pop: {
    position: "absolute",
    width: POP_W,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: ink(0.08),
    backgroundColor: colors.surface,
    overflow: "hidden",
    boxShadow: "0px 24px 60px -18px rgba(0,0,0,0.65)",
  },
  handle: { alignSelf: "center", width: 40, height: 4, marginBottom: 12, borderRadius: 999, backgroundColor: "rgba(255,255,255,0.45)" },
  scroll: { flexGrow: 0, flexShrink: 1 },
  body: { gap: 10, paddingHorizontal: 10, paddingBottom: 12 },
  popBody: { paddingVertical: 4, paddingHorizontal: 6 },
  card: { paddingTop: 14, paddingHorizontal: 14, paddingBottom: 16 },
  cardSheet: { borderRadius: 16, backgroundColor: ink(0.04) },
  cardPop: {},
  cardLine: { borderTopWidth: 1, borderTopColor: ink(0.08) },
  cardTitle: { marginLeft: 2, marginBottom: 12, color: colors.text, fontSize: 15, fontWeight: "700" },
  pill: { flexDirection: "row", alignItems: "center", gap: 8 },
  pillText: { color: colors.textSub, fontSize: 13, fontWeight: "700" },
  track: { width: 40, height: 24, borderRadius: 999, backgroundColor: colors.surface2 },
  thumb: { position: "absolute", top: 3, left: 3, width: 18, height: 18, borderRadius: 9, backgroundColor: "#fff" },
  thumbOn: { left: 19, backgroundColor: colors.bg },
});
