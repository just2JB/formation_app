/**
 * 음원 파일을 풀어 파형(peaks)과 '소리가 치는' 곡선(onset)으로 줄이는 코드. 글자 그대로 들고 있다.
 *
 * 앱(React Native)에는 음원을 푸는 기능이 없다. 그래서 숨긴 WebView 안에서 이 글자를 실행하고(TrackDecoder.tsx),
 * 웹 빌드에선 화면에서 바로 실행한다(decodeTrackFile.web.ts). 어디서나 같은 코드라 결과도 같다.
 *
 * 웹 beatDetect.js 의 decode · toMono · onsetCurve · loadPeaks 이식. 다른 점:
 * - 처음부터 22050Hz 로 푼다 (폰 메모리: 4분 곡이 90MB → 40MB). 파형 한 칸은 표본 개수가 아니라 시각으로 나눠 밀리지 않는다.
 * - onset 은 곡 전체를 한 번만 구해 두고, 구간마다 잘라서 분석한다 (beatDetect.js detectBeat).
 */

export const SR = 22050;
export const HOP = 256;
export const WIN = 1024;
export const PEAKS_PER_SEC = 100;

export const TRACK_DECODER_SRC = `
var SR = ${SR}, HOP = ${HOP}, WIN = ${WIN}, PEAKS_PER_SEC = ${PEAKS_PER_SEC};

/** 10ms 칸마다 가장 큰 소리 (가장 큰 칸 = 255) */
function peaksOf(channels, length, sampleRate) {
  var count = Math.ceil((length / sampleRate) * PEAKS_PER_SEC);
  var peaks = new Float32Array(count);
  var top = 0;
  for (var c = 0; c < channels.length; c += 1) {
    var data = channels[c];
    for (var i = 0; i < count; i += 1) {
      var max = peaks[i];
      var end = Math.min(length, Math.round(((i + 1) * sampleRate) / PEAKS_PER_SEC));
      for (var j = Math.round((i * sampleRate) / PEAKS_PER_SEC); j < end; j += 1) {
        var v = Math.abs(data[j]);
        if (v > max) max = v;
      }
      peaks[i] = max;
      if (max > top) top = max;
    }
  }
  var out = new Uint8Array(count);
  if (top > 0) for (var k = 0; k < count; k += 1) out[k] = Math.round((peaks[k] / top) * 255);
  return out;
}

/** 창마다 로그 세기 → 커지는 만큼(onset), 주변 평균을 빼서 꾸준한 소리는 지운다 */
function onsetOf(channels, length) {
  var n = Math.max(0, Math.floor((length - WIN) / HOP));
  var env = new Float32Array(n);
  var a = channels[0];
  var b = channels[1] || a;
  for (var i = 0; i < n; i += 1) {
    var s = 0;
    var base = i * HOP;
    for (var j = 0; j < WIN; j += 1) {
      var v = (a[base + j] + b[base + j]) / 2;
      s += v * v;
    }
    env[i] = Math.log1p((1000 * s) / WIN);
  }
  var raw = new Float32Array(n);
  for (var r = 1; r < n; r += 1) raw[r] = Math.max(0, env[r] - env[r - 1]);
  var half = 8;
  var onset = new Float32Array(n);
  var sum = 0;
  var count = 0;
  for (var f = 0; f < Math.min(n, half); f += 1) {
    sum += raw[f];
    count += 1;
  }
  for (var k = 0; k < n; k += 1) {
    var add = k + half;
    if (add < n) {
      sum += raw[add];
      count += 1;
    }
    var drop = k - half - 1;
    if (drop >= 0) {
      sum -= raw[drop];
      count -= 1;
    }
    onset[k] = Math.max(0, raw[k] - sum / count);
  }
  return onset;
}

/** ArrayBuffer → { durationMs, peaks(Uint8Array), onset(Float32Array) } */
function decodeTrack(data) {
  var Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!Offline) return Promise.reject(new Error("no audio context"));
  var ctx = new Offline(1, 1, SR);
  return new Promise(function (resolve, reject) {
    // 오래된 Safari 는 콜백 방식만 된다
    var p = ctx.decodeAudioData(data, resolve, reject);
    if (p && typeof p.then === "function") p.then(resolve, reject);
  }).then(function (buffer) {
    var channels = [];
    for (var c = 0; c < Math.min(2, buffer.numberOfChannels); c += 1) channels.push(buffer.getChannelData(c));
    return {
      durationMs: buffer.duration * 1000,
      peaks: peaksOf(channels, buffer.length, buffer.sampleRate),
      onset: onsetOf(channels, buffer.length),
    };
  });
}
`;
