import Ionicons from "@expo/vector-icons/Ionicons";
import { useEffect, useState } from "react";
import { BackHandler, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Jelly } from "@/components/Jelly";
import { useEditorLayout } from "@/lib/hooks/useEditorLayout";
import { useBarInsets, useKeyboardInset } from "@/lib/hooks/useKeyboardInset";
import { colors, radius } from "@/lib/theme";
import { findTopics, SPOTS, TOPICS, type SpotName, type Topic } from "@/model/helperTopics";
import { t } from "@/model/i18n";
import { canLead, closeAsk, lead, pathFrom, reaim, ripple } from "./helper";
import { useHelperLook } from "./look";
import { useSpot } from "./spots";

const TIPS = ["music", "people", "image", "rate"].flatMap((id) => TOPICS.filter((one) => one.id === id));
const MAX_LENGTH = 40;

type Answer = { sure: boolean; topics: Topic[] };

/** 젤리에게 물어보는 창. 폰은 키보드 바로 위, 넓은 화면은 오른쪽 위. 뜻은 이 기기 안에서 찾는다 */
export function AskPanel() {
  const { width, wide, land } = useEditorLayout();
  const insets = useBarInsets();
  const keyboard = useKeyboardInset();
  const [text, setText] = useState("");
  const [answer, setAnswer] = useState<Answer | null>(null);
  const { figure } = useHelperLook();
  const boxRef = useSpot("ask");

  useEffect(() => {
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      closeAsk();
      return true;
    });
    return () => back.remove();
  }, []);
  // 키보드가 올라오면 입력칸이 움직인다
  useEffect(reaim, [keyboard]);

  const find = (question: string) => {
    if (!question.trim()) return;
    setText(question);
    setAnswer(findTopics(question, t));
    ripple();
    // 폰 가로: 키보드 위에는 답이 다 들어가지 않는다
    if (land) Keyboard.dismiss();
  };
  const show = (topic: Topic) => {
    Keyboard.dismiss();
    lead(topic);
  };

  const place = wide
    ? { top: insets.top + 58, right: insets.right + 16, width: 350 }
    : { bottom: (keyboard > 0 ? keyboard : insets.bottom) + 10, alignSelf: "center" as const, width: Math.min(460, width - 20 - insets.left - insets.right) };
  const none = answer != null && answer.topics.length === 0;
  return (
    <View style={StyleSheet.absoluteFill}>
      <Pressable style={StyleSheet.absoluteFill} onPress={closeAsk} accessibilityLabel={t("닫기")} />
      <View style={[styles.panel, place]} onLayout={reaim} accessibilityViewIsModal>
        {none ? <Text style={styles.note}>{t("아직 모르는 말이에요")}</Text> : null}
        {answer && !none ? (
          <View>
            {answer.sure ? null : <Text style={styles.note}>{t("혹시 이거예요?")}</Text>}
            {answer.topics.map((topic) => (
              <Found key={topic.id} topic={topic} onPress={() => show(topic)} />
            ))}
          </View>
        ) : (
          <View style={styles.tips}>
            {TIPS.map((topic) => (
              <Jelly key={topic.id} feel="chip" style={styles.tip} onPress={() => find(t(topic.name))} accessibilityRole="button">
                <Text style={styles.tipText}>{t(topic.name)}</Text>
              </Jelly>
            ))}
          </View>
        )}
        <View ref={boxRef} collapsable={false} style={[styles.box, figure !== "pudding" && styles.tall]}>
          <TextInput
            style={styles.input}
            value={text}
            onChangeText={(next) => {
              setText(next);
              if (!next || land) setAnswer(null);
            }}
            onFocus={() => {
              if (land) setAnswer(null);
            }}
            onSubmitEditing={() => find(text)}
            placeholder={t("무엇을 찾고 있어요?")}
            placeholderTextColor={colors.textSub}
            accessibilityLabel={t("무엇을 찾고 있어요?")}
            maxLength={MAX_LENGTH}
            autoFocus
            autoCorrect={false}
            returnKeyType="search"
            submitBehavior="submit"
            // 안드로이드 가로에서 키보드가 화면을 다 덮는 입력창으로 바뀌지 않게
            disableFullscreenUI
          />
          <Pressable
            style={[styles.send, !text.trim() && styles.off]}
            disabled={!text.trim()}
            onPress={() => find(text)}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel={t("찾기")}
          >
            <Ionicons name="arrow-up" size={18} color={colors.bg} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

/** 찾은 기능 하나: 이름과 거기까지 가는 길 */
function Found({ topic, onPress }: { topic: Topic; onPress: () => void }) {
  const steps = pathFrom(topic).map((spot) => t(SPOTS[spot as SpotName]));
  const open = canLead(topic);
  return (
    <Pressable style={({ pressed }) => [styles.found, pressed && styles.pressed]} disabled={!open} onPress={onPress} accessibilityRole="button">
      <View style={styles.what}>
        <Text style={styles.name} numberOfLines={1}>
          {t(topic.name)}
        </Text>
        <Text style={styles.path} numberOfLines={2}>
          {open ? steps.join(" › ") : t("보기 전용 대형에는 없는 버튼")}
        </Text>
      </View>
      {open ? (
        <View style={styles.show}>
          <Text style={styles.showText}>{t("위치 보기")}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  panel: {
    position: "absolute",
    gap: 10,
    padding: 10,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "rgba(236,236,238,0.08)",
    backgroundColor: colors.surface,
    boxShadow: "0px 18px 40px -14px rgba(0,0,0,0.6)",
  },
  note: { paddingHorizontal: 6, paddingTop: 2, color: colors.textSub, fontSize: 13, lineHeight: 18 },
  tips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  tip: { height: 34, paddingHorizontal: 13, borderRadius: radius.pill, justifyContent: "center", backgroundColor: colors.surface3 },
  tipText: { color: colors.text, fontSize: 13, fontWeight: "600" },
  found: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56, paddingVertical: 8, paddingHorizontal: 6, borderRadius: 12 },
  pressed: { backgroundColor: colors.surface2 },
  what: { flex: 1, minWidth: 0, gap: 2 },
  name: { color: colors.text, fontSize: 15, fontWeight: "700" },
  path: { color: colors.textSub, fontSize: 12, lineHeight: 17 },
  show: { height: 32, paddingHorizontal: 13, borderRadius: radius.pill, justifyContent: "center", backgroundColor: colors.text },
  showText: { color: colors.bg, fontSize: 13, fontWeight: "700" },
  // 고리가 감쌀 자리를 남긴다
  box: { flexDirection: "row", alignItems: "center", height: 46, margin: 5, marginTop: 14, paddingRight: 6, borderRadius: 23, backgroundColor: colors.bg },
  /** 혹보다 큰 캐릭터가 올라앉는다 */
  tall: { marginTop: 28 },
  input: { flex: 1, height: 46, paddingLeft: 18, paddingRight: 8, paddingVertical: 0, color: colors.text, fontSize: 16, outlineStyle: "none" as "solid" },
  send: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center", backgroundColor: colors.text },
  off: { opacity: 0.3 },
});
