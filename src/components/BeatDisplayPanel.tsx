import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, radius } from "@/lib/theme";
import { BEAT_DISPLAYS, SETTINGS } from "@/lib/useSavedSetting";
import { PillSwitch } from "./OptionSheet";
import { Slider } from "./Slider";

export type BeatDisplayProps = {
  /** BEAT_DISPLAYS 에서 몇 번째인지 */
  beatDisplay: number;
  onBeatDisplay: (index: number) => void;
  flashOne: boolean;
  onFlashOne: (on: boolean) => void;
  metronome: boolean;
  onMetronome: (on: boolean) => void;
  musicOff: boolean;
  onMusicOff: (on: boolean) => void;
  clickVolume: number;
  onClickVolume: (next: number) => void;
  hasBpm: boolean;
};

/** 박 소리: 끔 · 음악과 함께 · 음악 끄고 박 소리만 */
const SOUND_MODES = ["off", "on", "only"] as const;
const SOUND_LABELS = ["끔", "음악 + 메트로놈", "메트로놈만"];

/** 박자 카운트 "표시 · 소리" (웹 BeatModal.jsx display 탭) */
export function BeatDisplayPanel(p: BeatDisplayProps) {
  const sound = p.musicOff ? "only" : p.metronome ? "on" : "off";
  return (
    <View style={styles.panel}>
      <View style={styles.group}>
        <Text style={styles.label}>카운트 표시</Text>
        <Segments label="카운트 표시" options={BEAT_DISPLAYS.map(([, text]) => text)} picked={p.beatDisplay} onPick={p.onBeatDisplay} />
      </View>
      <View style={styles.flash}>
        <View style={{ flex: 1 }}>
          <Text style={styles.flashText}>1박마다 무대 테두리 깜빡이기</Text>
          <Text style={styles.hint}>음악 없이 화면만 봐도 1박을 알 수 있어요</Text>
        </View>
        <PillSwitch label="1박마다 무대 테두리 깜빡이기" bare value={p.flashOne} onChange={p.onFlashOne} />
      </View>
      {p.hasBpm ? (
        <>
          <View style={styles.group}>
            <Text style={styles.label}>박 소리</Text>
            <Segments
              label="박 소리"
              options={SOUND_LABELS}
              picked={SOUND_MODES.indexOf(sound)}
              onPick={(i) => {
                p.onMetronome(SOUND_MODES[i] !== "off");
                p.onMusicOff(SOUND_MODES[i] === "only");
              }}
            />
          </View>
          <View style={styles.group}>
            <Text style={styles.label}>메트로놈 볼륨</Text>
            <View style={[styles.volume, sound === "off" && { opacity: 0.45 }]}>
              <Pressable
                style={styles.mute}
                accessibilityRole="button"
                accessibilityLabel={p.clickVolume > 0 ? "메트로놈 음소거" : "메트로놈 소리 켜기"}
                onPress={() => p.onClickVolume(p.clickVolume > 0 ? 0 : SETTINGS.clickVolume.fallback)}
              >
                <Ionicons name={p.clickVolume > 0 ? "volume-medium-outline" : "volume-mute-outline"} size={17} color={colors.text} />
              </Pressable>
              <Slider style={{ flex: 1 }} value={p.clickVolume} onChange={p.onClickVolume} label="메트로놈 볼륨" />
              <Text style={styles.volumeValue}>{Math.round(p.clickVolume * 100)}</Text>
            </View>
          </View>
        </>
      ) : (
        <Text style={styles.hint}>템포를 정하면 박 소리를 낼 수 있어요.</Text>
      )}
    </View>
  );
}

/** 둥근 알약 안에 나란히 (웹 .fmSeg) */
function Segments({
  label,
  options,
  picked,
  onPick,
}: {
  label: string;
  options: string[];
  picked: number;
  onPick: (index: number) => void;
}) {
  return (
    <View style={styles.seg} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {options.map((text, i) => (
        <Pressable
          key={text}
          style={[styles.segBtn, picked === i && styles.segBtnOn]}
          accessibilityRole="radio"
          aria-checked={picked === i}
          onPress={() => onPick(i)}
        >
          <Text style={[styles.segText, picked === i && styles.segTextOn]} numberOfLines={1}>
            {text}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: 18 },
  group: { gap: 8 },
  label: { color: colors.textSub, fontSize: 12, fontWeight: "700" },
  hint: { color: colors.textSub, fontSize: 12 },
  // 19-waveform-export.css .fmBeatModal__row
  flash: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  flashText: { color: colors.text, fontSize: 14, marginBottom: 2 },
  // 10-sheets.css .fmSeg
  seg: { flexDirection: "row", gap: 2, padding: 3, borderRadius: radius.pill, backgroundColor: "rgba(236,236,238,0.07)" },
  segBtn: { flex: 1, minWidth: 0, minHeight: 34, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", paddingVertical: 6 },
  segBtnOn: { backgroundColor: "rgba(236,236,238,0.16)" },
  segText: { color: colors.textSub, fontSize: 13, fontVariant: ["tabular-nums"] },
  segTextOn: { color: colors.text, fontWeight: "700" },
  volume: { flexDirection: "row", alignItems: "center", gap: 6 },
  mute: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  volumeValue: { minWidth: 29, textAlign: "right", color: colors.text, fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
});
