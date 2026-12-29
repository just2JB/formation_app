import Ionicons from "@expo/vector-icons/Ionicons";
import { memo } from "react";
import { Pressable, StyleSheet, Text, View, type GestureResponderEvent } from "react-native";
import { HelperSeat } from "@/features/helper/HelperSeat";
import { useSpot } from "@/features/helper/spots";
import { colors, radius } from "@/lib/theme";
import { shownCountIn } from "@/model/countIn";
import { t } from "@/model/i18n";
import type { EditorScreenShape } from "./hooks/useEditorScreen";
import { CountInButton, LoopQuickButton, RateQuickButton, type QuickAnchor, type QuickKind } from "./playback/QuickButtons";
import type { PlaybackSettings } from "./playback/usePlaybackSettings";
import { STAGE_ZOOM_STEP } from "./stage/stageView";
import { ZoomValue } from "./stage/ZoomValue";
import type { MemoButton } from "./types";
import { ActionPill } from "./ui/ActionPill";

type Props = {
  screen: EditorScreenShape;
  editMode: boolean;
  dancerCount: number;
  memo: MemoButton;
  video: { shown: boolean; busy: boolean; label: string };
  view3d: boolean;
  settings: PlaybackSettings;
  loopOn: boolean;
  /** 박자로 셀 수 있다 */
  canBeatCount: boolean;
  /** 재생하는 동안 젤리는 엎드린다 */
  playing: boolean;
  /** 폰 세로에서 젤리가 앉는 자리 (연습하는 동안은 안내 줄에 있다) */
  seat: boolean;
  onDancers: () => void;
  onStage: () => void;
  onVideo: (e: GestureResponderEvent) => void;
  onQuick: (kind: QuickKind, anchor: QuickAnchor) => void;
  onOpenCount: (anchor: QuickAnchor) => void;
};

/** 무대 아래 버튼 줄: 인원 · 무대 설정 · 메모 · 영상, 폰에서는 확대 · 축소까지 (웹 .fmActions) */
export const StageActions = memo(function StageActions(p: Props) {
  const { screen, editMode, memo: note, video, settings } = p;
  const { wide, landscape } = screen;
  const peopleRef = useSpot("people");
  const stageRef = useSpot("stage");
  const memoRef = useSpot("memo");
  const videoRef = useSpot("video");
  const seat = p.seat ? <HelperSeat spot="seat-editor" asleep={p.playing} style={styles.seat} /> : null;
  const dancers = <ActionPill ref={peopleRef} icon="people-outline" label={t("인원 {n}", { n: p.dancerCount })} onPress={p.onDancers} />;
  const stage = <ActionPill ref={stageRef} icon="resize-outline" label={t("무대 설정")} onPress={p.onStage} />;
  const media = (
    <>
      {note ? <ActionPill ref={memoRef} icon="chatbubble-outline" label={t("메모")} dot={note.filled} onPress={note.onOpen} /> : null}
      <ActionPill
        ref={videoRef}
        icon="videocam-outline"
        label={video.busy ? t("영상 넣는 중…") : t("영상")}
        on={video.shown}
        busy={video.busy}
        onPress={p.onVideo}
        accessibilityLabel={video.label}
      />
    </>
  );
  if (wide || landscape) {
    return (
      <View style={[styles.deck, landscape && styles.deckLand]}>
        <View style={styles.row}>
          {dancers}
          {stage}
          {media}
          {landscape && !p.view3d ? <PhoneZoom screen={screen} flat /> : null}
        </View>
      </View>
    );
  }
  // 폰 세로: 윗줄은 두 모드가 같고 아랫줄만 바뀐다. 높이가 같아 무대 · 타임라인이 움직이지 않는다
  const count = shownCountIn(settings.countdownSec, p.canBeatCount && settings.countInBeats);
  return (
    <View style={styles.deck}>
      <View style={styles.row}>
        {media}
        <PhoneZoom screen={screen} flat={!p.view3d} />
      </View>
      {editMode ? (
        <View style={styles.row}>
          {dancers}
          {stage}
          {seat}
        </View>
      ) : (
        <View style={styles.row}>
          <RateQuickButton pill rate={settings.rate} onOpen={p.onQuick} />
          <LoopQuickButton pill on={p.loopOn} onOpen={p.onQuick} />
          <CountInButton pill text={count.text} on={count.on} onOpen={p.onOpenCount} />
          {seat}
        </View>
      )}
    </View>
  );
});

/** 폰의 확대 · 축소와 전체 보기. flat 이 아니면(3D) 두 손가락으로 확대하므로 전체 보기만 */
function PhoneZoom({ screen, flat }: { screen: EditorScreenShape; flat: boolean }) {
  const { stageView, enterFull } = screen;
  const fullRef = useSpot("full");
  const zoomRef = useSpot("zoom");
  return (
    <View style={styles.zoom}>
      {flat ? (
        <View ref={zoomRef} collapsable={false} style={styles.steps}>
          <Pressable
            style={styles.zoomBtn}
            onPress={() => stageView.zoomBy(1 / STAGE_ZOOM_STEP)}
            accessibilityRole="button"
            accessibilityLabel={t("축소")}
          >
            <Text style={styles.zoomSign}>−</Text>
          </Pressable>
          <Pressable onPress={stageView.reset}>
            <ZoomValue store={stageView} style={styles.zoomValue} />
          </Pressable>
          <Pressable
            style={styles.zoomBtn}
            onPress={() => stageView.zoomBy(STAGE_ZOOM_STEP)}
            accessibilityRole="button"
            accessibilityLabel={t("확대")}
          >
            <Text style={styles.zoomSign}>+</Text>
          </Pressable>
        </View>
      ) : null}
      <Pressable ref={fullRef} style={styles.zoomBtn} onPress={enterFull} accessibilityRole="button" accessibilityLabel={t("무대 전체 보기")}>
        <Ionicons name="scan-outline" size={14} color={colors.text} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  deck: { paddingHorizontal: 10, paddingTop: 6, paddingBottom: 6, gap: 6, backgroundColor: colors.bg },
  deckLand: { paddingTop: 4, paddingBottom: 2 },
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  // 알약들과 줄의 높이가 같다
  seat: { marginLeft: "auto" },
  zoom: {
    marginLeft: "auto",
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(236,236,238,0.07)",
    borderRadius: radius.pill,
    paddingHorizontal: 3,
    height: 28,
  },
  steps: { flexDirection: "row", alignItems: "center" },
  zoomBtn: { width: 26, height: 26, alignItems: "center", justifyContent: "center" },
  zoomSign: { color: colors.text, fontSize: 15, fontWeight: "600" },
  zoomValue: { color: colors.textSub, fontSize: 11, fontVariant: ["tabular-nums"], minWidth: 36, textAlign: "center" },
});
