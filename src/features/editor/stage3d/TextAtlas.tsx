import { memo, useEffect, useMemo, useRef } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { G, Text as SvgText } from "react-native-svg";
import * as THREE from "three";
import { textWidth } from "@/model/formationShare";
import { t } from "@/model/i18n";
import { LABEL_FONT, LABEL_H, NUMBER_CELL, packAtlas } from "@/model/stage3d";
import { svgToPng } from "../export/svgToPng";
import { atlasTexture } from "./atlasTexture";
import type { AtlasMap } from "./crowd";

type Cell = { key: string; text: string; kind: "label" | "number"; x: number; y: number; w: number; h: number };
type Props = {
  labels: string[];
  /** 몸 번호 1..numbers */
  numbers: number;
  onReady: (texture: THREE.Texture, map: AtlasMap) => void;
};

/**
 * 이름 · 숫자를 그림 한 장으로 만든다. 웹은 글자마다 canvas 에 쓰지만 폰에는 canvas 가 없어서,
 * 안 보이게 그린 SVG 를 이미지로 바꿔 쓴다. 다 만들면 부모가 이 컴포넌트를 치운다.
 */
export const TextAtlas = memo(function TextAtlas({ labels, numbers, onReady }: Props) {
  const ref = useRef<Svg>(null);
  const atlas = useMemo(
    () => packAtlas(labels, numbers, (t: string) => textWidth(t, LABEL_FONT, true)) as { width: number; height: number; cells: Cell[] },
    [labels, numbers],
  );
  const { width, height, cells } = atlas;

  useEffect(() => {
    let alive = true;
    (async () => {
      const texture = await atlasTexture(await svgToPng(ref, width, height), width, height);
      if (!alive) return texture.dispose();
      texture.flipY = false;
      texture.generateMipmaps = true;
      texture.minFilter = THREE.LinearMipmapLinearFilter;
      texture.magFilter = THREE.LinearFilter;
      texture.needsUpdate = true;
      const map: AtlasMap = new Map();
      for (const c of cells) {
        map.set(c.key, {
          // 그림은 위에서 아래로 들어 있다: 글자 아래쪽이 큰 v
          uv: [c.x / width, (c.y + c.h) / height, (c.x + c.w) / width, c.y / height],
          aspect: c.w / c.h,
        });
      }
      onReady(texture, map);
    })().catch((e) => console.warn(t("3D 글자를 만들지 못했어요"), e));
    return () => {
      alive = false;
    };
  }, [cells, width, height, onReady]);

  return (
    <View style={styles.hidden} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg ref={ref} width={width / 16} height={height / 16} viewBox={`0 0 ${width} ${height}`}>
        {cells.map((c) => {
          const label = c.kind === "label";
          const size = label ? LABEL_FONT : c.text.length >= 2 ? NUMBER_CELL * 0.62 : NUMBER_CELL * 0.8;
          const text = {
            x: c.x + c.w / 2,
            y: c.y + (label ? LABEL_H / 2 + 1 : NUMBER_CELL * 0.52) + size * 0.36,
            fontSize: size,
            fontWeight: label ? "700" : "800",
            textAnchor: "middle" as const,
          };
          return (
            <G key={c.key}>
              {label ? (
                <SvgText {...text} fill="none" stroke="#000" strokeOpacity={0.75} strokeWidth={8} strokeLinejoin="round">
                  {c.text}
                </SvgText>
              ) : null}
              <SvgText {...text} fill="#fff">
                {c.text}
              </SvgText>
            </G>
          );
        })}
      </Svg>
    </View>
  );
});

const styles = StyleSheet.create({
  // 화면에 그려져야 이미지로 바꿀 수 있어서, 거의 투명하게 잠깐만 둔다
  hidden: { position: "absolute", left: 0, top: 0, opacity: 0.01 },
});
