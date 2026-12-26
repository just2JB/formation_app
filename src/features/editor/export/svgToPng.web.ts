import type { RefObject } from "react";
import type Svg from "react-native-svg";
import { t } from "@/model/i18n";

/** 웹 빌드: 그려진 svg 요소를 canvas 에 옮겨 PNG 로 */
export async function svgToPng(ref: RefObject<Svg | null>, width: number, height: number): Promise<string> {
  const el = (ref.current as unknown as { elementRef?: RefObject<SVGSVGElement | null> } | null)?.elementRef?.current;
  if (!el) throw new Error(t("이미지를 만들지 못했어요."));
  const copy = el.cloneNode(true) as SVGSVGElement;
  copy.setAttribute("width", String(width));
  copy.setAttribute("height", String(height));
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    canvas.getContext("2d")?.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL("image/png").split(",")[1];
  } finally {
    URL.revokeObjectURL(url);
  }
}
