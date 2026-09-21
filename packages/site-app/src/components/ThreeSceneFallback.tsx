'use client';

import type { JSX } from 'react';
import { useState } from 'react';
import { messages } from '../i18n/messages';

interface ThreeSceneProps {
  title?: string;
  description?: string;
  fallbackUrl?: string;
  className?: string;
}

interface SceneImageProps {
  url?: string;
  alt: string;
  className: string;
}

function SceneImage({ url, alt, className }: SceneImageProps): JSX.Element {
  const [failed, setFailed] = useState(false);
  if (!url || failed) {
    return (
      <p className={`${className} site-preview-empty`} role="status">
        {failed ? messages.preview.imageFailed : messages.preview.imageMissing}
      </p>
    );
  }
  return <img className={className} src={url} alt={alt} onError={() => setFailed(true)} />;
}

/** 在真实场景渲染器接入前，各设备均展示配置的静态图片。 */
export function Hero3DBackground({
  title = messages.preview.sceneTitle,
  description = messages.preview.description,
  fallbackUrl,
  className = '',
}: ThreeSceneProps): JSX.Element {
  return (
    <section className={`site-scene-3d ${className}`} aria-label={messages.preview.sceneTitle}>
      <SceneImage key={fallbackUrl} url={fallbackUrl} className="site-scene-3d__fallback" alt="" />
      <div className="site-container site-scene-3d__content">
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
    </section>
  );
}

/** 产品模型到位前保留静态预览，不暗示旋转或缩放能力。 */
export function Product3DViewer({
  title = messages.preview.productTitle,
  description = messages.preview.description,
  fallbackUrl,
  className = '',
}: ThreeSceneProps): JSX.Element {
  return (
    <section className={`site-product-3d ${className}`} aria-label={messages.preview.productTitle}>
      <SceneImage
        key={fallbackUrl}
        url={fallbackUrl}
        className="site-product-3d__preview"
        alt={title || messages.preview.productTitle}
      />
      <div>
        <h2>{title}</h2>
        <p>{description}</p>
      </div>
    </section>
  );
}
