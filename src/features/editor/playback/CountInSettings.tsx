import { shownCountIn } from "@/model/countIn";
import { COUNTDOWN_OPTIONS, COUNT_5678, countInLabel } from "@/model/formationModel";
import { t } from "@/model/i18n";
import type { BeatSettings } from "../beat/useBeatSettings";
import { ChoiceChips, OptionDetail, PillSwitch } from "../ui/OptionSheet";
import type { PlaybackSettings } from "./usePlaybackSettings";

/** 재생 전 카운트 고르기 (웹 PlaybackSettings.jsx only="count") */
export function CountInSettings({ settings, beat }: { settings: PlaybackSettings; beat: BeatSettings }) {
  const { countdownSec, setCountdownSec, countInBeats, setCountInBeats } = settings;
  /** 박자 카운트를 켜고 템포도 있어 박자로 셀 수 있다 */
  const canBeatCount = beat.countGrid != null;
  const inBeats = canBeatCount && countInBeats;
  // 5·6·7·8 은 박자로 셀 때만 있다
  const options: number[] = inBeats ? COUNTDOWN_OPTIONS : COUNTDOWN_OPTIONS.filter((v: number) => v !== COUNT_5678);
  return (
    <OptionDetail
      title={t("재생 전 카운트")}
      right={canBeatCount ? <PillSwitch label={t("박자로 세기")} value={countInBeats} onChange={setCountInBeats} /> : null}
    >
      <ChoiceChips
        label={t("재생 전 카운트")}
        options={options}
        value={shownCountIn(countdownSec, inBeats).value}
        format={(option) => countInLabel(option, inBeats)}
        onChange={setCountdownSec}
      />
    </OptionDetail>
  );
}
