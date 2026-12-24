import Ionicons from "@expo/vector-icons/Ionicons";
import { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, radius } from "@/lib/theme";
import { FOCUS_LIFT } from "./FocusOverlay";
import { STAGE_ZOOM_STEP, type StageViewStore } from "./stage/stageView";
import { ZoomValue } from "./stage/ZoomValue";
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
};

/** 무대 왼쪽 아래: 지금 대형의 번호와 이름. 이동 중에도 도착할 대형 이름을 바로 보여 준다 */
export const NowName = memo(function NowName({ index, count, label, moving, memo: note }: NameProps) {
  return (
    <View style={styles.nameBar} pointerEvents="box-none">
      <View style={styles.name}>
        <Text style={styles.number}>
          {index + 1}
          <Text style={styles.total}> / {count}</Text>
        </Text>
        <Text style={styles.label} numberOfLines={1}>
          {label}
        </Text>
        {moving ? <MovingTag /> : null}
      </View>
      {note ? (
        <Pressable style={styles.memo} onPress={note.onOpen} accessibilityRole="button" accessibilityLabel="메모">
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

type ZoomProps = {
  view: StageViewStore;
  /** 3D 는 두 손가락으로 확대하고 숫자가 없다: 전체 보기만 */
  flat: boolean;
  full: boolean;
  onToggleFull: () => void;
};

/** 무대 오른쪽 아래: 확대 · 축소와 전체 보기. 숫자를 누르면 처음 화면으로 (웹 .fmZoom) */
export const StageZoom = memo(function StageZoom({ view, flat, full, onToggleFull }: ZoomProps) {
  return (
    <View style={[styles.zoom, full && { bottom: FOCUS_LIFT }]}>
      {flat ? (
        <>
          <Pressable style={styles.zoomBtn} onPress={() => view.zoomBy(1 / STAGE_ZOOM_STEP)} accessibilityLabel="축소">
            <Ionicons name="remove" size={16} color={colors.text} />
          </Pressable>
          <Pressable style={styles.zoomValueBtn} onPress={view.reset} accessibilityHint="무대 전체 보기">
            <ZoomValue store={view} style={styles.zoomValue} />
          </Pressable>
          <Pressable style={styles.zoomBtn} onPress={() => view.zoomBy(STAGE_ZOOM_STEP)} accessibilityLabel="확대">
            <Ionicons name="add" size={16} color={colors.text} />
          </Pressable>
        </>
      ) : null}
      <Pressable
        style={[styles.zoomBtn, full && styles.zoomBtnOn]}
        onPress={onToggleFull}
        accessibilityLabel={full ? "원래 화면으로" : "무대 전체 보기"}
      >
        <Ionicons name={full ? "contract-outline" : "scan-outline"} size={15} color={full ? colors.bg : colors.text} />
      </Pressable>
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
  zoom: {
    position: "absolute",
    right: 6,
    bottom: 6,
    flexDirection: "row",
    alignItems: "center",
    padding: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surface2,
  },
  zoomBtn: { width: 30, height: 30, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  zoomBtnOn: { backgroundColor: colors.text, borderRadius: radius.pill },
  zoomValueBtn: { height: 30, justifyContent: "center", borderRadius: radius.pill },
  zoomValue: {
    minWidth: 48,
    paddingHorizontal: 4,
    color: colors.text,
    fontSize: 12,
    fontVariant: ["tabular-nums"],
    textAlign: "center",
  },
});
