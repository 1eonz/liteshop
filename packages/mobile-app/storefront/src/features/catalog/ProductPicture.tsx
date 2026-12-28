/** 商品卡、详情与规格共用核准图。实际读取失败保留原位置和文本，不能用其他商品的图片代替。 */
import { useState } from 'react';
import { Image, Text, View } from '@tarojs/components';
import { catalogWords } from '../../words/catalog';

/** 地址只能来自当前可见范围内的 productArt，列表可延迟首屏外的图片加载。 */
interface ProductPictureProps {
  src: string;
  className: string;
  lazy?: boolean;
}

/** 单次失败不重复请求。替换素材时按新地址判断，避免旧图片迟到的错误遮掉新图。 */
export default function ProductPicture({ src, className, lazy = false }: ProductPictureProps) {
  const [failed, setFailed] = useState<string>();
  if (failed === src) {
    return (
      <View className={className + ' shop-art-unavailable'}>
        <Text>{catalogWords.artworkUnavailable}</Text>
      </View>
    );
  }
  return <Image className={className} src={src} mode="aspectFit" lazyLoad={lazy} onError={() => setFailed(src)} aria-hidden />;
}
