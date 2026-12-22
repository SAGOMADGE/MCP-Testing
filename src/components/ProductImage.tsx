import { useState } from "react";

type Props = { src: string; alt: string; width?: number; height?: number };

export default function ProductImage({ src, alt, width, height }: Props) {
  const [failedSource, setFailedSource] = useState<string>();
  return src && src !== failedSource ? (
    <img src={src} alt={alt} width={width} height={height} onError={() => setFailedSource(src)} />
  ) : (
    <span className="shop-image-placeholder" role="img" aria-label={`Нет фото: ${alt}`}>Нет фото</span>
  );
}
