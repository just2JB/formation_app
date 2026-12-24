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

/** 고른 값과 단위: 5·6·7·8 은 박자로 셀 때만 있어서 초로 세면 4초로 */
export function countInShown(countdownSec: number, beats: boolean) {
  const unit = beats ? "박" : "초";
  return { unit, value: unit === "초" && countdownSec === COUNT_5678 ? 4 : countdownSec };
}

/** 재생 전 카운트 고르기 (웹 PlaybackSettings.jsx only="count") */
export function CountInSettings({ countdownSec, onCountdownSec, countInBeats, onCountInBeats, canBeatCount }: Props) {
  const { unit, value } = countInShown(countdownSec, canBeatCount && countInBeats);
  const options: number[] = unit === "박" ? COUNTDOWN_OPTIONS : COUNTDOWN_OPTIONS.filter((v: number) => v !== COUNT_5678);
  return (
    <OptionDetail
      title="재생 전 카운트"
      right={canBeatCount ? <PillSwitch label="박자로 세기" value={countInBeats} onChange={onCountInBeats} /> : null}
    >
      <ChoiceChips
        label="재생 전 카운트"
        options={options}
        value={value}
        format={(option) => countInLabel(option, unit)}
        onChange={onCountdownSec}
      />
    </OptionDetail>
  );
}
