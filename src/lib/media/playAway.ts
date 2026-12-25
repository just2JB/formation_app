import { isRunningInExpoGo } from "expo";
import type { VideoPlayer } from "expo-video";
import { Platform } from "react-native";

/**
 * 화면을 끄거나 다른 앱으로 가도 이어서 틀 수 있는지. app.json 의 supportsBackgroundPlayback 이 든 빌드여야 한다.
 * iOS 의 Expo Go 에는 그 설정이 없고, 웹 빌드는 브라우저에 맡기지 않고 멈춘다.
 */
export const PLAYS_AWAY = Platform.OS === "android" || (Platform.OS === "ios" && !isRunningInExpoGo());

/** 앱이 화면에 없어도 이어서 틀고, 알림과 잠금 화면에 조절 버튼을 보인다. 소리를 내는 재생기 하나에만 켠다 */
export function playAway(player: VideoPlayer, on: boolean) {
  if (!PLAYS_AWAY) return;
  player.staysActiveInBackground = on;
  player.showNowPlayingNotification = on;
}
