import { Pressable, StyleSheet, Text, View } from "react-native";
import { Reveal } from "@/components/Reveal";
import { Slider } from "@/components/Slider";
import { useTicker } from "@/lib/hooks/useTicker";
import type { StageVideo } from "@/lib/storage/localVideo";
import { colors } from "@/lib/theme";
import { formatTime } from "@/model/formationModel";
import { k, t, type Words } from "@/model/i18n";
import { VIDEO_OFFSET_MAX } from "@/model/stageVideo";
import type { Ticker } from "@/model/ticker";

const STEPS: [number, Words][] = [
  [-1000, k("−1초")],
  [-100, k("−0.1초")],
  [100, k("+0.1초")],
  [1000, k("+1초")],
];

type Props = {
  video: StageVideo;
  /** 지금 곡 위치 */
  time: Ticker;
  /** 무대가 낮다 (가로로 돌린 폰): 무대를 덜 가리게 한 줄로 */
  short: boolean;
  onOffset: (offsetMs: number) => void;
  onClose: () => void;
};

/** 영상 맞추기: 곡은 그대로 두고 영상 장면만 옮겨, 지금 곡 위치에 보일 장면을 고른다 (재생하면서도 바꿀 수 있다) */
export function VideoSyncPanel({ video, time, short, onOffset, onClose }: Props) {
  const { offsetMs } = video;
  const end = Math.max(1000, video.durationMs);
  const now = useTicker(time, formatTime);
  const scene = useTicker(time, (ms) => (ms + offsetMs < 0 ? t("시작 전") : formatTime(Math.min(end, ms + offsetMs))));
  /** 슬라이더 자리 (초, 0.05초 단위) */
  const at = useTicker(time, (ms) => Math.round(Math.min(end, Math.max(0, ms + offsetMs)) / 50) / 20);
  const set = (ms: number) => onOffset(Math.min(VIDEO_OFFSET_MAX, Math.max(-VIDEO_OFFSET_MAX, Math.round(ms))));
  const step = ([ms, text]: [number, Words]) => (
    <Pressable
      key={ms}
      style={({ pressed }) => [styles.step, short && styles.stepShort, pressed && styles.stepOn]}
      onPress={() => set(offsetMs + ms)}
      accessibilityRole="button"
      accessibilityLabel={t("영상 {text}", { text: t(text) })}
    >
      <Text style={styles.stepText}>{t(text)}</Text>
    </Pressable>
  );
  const slider = (
    <Slider
      style={styles.slider}
      value={at}
      max={end / 1000}
      step={0.05}
      onChange={(sec) => set(sec * 1000 - time.get())}
      label={t("보일 영상 장면")}
    />
  );
  const sceneText = <Text style={styles.scene}>{scene}</Text>;
  const done = (
    <Pressable style={styles.done} onPress={onClose} accessibilityRole="button">
      <Text style={styles.doneText}>{t("완료")}</Text>
    </Pressable>
  );
  return (
    <View style={[styles.wrap, short && styles.wrapShort]} pointerEvents="box-none">
      <Reveal from={10} ms={180} style={[styles.box, short && styles.boxShort]}>
        {short ? (
          <View style={styles.row}>
            {STEPS.slice(0, 2).map(step)}
            {slider}
            {STEPS.slice(2).map(step)}
            {sceneText}
            {done}
          </View>
        ) : (
          <>
            <View style={styles.head}>
              <View style={styles.titles}>
                <Text style={styles.title}>{t("영상 맞추기")}</Text>
                <Text style={styles.sub}>{t("곡 {now}에 보일 장면", { now })}</Text>
              </View>
              {done}
            </View>
            <View style={styles.row}>
              {slider}
              {sceneText}
            </View>
            <View style={styles.row}>{STEPS.map(step)}</View>
          </>
        )}
      </Reveal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute", left: 8, right: 8, bottom: 8, zIndex: 8, alignItems: "center" },
  // 가로로 돌린 폰에서 접어 둔 타임라인 손잡이 위로
  wrapShort: { bottom: 24 },
  box: {
    width: "100%",
    maxWidth: 440,
    padding: 12,
    gap: 8,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.borderSub,
    backgroundColor: "rgba(24,24,26,0.96)",
    boxShadow: "0px 18px 40px -14px rgba(0,0,0,0.6)",
  },
  boxShort: { maxWidth: 620, paddingVertical: 6, paddingHorizontal: 8, borderRadius: 14 },
  head: { flexDirection: "row", alignItems: "center", gap: 8 },
  titles: { flex: 1, gap: 2 },
  title: { color: colors.text, fontSize: 14, fontWeight: "700" },
  sub: { color: colors.textSub, fontSize: 12, fontVariant: ["tabular-nums"] },
  done: { height: 32, paddingHorizontal: 14, borderRadius: 16, justifyContent: "center", backgroundColor: colors.text },
  doneText: { color: colors.bg, fontSize: 13, fontWeight: "700" },
  row: { flexDirection: "row", alignItems: "center", gap: 6 },
  slider: { flex: 1 },
  scene: { minWidth: 58, textAlign: "right", color: colors.text, fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
  step: { flex: 1, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center", backgroundColor: colors.surface2 },
  stepShort: { flex: 0, flexBasis: "auto", height: 32, paddingHorizontal: 8 },
  stepOn: { opacity: 0.6 },
  stepText: { color: colors.text, fontSize: 13, fontWeight: "600", fontVariant: ["tabular-nums"] },
});
