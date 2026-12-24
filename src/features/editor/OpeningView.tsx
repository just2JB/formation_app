import { Stack } from "expo-router";
import { memo, useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Svg, { Circle, Rect } from "react-native-svg";
import { useEditorLayout } from "@/lib/hooks/useEditorLayout";
import { useBarInsets } from "@/lib/hooks/useKeyboardInset";
import { useSlow, WAKING } from "@/lib/hooks/useSlow";
import { colors, radius } from "@/lib/theme";
import type { ChoreoSummary, Preview } from "@/model/choreoShelf";
import { DANCER_RADIUS } from "@/model/formationModel";
import { BarTitle } from "./EditorHeader";
import { PAD } from "./stage/geometry";
import type { EditorMode } from "./types";

/** 편집기가 무대 둘레에 놓는 것들의 크기: 편집기가 뜰 때 무대 그림이 움직이지 않게 맞춰 둔다 */
const AROUND = {
  tall: { top: 45, bottom: 257, right: 0 },
  wideEdit: { top: 45, bottom: 216, right: 0 },
  widePlay: { top: 0, bottom: 231, right: 320 },
  landEdit: { top: 37, bottom: 85, right: 0 },
  landPlay: { top: 0, bottom: 55, right: 0 },
};

type Props = {
  /** 목록에 보이던 것 (주소로 바로 열었으면 없다) */
  summary: ChoreoSummary | null;
  mode: EditorMode;
  /** 서버의 답을 기다리는 중인지 */
  waiting: boolean;
};

/** 여는 동안: 목록에서 누른 대형의 제목과 무대를 그대로 보여 준다 */
export function OpeningView({ summary, mode, waiting }: Props) {
  const { wide, land } = useEditorLayout();
  const bars = useBarInsets();
  const slow = useSlow(waiting);
  const title = summary?.title ?? "";
  const options = useMemo(() => ({ gestureEnabled: false, headerTitle: () => <BarTitle title={title} /> }), [title]);
  const edit = mode === "edit";
  const around = land ? (edit ? AROUND.landEdit : AROUND.landPlay) : !wide ? AROUND.tall : edit ? AROUND.wideEdit : AROUND.widePlay;
  return (
    <View
      style={[
        styles.screen,
        {
          paddingTop: around.top,
          paddingBottom: around.bottom + bars.bottom,
          paddingLeft: land ? bars.left : 0,
          paddingRight: around.right + (land ? bars.right : 0),
        },
      ]}
    >
      <Stack.Screen options={options} />
      {summary ? <StageSketch preview={summary.preview} /> : null}
      {slow ? (
        <Text style={styles.waking} accessibilityLiveRegion="polite">
          {WAKING}
        </Text>
      ) : null}
    </View>
  );
}

/** 편집기의 무대와 같은 크기로 그린 바닥과 점 */
const StageSketch = memo(function StageSketch({ preview: { w, h, dots } }: { preview: Preview }) {
  return (
    <Svg width="100%" height="100%" viewBox={`${-PAD} ${-PAD} ${w + PAD * 2} ${h + PAD * 2}`}>
      <Rect x={0} y={0} width={w} height={h} fill={colors.stage} stroke={colors.stageOutline} strokeWidth={0.03} />
      {dots.map(({ x, y, c }, i) => (
        <Circle key={i} cx={x} cy={y} r={DANCER_RADIUS} fill={c || colors.text} />
      ))}
    </Svg>
  );
});

/** 열지 못했을 때: 까닭과 할 수 있는 일 하나 */
export function ProblemView({ text, button, onPress }: { text: string; button: string; onPress: () => void }) {
  return (
    <View style={styles.center}>
      <Text style={styles.problem}>{text}</Text>
      <Pressable style={({ pressed }) => [styles.button, pressed && styles.pressed]} onPress={onPress} accessibilityRole="button">
        <Text style={styles.buttonText}>{button}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  waking: { position: "absolute", left: 0, right: 0, bottom: 120, color: colors.textSub, fontSize: 13, textAlign: "center" },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 20, padding: 24, backgroundColor: colors.bg },
  problem: { maxWidth: 320, color: colors.text, fontSize: 16, lineHeight: 24, textAlign: "center" },
  button: { height: 44, paddingHorizontal: 20, justifyContent: "center", borderRadius: radius.md, backgroundColor: colors.surface2 },
  buttonText: { color: colors.text, fontSize: 14, fontWeight: "600" },
  pressed: { opacity: 0.6 },
});
