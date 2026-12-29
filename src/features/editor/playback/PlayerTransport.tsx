import Ionicons from "@expo/vector-icons/Ionicons";
import { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSpot } from "@/features/helper/spots";
import { colors } from "@/lib/theme";
import { shownCountIn } from "@/model/countIn";
import { formatTime } from "@/model/formationModel";
import { PlayIcon } from "./PlayIcon";
import {
  CountInButton,
  LoopQuickButton,
  RateQuickButton,
  VolumeButton,
  type QuickAnchor,
  type QuickKind,
} from "./QuickButtons";
import { RewindButton } from "./RewindButton";
import { TimeText } from "./TimeText";
import type { PlaybackSettings } from "./usePlaybackSettings";
import type { Transport } from "./useTransport";

type Props = {
  play: Transport;
  settings: PlaybackSettings;
  /** 박자로 셀 수 있다 (박자 카운트를 켜고 템포를 정했을 때) */
  canBeatCount: boolean;
  /** 폰 가로: 작게, 설정 버튼까지 (PC/패드는 오른쪽 사이드바에 있다) */
  land?: boolean;
  onQuick: (kind: QuickKind, anchor: QuickAnchor) => void;
  onOpenCount: (anchor: QuickAnchor) => void;
  onOpenSettings?: () => void;
};

/** 재생 모드의 재생 줄 (웹 .fmPlayer__transport). 폰 세로는 편집 모드와 같은 줄(AudioBar)을 쓴다 */
export const PlayerTransport = memo(function PlayerTransport({
  play,
  settings,
  canBeatCount,
  land = false,
  onQuick,
  onOpenCount,
  onOpenSettings,
}: Props) {
  const { rate, volume, setVolume } = settings;
  const playRef = useSpot("play");
  const soundRef = useSpot("sound");
  const { time, busy } = play;
  const count = shownCountIn(settings.countdownSec, canBeatCount && settings.countInBeats);
  return (
    <View style={[styles.row, land && styles.rowLand]}>
      <TimeText time={time} style={[styles.time, land && styles.timeLand]} />
      <View style={styles.buttons}>
        <RateQuickButton rate={rate} onOpen={onQuick} />
        <LoopQuickButton on={play.loop.on} onOpen={onQuick} />
        <RewindButton
          time={time}
          busy={busy}
          size={land ? 16 : 18}
          style={[styles.side, land && styles.sideLand]}
          onPress={play.rewind}
        />
        <Pressable
          ref={playRef}
          style={[styles.play, land && styles.playLand]}
          onPress={play.toggle}
          accessibilityRole="button"
          accessibilityLabel={play.label}
        >
          <PlayIcon on={busy} waiting={play.waiting} size={land ? 20 : 24} />
        </Pressable>
        <VolumeButton volume={volume} onVolume={setVolume} onOpen={onQuick} size={land ? 34 : 40} iconSize={land ? 16 : 18} />
        <CountInButton text={count.text} on={count.on} onOpen={onOpenCount} />
        {land ? (
          <Pressable ref={soundRef} style={[styles.side, styles.sideLand]} onPress={onOpenSettings}>
            <Ionicons name="options-outline" size={18} color={colors.textSub} />
          </Pressable>
        ) : null}
      </View>
      <Text style={[styles.time, styles.end, land && styles.timeLand]}>{formatTime(play.endMs)}</Text>
    </View>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 8,
  },
  rowLand: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 4 },
  time: { color: colors.text, fontSize: 12, fontVariant: ["tabular-nums"], minWidth: 38 },
  timeLand: { fontSize: 13 },
  end: { color: colors.textSub, textAlign: "right" },
  buttons: { flexDirection: "row", alignItems: "center", gap: 8 },
  side: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  sideLand: { width: 34, height: 34 },
  play: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: colors.text,
    alignItems: "center",
    justifyContent: "center",
  },
  playLand: { width: 42, height: 42, borderRadius: 21 },
});
