import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import { Platform } from "react-native";
import { t } from "@/model/i18n";

/** 이보다 크면 대형 파일이 아니다 (대형 200개 · 60명이 2MB 쯤) */
const MAX_BYTES = 10 * 1024 * 1024;

/** 기기 파일 앱에서 대형 파일을 골라 그 내용을 읽는다. 고르지 않으면 null */
export async function pickShareFile(): Promise<string | null> {
  const result = await DocumentPicker.getDocumentAsync({
    // 메신저로 받은 .json 은 종류가 제각각(octet-stream · text)이라 안드로이드는 모두 보이게 하고 내용으로 가린다
    type: Platform.OS === "android" ? "*/*" : ["application/json"],
    // 안드로이드는 고른 파일(content://)에서 바로 읽는다 (localAudio.ts 와 같은 까닭)
    copyToCacheDirectory: Platform.OS !== "android",
    multiple: false,
  });
  const asset = result.canceled ? null : result.assets?.[0];
  if (!asset) return null;
  const file = Platform.OS === "web" ? asset.file : new File(asset.uri);
  // 고르는 화면이 크기를 알려 주지 않는 앱도 있다
  if (Math.max(asset.size ?? 0, file?.size ?? 0) > MAX_BYTES) throw new Error(t("대형 파일이 아니에요."));
  return file ? file.text() : null;
}
