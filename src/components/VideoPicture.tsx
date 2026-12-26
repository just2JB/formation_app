import { VideoView, type VideoPlayer } from "expo-video";
import { memo, type ComponentRef, type Ref } from "react";
import { StyleSheet, type LayoutChangeEvent } from "react-native";

export type VideoPictureRef = ComponentRef<typeof VideoView>;

type Props = {
  ref?: Ref<VideoPictureRef>;
  player: VideoPlayer;
  /** 자리를 잡았을 때 · 크기가 바뀌었을 때 */
  onPlaced?: (e: LayoutChangeEvent) => void;
  onFirstFrame?: () => void;
};

/** 버튼 없는 영상 그림. 둘레가 바뀌어도 영상 자체는 다시 그리지 않는다 */
export const VideoPicture = memo(function VideoPicture({ ref, player, onPlaced, onFirstFrame }: Props) {
  return (
    <VideoView
      ref={ref}
      player={player}
      style={styles.picture}
      contentFit="contain"
      nativeControls={false}
      allowsVideoFrameAnalysis={false}
      // 다른 것 위에 겹치고, 좌우로 뒤집고, 모서리를 둥글게 자르려면 안드로이드는 textureView 여야 한다
      surfaceType="textureView"
      playsInline
      onLayout={onPlaced}
      onFirstFrameRender={onFirstFrame}
    />
  );
});

const styles = StyleSheet.create({
  // 웹의 video 는 네 변을 0 으로 두어도 영상 원래 크기로 나온다 → 크기를 적어 준다
  picture: { position: "absolute", left: 0, top: 0, width: "100%", height: "100%" },
});
