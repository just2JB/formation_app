import { StyleSheet, View } from "react-native";
import { EmptyPage } from "@/components/EmptyPage";
import { useSpot } from "@/features/helper/spots";
import type { MediaSource } from "@/lib/media/pickMedia";
import { colors, radius } from "@/lib/theme";
import { t } from "@/model/i18n";
import { WAVE_SIZE } from "@/model/playerItem";
import { FolderArt } from "./FolderArt";
import { MEDIA_ASPECT } from "./MediaArt";
import { WaveBars } from "./WaveBars";

type Props = { busy: boolean; onPick: (from: MediaSource) => void };

const actions = (onPick: Props["onPick"]) => [
  { text: t("사진 앱에서 고르기"), onPress: () => onPick("photos") },
  { text: t("파일에서 고르기"), onPress: () => onPick("files") },
];

/** 아직 넣은 파일이 없는 플레이어 */
export function EmptyPlayer({ busy, onPick }: Props) {
  const addRef = useSpot("player-add");
  return <EmptyPage mainRef={addRef} title={t("아직 넣은 파일이 없어요")} busy={busy} actions={actions(onPick)} art={(width) => <LoopArt width={width} />} />;
}

/** 아직 넣은 파일이 없는 폴더 */
export function EmptyFolder({ busy, onPick }: Props) {
  const addRef = useSpot("player-add");
  return (
    <EmptyPage mainRef={addRef} title={t("비어 있는 폴더예요")} busy={busy} actions={actions(onPick)} art={(width) => <FolderArt items={[]} width={Math.min(200, width)} />} />
  );
}

/** 파형이 그림 폭에서 차지하는 만큼 */
const WAVE = 0.85;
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

/** 노래의 한 구간을 되풀이하는 그림 */
function LoopArt({ width }: { width: number }) {
  const height = width / MEDIA_ASPECT;
  const wave = Math.round(width * WAVE);
  const x = (at: number) => (width - wave) / 2 + wave * at - 1;
  return (
    <View style={[styles.art, { width, height }]}>
      <View style={[styles.range, { left: x(FROM), width: wave * (TO - FROM) }]} />
      <WaveBars wave={SAMPLE} width={wave} height={height * 0.49} color={colors.textSub} />
      <View style={[styles.edge, { left: x(FROM) }]} />
      <View style={[styles.edge, { left: x(TO) }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  art: { alignItems: "center", justifyContent: "center", borderRadius: radius.lg, overflow: "hidden", backgroundColor: colors.surface },
  range: { position: "absolute", top: "16%", bottom: "16%", backgroundColor: "rgba(56,189,248,0.14)" },
  edge: { position: "absolute", top: "16%", bottom: "16%", width: 2, borderRadius: 1, backgroundColor: colors.loop },
});
