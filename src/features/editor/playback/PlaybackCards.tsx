import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Slider } from "@/components/Slider";
import { colors } from "@/lib/theme";
import { shownCountIn } from "@/model/countIn";
import { RATE_MAX, RATE_MIN, RATE_PRESETS, RATE_STEP, clampRate, formatRate, formatTime } from "@/model/formationModel";
import { t } from "@/model/i18n";
import { syncMark } from "@/model/soundSync";
import { useBpmNow } from "../beat/useBpmNow";
import type { EditorState } from "../hooks/useEditor";
import { IconButton } from "../ui/OptionButtons";
import { ChoiceChips, OptionCard, OptionDetail, OptionTile, OptionTiles, PillSwitch } from "../ui/OptionSheet";
import { AudioCard } from "./AudioCard";
import { CloudAudioCard } from "./CloudAudioCard";
import { CountInSettings } from "./CountInSettings";
import { SyncDetail } from "./SyncDetail";
import type { Transport } from "./useTransport";

type Detail = "rate" | "loop" | "count" | "sync";

/** 재생 옵션 · 음원 카드 (웹 PlaybackSettings.jsx · PlaybackSheet.jsx): 타일을 누르면 카드 아래에 그 설정만 펼친다 (한 번에 하나) */
export function PlaybackCards({ editor, onOpenBeat }: { editor: EditorState; onOpenBeat: () => void }) {
  const { canEdit, settings, beat, transport, audio, media } = editor;
  const { video } = editor.stageVideo;
  const { rate, setRate, soundSync, setSoundSync } = settings;
  const { loop } = transport;
  const [detail, setDetail] = useState<Detail | null>(null);
  const toggle = (key: Detail) => setDetail((d) => (d === key ? null : key));

  const bpmNow = useBpmNow(transport.time, beat.grid);
  const count = shownCountIn(settings.countdownSec, beat.countGrid != null && settings.countInBeats);
  const onVideoSound = video && !audio.name ? () => media.askSound(video) : null;

  return (
    <>
      <OptionCard title={t("재생 옵션")}>
        <OptionTiles>
          <OptionTile
            spot="opt-rate"
            icon="speedometer-outline"
            label={t("배속")}
            value={formatRate(rate)}
            active={rate !== 1}
            open={detail === "rate"}
            onPress={() => toggle("rate")}
          />
          <OptionTile
            spot="opt-loop"
            icon="repeat"
            label={t("구간 반복")}
            value={loop.on ? t("켜짐") : isLoopReady(transport) ? t("꺼짐") : t("설정#하기")}
            active={loop.on}
            tone={colors.loop}
            open={detail === "loop"}
            onPress={() => toggle("loop")}
          />
          <OptionTile
            spot="opt-count"
            icon="stopwatch-outline"
            label={t("시작 카운트")}
            value={count.text}
            active={count.on}
            open={detail === "count"}
            onPress={() => toggle("count")}
          />
          <OptionTile
            icon="pulse-outline"
            label={t("박자 카운트")}
            value={beat.enabled ? (bpmNow != null ? String(bpmNow) : t("켜짐")) : t("꺼짐")}
            active={beat.enabled}
            onPress={onOpenBeat}
          />
          <OptionTile
            spot="opt-sync"
            icon="headset-outline"
            label={t("소리 싱크")}
            value={syncMark(soundSync)}
            active={soundSync !== 0}
            open={detail === "sync"}
            onPress={() => toggle("sync")}
          />
        </OptionTiles>
        {detail ? (
          <View style={styles.detail}>
            {detail === "rate" ? <RateDetail rate={rate} onRate={setRate} /> : null}
            {detail === "loop" ? <LoopDetail play={transport} /> : null}
            {detail === "count" ? <CountInSettings settings={settings} beat={beat} /> : null}
            {detail === "sync" ? <SyncDetail ms={soundSync} onChange={setSoundSync} /> : null}
          </View>
        ) : null}
      </OptionCard>
      {audio.shelf ? (
        <CloudAudioCard shelf={audio.shelf} media={media} canEdit={canEdit} onVideoSound={onVideoSound} />
      ) : (
        <AudioCard name={audio.name} media={media} onVideoSound={onVideoSound} />
      )}
    </>
  );
}

/** −/+ · 슬라이더 · 빠른 선택 (웹 .fmRate) */
function RateDetail({ rate, onRate }: { rate: number; onRate: (next: number) => void }) {
  return (
    <OptionDetail title={t("배속")} right={<Text style={styles.value}>{formatRate(rate)}</Text>}>
      <View style={styles.row}>
        <IconButton icon="remove" label={t("느리게")} disabled={rate <= RATE_MIN} onPress={() => onRate(clampRate(rate - RATE_STEP))} />
        <Slider style={{ flex: 1 }} value={rate} onChange={onRate} min={RATE_MIN} max={RATE_MAX} step={RATE_STEP} label={t("배속")} />
        <IconButton icon="add" label={t("빠르게")} disabled={rate >= RATE_MAX} onPress={() => onRate(clampRate(rate + RATE_STEP))} />
      </View>
      <ChoiceChips label={t("배속 고르기")} options={RATE_PRESETS} value={rate} format={formatRate} onChange={onRate} />
    </OptionDetail>
  );
}

/** 반복 구간의 두 점을 다 찍었다 */
const isLoopReady = ({ loop }: Transport) => loop.start != null && loop.end != null;

/** 시작 · 끝을 누르면 지금 위치가 그 점이 된다 */
function LoopDetail({ play }: { play: Transport }) {
  const { loop, setLoopPoint, setLoopOn, clearLoop } = play;
  return (
    <OptionDetail
      title={t("구간 반복")}
      right={<PillSwitch label={t("구간 반복")} bare value={loop.on} disabled={!isLoopReady(play)} tone={colors.loop} onChange={setLoopOn} />}
    >
      <View style={styles.row}>
        <LoopPoint label={t("시작")} ms={loop.start} onPress={() => setLoopPoint("start")} />
        <LoopPoint label={t("끝")} ms={loop.end} onPress={() => setLoopPoint("end")} />
        {loop.start != null || loop.end != null ? <IconButton icon="close" label={t("반복 구간 지우기")} onPress={clearLoop} /> : null}
      </View>
    </OptionDetail>
  );
}

function LoopPoint({ label, ms, onPress }: { label: string; ms: number | null; onPress: () => void }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.loopPoint, pressed && styles.pressed]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t("반복 {label} 찍기", { label })}
    >
      <Text style={styles.loopLabel}>{label}</Text>
      <Text style={ms != null ? styles.value : styles.loopLabel}>{ms != null ? formatTime(ms) : t("지금 위치로")}</Text>
    </Pressable>
  );
}

const ink = (a: number) => `rgba(236,236,238,${a})`;

// 10-sheets.css (.fmOptDetail · .fmLoopPoints)
const styles = StyleSheet.create({
  detail: { marginTop: 14 },
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  value: { color: colors.text, fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
  pressed: { backgroundColor: ink(0.16) },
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
});
