import { Platform, Share } from "react-native";
import { tell } from "@/lib/dialogs";
import { t } from "@/model/i18n";

/** 대형을 보는 주소를 다른 앱(메신저 등)으로 보낸다. 받는 앱을 고르는 화면에 '복사'도 있다 */
export async function sendLink(title: string, url: string): Promise<void> {
  if (Platform.OS === "web") {
    // 웹 빌드에는 보낼 앱을 고르는 화면이 없는 브라우저가 많다
    const copied = await globalThis.navigator?.clipboard?.writeText(url).then(
      () => true,
      () => false,
    );
    tell(copied ? t("보기 링크를 복사했어요.") : t("이 링크를 복사해 보내세요."), copied ? undefined : url);
    return;
  }
  // 안드로이드는 url 을 받지 않는다
  await Share.share(Platform.OS === "ios" ? { message: title, url } : { message: `${title}\n${url}` });
}
