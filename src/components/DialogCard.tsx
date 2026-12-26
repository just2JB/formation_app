import type { ReactNode } from "react";
import { Animated, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import type { DialogButton } from "@/lib/dialogQueue";
import { useAppear } from "@/lib/hooks/useAppear";
import { useBarInsets, useKeyboardInset } from "@/lib/hooks/useKeyboardInset";
import { usePop } from "@/lib/hooks/usePop";
import { colors, radius } from "@/lib/theme";
import { t } from "@/model/i18n";
import { WordText } from "./WordText";

/** 창 둘레 여백 */
const PAD = 24;
/** 키보드 위에 이만큼도 남지 않으면 (가로 폰) 제목을 빼고 간격을 좁힌다 */
const TIGHT = 220;

type BackdropProps = {
  /** 아이폰 화면 읽기의 닫는 손짓 */
  onEscape: () => void;
  /** 바깥을 눌렀을 때. 없으면 눌러도 닫히지 않는다 */
  onOutside?: () => void;
  children: ReactNode;
};

/** 뒤를 어둡게 덮는다. 카드는 화면의 가운데, 키보드가 올라오면 그 위 남은 자리의 가운데에 놓인다 */
export function DialogBackdrop({ onEscape, onOutside, children }: BackdropProps) {
  const seen = useAppear(140);
  // 막대와 노치는 한쪽에만 있어도 양쪽을 똑같이 비운다: 뒤의 시트와 가운데가 맞는다
  const { top, bottom, left, right } = useBarInsets();
  const keyboard = useKeyboardInset();
  const room = {
    paddingHorizontal: PAD + Math.max(left, right),
    ...(keyboard > 0 ? { paddingTop: 8, paddingBottom: keyboard + 8 } : { paddingVertical: PAD + Math.max(top, bottom) }),
  };
  return (
    <View style={[styles.backdrop, room]} onAccessibilityEscape={onEscape}>
      <Animated.View style={[styles.dim, { opacity: seen }]} />
      {onOutside ? <Pressable style={StyleSheet.absoluteFill} onPress={onOutside} accessibilityLabel={t("닫기")} /> : null}
      {children}
    </View>
  );
}

type CardProps = {
  role: "alertdialog" | "dialog";
  title: string;
  /** 그만두는 버튼은 맨 뒤에 */
  buttons: DialogButton[];
  onPress: (button: DialogButton) => void;
  children?: ReactNode;
};

/** 화면 가운데 뜨는 카드. 알리고 묻는 창(DialogHost)과 한 줄 입력 창(TextPrompt)이 같이 쓴다 */
export function DialogCard({ role, title, buttons, onPress, children }: CardProps) {
  const pop = usePop(true, "50% 50%", "dialog");
  const { fontScale, height } = useWindowDimensions();
  const keyboard = useKeyboardInset();
  const tight = keyboard > 0 && height - keyboard < TIGHT * fontScale;
  const choices = buttons.filter((one) => !one.cancel).length;
  const widest = Math.max(...buttons.map((one) => widthOf(one.text)));
  const room = { flexBasis: choices > 1 ? "100%" : "45%", minWidth: Math.min(STACK, PRESS_PAD * 2 + widest * fontScale) } as const;
  return (
    <Animated.View style={[styles.card, tight && styles.tight, pop]} role={role}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.body} bounces={false} keyboardShouldPersistTaps="handled">
        {tight ? null : (
          <WordText style={styles.title} accessibilityRole="header">
            {title}
          </WordText>
        )}
        {children}
      </ScrollView>
      <View style={[styles.buttons, choices > 1 && styles.tail]}>
        {buttons.map((one) => {
          const [backgroundColor, color] = LOOKS[lookOf(one, choices)];
          return (
            <Pressable
              key={one.text}
              style={({ pressed }) => [styles.button, room, { backgroundColor }, pressed && styles.pressed]}
              onPress={() => onPress(one)}
              accessibilityRole="button"
            >
              <Text style={[styles.text, { color }]}>{one.text}</Text>
            </Pressable>
          );
        })}
      </View>
    </Animated.View>
  );
}

const PRESS_PAD = 12;
const TEXT_SIZE = 15;
/** 버튼을 쌓는 폭. 어느 화면에서나 카드의 반보다 넓고 카드보다 좁다 */
const STACK = 200;

/** 버튼 글자의 폭 어림. 가장 긴 글자가 반쪽에 들어가지 않으면 버튼을 위아래로 쌓는다 */
const widthOf = (text: string) => [...text].reduce((sum, one) => sum + (/[가-힣]/.test(one) ? 0.95 : 0.58) * TEXT_SIZE, 0);

/** 버튼의 바탕과 글자의 색 */
const LOOKS = {
  main: [colors.text, colors.bg],
  danger: [colors.dangerFill, "#fff"],
  plain: [colors.surface2, colors.text],
  warn: [colors.surface2, "#f87171"],
  quiet: [undefined, colors.textSub],
} as const;

/** 할 일이 하나면 그 버튼만 도드라지고, 여럿이면 모두 같은 무게다 */
function lookOf({ cancel, danger }: DialogButton, choices: number): keyof typeof LOOKS {
  if (choices > 1) return cancel ? "quiet" : danger ? "warn" : "plain";
  if (danger) return "danger";
  return cancel && choices === 1 ? "plain" : "main";
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "center" },
  dim: { ...StyleSheet.absoluteFill, backgroundColor: "rgba(0,0,0,0.6)" },
  card: {
    alignSelf: "center",
    width: "100%",
    maxWidth: 380,
    flexShrink: 1,
    gap: 20,
    padding: 20,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(236,236,238,0.08)",
    backgroundColor: colors.surface,
    boxShadow: "0px 18px 40px -14px rgba(0,0,0,0.6)",
  },
  tight: { gap: 10, padding: 14 },
  // 글이 길거나 화면이 낮으면 글만 밀어 본다. 버튼은 늘 보인다
  scroll: { flexGrow: 0, flexShrink: 1 },
  body: { gap: 8 },
  title: { color: colors.text, fontSize: 17, lineHeight: 24, fontWeight: "700" },
  // 나란히 있으면 그만두기가 왼쪽, 쌓이면 맨 아래
  buttons: { flexDirection: "row-reverse", flexWrap: "wrap", gap: 8 },
  // 바탕이 없는 그만두기 밑이 휑하지 않게
  tail: { marginBottom: -8 },
  button: { flexGrow: 1, minHeight: 46, paddingVertical: 10, paddingHorizontal: PRESS_PAD, borderRadius: radius.md, alignItems: "center", justifyContent: "center" },
  pressed: { opacity: 0.6 },
  text: { fontSize: TEXT_SIZE, lineHeight: 21, fontWeight: "600", textAlign: "center" },
});
