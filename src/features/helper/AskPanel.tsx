import Ionicons from "@expo/vector-icons/Ionicons";
import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { BackHandler, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Jelly } from "@/components/Jelly";
import { useEditorLayout } from "@/lib/hooks/useEditorLayout";
import { useBarInsets, useKeyboardInset } from "@/lib/hooks/useKeyboardInset";
import { colors, radius } from "@/lib/theme";
import { findTopics, SPOTS, suggestTopics, TOPICS, type SpotName, type Topic } from "@/model/helperTopics";
import { t } from "@/model/i18n";
import { closeAsk, lead, pathFrom, reaim, ripple, showClip, whyNot } from "./helper";
import { useHelperLook } from "./look";
import { useSpot } from "./spots";

/** 아직 치지 않았을 때 보일 것 */
const TIPS = ["music", "people", "spacing", "pose", "volume", "rate"].flatMap((id) => TOPICS.filter((one) => one.id === id));
const MAX_LENGTH = 40;

type Answer = { sure: boolean; topics: Topic[] };

/** 젤리에게 물어보는 창. 치는 대로 위의 제안이 바뀐다. 폰은 키보드 바로 위, 넓은 화면은 오른쪽 위. 뜻은 이 기기 안에서 찾는다 */
export function AskPanel() {
  const { width, wide, land } = useEditorLayout();
  const insets = useBarInsets();
  const keyboard = useKeyboardInset();
  const [text, setText] = useState("");
  const [answer, setAnswer] = useState<Answer | null>(null);
  // 글자가 먼저 보이고 제안은 뒤따라 바뀐다
  const typed = useDeferredValue(text);
  const chips = useMemo(() => {
    const near = suggestTopics(typed, t, 5);
    return near.length ? near : TIPS;
  }, [typed]);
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
  /** 제안을 골랐다: 그 기능 하나를 보인다 */
  const pick = (topic: Topic) => {
    setText(t(topic.name));
    setAnswer({ sure: true, topics: [topic] });
    ripple();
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
              <Found key={topic.id} topic={topic} short={land} onPress={() => show(topic)} />
            ))}
          </View>
        ) : (
          // 줄 수가 바뀌어도 입력칸이 움직이지 않게 높이를 정해 둔다
          <View style={[styles.tips, land && styles.tipsLand]}>
            {chips.map((topic) => (
              <Jelly key={topic.id} feel="chip" style={styles.tip} onPress={() => pick(topic)} accessibilityRole="button">
                <Text style={styles.tipText} numberOfLines={1}>{t(topic.name)}</Text>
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
              setAnswer(null);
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

/** 찾은 기능 하나: 이름 · 하는 일 · 거기까지 가는 길. 헷갈리는 것에는 영상도 */
function Found({ topic, short, onPress }: { topic: Topic; short: boolean; onPress: () => void }) {
  const steps = pathFrom(topic).map((spot) => t(SPOTS[spot as SpotName]));
  const why = whyNot(topic);
  const { clip } = topic;
  return (
    <View style={styles.found}>
      <Pressable style={({ pressed }) => [styles.main, pressed && styles.pressed]} disabled={why != null} onPress={onPress} accessibilityRole="button">
        <View style={styles.what}>
          <Text style={styles.name} numberOfLines={1}>
            {t(topic.name)}
          </Text>
          <Text style={styles.say} numberOfLines={short ? 1 : 3}>
            {t(topic.say)}
          </Text>
          <Text style={styles.path} numberOfLines={short ? 1 : 2}>
            {why ? t(why) : steps.join(" › ")}
          </Text>
        </View>
        {why ? null : (
          <View style={styles.show}>
            <Text style={styles.showText}>{t("위치 보기")}</Text>
          </View>
        )}
      </Pressable>
      {clip ? (
        <Pressable style={styles.clip} onPress={() => showClip(clip)} hitSlop={6} accessibilityRole="button" accessibilityLabel={t("사용법 영상")}>
          <Ionicons name="play" size={14} color={colors.text} />
        </Pressable>
      ) : null}
    </View>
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
  // 첫 줄이 입력칸에 가장 가깝다. 넘치는 줄은 위에서 잘린다
  tips: { flexDirection: "row", flexWrap: "wrap-reverse", gap: 6, height: 74, overflow: "hidden" },
  tipsLand: { height: 34 },
  tip: { height: 34, maxWidth: "100%", paddingHorizontal: 13, borderRadius: radius.pill, justifyContent: "center", backgroundColor: colors.surface3 },
  tipText: { color: colors.text, fontSize: 13, fontWeight: "600" },
  found: { flexDirection: "row", alignItems: "center", gap: 4 },
  main: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 8, minHeight: 56, paddingVertical: 8, paddingHorizontal: 6, borderRadius: 12 },
  pressed: { backgroundColor: colors.surface2 },
  what: { flex: 1, minWidth: 0, gap: 2 },
  name: { color: colors.text, fontSize: 15, fontWeight: "700" },
  say: { color: colors.text, fontSize: 13, lineHeight: 18 },
  path: { color: colors.textSub, fontSize: 12, lineHeight: 17 },
  clip: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface3 },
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
