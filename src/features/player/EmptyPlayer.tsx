import { StyleSheet, View } from "react-native";
import { EmptyPage } from "@/components/EmptyPage";
import { WaveBars } from "@/components/WaveBars";
import type { MediaSource } from "@/lib/pickMedia";
import { colors, radius } from "@/lib/theme";
import { WAVE_SIZE } from "@/model/playerItem";

const W = 320;
const H = 180;
const WAVE_W = 272;
const WAVE_H = 88;
/** 반복 구간 (파형 폭에서의 자리) */
const FROM = 0.42;
const TO = 0.72;

/** 절과 후렴이 되풀이되는 노래 한 곡 모양 */
const SAMPLE = Array.from({ length: WAVE_SIZE }, (_, i) => {
  const t = i / WAVE_SIZE;
  const loud = t < 0.08 ? 0.25 : t < 0.42 ? 0.5 : t < 0.72 ? 0.92 : t < 0.9 ? 0.55 : 0.3;
  const beat = 0.62 + 0.38 * Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.45));
  return Math.round(99 * loud * beat);
});

/** 아직 넣은 파일이 없는 플레이어 */
export function EmptyPlayer({ busy, onPick }: { busy: boolean; onPick: (from: MediaSource) => void }) {
  return (
    <EmptyPage
      title="영상이나 음원을 넣어 주세요"
      busy={busy}
      actions={[
        { text: "사진 앱에서 고르기", onPress: () => onPick("photos") },
        { text: "파일에서 고르기", onPress: () => onPick("files") },
      ]}
    >
      <View style={styles.art}>
        <View style={styles.range} />
        <WaveBars wave={SAMPLE} width={WAVE_W} height={WAVE_H} color={colors.textSub} />
        <View style={[styles.edge, { left: LEFT(FROM) }]} />
        <View style={[styles.edge, { left: LEFT(TO) }]} />
      </View>
    </EmptyPage>
  );
}

const LEFT = (at: number) => (W - WAVE_W) / 2 + WAVE_W * at - 1;

const styles = StyleSheet.create({
  art: { width: W, height: H, alignItems: "center", justifyContent: "center", borderRadius: radius.lg, overflow: "hidden", backgroundColor: colors.surface },
  range: { position: "absolute", left: LEFT(FROM), width: WAVE_W * (TO - FROM), top: 28, bottom: 28, backgroundColor: "rgba(56,189,248,0.14)" },
  edge: { position: "absolute", top: 28, bottom: 28, width: 2, borderRadius: 1, backgroundColor: colors.loop },
});
