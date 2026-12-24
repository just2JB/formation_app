import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useTicker } from "@/lib/hooks/useTicker";
import { colors } from "@/lib/theme";
import { gridSectionAt } from "@/model/formationModel";
import type { EditorState } from "../hooks/useEditor";
import { BeatWave } from "./BeatWave";
import { OneBeatBar } from "./OneBeatBar";
import { SectionBar } from "./SectionBar";
import { TempoControls, type BpmRef } from "./TempoControls";

type Props = {
  editor: EditorState;
  /** 옆으로 끄는 동안 바깥 세로 스크롤을 멈춘다 */
  onLock: (locked: boolean) => void;
  /** 키보드가 올라오면 이 칸이 보이게 바깥에서 스크롤한다 */
  bpmRef: BpmRef;
};

/** 박자 카운트 "박 맞추기" (웹 BeatModal.jsx sync 탭): 템포 구간 · 파형 · 1박 자리. 재생 중 프레임마다 다시 그리는 것은 막대 · 파형뿐이다 */
export function BeatPanel({ editor, onLock, bpmRef }: Props) {
  const { play, tempo, audio, listen } = editor;
  const { actions } = tempo;
  const { grid } = editor.beat;
  const { scrub } = editor.now;
  const { bpm, beatOffsetMs, tempoChanges } = editor.edits.doc;

  // 고른 구간의 BPM · 1박을 고친다. 재생 위치가 다른 구간으로 넘어가면 그 구간을 고른다
  const nowSec = useTicker(play.time, (t) => (grid ? gridSectionAt(t, grid) : 0));
  const [picked, setPicked] = useState(nowSec);
  const [seenSec, setSeenSec] = useState(nowSec);
  if (seenSec !== nowSec) {
    setSeenSec(nowSec);
    setPicked(nowSec);
  }
  const count = bpm ? tempoChanges.length + 1 : 0;
  const sec = Math.min(picked, Math.max(0, count - 1));
  const { bpm: secBpm, offsetMs } = sec > 0 ? tempoChanges[sec - 1] : { bpm, offsetMs: beatOffsetMs };

  const { playing } = play;
  const onToggle = playing ? play.pause : listen;

  return (
    <View style={styles.group}>
      <TempoControls
        tempo={tempo}
        canAnalyze={audio.uri != null}
        sec={sec}
        count={count}
        bpm={secBpm}
        onPick={setPicked}
        playing={playing}
        onToggle={onToggle}
        bpmRef={bpmRef}
      />
      <SectionBar
        bpm={bpm}
        tempoChanges={tempoChanges}
        durationMs={play.endMs}
        time={play.time}
        sec={sec}
        onSeek={scrub}
        onLock={onLock}
      />
      {bpm ? null : <Text style={styles.empty}>먼저 위에서 BPM을 정해 주세요</Text>}
      <BeatWave
        audioUri={audio.uri}
        grid={grid}
        time={play.time}
        onSeek={scrub}
        onShift={(i, deltaMs) => {
          setPicked(i);
          actions.nudgeBeat(deltaMs, i);
        }}
        onMoveBoundary={(i, atMs) => {
          actions.moveSection(i, atMs);
          setPicked(i);
        }}
        onLock={onLock}
      />
      <OneBeatBar actions={actions} sec={sec} hasBpm={bpm != null} offsetMs={offsetMs} playing={playing} onToggle={onToggle} />
      {/* 웹은 파형 위에 두지만, 폰 폭에선 세 줄이 되어 막대와 파형 사이를 벌리므로 맨 아래에 */}
      {bpm ? (
        <Text style={styles.guide}>
          빨간 선 1박 · 보라 선 구간 시작 · 끌어서 옮기기
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 10 },
  guide: { marginTop: 2, color: colors.textSub, fontSize: 12, lineHeight: 17 },
  empty: { color: colors.textSub, fontSize: 13, lineHeight: 18, textAlign: "center" },
});
