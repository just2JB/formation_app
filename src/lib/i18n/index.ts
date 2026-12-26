import { getLocales } from "expo-localization";
import { useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { savedSetting, SETTINGS, subscribeSettings } from "@/lib/storage/useSavedSetting";
import { addWords, lang, LANGS, pickLang, setLangSource } from "@/model/i18n";
import { en } from "./en";

/** 화면의 말: 설정에서 고른 말, 고르지 않았으면 기기의 말. 이 파일을 부르면 정해진다 (boot.ts) */
const readDevice = () => pickLang(getLocales().map((one) => one.languageTag));
let device = readDevice();

addWords("en", en);
setLangSource(() => LANGS[savedSetting(SETTINGS.language) - 1]?.code ?? device);

function subscribe(tell: () => void) {
  const stop = subscribeSettings(tell);
  // 안드로이드는 기기의 말을 바꿔도 앱을 다시 켜지 않는다
  const app = AppState.addEventListener("change", (state) => {
    if (state !== "active") return;
    device = readDevice();
    tell();
  });
  return () => {
    stop();
    app.remove();
  };
}

/** 지금 말. 바뀌면 다시 그린다 */
export const useLang = () => useSyncExternalStore(subscribe, lang, lang);
