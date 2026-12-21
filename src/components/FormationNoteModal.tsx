import { useEffect, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { colors, radius } from "@/lib/theme";
import { NOTE_MAX } from "@/model/formationModel";
import { MODAL_ORIENTATIONS } from "@/lib/dialogs";
import { useEditorLayout } from "@/lib/useEditorLayout";

type Props = {
  visible: boolean;
  index: number;
  label: string;
  note: string;
  onSave: (text: string) => void;
  onClose: () => void;
};

/**
 * 웹 FormationNote.jsx 이식:
 * 한 대형의 메모 하나 (닫거나 완료할 때 저장)
 */
export function FormationNoteModal({ visible, index, label, note, onSave, onClose }: Props) {
  // 웹: 폭 900 이상 · 높이 500 넘을 때만 메모 버튼 위 말풍선, 폰 가로(21-landscape.css .fmOptSheet)는 가운데 좁은 아래 창 · 손잡이 없음
  const { width, height, wide, land } = useEditorLayout();
  const [text, setText] = useState(note);

  useEffect(() => {
    if (visible) setText(note);
  }, [visible, note]);

  const finish = () => {
    const trimmed = text.trim();
    if (trimmed !== note.trim()) onSave(trimmed);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType={wide ? "fade" : "slide"} onRequestClose={finish} supportedOrientations={MODAL_ORIENTATIONS}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={[styles.backdrop, wide ? styles.backdropWide : styles.backdropMobile]}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={finish} />
        <View
          style={[
            styles.box,
            wide ? styles.boxWide : styles.boxMobile,
            !wide && land && { alignSelf: "center", width: Math.min(560, width - 24), maxHeight: height - 8 },
          ]}
        >
          {!wide && !land ? <View style={styles.handle} /> : null}
          <View style={styles.head}>
            <View style={styles.titleRow}>
              <View style={styles.numBadge}>
                <Text style={styles.numText}>{index + 1}</Text>
              </View>
              <Text style={styles.title} numberOfLines={1}>
                {label} · 메모
              </Text>
            </View>
            <Pressable onPress={finish} hitSlop={8}>
              <Text style={styles.close}>닫기</Text>
            </Pressable>
          </View>

          <TextInput
            style={styles.input}
            value={text}
            onChangeText={setText}
            maxLength={NOTE_MAX}
            multiline
            autoFocus
            placeholder="이 대형에서 기억할 것"
            placeholderTextColor={colors.textMuted}
            textAlignVertical="top"
          />

          <View style={styles.foot}>
            <Text style={styles.count}>
              {text.length} / {NOTE_MAX}
            </Text>
            <View style={styles.footBtns}>
              {text ? (
                <Pressable onPress={() => setText("")} style={styles.clearBtn}>
                  <Text style={styles.clearText}>지우기</Text>
                </Pressable>
              ) : null}
              <Pressable onPress={finish} style={styles.doneBtn}>
                <Text style={styles.doneText}>완료</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1 },
  backdropWide: {
    backgroundColor: "rgba(0,0,0,0.22)",
    justifyContent: "flex-end",
    alignItems: "flex-start",
    paddingLeft: 16,
    paddingBottom: 172,
  },
  backdropMobile: {
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  box: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: "rgba(236,236,238,0.08)",
    padding: 16,
    gap: 12,
  },
  boxWide: {
    width: 400,
    borderRadius: 22,
  },
  boxMobile: {
    width: "100%",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingTop: 8,
    paddingBottom: 24,
  },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 999,
    backgroundColor: "rgba(236,236,238,0.3)",
    marginBottom: 4,
  },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8, flex: 1 },
  numBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.surface2,
    alignItems: "center",
    justifyContent: "center",
  },
  numText: { color: colors.accent, fontSize: 12, fontWeight: "700" },
  title: { color: colors.text, fontSize: 16, fontWeight: "700", flex: 1 },
  close: { color: colors.textSub, fontSize: 14 },
  input: {
    minHeight: 120,
    backgroundColor: colors.bg,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    fontSize: 14,
    padding: 12,
    lineHeight: 20,
  },
  foot: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  count: { color: colors.textMuted, fontSize: 12, fontVariant: ["tabular-nums"] },
  footBtns: { flexDirection: "row", gap: 8 },
  clearBtn: { paddingHorizontal: 12, paddingVertical: 8 },
  clearText: { color: colors.textSub, fontSize: 14 },
  doneBtn: { backgroundColor: colors.text, borderRadius: radius.sm, paddingHorizontal: 16, paddingVertical: 8 },
  doneText: { color: colors.bg, fontSize: 14, fontWeight: "700" },
});
