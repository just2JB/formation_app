import { Ionicons } from "@expo/vector-icons";
import { Modal, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { colors, radius } from "@/lib/theme";
import { MODAL_ORIENTATIONS } from "@/lib/dialogs";

type Props = {
  visible: boolean;
  currentLabel: string;
  onDuplicateCurrent: () => void;
  onDuplicateLast: () => void;
  onPreset: () => void;
  onClose: () => void;
};

/**
 * 웹 AddFormationMenu.jsx + 11-edit-polish.css 이식:
 * 44px 동그란 아이콘 타일 3칸 (지금 대형 복제 · 마지막 대형 복제 · 프리셋)
 */
export function AddFormationModal({
  visible,
  currentLabel,
  onDuplicateCurrent,
  onDuplicateLast,
  onPreset,
  onClose,
}: Props) {
  const { width } = useWindowDimensions();
  const wide = width >= 820;
  const options: {
    key: string;
    icon: keyof typeof Ionicons.glyphMap;
    label: string;
    sub: string;
    onPress: () => void;
  }[] = [
    { key: "current", icon: "copy-outline", label: "지금 대형 복제", sub: `${currentLabel} 뒤에`, onPress: onDuplicateCurrent },
    { key: "last", icon: "duplicate-outline", label: "마지막 대형 복제", sub: "맨 뒤에", onPress: onDuplicateLast },
    { key: "preset", icon: "shapes-outline", label: "프리셋", sub: "모양 골라 보기", onPress: onPreset },
  ];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} supportedOrientations={MODAL_ORIENTATIONS}>
      <View style={[styles.backdrop, wide && styles.backdropWide]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.box, wide && styles.boxWide]}>
          <View style={styles.row}>
            {options.map((opt) => (
              <Pressable
                key={opt.key}
                style={({ pressed }) => [styles.option, pressed && { backgroundColor: "rgba(236,236,238,0.08)" }]}
                onPress={() => {
                  onClose();
                  opt.onPress();
                }}
              >
                <View style={styles.iconCircle}>
                  <Ionicons name={opt.icon} size={20} color={colors.text} />
                </View>
                <Text style={styles.optTitle}>{opt.label}</Text>
                <Text style={styles.optSub}>{opt.sub}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.42)",
    justifyContent: "flex-end",
    alignItems: "center",
    padding: 14,
    paddingBottom: 28,
  },
  backdropWide: {
    backgroundColor: "rgba(0,0,0,0.22)",
    paddingBottom: 118,
  },
  box: {
    width: "100%",
    maxWidth: 340,
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 8,
    borderWidth: 1,
    borderColor: "rgba(236,236,238,0.08)",
  },
  boxWide: {
    width: 328,
  },
  row: { flexDirection: "row", gap: 6 },
  option: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 4,
    alignItems: "center",
    gap: 7,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(236,236,238,0.08)",
    alignItems: "center",
    justifyContent: "center",
  },
  optTitle: { color: colors.text, fontSize: 12, fontWeight: "700", textAlign: "center" },
  optSub: { color: colors.textSub, fontSize: 11, textAlign: "center" },
});
