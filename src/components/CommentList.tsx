import { Ionicons } from "@expo/vector-icons";
import { useRef, useState, type ComponentRef } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { confirmAsk } from "@/lib/dialogs";
import { colors } from "@/lib/theme";
import { timeAgo } from "@/lib/timeAgo";
import type { Comments } from "@/lib/useComments";
import { useJob } from "@/lib/useJob";

/** 서버 COMMENT_TEXT_MAX */
const TEXT_MAX = 500;

/** 한 대형의 댓글: 볼 수 있는 사람은 누구나 남기고, 쓴 사람과 편집할 수 있는 사람이 지운다 */
export function CommentList({ comments, formationId }: { comments: Comments; formationId: string }) {
  const { list, problem, load, drafts } = comments;
  const shown = list?.filter((c) => c.formationId === formationId) ?? [];
  const [text, setText] = useState(() => drafts.current.get(formationId) ?? "");
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const { busy, run } = useJob();

  const write = (next: string) => {
    setText(next);
    drafts.current.set(formationId, next);
  };
  const send = () =>
    run(async () => {
      await comments.add(formationId, text.trim());
      write("");
    }, "댓글을 남기지 못했어요.");
  const remove = (id: string) =>
    confirmAsk("댓글 지우기", "지운 댓글은 되돌릴 수 없어요.", "지우기", () => void run(() => comments.remove(id), "댓글을 지우지 못했어요."));
  const canSend = Boolean(text.trim()) && !busy;

  return (
    <View style={styles.wrap}>
      <ScrollView
        ref={scroll}
        style={styles.list}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
        // 새 댓글은 맨 아래에 붙는다
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}
      >
        {problem ? (
          <View style={styles.center}>
            <Text style={styles.empty} accessibilityRole="alert">
              {problem}
            </Text>
            <Pressable onPress={() => void load()} hitSlop={10} accessibilityRole="button">
              <Text style={styles.retry}>다시 시도</Text>
            </Pressable>
          </View>
        ) : !list ? (
          <View style={styles.center}>
            <ActivityIndicator color={colors.text} />
          </View>
        ) : shown.length === 0 ? (
          <View style={styles.center}>
            <Text style={styles.empty}>아직 댓글이 없어요</Text>
          </View>
        ) : (
          shown.map((c, i) => (
            <View key={c._id} style={[styles.item, i > 0 && styles.line]}>
              <View style={styles.meta}>
                <Text style={styles.name} numberOfLines={1}>
                  {c.authorName || "알 수 없음"}
                </Text>
                <Text style={styles.when}>{timeAgo(c.createdAt)}</Text>
                {c.canDelete ? (
                  <Pressable
                    style={styles.delete}
                    onPress={() => remove(c._id)}
                    disabled={busy}
                    hitSlop={10}
                    accessibilityRole="button"
                    accessibilityLabel={`${c.authorName || "알 수 없음"} 댓글 지우기`}
                  >
                    <Ionicons name="trash-outline" size={14} color={colors.textSub} />
                  </Pressable>
                ) : null}
              </View>
              <Text style={styles.text}>{c.text}</Text>
            </View>
          ))
        )}
      </ScrollView>
      <View style={styles.composer}>
        <TextInput
          style={styles.input}
          value={text}
          onChangeText={write}
          maxLength={TEXT_MAX}
          multiline
          placeholder="댓글 남기기"
          placeholderTextColor={colors.textMuted}
          accessibilityLabel="댓글"
        />
        <Pressable
          style={[styles.send, !canSend && styles.off]}
          onPress={() => void send()}
          disabled={!canSend}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="댓글 남기기"
        >
          {busy ? <ActivityIndicator size="small" color={colors.bg} /> : <Ionicons name="arrow-up" size={18} color={colors.bg} />}
        </Pressable>
      </View>
    </View>
  );
}

// 20-memo-mobile.css (.fmMemo__*)
const styles = StyleSheet.create({
  wrap: { flexShrink: 1, gap: 8 },
  // 받는 동안과 받은 뒤에 창 높이가 바뀌지 않게. 키보드가 올라와 좁으면 줄어든다
  list: { height: 240, flexGrow: 0, flexShrink: 1 },
  body: { flexGrow: 1 },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 10, paddingVertical: 28 },
  empty: { color: colors.textSub, fontSize: 14, textAlign: "center" },
  retry: { color: colors.text, fontSize: 13, fontWeight: "700", textDecorationLine: "underline" },
  item: { paddingVertical: 10 },
  line: { borderTopWidth: 1, borderColor: "rgba(236,236,238,0.07)" },
  meta: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 22 },
  name: { flexShrink: 1, color: colors.text, fontSize: 13, fontWeight: "700" },
  when: { color: colors.textSub, fontSize: 12 },
  delete: { marginLeft: "auto", padding: 4 },
  text: { marginTop: 2, color: colors.text, fontSize: 15, lineHeight: 22 },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 6,
    paddingVertical: 6,
    paddingLeft: 14,
    paddingRight: 6,
    borderRadius: 20,
    backgroundColor: "rgba(236,236,238,0.07)",
  },
  input: { flex: 1, minWidth: 0, minHeight: 32, maxHeight: 96, paddingVertical: 6, color: colors.text, fontSize: 15, lineHeight: 20 },
  send: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: colors.text },
  off: { opacity: 0.3 },
});
