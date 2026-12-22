import { TRACK_DECODER_SRC } from "@/model/trackDecoder";
import type { Track } from "./trackAnalysis";

let decode: ((data: ArrayBuffer) => Promise<Track>) | null = null;

/** 웹 빌드: 브라우저가 음원을 풀 수 있어 화면에서 바로 한다 (앱은 decodeTrackFile.ts) */
export async function decodeTrackFile(uri: string): Promise<Track> {
  const res = await fetch(uri);
  if (!res.ok) throw new Error(`fetch ${res.status}`);
  const data = await res.arrayBuffer();
  decode ??= new Function(`${TRACK_DECODER_SRC}; return decodeTrack;`)() as (data: ArrayBuffer) => Promise<Track>;
  return decode(data);
}
