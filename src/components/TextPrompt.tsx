import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { colors, radius } from "@/lib/theme";
import { MODAL_ORIENTATIONS } from "@/lib/dialogs";

type Props = {
  visible: boolean;
  title: string;
  initial?: string;
  placeholder?: string;
  maxLength?: number;
  keyboardType?: "default" | "decimal-pad";
  onCancel: () => void;
  onSubmit: (value: string) => void;
};

/** 한 줄 입력 창 (Alert.prompt 가 iOS 에만 있어서) */
export function TextPrompt({ visible, title, initial = "", placeholder, maxLength, keyboardType = "default", onCancel, onSubmit }: Props) {
  const [value, setValue] = useState(initial);
  useEffect(() => {
    if (visible) setValue(initial);
  }, [visible, initial]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel} supportedOrientations={MODAL_ORIENTATIONS}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} />
        <View style={styles.card}>
          <Text style={styles.title}>{title}</Text>
          <TextInput
            style={styles.input}
            value={value}
            onChangeText={setValue}
            placeholder={placeholder}
            placeholderTextColor={colors.textMuted}
            maxLength={maxLength}
            keyboardType={keyboardType}
            autoFocus
            selectTextOnFocus
            returnKeyType="done"
            onSubmitEditing={() => onSubmit(value)}
          />
          <View style={styles.row}>
            <Pressable style={styles.btn} onPress={onCancel}>
              <Text style={styles.btnText}>취소</Text>
            </Pressable>
            <Pressable style={[styles.btn, styles.primary]} onPress={() => onSubmit(value)}>
              <Text style={[styles.btnText, { color: colors.bg }]}>확인</Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "center", padding: 24 },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: 20, gap: 14 },
  title: { color: colors.text, fontSize: 17, fontWeight: "700" },
  input: {
    backgroundColor: colors.bg,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    color: colors.text,
    fontSize: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  row: { flexDirection: "row", justifyContent: "flex-end", gap: 10 },
  btn: { paddingHorizontal: 18, paddingVertical: 10, borderRadius: radius.sm, backgroundColor: colors.surface2 },
  primary: { backgroundColor: colors.text },
  btnText: { color: colors.text, fontSize: 15, fontWeight: "600" },
});
