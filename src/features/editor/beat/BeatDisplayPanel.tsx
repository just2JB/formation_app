import Ionicons from "@expo/vector-icons/Ionicons";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Slider } from "@/components/Slider";
import { BEAT_DISPLAYS, SETTINGS } from "@/lib/storage/useSavedSetting";
import { colors } from "@/lib/theme";
import { k, t } from "@/model/i18n";
import { PillSwitch } from "../ui/OptionSheet";
import { Segments } from "../ui/Segments";
import type { BeatSettings } from "./useBeatSettings";

/** 박 소리: 끔 · 음악과 함께 · 음악 끄고 박 소리만 */
const SOUND_MODES = ["off", "on", "only"] as const;
const SOUND_LABELS = [k("끔"), k("음악 + 메트로놈"), k("메트로놈만")];

/** 박자 카운트 "표시 · 소리" (웹 BeatModal.jsx display 탭) */
export function BeatDisplayPanel({ beat }: { beat: BeatSettings }) {
  const { clickVolume, setClickVolume } = beat;
  const sound = beat.musicOff ? "only" : beat.metronome ? "on" : "off";
  return (
    <View style={styles.panel}>
      <View style={styles.group}>
        <Text style={styles.label}>{t("카운트 표시")}</Text>
        <Segments label={t("카운트 표시")} options={BEAT_DISPLAYS.map(([, text]) => t(text))} picked={beat.displayAt} onPick={beat.setDisplayAt} />
      </View>
      <View style={styles.flash}>
        <Text style={[styles.flashText, { flex: 1 }]}>{t("1박마다 무대 테두리 깜빡이기")}</Text>
        <PillSwitch label={t("1박마다 무대 테두리 깜빡이기")} bare value={beat.flashOne} onChange={beat.setFlashOne} />
      </View>
      {beat.grid ? (
        <>
          <View style={styles.group}>
            <Text style={styles.label}>{t("박 소리")}</Text>
            <Segments
              label={t("박 소리")}
              options={SOUND_LABELS.map((text) => t(text))}
              picked={SOUND_MODES.indexOf(sound)}
              onPick={(i) => {
                beat.setMetronome(SOUND_MODES[i] !== "off");
                beat.setMusicOff(SOUND_MODES[i] === "only");
              }}
            />
          </View>
          <View style={styles.group}>
            <Text style={styles.label}>{t("메트로놈 볼륨")}</Text>
            <View style={[styles.volume, sound === "off" && { opacity: 0.45 }]}>
              <Pressable
                style={styles.mute}
                accessibilityRole="button"
                accessibilityLabel={clickVolume > 0 ? t("메트로놈 음소거") : t("메트로놈 소리 켜기")}
                onPress={() => setClickVolume(clickVolume > 0 ? 0 : SETTINGS.clickVolume.fallback)}
              >
                <Ionicons name={clickVolume > 0 ? "volume-medium-outline" : "volume-mute-outline"} size={17} color={colors.text} />
              </Pressable>
              <Slider style={{ flex: 1 }} value={clickVolume} onChange={setClickVolume} label={t("메트로놈 볼륨")} />
              <Text style={styles.volumeValue}>{Math.round(clickVolume * 100)}</Text>
            </View>
          </View>
        </>
      ) : (
        <Text style={styles.hint}>{t("아직 템포가 없어요")}</Text>
      )}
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
  volume: { flexDirection: "row", alignItems: "center", gap: 6 },
  mute: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  volumeValue: { minWidth: 29, textAlign: "right", color: colors.text, fontSize: 13, fontWeight: "700", fontVariant: ["tabular-nums"] },
});
