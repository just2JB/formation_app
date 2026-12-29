import Ionicons from "@expo/vector-icons/Ionicons";
import { memo, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View, type GestureResponderEvent } from "react-native";
import { SpotScroll } from "@/features/helper/HelperWindow";
import { useSpot } from "@/features/helper/spots";
import { colors, radius } from "@/lib/theme";
import { RATE_PRESETS, formatRate, formatTime } from "@/model/formationModel";
import type { SpotName } from "@/model/helperTopics";
import { t } from "@/model/i18n";
import { syncMark } from "@/model/soundSync";
import type { BeatSettings } from "../beat/useBeatSettings";
import type { ViewOptions } from "../hooks/useViewOptions";
import { DismissZone } from "../ui/DismissZone";
import { CountInSettings } from "./CountInSettings";
import { PlayerTile, ViewTiles } from "./PlayerTile";
import { SyncDetail } from "./SyncDetail";
import type { PlaybackSettings } from "./usePlaybackSettings";
import type { Transport } from "./useTransport";

type Props = {
  view: ViewOptions;
  play: Transport;
  settings: PlaybackSettings;
  beat: BeatSettings;
  bpm: number | null;
  canEdit: boolean;
  /** 음원을 연결했는지 · 받아 둔 파일이 있는지 */
  linked: boolean;
  hasFile: boolean;
  video: { text: string; shown: boolean };
  onDismiss: () => void;
  onOpenBeat: () => void;
  onOpenAudio: () => void;
  onPickAudio: () => void;
  onVideo: (e: GestureResponderEvent) => void;
  onExport: () => void;
  onShareAudio: () => void;
};

/** PC/패드 재생 모드의 오른쪽 설정 (웹 07-player.css) */
export const PlayerPanel = memo(function PlayerPanel({
  view,
  play,
  settings,
  beat,
  bpm,
  canEdit,
  linked,
  hasFile,
  video,
  onDismiss,
  onOpenBeat,
  onOpenAudio,
  onPickAudio,
  onVideo,
  onExport,
  onShareAudio,
}: Props) {
  const { rate, setRate, soundSync, setSoundSync } = settings;
  const [syncOpen, setSyncOpen] = useState(false);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  return (
    <DismissZone onDismiss={onDismiss} style={styles.panel}>
      <SpotScroll scroll={scrollRef}>
        <ScrollView ref={scrollRef} style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          <Text style={styles.title}>{t("보기")}</Text>
          <View style={styles.tiles}>
            <ViewTiles view={view} />
          </View>

          <Part spot="opt-rate">
            <Text style={styles.title}>{t("배속 · {rate}", { rate: formatRate(rate) })}</Text>
            <View style={styles.chips}>
              {RATE_PRESETS.map((v: number) => {
                const on = Math.abs(rate - v) < 0.005;
                return (
                  <Pressable key={v} style={[styles.chip, on && styles.chipOn]} onPress={() => setRate(v)}>
                    <Text style={[styles.chipText, on && { color: colors.bg }]}>{formatRate(v)}</Text>
                  </Pressable>
                );
              })}
            </View>
          </Part>

          <Part spot="opt-loop">
            <LoopRow play={play} />
          </Part>

          <Part spot="opt-count">
            <CountInSettings settings={settings} beat={beat} />
          </Part>

          <Text style={styles.title}>{t("박자 · 음원 · 영상")}</Text>
          <View style={styles.tiles}>
            <PlayerTile spot="beat" icon="pulse-outline" label={t("박자 카운트")} value={bpm ? `${bpm} BPM` : t("설정#하기")} on={beat.countGrid != null} onPress={onOpenBeat} />
            <PlayerTile
              spot="opt-sync"
              icon="headset-outline"
              label={t("소리 싱크")}
              value={syncMark(soundSync)}
              on={soundSync !== 0}
              open={syncOpen}
              onPress={() => setSyncOpen((v) => !v)}
            />
            <PlayerTile
              spot={canEdit ? "load-audio" : undefined}
              icon="musical-notes"
              label={t("음원")}
              value={linked ? t("연결됨") : canEdit ? t("불러오기") : t("없음")}
              on={linked}
              onPress={linked || !canEdit ? onOpenAudio : onPickAudio}
            />
            <PlayerTile spot="video" icon="videocam-outline" label={t("영상")} value={video.text} on={video.shown} onPress={onVideo} />
          </View>
          {syncOpen ? <SyncDetail ms={soundSync} onChange={setSoundSync} /> : null}

          <Text style={styles.title}>{t("더 보기")}</Text>
          <View style={styles.tiles}>
            <PlayerTile icon="share-outline" label={t("내보내기")} on={false} onPress={onExport} />
            {hasFile ? <PlayerTile icon="download-outline" label={t("음원 받기")} on={false} onPress={onShareAudio} /> : null}
          </View>
        </ScrollView>
      </SpotScroll>
    </DismissZone>
  );
});

/** 제목과 그 아래 설정 한 묶음 */
function Part({ spot, children }: { spot: SpotName; children: ReactNode }) {
  const spotRef = useSpot(spot);
  return (
    <View ref={spotRef} collapsable={false} style={styles.part}>
      {children}
    </View>
  );
}

/** 구간 반복: 켜기 · 시작과 끝 */
function LoopRow({ play }: { play: Transport }) {
  const { loop, setLoopPoint, setLoopOn, clearLoop } = play;
  const { on } = loop;
  const ready = loop.start != null && loop.end != null;
  const at = (ms: number | null) => (ms != null ? formatTime(ms) : "—");
  return (
    <>
      <View style={styles.between}>
        <Text style={styles.title}>{t("구간 반복")}</Text>
        <Pressable
          style={[styles.pill, on && styles.pillLoop, !ready && { opacity: 0.4 }]}
          disabled={!ready}
          onPress={() => setLoopOn(!on)}
        >
          <Text style={[styles.pillText, on && { color: "#04121c" }]}>{on ? t("켜짐") : t("꺼짐")}</Text>
        </Pressable>
      </View>
      <View style={styles.loop}>
        <Pressable style={styles.loopPoint} onPress={() => setLoopPoint("start")}>
          <Text style={styles.loopLabel}>{t("시작")}</Text>
          <Text style={styles.loopValue}>{at(loop.start)}</Text>
        </Pressable>
        <Pressable style={styles.loopPoint} onPress={() => setLoopPoint("end")}>
          <Text style={styles.loopLabel}>{t("끝")}</Text>
          <Text style={styles.loopValue}>{at(loop.end)}</Text>
        </Pressable>
        {loop.start != null || loop.end != null ? (
          <Pressable style={styles.clear} onPress={clearLoop}>
            <Ionicons name="close" size={16} color={colors.textSub} />
          </Pressable>
        ) : null}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  panel: { width: 320, flexGrow: 0, borderLeftWidth: 1, borderColor: colors.surface2, backgroundColor: colors.bg },
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  part: { gap: 12 },
  title: { color: colors.textSub, fontSize: 12, fontWeight: "700", marginTop: 6 },
  tiles: { flexDirection: "row", gap: 6 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surface2,
  },
  chipOn: { backgroundColor: colors.text, borderColor: colors.text },
  chipText: { color: colors.text, fontSize: 12, fontWeight: "600" },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginTop: 6 },
  pill: { backgroundColor: colors.surface2, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  pillLoop: { backgroundColor: colors.loop },
  pillText: { color: colors.textSub, fontSize: 11, fontWeight: "700" },
  loop: { flexDirection: "row", gap: 6, alignItems: "center" },
  loopPoint: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    paddingVertical: 8,
    paddingHorizontal: 10,
    alignItems: "center",
    gap: 2,
  },
  loopLabel: { color: colors.textSub, fontSize: 11 },
  loopValue: { color: colors.text, fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
  clear: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
});
