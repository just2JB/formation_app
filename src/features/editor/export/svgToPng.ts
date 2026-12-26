import type { RefObject } from "react";
import { PixelRatio, Platform } from "react-native";
import type Svg from "react-native-svg";
import { t } from "@/model/i18n";

/** 그려진 Svg 를 PNG 로 (base64). width · height: 그림 파일의 픽셀 크기 */
export function svgToPng(ref: RefObject<Svg | null>, width: number, height: number): Promise<string> {
  // iOS 는 화면 배율(2~3배)을 다시 곱해서 그린다
  const k = Platform.OS === "ios" ? PixelRatio.get() : 1;
  return new Promise((resolve, reject) => {
    const svg = ref.current;
    if (!svg) return reject(new Error(t("이미지를 만들지 못했어요.")));
    const timer = setTimeout(() => reject(new Error(t("이미지를 만들지 못했어요."))), 15000);
    svg.toDataURL(
      (base64) => {
        clearTimeout(timer);
        if (base64) resolve(base64.replace(/\s/g, ""));
        else reject(new Error(t("이미지를 만들지 못했어요.")));
      },
      { width: Math.round(width / k), height: Math.round(height / k) },
    );
  });
}
