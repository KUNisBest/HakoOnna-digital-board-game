import {
  useEffect,
  useState,
  type ImgHTMLAttributes,
} from "react";

interface OptimizedImageProps
  extends Omit<ImgHTMLAttributes<HTMLImageElement>, "src" | "onError"> {
  src: string | undefined;
  thumbnailSrc: string | undefined;
  onError?: () => void;
}

export function OptimizedImage({
  src,
  thumbnailSrc,
  onError,
  ...imageProps
}: OptimizedImageProps) {
  const [optimizedFailed, setOptimizedFailed] = useState(false);

  useEffect(() => {
    setOptimizedFailed(false);
  }, [src, thumbnailSrc]);

  if (!src) {
    return null;
  }

  return (
    <img
      {...imageProps}
      src={!optimizedFailed && thumbnailSrc ? thumbnailSrc : src}
      loading={imageProps.loading ?? "lazy"}
      decoding={imageProps.decoding ?? "async"}
      onError={() => {
        if (!optimizedFailed && thumbnailSrc) {
          setOptimizedFailed(true);
          return;
        }
        onError?.();
      }}
    />
  );
}
