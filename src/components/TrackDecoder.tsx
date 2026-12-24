import { File } from "expo-file-system";
import { useEffect, useRef, useSyncExternalStore, type ComponentRef } from "react";
import { StyleSheet, View } from "react-native";
import { WebView, type WebViewMessageEvent } from "react-native-webview";
import { currentJob, subscribeJobs, touchJob, type DecodeJob } from "@/lib/media/decodeTrackFile";
import { TRACK_DECODER_SRC } from "@/model/trackDecoder";

/** 한 번에 보내는 base64 글자 수 (4의 배수여야 조각마다 따로 풀린다) */
const CHUNK = 512 * 1024;

/**
 * WebView 안: 조각(base64)을 모아 음원을 풀고, 파형 · 치는 곡선을 돌려준다.
 * 조각마다 "next" 로 답한 뒤에 다음 조각이 온다 (한꺼번에 밀어 넣지 않게).
 */
const PAGE = `<!doctype html><html><head><meta charset="utf-8"></head><body><script>
${TRACK_DECODER_SRC}
function send(m) { window.ReactNativeWebView.postMessage(JSON.stringify(m)); }
function fail(e) { send({ type: "error", message: String((e && e.message) || e) }); }
function toBase64(bytes) {
  var s = "";
  for (var i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
  return btoa(s);
}
var parts = [];
function addPart(b64) {
  var s = atob(b64);
  var bytes = new Uint8Array(s.length);
  for (var i = 0; i < s.length; i += 1) bytes[i] = s.charCodeAt(i);
  parts.push(bytes);
  send({ type: "next" });
}
function decodeParts() {
  new Blob(parts).arrayBuffer().then(function (data) {
    parts = [];
    return decodeTrack(data);
  }).then(function (t) {
    send({ type: "done", durationMs: t.durationMs, peaks: toBase64(t.peaks), onset: toBase64(new Uint8Array(t.onset.buffer)) });
  }).catch(fail);
}
window.onerror = fail;
send({ type: "ready" });
</script></body></html>`;

function fromBase64(b64: string): Uint8Array<ArrayBuffer> {
  const s = atob(b64);
  const bytes = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i += 1) bytes[i] = s.charCodeAt(i);
  return bytes;
}

type PageMessage =
  | { type: "ready" }
  | { type: "next" }
  | { type: "error"; message: string }
  | { type: "done"; durationMs: number; peaks: string; onset: string };

function DecoderPage({ job }: { job: DecodeJob }) {
  const webRef = useRef<ComponentRef<typeof WebView>>(null);
  const data = useRef<{ base64: string; at: number } | null>(null);

  // 화면을 나가면 하던 일은 그만둔다
  useEffect(() => () => job.settle(new Error("decoder closed")), [job]);

  const sendNext = () => {
    const d = data.current;
    if (!d) return;
    if (d.at >= d.base64.length) {
      data.current = null;
      webRef.current?.injectJavaScript("decodeParts();true;");
      return;
    }
    const part = d.base64.slice(d.at, d.at + CHUNK);
    d.at += CHUNK;
    webRef.current?.injectJavaScript(`addPart("${part}");true;`);
  };

  const onMessage = (e: WebViewMessageEvent) => {
    const m = JSON.parse(e.nativeEvent.data) as PageMessage;
    touchJob();
    if (m.type === "ready") {
      new File(job.uri)
        .base64()
        .then((base64) => {
          data.current = { base64, at: 0 };
          sendNext();
        })
        .catch(() => job.settle(new Error("cannot read audio file")));
    } else if (m.type === "next") {
      sendNext();
    } else if (m.type === "done") {
      job.settle({ durationMs: m.durationMs, peaks: fromBase64(m.peaks), onset: new Float32Array(fromBase64(m.onset).buffer) });
    } else {
      job.settle(new Error(m.message));
    }
  };
  const onCrash = () => job.settle(new Error("decoder crashed"));

  return (
    <WebView
      ref={webRef}
      source={{ html: PAGE }}
      originWhitelist={["*"]}
      onMessage={onMessage}
      onError={onCrash}
      onRenderProcessGone={onCrash}
      onContentProcessDidTerminate={onCrash}
    />
  );
}

/**
 * 앱에서 음원을 푸는 곳. Expo Go · 빌드 어디서나 되도록 WebView 의 브라우저 기능(decodeAudioData)을 쓴다.
 * 보이지 않고 누를 수도 없으며, 풀 일감이 있을 때만 WebView 를 띄웠다가 끝나면 없앤다 (메모리).
 */
export function TrackDecoder() {
  const job = useSyncExternalStore(subscribeJobs, currentJob, currentJob);
  if (!job) return null;
  return (
    <View style={styles.hidden} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <DecoderPage key={job.id} job={job} />
    </View>
  );
}

const styles = StyleSheet.create({
  hidden: { position: "absolute", left: 0, bottom: 0, width: 1, height: 1, opacity: 0, overflow: "hidden" },
});
