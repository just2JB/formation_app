import { useAudioPlayer, type AudioPlayer } from "expo-audio";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { Platform } from "react-native";
import type { TempoGrid } from "@/components/BeatWave";
import { CLICK_FILE_GAIN, clickEvents, clickTrackWav, secondEvents } from "@/model/clickTrack";
import { dropClickFile, saveClickFile } from "./clickFile";

export type CountInPlan = { until: number; first: number; go: number; option: number; fixed: boolean; skip: number };

type Options = {
  /** 박 계산표 (박자 카운트를 껐으면 null) */
  grid: TempoGrid | null;
  metronome: boolean;
  rate: number;
  endMs: number;
  /** 소리 크기 0~1 */
  level: number;
};

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const now = () => performance.now();

/** 틀 준비가 될 때까지 (위치를 옮기거나 음원을 바꾸면 잠깐 꺼진다) */
export async function untilReady(player: AudioPlayer, limitMs = 1500) {
  const t0 = now();
  try {
    while (!player.isLoaded && now() - t0 < limitMs) await wait(8);
  } catch {
    // 기다리는 사이 화면을 떠나 재생기가 정리됐다
  }
}

/**
 * 속도만 바꾸고 음높이는 그대로 둔다 (박을 맞추는 동안 박 소리가 높아졌다 낮아졌다 하지 않게).
 * 품질 이름: 웹은 "high" 일 때만 음높이를 지키고, 아이폰은 "medium" 이 짧은 소리를 덜 뭉갠다
 */
const setSpeed = (player: AudioPlayer, rate: number) => player.setPlaybackRate(rate, Platform.OS === "web" ? "high" : "medium");

/** 박 소리 음원 앞에 두는 조용한 부분 (첫 박보다 조금 앞에서 틀 수 있게) */
const PRE_MS = 300;
/** 초로 세는 소리 뒤의 조용한 부분: 재생 전에 이 부분을 먼저 틀어 기기의 소리 출력을 깨운다 */
const QUIET_MS = 2000;
/** 어긋남을 재는 간격 · 한 번 판단하는 데 쓰는 횟수 */
const SAMPLE_MS = 30;
const SAMPLES = 5;
/** 잰 값들이 이 안에 모여야 믿는다. 끝내 안 모이면 이 시간 뒤에는 가운데 값을 쓴다 */
const SPREAD_MS = 8;
const GIVE_UP_MS = 1200;
/** 이보다 적게 어긋나면 그대로 두고 한참 뒤에 다시 본다 */
const OK_MS = 5;
const RECHECK_MS = 3000;
/** 이보다 많이 어긋나면 소리를 끄고 자리를 다시 옮긴다 (몇 번 해도 안 되면 속도로 맞춘다) */
const FAR_MS = 60;
const MAX_JUMPS = 4;
/** 속도를 바꿔 따라잡는 시간 · 그 뒤 다시 재기까지 */
const SLEW_MS = 400;
const SETTLE_MS = 350;

/**
 * 메트로놈 · 시작 카운트 소리 (웹은 Web Audio 예약).
 * 박 소리만 담은 음원을 만들어 음악과 나란히 튼다. 같은 종류의 재생기라 소리가 나기까지 걸리는 시간이 서로 비슷하고,
 * 남은 차이는 두 재생 위치를 견줘 박 소리 쪽 속도를 잠깐 바꿔 맞춘다. 시작할 때의 차이는 기억해 뒀다가 다음에 미리 뺀다.
 */
export function useClickPlayer(options: Options) {
  const player = useAudioPlayer(null, { updateInterval: 1000 });
  /** 초로 세는 시작 카운트 (음악이 멈춘 채로 난다) */
  const counter = useAudioPlayer(null, { updateInterval: 1000 });
  const opt = useRef(options);
  opt.current = options;

  const { level } = options;
  useEffect(() => {
    player.volume = level / CLICK_FILE_GAIN;
    counter.volume = level / CLICK_FILE_GAIN;
  }, [player, counter, level]);

  /** 지금 재생기에 든 음원: from = 파일 0초의 곡 시각, end = 마지막 소리의 곡 시각 */
  const loaded = useRef({ key: "", uri: "", from: 0, end: 0, rate: 1 });
  const counterLoaded = useRef({ count: -1, uri: "" });
  /** 자리를 옮겨 두고 아직 틀지 않은 곡 시각 (같은 자리를 다시 준비할 때 건너뛴다) */
  const parked = useRef<number | null>(null);
  /** counter 가 (소리든 조용한 부분이든) 이때까지 나온다: 그동안은 기기의 소리 출력이 깨어 있다 */
  const awakeUntil = useRef(-Infinity);
  const live = useRef(false);
  const joinNo = useRef(0);
  /** 음원 만들기 · 카운트 재생 번호: 늦게 끝난 옛 일이 새 일을 덮지 않게 */
  const loadNo = useRef(0);
  const countNo = useRef(0);
  const sync = useRef({
    at: 0,
    restAt: 0,
    errors: [] as number[],
    timer: null as ReturnType<typeof setTimeout> | null,
    /** 방금 한 일. 첫 판단에서 그 일의 차이를 배운다 */
    began: null as "start" | "jump" | null,
    jumps: 0,
  });
  /** 배운 차이 (ms). start: 음악과 같이 틀면 박 소리가 앞서는 만큼 · jump: 재생 중에 자리를 옮기는 데 걸리는 시간 */
  const lag = useRef({ start: 10, jump: 120 });

  const resetSync = useCallback(() => {
    const s = sync.current;
    s.errors = [];
    s.began = null;
    if (s.timer) {
      clearTimeout(s.timer);
      s.timer = null;
      setSpeed(player, 1);
    }
    player.muted = false;
  }, [player]);

  const load = useCallback(
    async (from: number, countIn: CountInPlan | null) => {
      const { grid, metronome, rate, endMs } = opt.current;
      const key = JSON.stringify([from, countIn?.first ?? null, countIn?.go ?? null, metronome, rate, Math.round(endMs), grid?.map((s) => [s.at, s.bpm, s.offset])]);
      loadNo.current += 1;
      const no = loadNo.current;
      if (loaded.current.key === key) return;
      const events = clickEvents({ grid, from, endMs, metronome, countIn });
      const zero = from - PRE_MS * rate;
      const uri = await saveClickFile(clickTrackWav(events, { from: zero, rate }));
      if (loadNo.current !== no) {
        dropClickFile(uri);
        return;
      }
      const old = loaded.current.uri;
      parked.current = null;
      loaded.current = { key, uri, from: zero, rate, end: events.at(-1)?.at ?? from };
      player.shouldCorrectPitch = true;
      player.replace({ uri });
      // 웹은 음원을 바꾸면 볼륨이 처음 값으로 돌아간다
      player.volume = opt.current.level / CLICK_FILE_GAIN;
      if (old) dropClickFile(old);
      await untilReady(player);
    },
    [player],
  );

  /** 곡 시각 at 이 파일의 어디인지 (ms) */
  const place = (at: number) => (at - loaded.current.from) / loaded.current.rate;

  const stop = useCallback(() => {
    joinNo.current += 1;
    if (!live.current) return;
    live.current = false;
    resetSync();
    player.pause();
  }, [player, resetSync]);

  /** 초로 세는 카운트 준비. 소리 자리 뒤는 조용하다 (count 0 = 조용한 부분만) */
  const loadCount = useCallback(
    async (count: number) => {
      if (counterLoaded.current.count === count) return;
      const uri = await saveClickFile(clickTrackWav(secondEvents(count), { tailMs: 1000 + QUIET_MS }));
      const old = counterLoaded.current.uri;
      counterLoaded.current = { count, uri };
      counter.replace({ uri });
      counter.volume = opt.current.level / CLICK_FILE_GAIN;
      if (old) dropClickFile(old);
      await untilReady(counter);
    },
    [counter],
  );
  /** counter 를 ms 자리부터 틀고, 정말 소리가 나오기 시작하면 끝난다. 그때까지 나온 길이(ms) */
  const runCounter = useCallback(
    async (ms: number) => {
      countNo.current += 1;
      const no = countNo.current;
      await counter.seekTo(ms / 1000, 0, 0);
      await untilReady(counter);
      if (countNo.current !== no) return 0;
      counter.play();
      const t0 = now();
      while (counter.currentTime * 1000 <= ms && now() - t0 < 600) await wait(8);
      awakeUntil.current = now() + counterLoaded.current.count * 1000 + QUIET_MS - ms;
      return Math.max(0, counter.currentTime * 1000 - ms);
    },
    [counter],
  );
  const startCount = useCallback(
    async (count: number) => {
      await loadCount(count);
      return runCounter(0);
    },
    [loadCount, runCounter],
  );
  const stopCount = useCallback(() => {
    countNo.current += 1;
    counter.pause();
    awakeUntil.current = -Infinity;
  }, [counter]);

  /** 쉬고 있던 소리 출력을 깨운다. 깨는 동안 튼 재생기들은 서로 수백 ms 까지 어긋난다 */
  const wake = useCallback(async () => {
    if (now() < awakeUntil.current) return;
    if (counterLoaded.current.count < 0) await loadCount(0);
    await runCounter(counterLoaded.current.count * 1000);
  }, [loadCount, runCounter]);

  /** 곡 시각 at 에서 틀 준비 */
  const prepare = useCallback(
    async (at: number, countIn: CountInPlan | null) => {
      stop();
      const no = joinNo.current;
      const awake = wake();
      // 카운트가 있으면 그 자리부터만 만든다
      await load(countIn ? at : 0, countIn);
      if (joinNo.current !== no) return;
      if (parked.current !== at) {
        await player.seekTo((place(at) - lag.current.start) / 1000, 0, 0);
        await untilReady(player);
        if (joinNo.current !== no) return;
        parked.current = at;
      }
      await awake;
    },
    [load, player, stop, wake],
  );

  /** 음악을 틀기 바로 앞에 부른다 */
  const start = useCallback(() => {
    live.current = true;
    parked.current = null;
    const s = sync.current;
    s.began = "start";
    s.jumps = 0;
    s.restAt = now() + 100;
    player.play();
  }, [player]);

  /** 음원이 없을 때: 박 소리가 정말 나오기 시작하기를 기다렸다가, 그 곡 시각을 알려 준다 */
  const sounding = useCallback(async () => {
    const from = player.currentTime;
    const t0 = now();
    // 움직이지 않으면 (소리가 막혔으면) 그냥 시작한다
    while (player.currentTime <= from && now() - t0 < 600) await wait(8);
    return player.currentTime * 1000 * loaded.current.rate + loaded.current.from;
  }, [player]);

  /** 소리를 끈 채 음악이 있는 자리로 옮긴다. 맞았는지는 follow 가 재서 켠다 */
  const jump = useCallback(
    async (song: () => number) => {
      const no = joinNo.current;
      const s = sync.current;
      s.errors = [];
      s.began = "jump";
      s.jumps += 1;
      s.restAt = Infinity;
      player.muted = true;
      await player.seekTo((place(song()) + lag.current.jump) / 1000, 0, 0);
      await untilReady(player);
      if (joinNo.current === no) s.restAt = now() + 100;
    },
    [player],
  );

  /** 이미 나오는 음악에 끼어들기 (재생 중에 켜거나 템포 · 배속을 바꿨을 때). song: 지금 곡 시각 */
  const join = useCallback(
    async (song: () => number, countIn: CountInPlan | null) => {
      stop();
      const no = joinNo.current;
      await load(countIn ? song() : 0, countIn);
      if (joinNo.current !== no) return;
      live.current = true;
      parked.current = null;
      sync.current.jumps = 0;
      player.muted = true;
      player.play();
      await jump(song);
    },
    [jump, load, player, stop],
  );

  /** 박 소리를 error 만큼 늦춘다 (음수면 앞당긴다). 속도를 잠깐 바꿨다가 되돌린다 */
  const slew = useCallback(
    (error: number) => {
      const s = sync.current;
      const span = Math.max(SLEW_MS, Math.abs(error) / 0.6);
      const t0 = now();
      setSpeed(player, 1 - error / span);
      s.restAt = t0 + span + SETTLE_MS;
      s.timer = setTimeout(() => {
        s.timer = null;
        // 화면이 바빠 늦게 깨어나면 그만큼 지나치게 옮긴 것이라 되돌린다
        const over = error * (1 - (now() - t0) / span);
        if (Math.abs(over) > OK_MS) slew(over);
        else setSpeed(player, 1);
      }, span);
    },
    [player],
  );

  /**
   * 재생 중 매 프레임: 어긋난 만큼 맞춘다. song: 지금 곡 시각.
   * nudge: 음원이 없으면 들리는 것이 박 소리뿐이라, 소리는 두고 시계를 이만큼 옮긴다
   */
  const follow = useCallback(
    (song: () => number, nudge?: (ms: number) => void) => {
      if (!live.current) return;
      const s = sync.current;
      const t = now();
      if (t - s.at < SAMPLE_MS || t < s.restAt) return;
      s.at = t;
      // 두 위치를 읽는 데도 시간이 걸려서 앞뒤로 한 번씩 읽어 가운데와 견준다
      const a = song();
      const click = player.currentTime * 1000;
      const b = song();
      if (a > loaded.current.end) {
        stop();
        return;
      }
      if (b - a > 15) return;
      s.errors.push(click - place((a + b) / 2));
      if (s.errors.length > SAMPLES) s.errors.shift();
      if (s.errors.length < SAMPLES) return;
      const sorted = [...s.errors].sort((x, y) => x - y);
      // 막 틀었거나 속도를 바꾼 직후에는 위치가 고르지 않다
      if (sorted[SAMPLES - 1] - sorted[0] > SPREAD_MS && t - s.restAt < GIVE_UP_MS) return;
      const error = sorted[(SAMPLES - 1) / 2];
      s.errors = [];

      const { start: s0, jump: j0 } = lag.current;
      if (s.began === "start" && Math.abs(error) < FAR_MS) lag.current.start = s0 + error * 0.2;
      if (s.began === "jump") lag.current.jump = Math.min(1000, Math.max(0, j0 - error * 0.7));
      s.began = null;

      if (nudge) {
        nudge(error * loaded.current.rate);
        s.restAt = t + RECHECK_MS;
        return;
      }
      if (Math.abs(error) > FAR_MS && s.jumps < MAX_JUMPS) {
        jump(song).catch(() => {});
        return;
      }
      if (player.muted) player.muted = false;
      if (Math.abs(error) <= OK_MS) {
        s.restAt = t + RECHECK_MS;
        return;
      }
      slew(error);
    },
    [jump, player, slew, stop],
  );

  useEffect(
    () => () => {
      joinNo.current += 1;
      if (sync.current.timer) clearTimeout(sync.current.timer);
      if (loaded.current.uri) dropClickFile(loaded.current.uri);
      if (counterLoaded.current.uri) dropClickFile(counterLoaded.current.uri);
    },
    [],
  );

  return useMemo(
    () => ({ load, prepare, start, sounding, stop, join, follow, loadCount, startCount, stopCount }),
    [load, prepare, start, sounding, stop, join, follow, loadCount, startCount, stopCount],
  );
}
