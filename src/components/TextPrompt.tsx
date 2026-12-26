import { useState } from "react";
import { Modal, StyleSheet, TextInput } from "react-native";
import { MODAL_PROPS } from "@/lib/dialogs";
import { useModalFocus } from "@/lib/hooks/useKeyboardInset";
import { useSteadyInput } from "@/lib/hooks/useSteadyInput";
import { colors, radius } from "@/lib/theme";
import { t } from "@/model/i18n";
import { DialogBackdrop, DialogCard } from "./DialogCard";

type Props = {
  title: string;
  initial?: string;
  placeholder?: string;
  maxLength?: number;
  keyboardType?: "default" | "decimal-pad";
  onCancel: () => void;
  onSubmit: (value: string) => void;
};

/** 한 줄 입력 창 (Alert.prompt 가 iOS 에만 있어서). 열 때 만들고 닫을 때 없앤다 */
export function TextPrompt({ title, initial = "", placeholder, maxLength, keyboardType = "default", onCancel, onSubmit }: Props) {
  const [value, setValue] = useState(initial);
  const { ref: inputRef, onShow, autoFocus } = useModalFocus();
  const steady = useSteadyInput(50);

  return (
    <Modal visible transparent animationType="none" onRequestClose={onCancel} onShow={onShow} {...MODAL_PROPS}>
      <DialogBackdrop onEscape={onCancel} onOutside={onCancel}>
        <DialogCard
          role="dialog"
          title={title}
          buttons={[{ text: t("확인") }, { text: t("취소"), cancel: true }]}
          onPress={({ cancel }) => (cancel ? onCancel() : onSubmit(value))}
        >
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
        </DialogCard>
      </DialogBackdrop>
    </Modal>
  );
}

const styles = StyleSheet.create({
  input: {
    marginTop: 6,
    backgroundColor: colors.bg,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radius.md,
    color: colors.text,
    fontSize: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
});
