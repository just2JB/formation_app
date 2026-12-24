import { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { MODAL_PROPS } from "@/lib/dialogs";
import { useBarInsets, useKeyboardInset, useModalFocus } from "@/lib/hooks/useKeyboardInset";
import { useSteadyInput } from "@/lib/hooks/useSteadyInput";
import { colors, radius } from "@/lib/theme";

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
  // 키보드 위 남은 자리의 가운데에 (가로 폰은 자리가 좁아 여백도 줄인다)
  const keyboard = useKeyboardInset();
  const bars = useBarInsets();
  const { ref: inputRef, onShow, autoFocus } = useModalFocus();
  const steady = useSteadyInput(50);
  useEffect(() => {
    if (visible) setValue(initial);
  }, [visible, initial]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel} onShow={onShow} {...MODAL_PROPS}>
      <View
        style={[
          styles.backdrop,
          { paddingLeft: PAD + bars.left, paddingRight: PAD + bars.right },
          keyboard > 0 && { paddingTop: 8, paddingBottom: keyboard + 8 },
        ]}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onCancel} />
        <View style={styles.card}>
          <Text style={styles.title}>{title}</Text>
          <TextInput
            ref={inputRef}
            style={[styles.input, steady]}
            value={value}
            onChangeText={setValue}
            placeholder={placeholder}
            placeholderTextColor={colors.textMuted}
            maxLength={maxLength}
            keyboardType={keyboardType}
            autoFocus={autoFocus}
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
      </View>
    </Modal>
  );
}

/** 창 둘레 여백 */
const PAD = 24;

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", justifyContent: "center", paddingVertical: PAD },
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
