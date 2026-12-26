import { getMediaLibraryPermissionsAsync, requestMediaLibraryPermissionsAsync } from "expo-image-picker";
import { getPermissionsAsync, requestPermissionsAsync, type PermissionResponse } from "expo-media-library";
import { Linking, Platform } from "react-native";
import { t } from "@/model/i18n";
import { askChoice } from "../dialogs";

/** ask: 아직 묻지 않았다, limited: 고른 항목만 (iOS) */
export type Access = "granted" | "limited" | "denied" | "ask";

const isIOS = Platform.OS === "ios";

/** 영상 고르기에 권한을 묻는 기기인지. 안드로이드의 고르기 화면은 고른 파일만 넘겨주어 권한이 없다 */
export const ASKS_PHOTOS = isIOS;
/** 이미지를 사진 앱에 넣는 데 권한을 묻는 기기인지. 안드로이드 11부터는 새로 만든 사진을 넣는 데 필요 없다 */
export const ASKS_SAVE = isIOS || (Platform.OS === "android" && Number(Platform.Version) < 30);

function accessOf({ granted, canAskAgain, status, accessPrivileges }: PermissionResponse): Access {
  if (accessPrivileges === "limited") return "limited";
  if (granted) return "granted";
  return status === "undetermined" || (Platform.OS === "android" && canAskAgain) ? "ask" : "denied";
}

export const readPhotoAccess = async () => accessOf(await getMediaLibraryPermissionsAsync());
export const readSaveAccess = async () => accessOf(await getPermissionsAsync(true, []));

export const askPhotoAccess = async () => accessOf(await requestMediaLibraryPermissionsAsync());
export const askSaveAccess = async () => accessOf(await requestPermissionsAsync(true, []));

/**
 * 사진 앱에서 영상을 고르기 전에: 아직 묻지 않았으면 한 번 묻는다.
 * 허용하면 원본을 바로 복사해 빨리 끝난다. 허용하지 않아도 고르기 화면은 열리므로 답은 보지 않는다.
 */
export async function preparePhotos(): Promise<void> {
  if (ASKS_PHOTOS && (await readPhotoAccess()) === "ask") await askPhotoAccess();
}

/** 사진 앱에 이미지를 넣어도 되는지. 막혀 있으면 기기 설정으로 가는 길을 알리고 false */
export async function canSaveImages(): Promise<boolean> {
  if (!ASKS_SAVE) return true;
  const access = await askSaveAccess();
  if (access === "granted" || access === "limited") return true;
  if (access === "denied") {
    askChoice(t("사진 앱에 저장할 권한이 없어요"), t("기기 설정에서 사진 추가를 허용해 주세요."), [
      { text: t("설정 열기"), onPress: openDeviceSettings },
      { text: t("닫기"), cancel: true },
    ]);
  }
  return false;
}

/** 기기 설정의 이 앱 화면 */
export function openDeviceSettings(): void {
  Linking.openSettings().catch(() => {});
}
