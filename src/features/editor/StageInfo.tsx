import Ionicons from "@expo/vector-icons/Ionicons";
import { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSpot } from "@/features/helper/spots";
import { colors, radius } from "@/lib/theme";
import { t } from "@/model/i18n";
import { MovingTag } from "./timeline/MovingTag";
import type { MemoButton } from "./types";

/* 무대 위에 겹쳐 보이는 것들 */

type NameProps = {
  index: number;
  count: number;
  label: string;
  moving: boolean;
  /** 폰 가로와 PC/패드의 재생 모드에서만 */
  memo: MemoButton;
  /** 눌러서 이름을 바꾼다 (편집 모드에서만) */
  onRename?: () => void;
};

/** 무대 왼쪽 아래: 지금 대형의 번호와 이름. 이동 중에도 도착할 대형 이름을 바로 보여 준다 */
export const NowName = memo(function NowName({ index, count, label, moving, memo: note, onRename }: NameProps) {
  const nameRef = useSpot(onRename ? "formation-name" : null);
  const words = `${index + 1} / ${count} ${label}`;
  const inside = (
    <>
      <Text style={styles.number}>
        {index + 1}
        <Text style={styles.total}> / {count}</Text>
      </Text>
      <Text style={styles.label} numberOfLines={1}>
        {label}
      </Text>
      {onRename ? <Ionicons name="pencil" size={11} color={colors.textSub} /> : null}
      {moving ? <MovingTag /> : null}
    </>
  );
  return (
    <View style={styles.nameBar} pointerEvents="box-none">
      {onRename ? (
        <Pressable
          ref={nameRef}
          style={({ pressed }) => [styles.name, pressed && styles.pressed]}
          onPress={onRename}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={words}
          accessibilityHint={t("대형 이름 바꾸기")}
        >
          {inside}
        </Pressable>
      ) : (
        <View style={styles.name} pointerEvents="none" accessible accessibilityLabel={words}>
          {inside}
        </View>
      )}
      {note ? (
        <Pressable style={styles.memo} onPress={note.onOpen} accessibilityRole="button" accessibilityLabel={t("메모")}>
          <Ionicons name="chatbubble-outline" size={15} color={colors.text} />
          {note.filled ? <View style={styles.dot} /> : null}
        </Pressable>
      ) : null}
    </View>
  );
});

/** 지금 대형의 메모. low: 좁은 화면에서 카운트 자리 아래로 (숫자가 나올 때마다 오르내리지 않게 켜 뒀는지로 정한다) */
export const NowNote = memo(function NowNote({ text, low }: { text: string; low: boolean }) {
  return (
    <View style={[styles.note, low && { top: 50 }]} pointerEvents="none">
      <Text style={styles.noteText}>{text}</Text>
    </View>
  );
});

const styles = StyleSheet.create({
  nameBar: {
    position: "absolute",
    left: 10,
    bottom: 8,
    right: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  name: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(24,24,26,0.82)",
    borderRadius: radius.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
    maxWidth: "80%",
  },
  pressed: { backgroundColor: "rgba(44,44,48,0.94)" },
  number: { color: colors.text, fontSize: 12, fontWeight: "700", fontVariant: ["tabular-nums"] },
  total: { color: colors.textSub, fontWeight: "500" },
  label: { color: colors.text, fontSize: 13, fontWeight: "700", flexShrink: 1 },
  memo: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: "rgba(236,236,238,0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  dot: { position: "absolute", top: 2, right: 3, width: 7, height: 7, borderRadius: 4, backgroundColor: colors.danger },
  note: {
    position: "absolute",
    top: 12,
    left: 16,
    maxWidth: 420,
    maxHeight: "40%",
    marginRight: 58,
    overflow: "hidden",
    backgroundColor: "rgba(0,0,0,0.55)",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    zIndex: 2,
  },
  noteText: { color: "#fff", fontSize: 14, lineHeight: 20 },
});
