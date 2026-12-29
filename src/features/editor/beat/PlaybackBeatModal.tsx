import Ionicons from "@expo/vector-icons/Ionicons";
import { useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { HelperWindow } from "@/features/helper/HelperWindow";
import { useSpot } from "@/features/helper/spots";
import { MODAL_PROPS } from "@/lib/dialogs";
import { landSheetSize, useEditorLayout } from "@/lib/hooks/useEditorLayout";
import { useBarInsets, useKeyboardInset } from "@/lib/hooks/useKeyboardInset";
import { colors } from "@/lib/theme";
import { formatTime } from "@/model/formationModel";
import { t } from "@/model/i18n";
import type { ChoreoDoc } from "@/model/types";
import type { EditorState } from "../hooks/useEditor";
import { PlaybackCards } from "../playback/PlaybackCards";
import { PillSwitch } from "../ui/OptionSheet";
import { SheetScroll } from "../ui/SheetScroll";
import { BeatDisplayPanel } from "./BeatDisplayPanel";
import { BeatPanel } from "./BeatPanel";
import { SheetTabs } from "./SheetTabs";
import { useBpmNow } from "./useBpmNow";

/** 처음 여는 화면: 재생 설정 · 박자 카운트 */
export type PlaybackTab = "playback" | "beat";

type Props = {
  editor: EditorState;
  initialTab: PlaybackTab;
  onClose: () => void;
};

type BeatTab = "sync" | "display";

/**
 * 재생 설정 · 박자 카운트 시트. 내용만큼만 올라오고, 넘치면 안에서 스크롤한다.
 * - 재생 설정 (웹 PlaybackSheet.jsx): 재생 옵션 타일 · 음원 카드
 * - 박자 카운트 (웹 BeatModal.jsx): 제목 줄에 켜기 스위치, 탭 두 개 (박 맞추기 · 표시와 소리)
 * 웹은 박자 카운트를 시트 위에 따로 띄우지만, 앱은 같은 시트 안에서 넘어갔다가 뒤로 돌아온다.
 */
export function PlaybackBeatModal({ editor, initialTab, onClose }: Props) {
  const { canEdit, beat, play } = editor;
  const { doc } = editor.edits;
  // 폰 가로(21-landscape.css .fmOptSheet)는 폭이 넓어도 아래 창 · 가운데 좁게 · 손잡이 없음
  const { width, height, wide, land } = useEditorLayout();
  const [view, setView] = useState(initialTab);
  const [tab, setTab] = useState<BeatTab>("sync");
  const inBeat = view === "beat";
  /** 재생 설정에서 넘어왔으면 뒤로 돌아갈 곳이 있다 */
  const canGoBack = inBeat && initialTab === "playback";
  const goBack = () => setView("playback");

  // 창은 그대로 두고 본문만 키보드 위까지로 줄인 뒤, BPM 칸이 가려졌으면 보이게 올린다
  const keyboard = useKeyboardInset();
  const { bottom: bar } = useBarInsets();
  const popBottom = POP_BOTTOM + bar;
  const covered = wide ? Math.max(0, keyboard - popBottom) : keyboard > 0 ? keyboard : bar;
  // 파형 · 구간 막대를 옆으로 끄는 동안엔 본문이 따라 움직이지 않게
  const [scrollLocked, setScrollLocked] = useState(false);
  // 탭을 오갈 때 시트 높이가 달라져 탭 단추가 움직이지 않게, 짧은 탭도 박 맞추기만큼 차지한다
  const [syncH, setSyncH] = useState(0);
  const bpmNow = useBpmNow(play.time, beat.grid);

  return (
    <Modal
      visible
      transparent
      animationType={wide ? "fade" : "slide"}
      onRequestClose={canGoBack ? goBack : onClose}
      {...MODAL_PROPS}
    >
      <HelperWindow>
        <View style={wide ? [styles.popBackdrop, { paddingBottom: popBottom }] : styles.sheetBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t("닫기")} />
          <View
            style={[
              wide
                ? [styles.popPanel, { maxHeight: Math.min(640, height - 150) }]
                : [styles.sheetPanel, land && landSheetSize(width, height)],
              { paddingBottom: covered },
            ]}
            accessibilityViewIsModal
            accessibilityLabel={inBeat ? t("박자 카운트") : t("재생 설정")}
          >
            {!wide && !land ? <View style={styles.handle} /> : null}
            {inBeat ? (
              <>
                <View style={[styles.head, canGoBack && styles.headBack]}>
                  {canGoBack ? <HeadButton icon="chevron-back" label={t("재생 설정으로")} onPress={goBack} /> : null}
                  <Text style={styles.title} accessibilityRole="header">
                    {t("박자 카운트")}
                  </Text>
                  <BeatSwitch on={beat.enabled} onChange={beat.setEnabled} />
                  <HeadButton icon="close" label={t("닫기")} onPress={onClose} />
                </View>
                <BeatTabs value={tab} onChange={setTab} bpmNow={bpmNow} on={beat.enabled} />
              </>
            ) : null}
            {/* key: 화면이 바뀌면 맨 위부터 */}
            <SheetScroll key={inBeat ? tab : view} keyboard={keyboard} scrollEnabled={!scrollLocked}>
              {!inBeat ? (
                <View style={wide ? styles.cardsPop : styles.cards}>
                  <PlaybackCards editor={editor} onOpenBeat={() => setView("beat")} />
                </View>
              ) : (
                /* 웹 .fmBeatModal__body--off: 꺼져 있으면 흐리게 · 누를 수 없게 */
                <View
                  style={[styles.beat, tab === "display" && { minHeight: syncH }, !beat.enabled && styles.beatOff]}
                  onLayout={tab === "sync" ? (e) => setSyncH(e.nativeEvent.layout.height) : undefined}
                >
                  {tab === "display" ? (
                    <BeatDisplayPanel beat={beat} />
                  ) : canEdit ? (
                    <BeatPanel editor={editor} onLock={setScrollLocked} />
                  ) : (
                    <Text style={styles.readonly}>{tempoText(doc)}</Text>
                  )}
                </View>
              )}
            </SheetScroll>
          </View>
        </View>
      </HelperWindow>
    </Modal>
  );
}

/** 젤리가 가리키려면 이 창 안에서 그려져야 한다 */
function BeatSwitch({ on, onChange }: { on: boolean; onChange: (next: boolean) => void }) {
  const spotRef = useSpot("beat-on");
  return (
    <View ref={spotRef} collapsable={false}>
      <PillSwitch label={on ? t("켜짐") : t("꺼짐")} value={on} tone={colors.ok} onChange={onChange} />
    </View>
  );
}

function BeatTabs({ value, onChange, bpmNow, on }: { value: BeatTab; onChange: (next: BeatTab) => void; bpmNow: number | null; on: boolean }) {
  const soundRef = useSpot(on ? "beat-sound" : null);
  return (
    <SheetTabs
      inset={16}
      value={value}
      onChange={onChange}
      tabs={[
        { key: "sync", label: t("박 맞추기"), meta: bpmNow },
        { key: "display", label: t("표시 · 소리"), ref: soundRef },
      ]}
    />
  );
}

/** 보기 전용: 정해 둔 템포만 (웹 .fmBpm__readonly). "120 BPM → 1:32부터 98 BPM" */
function tempoText({ bpm, tempoChanges }: ChoreoDoc) {
  if (!bpm) return t("아직 템포가 없어요");
  return [`${bpm} BPM`, ...tempoChanges.map((c) => t("{time}부터 {bpm} BPM", { time: formatTime(c.atMs), bpm: c.bpm }))].join(" → ");
}

function HeadButton({ icon, label, onPress }: { icon: "chevron-back" | "close"; label: string; onPress: () => void }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.headBtn, pressed && styles.headBtnPressed]}
      hitSlop={6}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Ionicons name={icon} size={20} color={colors.text} />
    </Pressable>
  );
}

/** PC/패드 말풍선이 창 아래(시스템 막대 위)에서 떨어진 거리 */
const POP_BOTTOM = 120;

// 08-beat.css (.fmBeatModal__*) · 10-sheets.css · 18-motion.css (시트 · 모달 색 통일)
const styles = StyleSheet.create({
  sheetBackdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.5)" },
  sheetPanel: {
    width: "100%",
    maxHeight: "92%",
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    backgroundColor: colors.surface,
    overflow: "hidden",
  },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    marginTop: 10,
    marginBottom: 2,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.45)",
  },
  popBackdrop: {
    flex: 1,
    justifyContent: "flex-end",
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.22)",
  },
  popPanel: {
    width: 400,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "rgba(236,236,238,0.08)",
    backgroundColor: colors.surface,
    overflow: "hidden",
  },
  head: { flexDirection: "row", alignItems: "center", gap: 8, paddingTop: 8, paddingBottom: 4, paddingLeft: 18, paddingRight: 10 },
  headBack: { paddingLeft: 8, gap: 4 },
  headBtn: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  headBtnPressed: { backgroundColor: "rgba(236,236,238,0.1)" },
  title: { flex: 1, color: colors.text, fontSize: 16, fontWeight: "700" },
  cards: { gap: 10, paddingTop: 8, paddingHorizontal: 10, paddingBottom: 12 },
  cardsPop: { paddingVertical: 4, paddingHorizontal: 6 },
  beat: { paddingTop: 16, paddingHorizontal: 16, paddingBottom: 18 },
  readonly: { color: colors.textSub, fontSize: 14, lineHeight: 21 },
  beatOff: { opacity: 0.4, pointerEvents: "none" },
});
