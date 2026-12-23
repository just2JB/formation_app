import { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { colors, radius } from "@/lib/theme";
import { NOTE_MAX } from "@/model/formationModel";
import { MODAL_PROPS } from "@/lib/dialogs";
import { useEditorLayout } from "@/lib/useEditorLayout";
import { useBarInsets, useKeyboardInset, useModalFocus } from "@/lib/useKeyboardInset";
import type { Comments } from "@/lib/useComments";
import { CommentList } from "./CommentList";
import { SheetTabs } from "./SheetTabs";

type Props = {
  visible: boolean;
  formationId: string;
  index: number;
  label: string;
  note: string;
  /** 보기 전용이면 false: 읽기만 한다 */
  canEdit: boolean;
  /** 클라우드 대형이면 댓글 탭을 둔다 */
  comments: Comments | null;
  onSave: (text: string) => void;
  onClose: () => void;
};

/**
 * 웹 FormationNote.jsx 이식:
 * 한 대형의 메모 하나 (닫거나 완료할 때 저장). 클라우드 대형이면 댓글도 여기에서 본다
 */
export function FormationNoteModal({ visible, formationId, index, label, note, canEdit, comments, onSave, onClose }: Props) {
  // 웹: 폭 900 이상 · 높이 500 넘을 때만 메모 버튼 위 말풍선, 폰 가로(21-landscape.css .fmOptSheet)는 가운데 좁은 아래 창 · 손잡이 없음
  const { width, height, wide, land } = useEditorLayout();
  // 키보드가 올라오면 창을 그 위로. 남은 자리가 창보다 좁으면(폰 가로) 입력칸을 줄인다
  const keyboard = useKeyboardInset();
  const tight = keyboard > 0 && height - keyboard < NOTE_ROOM;
  const { bottom: bar } = useBarInsets();
  const { ref: inputRef, onShow, autoFocus } = useModalFocus();
  const [text, setText] = useState(note);
  const count = comments?.list?.filter((c) => c.formationId === formationId).length ?? 0;
  // 메모가 없으면 볼 것이 있는 쪽부터
  const [tab, setTab] = useState<"note" | "comments">(comments && !note && (count > 0 || !canEdit) ? "comments" : "note");
  const onNote = tab === "note";
  const load = comments?.load;
  useEffect(() => {
    // 창을 여는 사이 다른 사람이 남긴 것까지
    if (visible) void load?.();
  }, [visible, load]);

  useEffect(() => {
    if (visible) setText(note);
  }, [visible, note]);

  const finish = () => {
    const trimmed = text.trim();
    if (canEdit && trimmed !== note.trim()) onSave(trimmed);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType={wide ? "fade" : "slide"} onRequestClose={finish} onShow={canEdit && onNote ? onShow : undefined} {...MODAL_PROPS}>
      <View
        style={[
          styles.backdrop,
          wide ? [styles.backdropWide, { paddingBottom: 172 + bar }] : styles.backdropMobile,
          keyboard > 0 && { paddingTop: 8, paddingBottom: wide ? keyboard + 12 : keyboard },
        ]}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={finish} />
        <View
          style={[
            styles.box,
            wide ? styles.boxWide : [styles.boxMobile, { paddingBottom: 24 + bar }],
            !wide && land && { alignSelf: "center", width: Math.min(560, width - 24), maxHeight: height - 8 - keyboard },
            keyboard > 0 && !wide && styles.boxKeyboard,
          ]}
        >
          {!wide && !land ? <View style={styles.handle} /> : null}
          <View style={styles.head}>
            <View style={styles.titleRow}>
              <View style={styles.numBadge}>
                <Text style={styles.numText}>{index + 1}</Text>
              </View>
              <Text style={styles.title} numberOfLines={1}>
                {comments ? label : `${label} · 메모`}
              </Text>
            </View>
            <Pressable onPress={finish} hitSlop={8}>
              <Text style={styles.close}>닫기</Text>
            </Pressable>
          </View>

          {comments ? (
            <SheetTabs
              value={tab}
              onChange={setTab}
              tabs={[
                { key: "note", label: "메모" },
                { key: "comments", label: "댓글", meta: count },
              ]}
            />
          ) : null}

          {comments && !onNote ? (
            <CommentList comments={comments} formationId={formationId} />
          ) : !canEdit && !note ? (
            <Text style={styles.empty}>메모가 없어요</Text>
          ) : (
            <>
              <TextInput
                ref={inputRef}
                style={[styles.input, tight && styles.inputTight]}
                value={text}
                onChangeText={setText}
                maxLength={NOTE_MAX}
                multiline
                readOnly={!canEdit}
                autoFocus={canEdit && autoFocus}
                placeholder="이 대형에서 기억할 것"
                placeholderTextColor={colors.textMuted}
                textAlignVertical="top"
              />

              {canEdit ? (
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
              ) : null}
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

/** 입력칸 120 에 머리 · 아래 줄 · 여백을 더한 창 높이 */
const NOTE_ROOM = 290;

const styles = StyleSheet.create({
  backdrop: { flex: 1 },
  backdropWide: {
    backgroundColor: "rgba(0,0,0,0.22)",
    justifyContent: "flex-end",
    alignItems: "flex-start",
    paddingLeft: 16,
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
    flexShrink: 1,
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
  },
  boxKeyboard: { paddingBottom: 12 },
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
    flexShrink: 1,
    backgroundColor: colors.bg,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    fontSize: 14,
    padding: 12,
    lineHeight: 20,
  },
  inputTight: { minHeight: 44 },
  empty: { paddingVertical: 28, color: colors.textSub, fontSize: 14, textAlign: "center" },
  foot: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  count: { color: colors.textMuted, fontSize: 12, fontVariant: ["tabular-nums"] },
  footBtns: { flexDirection: "row", gap: 8 },
  clearBtn: { paddingHorizontal: 12, paddingVertical: 8 },
  clearText: { color: colors.textSub, fontSize: 14 },
  doneBtn: { backgroundColor: colors.text, borderRadius: radius.sm, paddingHorizontal: 16, paddingVertical: 8 },
  doneText: { color: colors.bg, fontSize: 14, fontWeight: "700" },
});
