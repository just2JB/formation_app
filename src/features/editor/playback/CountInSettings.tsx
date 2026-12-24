import { shownCountIn } from "@/model/countIn";
import { COUNTDOWN_OPTIONS, COUNT_5678, countInLabel } from "@/model/formationModel";
import { ChoiceChips, OptionDetail, PillSwitch } from "../ui/OptionSheet";

type Props = {
  countdownSec: number;
  onCountdownSec: (next: number) => void;
  countInBeats: boolean;
  onCountInBeats: (on: boolean) => void;
  /** 박자 카운트를 켜고 템포도 있어 박자로 셀 수 있다 */
  canBeatCount: boolean;
};

/** 재생 전 카운트 고르기 (웹 PlaybackSettings.jsx only="count") */
export function CountInSettings({ countdownSec, onCountdownSec, countInBeats, onCountInBeats, canBeatCount }: Props) {
  const inBeats = canBeatCount && countInBeats;
  // 5·6·7·8 은 박자로 셀 때만 있다
  const options: number[] = inBeats ? COUNTDOWN_OPTIONS : COUNTDOWN_OPTIONS.filter((v: number) => v !== COUNT_5678);
  return (
    <OptionDetail
      title="재생 전 카운트"
      right={canBeatCount ? <PillSwitch label="박자로 세기" value={countInBeats} onChange={onCountInBeats} /> : null}
    >
      <ChoiceChips
        label="재생 전 카운트"
        options={options}
        value={shownCountIn(countdownSec, inBeats).value}
        format={(option) => countInLabel(option, inBeats ? "박" : "초")}
        onChange={onCountdownSec}
      />
    </OptionDetail>
  );
}
