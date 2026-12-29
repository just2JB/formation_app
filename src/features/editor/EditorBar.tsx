import Ionicons from "@expo/vector-icons/Ionicons";
import { Stack } from "expo-router";
import { memo, type ComponentRef, type Ref } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { HelperSeat } from "@/features/helper/HelperSeat";
import { useSpot } from "@/features/helper/spots";
import { colors, radius } from "@/lib/theme";
import { t } from "@/model/i18n";
import { BarTitle } from "./EditorHeader";
import type { EditorScreenShape } from "./hooks/useEditorScreen";
import type { SaveNotice } from "./hooks/useSave";
import { ModeSwitch } from "./ModeSwitch";
import type { EditorMode } from "./types";

type Props = {
  screen: EditorScreenShape;
  title: string;
  mode: EditorMode;
  canEdit: boolean;
  playing: boolean;
  /** 젤리가 앉는 자리. 폰 세로는 무대 아래 줄에 있다 */
  seat: boolean;
  save: SaveNotice;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onMode: (next: EditorMode) => void;
  onRename: () => void;
  onExport: () => void;
  onBackups: () => void;
  /** 막대 어디든 누르기 시작하면 (열린 메뉴를 닫는다) */
  onDismiss: () => void;
};

/** 폰 세로에서 제목 칸이 쓸 수 없는 폭: 뒤로 56 · 오른쪽 버튼 142 · 여백 24 */
const SIDES = 222;

/** 위 막대: 제목 · 재생/편집 전환 · 되돌리기 · 내보내기 · 백업 (웹 .fmBar). 재생 · 끄는 프레임마다 다시 정하지 않게 memo */
export const EditorBar = memo(function EditorBar(p: Props) {
  const { screen, mode, canEdit, save } = p;
  const { wide, tall, width, full } = screen;
  const editMode = mode === "edit";
  const editRef = useSpot("to-edit");
  const playRef = useSpot("to-play");
  const locked = p.playing || !editMode;
  const undoRef = useSpot(locked ? null : "undo");
  const shareRef = useSpot("share");
  const backupRef = useSpot("backup");
  const letThrough = () => {
    p.onDismiss();
    return false;
  };

  const beside = !canEdit ? (
    <Badge icon="eye-outline" size={11} text={t("보기 전용")} />
  ) : tall ? (
    <ModeSwitch mode={mode} onChange={p.onMode} compact={width < 390} />
  ) : editMode ? (
    <>
      <TextButton ref={playRef} icon="play-circle-outline" text={t("재생")} onPress={() => p.onMode("play")} />
      {wide ? (
        <View style={styles.status}>
          <Text style={[styles.statusText, save.stuck && { color: colors.danger }]}>{save.label}</Text>
        </View>
      ) : null}
      {wide && save.stuck ? <TextButton text={save.fix.label} onPress={save.fix.run} /> : null}
    </>
  ) : (
    <Badge icon="play" size={10} text={t("재생 모드")} />
  );

  const share = (
    <Pressable ref={shareRef} onPress={p.onExport} hitSlop={6} style={styles.icon} accessibilityRole="button" accessibilityLabel={t("내보내기")}>
      <Ionicons name="share-outline" size={19} color={colors.text} />
    </Pressable>
  );
  const seat = p.seat && !tall ? <HelperSeat spot="seat-editor" asleep={p.playing} style={styles.seat} /> : null;
  // 폰 세로는 재생 모드에서도 같은 버튼을 같은 자리에 (되돌리기는 흐리게)
  const right = full ? null : canEdit && (editMode || tall) ? (
    <View style={styles.right} onStartShouldSetResponderCapture={letThrough}>
      {seat}
      <View style={styles.group}>
        <StepButton ref={undoRef} icon="arrow-undo" label={t("되돌리기")} off={!p.canUndo || locked} onPress={p.onUndo} />
        <StepButton icon="arrow-redo" label={t("다시 하기")} off={!p.canRedo || locked} onPress={p.onRedo} />
      </View>
      {share}
      <Pressable
        ref={backupRef}
        onPress={p.onBackups}
        hitSlop={6}
        style={styles.icon}
        accessibilityRole="button"
        accessibilityLabel={save.stuck ? t("백업 · 되돌리기 ({label})", { label: save.label }) : t("백업 · 되돌리기")}
      >
        <Ionicons name="time-outline" size={19} color={colors.text} />
        {save.stuck && !wide ? <View style={styles.dot} /> : null}
      </Pressable>
    </View>
  ) : !editMode ? (
    <View style={styles.right}>
      {seat}
      {canEdit ? <TextButton ref={editRef} icon="create-outline" text={t("편집")} onPress={() => p.onMode("edit")} /> : null}
      {share}
    </View>
  ) : null;

  return (
    <Stack.Screen
      options={{
        // 무대를 왼쪽 끝에서 끌면 뒤로 가기 쓸기와 겹친다 → 편집 화면에선 끈다 (뒤로는 위 버튼)
        gestureEnabled: false,
        headerTitle: () => (
          <BarTitle
            title={p.title}
            maxWidth={tall ? width - SIDES : undefined}
            onPress={editMode ? p.onRename : undefined}
            onTouch={letThrough}
          >
            {beside}
          </BarTitle>
        ),
        headerRight: () => right,
      }}
    />
  );
});

type IconName = keyof typeof Ionicons.glyphMap;

function Badge({ icon, size, text }: { icon: IconName; size: number; text: string }) {
  return (
    <View style={styles.badge}>
      <Ionicons name={icon} size={size} color={colors.bg} />
      <Text style={styles.badgeText}>{text}</Text>
    </View>
  );
}

function TextButton({ ref, icon, text, onPress }: { ref?: Ref<ComponentRef<typeof View>>; icon?: IconName; text: string; onPress: () => void }) {
  return (
    <Pressable ref={ref} style={styles.button} onPress={onPress}>
      {icon ? <Ionicons name={icon} size={14} color={colors.text} /> : null}
      <Text style={styles.buttonText}>{text}</Text>
    </Pressable>
  );
}

function StepButton({ ref, icon, label, off, onPress }: { ref?: Ref<ComponentRef<typeof View>>; icon: IconName; label: string; off: boolean; onPress: () => void }) {
  return (
    <Pressable
      ref={ref}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={off}
      hitSlop={8}
      style={[styles.icon, off && { opacity: 0.3 }]}
    >
      <Ionicons name={icon} size={18} color={colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  status: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
    backgroundColor: "rgba(236,236,238,0.06)",
  },
  statusText: { color: colors.textSub, fontSize: 11, fontWeight: "600" },
  button: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  buttonText: { color: colors.text, fontSize: 12, fontWeight: "700" },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.text,
  },
  badgeText: { color: colors.bg, fontSize: 11, fontWeight: "700" },
  seat: { marginRight: 6 },
  right: { flexDirection: "row", alignItems: "center", gap: 4 },
  group: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    padding: 2,
    borderRadius: radius.pill,
    backgroundColor: "rgba(236,236,238,0.06)",
  },
  icon: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  // 저장하지 못했을 때 (좁은 화면은 저장 글자가 없어 점으로)
  dot: { position: "absolute", top: 3, right: 3, width: 7, height: 7, borderRadius: 4, backgroundColor: colors.danger },
});
