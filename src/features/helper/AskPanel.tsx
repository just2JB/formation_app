import Ionicons from "@expo/vector-icons/Ionicons";
import { useDeferredValue, useEffect, useMemo, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, BackHandler, Keyboard, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import Reanimated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { Reveal } from "@/components/Reveal";
import { useEditorLayout } from "@/lib/hooks/useEditorLayout";
import { useBarInsets, useKeyboardInset } from "@/lib/hooks/useKeyboardInset";
import { isReducedMotion } from "@/lib/hooks/useReducedMotion";
import { useSquish } from "@/lib/hooks/useSquish";
import { colors } from "@/lib/theme";
import { findTopics, suggestTopics, type Topic } from "@/model/helperTopics";
import { t } from "@/model/i18n";
import { RIDER } from "@/model/ring";
import { closeAsk, lead, showClip, whyNot } from "./helper";
import { JellyBody } from "./JellyBody";
import { useHelperLook } from "./look";
import { useSpot } from "./spots";

const MAX_LENGTH = 40;
/** 한 번에 보일 기능의 수. 낮은 화면에서는 들어가는 만큼만 */
const MAX_ROWS = 3;

/**
 * 도우미에게 물어보는 자리. 뒤를 어둡게 덮지 않고 입력칸 하나만 띄운다. 폰은 키보드 바로 위, 넓은 화면은 오른쪽 위.
 * 치는 대로 찾은 기능이 입력칸에 붙어 나오고, 누르면 그 버튼까지 데려간다. 뜻은 이 기기 안에서 찾는다.
 * 입력칸은 화면에 붙은 쪽 끝에 두어서, 찾은 것이 늘고 줄어도 움직이지 않는다
 */
export function AskPanel() {
  const { width, height, wide, land } = useEditorLayout();
  const insets = useBarInsets();
  const keyboard = useKeyboardInset();
  const [text, setText] = useState("");
  /** 찾기를 눌렀는데 아는 것이 없었다 */
  const [unknown, setUnknown] = useState(false);
  const below = (keyboard > 0 ? keyboard : insets.bottom) + GAP;
  /** 입력칸 위(넓은 화면은 아래)에 남는 높이 */
  const room = height - LINE_H - (wide ? insets.top + WIDE_TOP + Math.max(insets.bottom, keyboard) + GAP : below + insets.top + GAP);
  const max = Math.max(1, Math.min(MAX_ROWS, Math.floor((room - ROWS_PAD) / (land ? ROW_H : ROW_H + SAY_H))));
  /** 폰 가로에서 키보드 위에 한 줄도 다 들어가지 않는다: 이름만 */
  const tight = room < ROW_H + ROWS_PAD;
  // 글자가 먼저 보이고 찾은 것은 뒤따라 바뀐다
  const typed = useDeferredValue(text);
  const found = useMemo(() => suggestTopics(typed, t, max), [typed, max]);
  const { ink, figure } = useHelperLook();
  const bodyRef = useSpot("ask");
  const { style: squish, bounce } = useSquish("icon");

  useEffect(() => {
    bounce();
    const back = BackHandler.addEventListener("hardwareBackPress", () => {
      closeAsk();
      return true;
    });
    return () => back.remove();
  }, [bounce]);

  const show = (topic: Topic) => {
    Keyboard.dismiss();
    lead(topic);
  };
  /** 하나로 정해지면 바로 데려가고, 여럿이면 키보드를 내려 고르게 한다 */
  const find = () => {
    if (!text.trim()) return;
    const [first, second] = suggestTopics(text, t, 2);
    if (!first) {
      setUnknown(true);
      AccessibilityInfo.announceForAccessibility(t("아직 모르는 말이에요"));
      bounce();
    } else if ((!second || findTopics(text, t).sure) && whyNot(first) == null) show(first);
    else Keyboard.dismiss();
  };

  const place = wide
    ? { top: insets.top + WIDE_TOP, right: insets.right + SIDE, width: 400 }
    : { bottom: below, alignSelf: "center" as const, width: Math.min(520, width - SIDE * 2 - insets.left - insets.right) };
  return (
    <View style={StyleSheet.absoluteFill} accessibilityViewIsModal aria-modal>
      <Pressable style={StyleSheet.absoluteFill} onPress={closeAsk} accessibilityRole="button" accessibilityLabel={t("닫기")} />
      <Reveal from={wide ? -10 : 14} ms={180} style={[styles.panel, wide && styles.panelWide, place]}>
        <Grow max={Math.max(0, room)} under={wide}>
          {found.length ? (
            <Reveal key={found.map(({ id }) => id).join()} from={0} ms={140} style={[styles.rows, wide && styles.rowsWide, tight && styles.rowsTight]}>
              {found.map((topic) => (
                <Found key={topic.id} topic={topic} short={land} tight={tight} onPress={() => show(topic)} />
              ))}
            </Reveal>
          ) : unknown ? (
            <Text style={[styles.note, wide && styles.noteWide]}>{t("아직 모르는 말이에요")}</Text>
          ) : null}
        </Grow>
        <View style={styles.line}>
          <View ref={bodyRef} collapsable={false}>
            <Animated.View style={[styles.body, squish]}>
              <JellyBody size={RIDER} color={ink} figure={figure} />
            </Animated.View>
          </View>
          <TextInput
            style={styles.input}
            value={text}
            onChangeText={(next) => {
              setText(next);
              setUnknown(false);
            }}
            onSubmitEditing={find}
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
            onPress={find}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={t("찾기")}
          >
            <Ionicons name="arrow-up" size={19} color={colors.bg} />
          </Pressable>
        </View>
      </Reveal>
    </View>
  );
}

const GROW = { duration: 180, easing: Easing.bezier(0.2, 0.7, 0.3, 1) };
type GrowProps = { max: number; /** 입력칸 아래에 붙는다 */ under: boolean; children: ReactNode };
/** 찾은 것이 바뀌면 담은 칸이 부드럽게 늘고 준다. 입력칸에 닿은 쪽은 제자리다 */
function Grow({ max, under, children }: GrowProps) {
  const tall = useSharedValue(0);
  const style = useAnimatedStyle(() => ({ height: tall.get() }));
  const [content, setContent] = useState(0);
  // 키보드가 닫혀 자리만 늘어도 다시 맞춘다
  const next = Math.min(max, content);
  useEffect(() => tall.set(isReducedMotion() ? next : withTiming(next, GROW)), [tall, next]);
  return (
    <Reanimated.View style={[styles.grow, style]}>
      <View style={[styles.content, under ? styles.contentUnder : styles.contentOver]} onLayout={(e) => setContent(e.nativeEvent.layout.height)}>
        {children}
      </View>
    </Reanimated.View>
  );
}

type FoundProps = { topic: Topic; short: boolean; tight: boolean; onPress: () => void };
/** 찾은 기능 하나: 이름과 하는 일. 누르면 그 버튼까지 데려간다. 헷갈리는 것에는 영상도 */
function Found({ topic, short, tight, onPress }: FoundProps) {
  const why = whyNot(topic);
  const { clip } = topic;
  return (
    <View style={styles.found}>
      <Pressable
        testID="ask-show"
        style={({ pressed }) => [styles.main, tight && styles.mainTight, pressed && styles.pressed]}
        disabled={why != null}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${t(topic.name)}. ${t(why ?? topic.say)}`}
        accessibilityHint={why ? undefined : t("위치 보기")}
      >
        <Text style={[styles.name, why != null && styles.closed]} numberOfLines={1}>
          {t(topic.name)}
        </Text>
        {tight ? null : (
          <Text style={styles.say} numberOfLines={short ? 1 : 2}>
            {t(why ?? topic.say)}
          </Text>
        )}
      </Pressable>
      {clip ? (
        <Pressable style={styles.clip} onPress={() => showClip(clip)} hitSlop={4} accessibilityRole="button" accessibilityLabel={t("사용법 영상")}>
          <Ionicons name="play" size={17} color={colors.textSub} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** 화면 가장자리에서 떨어진 만큼 */
const SIDE = 14;
const GAP = 14;
const WIDE_TOP = 58;
const LINE_H = 58;
/** 찾은 것 한 줄의 높이 (설명 한 줄) */
const ROW_H = 62;
/** 설명이 두 줄이면 더 드는 높이. 폰 가로에서는 늘 한 줄이다 */
const SAY_H = 20;
const ROWS_PAD = 12;
const styles = StyleSheet.create({
  panel: { position: "absolute", borderRadius: LINE_H / 2, backgroundColor: colors.surface2, boxShadow: "0px 14px 34px -10px rgba(0,0,0,0.7)" },
  // 위에 붙을 때는 입력칸이 맨 위
  panelWide: { flexDirection: "column-reverse" },
  grow: { overflow: "hidden" },
  content: { position: "absolute", left: 0, right: 0 },
  contentOver: { bottom: 0 },
  contentUnder: { top: 0 },
  // 가장 잘 맞는 것이 입력칸에 가장 가깝다
  rows: { flexDirection: "column-reverse", paddingTop: ROWS_PAD, paddingHorizontal: 6 },
  rowsWide: { flexDirection: "column", paddingTop: 0, paddingBottom: ROWS_PAD },
  rowsTight: { paddingTop: 0, paddingBottom: 0 },
  note: { paddingTop: 20, paddingBottom: 6, paddingHorizontal: 20, color: colors.textSub, fontSize: 14, lineHeight: 20 },
  noteWide: { paddingTop: 2, paddingBottom: 20 },
  found: { flexDirection: "row", alignItems: "center" },
  main: { flex: 1, minWidth: 0, minHeight: ROW_H, justifyContent: "center", paddingVertical: 8, paddingHorizontal: 14 },
  mainTight: { minHeight: 36, paddingVertical: 4 },
  pressed: { opacity: 0.6 },
  name: { color: colors.text, fontSize: 17, lineHeight: 24, fontWeight: "600" },
  closed: { color: colors.textSub },
  say: { marginTop: 2, color: colors.textSub, fontSize: 14, lineHeight: SAY_H },
  clip: { width: 44, height: 44, marginRight: 1, alignItems: "center", justifyContent: "center" },
  line: { flexDirection: "row", alignItems: "center", height: LINE_H, paddingLeft: 15, paddingRight: 9 },
  body: { width: RIDER, height: RIDER, transformOrigin: "50% 95%" },
  input: { flex: 1, height: LINE_H, paddingLeft: 12, paddingRight: 8, paddingVertical: 0, color: colors.text, fontSize: 17, outlineStyle: "none" as "solid" },
  send: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: colors.text },
  off: { opacity: 0.3 },
});
