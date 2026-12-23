import { Ionicons } from "@expo/vector-icons";
import { useRef, useState, type ComponentRef } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import type { FormationComment } from "@/api/choreography";
import { askChoice, confirmAsk, tell } from "@/lib/dialogs";
import { colors } from "@/lib/theme";
import { timeAgo } from "@/lib/timeAgo";
import type { Comments } from "@/lib/useComments";
import { useJob } from "@/lib/useJob";

/** 서버 COMMENT_TEXT_MAX */
const TEXT_MAX = 500;

/** 한 대형의 댓글: 볼 수 있는 사람은 누구나 남기고, 쓴 사람과 편집할 수 있는 사람이 지운다. 남의 댓글은 신고 · 차단할 수 있다 */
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
  const report = (id: string) =>
    run(async () => {
      await comments.report(id);
      tell("신고했어요.", "이 댓글은 이제 보이지 않아요. 운영자가 확인하고 처리할게요.");
    }, "신고하지 못했어요.");
  const block = (id: string, name: string) =>
    run(async () => {
      await comments.block(id);
      tell(`${name} 님을 차단했어요.`, "계정 메뉴의 '차단한 사람'에서 풀 수 있어요.");
    }, "차단하지 못했어요.");
  const askAbout = (c: FormationComment) => {
    const name = nameOf(c);
    askChoice(`${name} 님의 댓글`, "신고하면 운영자가 확인해요. 차단하면 이 사람의 댓글이 모두 보이지 않아요.", [
      { text: "취소", cancel: true },
      { text: "신고하기", onPress: () => void report(c._id) },
      { text: "차단하기", onPress: () => void block(c._id, name) },
    ]);
  };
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
                  {nameOf(c)}
                </Text>
                <Text style={styles.when}>{timeAgo(c.createdAt)}</Text>
                <View style={styles.tools}>
                  {c.canDelete ? (
                    <Tool icon="trash-outline" label={`${nameOf(c)} 댓글 지우기`} disabled={busy} onPress={() => remove(c._id)} />
                  ) : null}
                  {c.mine ? null : (
                    <Tool icon="ellipsis-horizontal" label={`${nameOf(c)} 댓글 신고 · 차단`} disabled={busy} onPress={() => askAbout(c)} />
                  )}
                </View>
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

const nameOf = (c: FormationComment) => c.authorName || "알 수 없음";

function Tool({ icon, label, disabled, onPress }: { icon: "trash-outline" | "ellipsis-horizontal"; label: string; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable style={styles.tool} onPress={onPress} disabled={disabled} hitSlop={6} accessibilityRole="button" accessibilityLabel={label}>
      <Ionicons name={icon} size={14} color={colors.textSub} />
    </Pressable>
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
  tools: { marginLeft: "auto", flexDirection: "row", gap: 12 },
  tool: { padding: 4 },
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
