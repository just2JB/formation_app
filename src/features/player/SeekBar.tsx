import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Platform, StyleSheet, Text, View, type GestureResponderEvent, type TextStyle } from "react-native";
import { useTicker } from "@/lib/hooks/useTicker";
import { colors } from "@/lib/theme";
import { formatClock } from "@/model/format";
import { t } from "@/model/i18n";
import { TICK_MS } from "@/model/mediaEngine";
import type { Ticker } from "@/model/ticker";
import type { MediaPlayer } from "./useMediaPlayer";
import { WaveBars } from "./WaveBars";

const THUMB = 14;
const NATIVE = Platform.OS !== "web";
/** 이보다 멀리 옮기면 (끌기 · 되돌기) 미끄러지지 않고 바로 간다 */
const JUMP_MS = TICK_MS * 4;
/** 화면 읽기에서 한 번에 옮기는 양 */
const STEP_MS = 5000;

/** 재생 위치를 0~1 로. 소식이 오는 사이도 고르게 움직이고, 화면을 다시 그리지 않는다 */
function usePlayhead(ticker: Ticker, durationMs: number, moving: boolean, rate: number) {
  const [pos] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!(durationMs > 0)) return undefined;
    let last = NaN;
    const put = () => {
      const now = ticker.get();
      const near = Math.abs(now - last) < JUMP_MS;
      last = now;
      if (!moving || !near) {
        pos.stopAnimation();
        pos.setValue(now / durationMs);
      }
      if (!moving) return;
      Animated.timing(pos, {
        toValue: Math.min(1, (now + TICK_MS * rate) / durationMs),
        duration: TICK_MS,
        easing: Easing.linear,
        useNativeDriver: NATIVE,
      }).start();
    };
    put();
    const stop = ticker.subscribe(put);
    return () => {
      stop();
      pos.stopAnimation();
    };
  }, [durationMs, moving, pos, rate, ticker]);
  return pos;
}

type Props = {
  media: MediaPlayer;
  /** 음원: 막대 대신 이 높이의 파형으로 (0 이면 막대) */
  waveHeight?: number;
  wave?: number[] | null;
};

/** 재생 위치 막대. 누르거나 끌어 옮기고, 반복 구간을 같이 보인다 */
export function SeekBar({ media, waveHeight = 0, wave = null }: Props) {
  const { ticker, durationMs, loop, playing, rate, scrubStart, scrubTo, scrubEnd, seekBy } = media;
  const [width, setWidth] = useState(0);
  const [held, setHeld] = useState(false);
  const pos = usePlayhead(ticker, durationMs, playing && !held, rate);
  const left = useRef(0);
  const tall = waveHeight > 0;

  const at = (e: GestureResponderEvent) => {
    const ratio = width > 0 ? (e.nativeEvent.pageX - left.current) / width : 0;
    return Math.min(1, Math.max(0, ratio)) * durationMs;
  };
  const start = (e: GestureResponderEvent) => {
    left.current = e.nativeEvent.pageX - e.nativeEvent.locationX;
    setHeld(true);
    scrubStart();
    scrubTo(at(e));
  };
  const end = (e: GestureResponderEvent) => {
    setHeld(false);
    scrubEnd(at(e));
  };
  const x = (ms: number) => (durationMs > 0 ? (Math.min(ms, durationMs) / durationMs) * width : 0);
  const known = durationMs > 0 && width > 0;

  return (
    <View
      style={[styles.box, tall ? { height: waveHeight } : styles.thin, GRAB]}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => known}
      onMoveShouldSetResponder={() => known}
      onResponderTerminationRequest={() => false}
      onResponderGrant={start}
      onResponderMove={(e) => scrubTo(at(e))}
      onResponderRelease={end}
      onResponderTerminate={end}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={t("재생 위치")}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) => seekBy(e.nativeEvent.actionName === "increment" ? STEP_MS : -STEP_MS)}
    >
      {/* 누른 자리(locationX)를 이 칸 기준으로 받으려고 안쪽은 누름을 받지 않는다 */}
      {tall ? (
        <View style={styles.pass}>
          {width > 0 ? (
            <>
              <WaveBars wave={wave} width={width} height={waveHeight} color={REST} />
              <Animated.View style={[styles.clip, { height: waveHeight, transform: [{ translateX: along(pos, -width, 0) }] }]}>
                <Animated.View style={{ transform: [{ translateX: along(pos, width, 0) }] }}>
                  <WaveBars wave={wave} width={width} height={waveHeight} color={colors.text} />
                </Animated.View>
              </Animated.View>
            </>
          ) : null}
        </View>
      ) : (
        <View style={[styles.track, styles.pass]}>
          {width > 0 ? <Animated.View style={[styles.fill, { transform: [{ translateX: along(pos, -width, 0) }] }]} /> : null}
        </View>
      )}
      {known && loop.start != null && loop.end != null ? (
        <View
          style={[tall ? styles.rangeTall : styles.range, styles.pass, !loop.on && styles.rangeOff, { left: x(loop.start), width: Math.max(2, x(loop.end) - x(loop.start)) }]}
        />
      ) : null}
      {known && loop.start != null ? <View style={[tall ? styles.edgeTall : styles.edge, styles.pass, { left: x(loop.start) - 1 }]} /> : null}
      {known && loop.end != null ? <View style={[tall ? styles.edgeTall : styles.edge, styles.pass, { left: x(loop.end) - 1 }]} /> : null}
      {known ? (
        <Animated.View style={[tall ? styles.line : styles.thumb, styles.pass, held && !tall && styles.thumbHeld, { transform: [{ translateX: along(pos, 0, width) }] }]} />
      ) : null}
    </View>
  );
}

const along = (pos: Animated.Value, from: number, to: number) => pos.interpolate({ inputRange: [0, 1], outputRange: [from, to] });

/** 지금 위치와 전체 길이 */
export function PlayTime({ media, side }: { media: MediaPlayer; side: "now" | "end" }) {
  return side === "now" ? <Now ticker={media.ticker} style={styles.time} /> : <Text style={[styles.time, styles.timeEnd]}>{lengthText(media)}</Text>;
}

/** 폰을 바닥에 세워 두고 떨어져서도 읽는 큰 시간 */
export function BigTime({ media }: { media: MediaPlayer }) {
  return (
    <View style={styles.bigTime}>
      <Now ticker={media.ticker} style={styles.big} />
      <Text style={styles.bigEnd}>{lengthText(media)}</Text>
    </View>
  );
}

/** 초가 바뀔 때만 다시 그린다 */
function Now({ ticker, style }: { ticker: Ticker; style: TextStyle }) {
  const sec = useTicker(ticker, (ms) => Math.floor(ms / 1000));
  return <Text style={style}>{formatClock(sec * 1000)}</Text>;
}

const lengthText = ({ durationMs }: MediaPlayer) => (durationMs > 0 ? formatClock(durationMs) : "");

const REST = "rgba(236,236,238,0.24)";
/** 웹 빌드에서 끌 때 글자 선택 · 스크롤을 막는다 */
const GRAB = Platform.OS === "web" ? ({ touchAction: "none", userSelect: "none", cursor: "pointer" } as object) : null;

const styles = StyleSheet.create({
  box: { width: "100%", justifyContent: "center" },
  thin: { height: 32 },
  pass: { pointerEvents: "none" },
  track: { height: 4, borderRadius: 2, overflow: "hidden", backgroundColor: REST },
  fill: { width: "100%", height: 4, borderRadius: 2, backgroundColor: colors.text },
  thumb: { position: "absolute", left: -THUMB / 2, width: THUMB, height: THUMB, borderRadius: THUMB / 2, backgroundColor: colors.text },
  thumbHeld: { width: THUMB + 6, height: THUMB + 6, left: -(THUMB + 6) / 2, borderRadius: (THUMB + 6) / 2 },
  line: { position: "absolute", left: -1, top: 0, bottom: 0, width: 2, borderRadius: 1, backgroundColor: colors.text },
  clip: { position: "absolute", left: 0, top: 0, right: 0, overflow: "hidden" },
  range: { position: "absolute", height: 4, backgroundColor: colors.loop },
  rangeTall: { position: "absolute", top: 0, bottom: 0, backgroundColor: "rgba(56,189,248,0.16)" },
  rangeOff: { opacity: 0.4 },
  edge: { position: "absolute", width: 2, height: 14, borderRadius: 1, backgroundColor: colors.loop },
  edgeTall: { position: "absolute", top: 0, bottom: 0, width: 2, borderRadius: 1, backgroundColor: colors.loop },
  time: { minWidth: 40, color: colors.text, fontSize: 13, lineHeight: 18, fontWeight: "600", fontVariant: ["tabular-nums"] },
  timeEnd: { color: colors.textSub, textAlign: "right" },
  bigTime: { alignItems: "center" },
  big: { color: colors.text, fontSize: 56, lineHeight: 64, fontWeight: "600", fontVariant: ["tabular-nums"] },
  bigEnd: { color: colors.textSub, fontSize: 14, lineHeight: 20, fontWeight: "500", fontVariant: ["tabular-nums"] },
});
