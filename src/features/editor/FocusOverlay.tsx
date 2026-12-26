import Ionicons from "@expo/vector-icons/Ionicons";
import { memo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Reveal } from "@/components/Reveal";
import { Slider } from "@/components/Slider";
import { useTicker } from "@/lib/hooks/useTicker";
import { colors } from "@/lib/theme";
import { formatTime } from "@/model/formationModel";
import { t } from "@/model/i18n";
import type { Ticker } from "@/model/ticker";
import { PlayIcon } from "./playback/PlayIcon";
import { TimeText } from "./playback/TimeText";
import { MovingTag } from "./timeline/MovingTag";

/** 재생 조절 알약이 차지하는 높이: 줌 알약 · 고른 사람 막대는 이 위로 올린다 (웹 bottom: 96px) */
export const FOCUS_LIFT = 96;

type NameProps = {
  index: number;
  count: number;
  label: string;
  note: string;
  moving: boolean;
  time: Ticker;
  /** 다음 대형으로 움직이기 시작하는 때. 이동 중이거나 마지막 대형이면 null */
  leaveMs: number | null;
  /** 좁은 화면(< 600): 오른쪽 위 박자 카운트와 안 겹치게 이름을 왼쪽 위로 */
  narrow: boolean;
};

/** 다음 대형으로 움직이기까지 남은 초 */
function SecondsLeft({ time, leaveMs }: { time: Ticker; leaveMs: number }) {
  const sec = useTicker(time, (t) => Math.max(0, Math.ceil((leaveMs - t) / 1000)));
  return (
    <View style={styles.left}>
      <Text style={styles.leftText}>{t("{n}초", { n: sec })}</Text>
    </View>
  );
}

/** 웹 FocusOverlay.jsx 위쪽: 무대 위에 떠 있는 대형 이름 · 메모. 이름이 바뀔 때만 다시 그린다 */
export const FocusName = memo(function FocusName({ index, count, label, note, moving, time, leaveMs, narrow }: NameProps) {
  return (
    <>
      <View style={[styles.nameWrap, narrow && styles.nameWrapNarrow]} pointerEvents="none">
        <Reveal from={narrow ? 0 : -8} ms={180} style={styles.name}>
          <Text style={styles.idx}>
            {index + 1}
            <Text style={styles.idxTotal}> / {count}</Text>
          </Text>
          <Text style={styles.label} numberOfLines={1} accessibilityLiveRegion="polite">
            {label}
          </Text>
          {moving ? <MovingTag /> : null}
          {leaveMs != null ? <SecondsLeft time={time} leaveMs={leaveMs} /> : null}
        </Reveal>
      </View>
      {note ? (
        <View style={styles.noteWrap} pointerEvents="none">
          <Reveal key={index} from={0} ms={200} style={styles.note}>
            <Text style={styles.noteText}>{note}</Text>
          </Reveal>
        </View>
      ) : null}
    </>
  );
});

type PlayProps = {
  index: number;
  count: number;
  moving: boolean;
  playing: boolean;
  counting: boolean;
  waiting: boolean;
  /** 재생 위치 */
  time: Ticker;
  endMs: number;
  /** 화면 폭 420 이하: 전체 길이를 숨긴다 */
  tight: boolean;
  onPrev: () => void;
  onNext: () => void;
  onTogglePlay: () => void;
  onScrub: (ms: number) => void;
};

/** 재생 위치 막대. 0.1초마다만 다시 그린다 */
function FocusSeek({ time, endMs, onScrub }: Pick<PlayProps, "time" | "endMs" | "onScrub">) {
  const at = useTicker(time, (t) => Math.round(Math.min(t, endMs) / 100) * 100);
  return <Slider value={at} onChange={onScrub} max={Math.max(1, endMs)} step={10} label={t("재생 위치")} style={styles.seek} />;
}

/** 웹 FocusOverlay.jsx 아래쪽: 무대 위 재생 조절 알약 */
export function FocusPlay({
  index,
  count,
  moving,
  playing,
  counting,
  waiting,
  time,
  endMs,
  tight,
  onPrev,
  onNext,
  onTogglePlay,
  onScrub,
}: PlayProps) {
  const noPrev = index === 0 && !moving;
  const noNext = index >= count - 1;
  return (
    <View style={styles.playWrap} pointerEvents="box-none">
      <Reveal from={8} ms={200} style={styles.play}>
        <View style={styles.buttons}>
          <Pressable
            style={[styles.btn, noPrev && styles.btnOff]}
            disabled={noPrev}
            onPress={onPrev}
            accessibilityRole="button"
            accessibilityLabel={t("이전 대형")}
          >
            <Ionicons name="chevron-back" size={17} color={colors.text} />
          </Pressable>
          <Pressable
            style={[styles.btn, styles.btnMain]}
            onPress={onTogglePlay}
            accessibilityRole="button"
            accessibilityLabel={playing ? t("일시정지") : counting ? t("카운트 취소") : t("재생")}
          >
            <PlayIcon on={playing || counting} waiting={waiting} size={19} />
          </Pressable>
          <Pressable
            style={[styles.btn, noNext && styles.btnOff]}
            disabled={noNext}
            onPress={onNext}
            accessibilityRole="button"
            accessibilityLabel={t("다음 대형")}
          >
            <Ionicons name="chevron-forward" size={17} color={colors.text} />
          </Pressable>
          <TimeText time={time} style={styles.time}>
            {tight ? null : <Text style={styles.timeTotal}> / {formatTime(endMs)}</Text>}
          </TimeText>
        </View>
        <FocusSeek time={time} endMs={endMs} onScrub={onScrub} />
      </Reveal>
    </View>
  );
}

const ink = (a: number) => `rgba(236,236,238,${a})`;

// 14-focus.css · 16-preset.css(.fmFocusName__left) · 24-note-3d.css(.fmFocusNote)
const styles = StyleSheet.create({
  nameWrap: { position: "absolute", top: 10, left: 70, right: 70, zIndex: 3, alignItems: "center" },
  nameWrapNarrow: { left: 10, right: 120, alignItems: "flex-start" },
  name: {
    maxWidth: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 6,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: ink(0.08),
    backgroundColor: "rgba(24,24,26,0.88)",
  },
  idx: { color: colors.textSub, fontSize: 12, fontWeight: "700", fontVariant: ["tabular-nums"] },
  idxTotal: { fontWeight: "500" },
  label: { flexShrink: 1, color: colors.text, fontSize: 16, fontWeight: "700" },
  left: { minWidth: 31, paddingVertical: 2, paddingHorizontal: 8, borderRadius: 999, backgroundColor: colors.text },
  leftText: { color: colors.bg, fontSize: 12, fontWeight: "700", textAlign: "center", fontVariant: ["tabular-nums"] },
  noteWrap: { position: "absolute", top: 56, left: 16, right: 16, maxHeight: "30%", zIndex: 3, alignItems: "center" },
  note: {
    maxWidth: 480,
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: "rgba(24,24,26,0.88)",
  },
  noteText: { color: colors.text, fontSize: 14, lineHeight: 20, textAlign: "center" },
  playWrap: { position: "absolute", left: 12, right: 12, bottom: 12, zIndex: 3, alignItems: "center" },
  play: {
    width: "100%",
    maxWidth: 420,
    gap: 2,
    paddingTop: 6,
    paddingHorizontal: 14,
    paddingBottom: 4,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: ink(0.1),
    backgroundColor: "rgba(24,24,26,0.9)",
    boxShadow: "0px 12px 28px -14px rgba(0,0,0,0.6)",
  },
  buttons: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4 },
  btn: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  btnOff: { opacity: 0.3 },
  btnMain: { width: 42, height: 42, borderRadius: 21, backgroundColor: colors.text },
  time: { position: "absolute", right: 0, top: 12, color: colors.text, fontSize: 12, fontWeight: "700", fontVariant: ["tabular-nums"] },
  timeTotal: { color: colors.textSub, fontWeight: "500" },
  seek: { height: 26 },
});
