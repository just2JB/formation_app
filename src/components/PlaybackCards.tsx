import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, radius } from "@/lib/theme";
import type { LoopRange } from "@/lib/usePlayback";
import { RATE_MAX, RATE_MIN, RATE_PRESETS, RATE_STEP, clampRate, countInLabel, formatRate, formatTime } from "@/model/formationModel";
import { CountInSettings, countInShown } from "./CountInSettings";
import { ChoiceChips, OptionCard, OptionDetail, OptionTile, OptionTiles, PillSwitch } from "./OptionSheet";
import { Slider } from "./Slider";

export type PlaybackCardsProps = {
  rate: number;
  onRate: (next: number) => void;
  loop: LoopRange;
  onLoopPoint: (which: "start" | "end") => void;
  onLoopToggle: (on: boolean) => void;
  onLoopClear: () => void;
  countdownSec: number;
  onCountdownSec: (opt: number) => void;
  countInBeats: boolean;
  onCountInBeats: (on: boolean) => void;
  beatEnabled: boolean;
  /** 지금 재생 위치의 BPM (템포를 정하지 않았으면 null) */
  bpmNow: number | null;
  onOpenBeat: () => void;
  // 로컬 음원
  audioName: string | null;
  onPickAudio: () => void;
  onRemoveAudio: () => void;
  onShareAudio: () => void;
  /** 붙여 둔 영상의 소리를 음원으로 (영상이 없거나 이미 음원이 있으면 null) */
  onVideoSound: (() => void) | null;
  /** 영상에서 음원을 떼는 중 */
  audioBusy: boolean;
  /** 연결된 음원 파일을 열지 못했다 */
  audioFailed: boolean;
};

type Detail = "rate" | "loop" | "count";

/** 웹 PlaybackSettings.jsx + AudioBar.jsx 음원 카드 이식: 타일을 누르면 카드 아래에 그 설정만 펼친다 (한 번에 하나) */
export function PlaybackCards(p: PlaybackCardsProps) {
  const { rate, loop } = p;
  const [detail, setDetail] = useState<Detail | null>(null);
  const toggle = (key: Detail) => setDetail((d) => (d === key ? null : key));

  const loopReady = loop.start != null && loop.end != null && loop.end > loop.start + 100;
  const loopOn = loop.on && loopReady;
  const canBeatCount = p.beatEnabled && p.bpmNow != null;
  const count = countInShown(p.countdownSec, canBeatCount && p.countInBeats);

  return (
    <>
      <OptionCard title="재생 옵션">
        <OptionTiles>
          <OptionTile
            icon="speedometer-outline"
            label="배속"
            value={formatRate(rate)}
            active={rate !== 1}
            open={detail === "rate"}
            onPress={() => toggle("rate")}
          />
          <OptionTile
            icon="repeat"
            label="구간 반복"
            value={loopOn ? "켜짐" : loopReady ? "꺼짐" : "설정"}
            active={loopOn}
            tone={colors.loop}
            open={detail === "loop"}
            onPress={() => toggle("loop")}
          />
          <OptionTile
            icon="stopwatch-outline"
            label="시작 카운트"
            value={countInLabel(count.value, count.unit)}
            active={count.value > 0}
            open={detail === "count"}
            onPress={() => toggle("count")}
          />
          <OptionTile
            icon="pulse-outline"
            label="박자 카운트"
            value={p.beatEnabled ? (p.bpmNow != null ? String(p.bpmNow) : "켜짐") : "꺼짐"}
            active={p.beatEnabled}
            onPress={p.onOpenBeat}
          />
        </OptionTiles>
        {detail ? (
          <View style={styles.detail}>
            {detail === "rate" ? <RateDetail rate={rate} onRate={p.onRate} /> : null}
            {detail === "loop" ? (
              <OptionDetail
                title="구간 반복"
                right={
                  <PillSwitch label="구간 반복" bare value={loopOn} disabled={!loopReady} tone={colors.loop} onChange={p.onLoopToggle} />
                }
              >
                <View style={styles.row}>
                  <LoopPoint label="시작" ms={loop.start} onPress={() => p.onLoopPoint("start")} />
                  <LoopPoint label="끝" ms={loop.end} onPress={() => p.onLoopPoint("end")} />
                  {loop.start != null || loop.end != null ? (
                    <IconButton icon="close" label="반복 구간 지우기" onPress={p.onLoopClear} />
                  ) : null}
                </View>
                <Text style={styles.hint}>원하는 위치에 두고 시작 · 끝을 누르면 지금 위치로 찍혀요.</Text>
              </OptionDetail>
            ) : null}
            {detail === "count" ? (
              <CountInSettings
                countdownSec={p.countdownSec}
                onCountdownSec={p.onCountdownSec}
                countInBeats={p.countInBeats}
                onCountInBeats={p.onCountInBeats}
                canBeatCount={canBeatCount}
              />
            ) : null}
          </View>
        ) : null}
      </OptionCard>
      <AudioCard {...p} />
    </>
  );
}

/** −/+ · 슬라이더 · 빠른 선택 (웹 .fmRate) */
function RateDetail({ rate, onRate }: { rate: number; onRate: (next: number) => void }) {
  return (
    <OptionDetail title="배속" right={<Text style={styles.value}>{formatRate(rate)}</Text>}>
      <View style={styles.row}>
        <IconButton icon="remove" label="느리게" disabled={rate <= RATE_MIN} onPress={() => onRate(clampRate(rate - RATE_STEP))} />
        <Slider style={{ flex: 1 }} value={rate} onChange={onRate} min={RATE_MIN} max={RATE_MAX} step={RATE_STEP} label="배속" />
        <IconButton icon="add" label="빠르게" disabled={rate >= RATE_MAX} onPress={() => onRate(clampRate(rate + RATE_STEP))} />
      </View>
      <ChoiceChips label="배속 고르기" options={RATE_PRESETS} value={rate} format={formatRate} onChange={onRate} />
    </OptionDetail>
  );
}

function LoopPoint({ label, ms, onPress }: { label: string; ms: number | null; onPress: () => void }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.loopPoint, pressed && styles.pressed]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`반복 ${label} 찍기`}
    >
      <Text style={styles.loopLabel}>{label}</Text>
      <Text style={styles.value}>{ms != null ? formatTime(ms) : "—"}</Text>
    </Pressable>
  );
}

/** 이 대형에 연결한 음원 (기기 파일 하나) */
function AudioCard({ audioName, audioBusy, audioFailed, onPickAudio, onRemoveAudio, onShareAudio, onVideoSound }: PlaybackCardsProps) {
  return (
    <OptionCard title="음원" line>
      {audioBusy ? (
        <Text style={styles.note}>영상에서 음원을 떼는 중이에요…</Text>
      ) : audioName ? (
        <View style={styles.track}>
          <Ionicons name="musical-notes" size={15} color={colors.textSub} />
          <Text style={styles.trackName} numberOfLines={1}>
            {audioName}
          </Text>
          {audioFailed ? null : <IconButton icon="download-outline" label="음원 받기" onPress={onShareAudio} />}
        </View>
      ) : (
        <Text style={styles.note}>연결된 음원이 없어요. 영상을 고르면 소리만 떼어 써요.</Text>
      )}
      {audioFailed ? <Text style={styles.failed}>음원을 불러오지 못했어요. 파일을 다시 골라 주세요.</Text> : null}
      <View style={[styles.actions, audioBusy && styles.off]}>
        <ActionButton
          icon="folder-open-outline"
          text={audioName ? "다른 음원 고르기" : "음원 · 영상 불러오기"}
          primary={!audioName}
          disabled={audioBusy}
          onPress={onPickAudio}
        />
        {onVideoSound ? <ActionButton icon="videocam-outline" text="영상 소리 쓰기" disabled={audioBusy} onPress={onVideoSound} /> : null}
        {audioName ? <ActionButton icon="close" text="연결 해제" disabled={audioBusy} onPress={onRemoveAudio} /> : null}
      </View>
    </OptionCard>
  );
}

type ButtonProps = { icon: keyof typeof Ionicons.glyphMap; disabled?: boolean; onPress: () => void };

function IconButton({ icon, label, disabled = false, onPress }: ButtonProps & { label: string }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.icon, pressed && styles.pressed, disabled && styles.off]}
      disabled={disabled}
      hitSlop={4}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <Ionicons name={icon} size={18} color={colors.text} />
    </Pressable>
  );
}

function ActionButton({ icon, text, primary = false, disabled = false, onPress }: ButtonProps & { text: string; primary?: boolean }) {
  const color = primary ? colors.bg : colors.text;
  return (
    <Pressable
      style={({ pressed }) => [styles.action, primary && styles.actionPrimary, pressed && !primary && styles.pressed]}
      disabled={disabled}
      onPress={onPress}
      accessibilityRole="button"
    >
      <Ionicons name={icon} size={15} color={color} />
      <Text style={[styles.actionText, { color }]} numberOfLines={1}>
        {text}
      </Text>
    </Pressable>
  );
}

const ink = (a: number) => `rgba(236,236,238,${a})`;

// 10-sheets.css (.fmOptDetail · .fmLoopPoints · .fmAudioCard · .fmBtn--small)
const styles = StyleSheet.create({
  detail: { marginTop: 14 },
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  value: { color: colors.text, fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
  hint: { color: colors.textSub, fontSize: 12, lineHeight: 17 },
  off: { opacity: 0.4 },
  pressed: { backgroundColor: ink(0.16) },
  icon: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  loopPoint: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    backgroundColor: ink(0.08),
  },
  loopLabel: { color: colors.textSub, fontSize: 12 },
  track: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 44,
    paddingLeft: 12,
    paddingRight: 6,
    borderRadius: 12,
    backgroundColor: ink(0.08),
  },
  trackName: { flex: 1, color: colors.text, fontSize: 14, fontWeight: "600" },
  note: { marginLeft: 2, color: colors.textSub, fontSize: 13, lineHeight: 18 },
  failed: { marginTop: 8, marginLeft: 2, color: colors.danger, fontSize: 12 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 10 },
  action: {
    flexGrow: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 38,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: ink(0.08),
  },
  actionPrimary: { backgroundColor: colors.text },
  actionText: { fontSize: 13, fontWeight: "600" },
});
