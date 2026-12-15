import { Composition } from "remotion";
import { Skit, skitSchema, defaultProps, getTotalDurationInSeconds, type SkitProps } from "./Skit";
import { Thumbnail, thumbnailSchema, thumbnailDefaultProps } from "./Thumbnail";

const FPS = 30;

// --props で渡された台本(セリフ数)をもとに尺を計算する。
// durationInFrames を固定値で書くと、尺の違う台本に差し替えたときに末尾が切れる。
const calculateMetadata = ({ props }: { props: SkitProps }) => {
  const totalSec = getTotalDurationInSeconds(props.lines);
  return {
    durationInFrames: Math.max(60, Math.ceil(totalSec * FPS)),
    props,
  };
};

export const RemotionRoot = () => (
  <>
    <Composition
      id="Skit"
      component={Skit}
      calculateMetadata={calculateMetadata}
      fps={FPS}
      width={1920}
      height={1080}
      schema={skitSchema}
      defaultProps={defaultProps}
    />
    <Composition
      id="Thumbnail"
      component={Thumbnail}
      durationInFrames={1}
      fps={1}
      width={1280}
      height={720}
      schema={thumbnailSchema}
      defaultProps={thumbnailDefaultProps}
    />
  </>
);
