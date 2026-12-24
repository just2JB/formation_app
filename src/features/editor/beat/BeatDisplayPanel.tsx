import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Slider } from "@/components/Slider";
import { BEAT_DISPLAYS, SETTINGS } from "@/lib/storage/useSavedSetting";
import { colors, radius } from "@/lib/theme";
import { PillSwitch } from "../ui/OptionSheet";
import type { BeatSettings } from "./useBeatSettings";

/** 박 소리: 끔 · 음악과 함께 · 음악 끄고 박 소리만 */
const SOUND_MODES = ["off", "on", "only"] as const;
const SOUND_LABELS = ["끔", "음악 + 메트로놈", "메트로놈만"];

/** 박자 카운트 "표시 · 소리" (웹 BeatModal.jsx display 탭) */
export function BeatDisplayPanel({ beat }: { beat: BeatSettings }) {
  const { clickVolume, setClickVolume } = beat;
  const sound = beat.musicOff ? "only" : beat.metronome ? "on" : "off";
  return (
    <View style={styles.panel}>
      <View style={styles.group}>
        <Text style={styles.label}>카운트 표시</Text>
        <Segments label="카운트 표시" options={BEAT_DISPLAYS.map(([, text]) => text)} picked={beat.displayAt} onPick={beat.setDisplayAt} />
      </View>
      <View style={styles.flash}>
        <Text style={[styles.flashText, { flex: 1 }]}>1박마다 무대 테두리 깜빡이기</Text>
        <PillSwitch label="1박마다 무대 테두리 깜빡이기" bare value={beat.flashOne} onChange={beat.setFlashOne} />
      </View>
      {beat.grid ? (
        <>
          <View style={styles.group}>
            <Text style={styles.label}>박 소리</Text>
            <Segments
              label="박 소리"
              options={SOUND_LABELS}
              picked={SOUND_MODES.indexOf(sound)}
              onPick={(i) => {
                beat.setMetronome(SOUND_MODES[i] !== "off");
                beat.setMusicOff(SOUND_MODES[i] === "only");
              }}
            />
          </View>
          <View style={styles.group}>
            <Text style={styles.label}>메트로놈 볼륨</Text>
            <View style={[styles.volume, sound === "off" && { opacity: 0.45 }]}>
              <Pressable
                style={styles.mute}
                accessibilityRole="button"
                accessibilityLabel={clickVolume > 0 ? "메트로놈 음소거" : "메트로놈 소리 켜기"}
                onPress={() => setClickVolume(clickVolume > 0 ? 0 : SETTINGS.clickVolume.fallback)}
              >
                <Ionicons name={clickVolume > 0 ? "volume-medium-outline" : "volume-mute-outline"} size={17} color={colors.text} />
              </Pressable>
              <Slider style={{ flex: 1 }} value={clickVolume} onChange={setClickVolume} label="메트로놈 볼륨" />
              <Text style={styles.volumeValue}>{Math.round(clickVolume * 100)}</Text>
            </View>
          </View>
        </>
      ) : (
        <Text style={styles.hint}>아직 템포가 없어요</Text>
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
