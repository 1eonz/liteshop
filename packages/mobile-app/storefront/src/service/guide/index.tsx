/** 服务分包只读取白名单中的公开词条。直接访问缺少上页时也能通过首页入口离开。 */
import { useState } from 'react';
import { Text, View } from '@tarojs/components';
import { useRouter } from '@tarojs/taro';
import { GuideLinks } from '../../components/GuideLinks';
import ShopButton from '../../components/ShopButton';
import { readGuideKey } from '../../guides';
import { messages } from '../../i18n';
import { switchSection } from '../../navigation';

/** 切换主题只修改局部阅读状态，微信左上角返回仍回到打开指引的页面。 */
export default function PublicGuide() {
  const { params } = useRouter();
  const [key, setKey] = useState(() => readGuideKey(params.topic));
  const topic = key && messages.topics[key];
  return (
    <View className="shop-page">
      <View className="guide-intro">
        <Text className="shop-title">{topic?.title ?? messages.guideIntro}</Text>
        <Text className="shop-note">{topic?.subtitle ?? messages.guideHint}</Text>
      </View>
      {topic ? (
        <View className="guide-article">
          {topic.sections.map(([heading, paragraph]) => (
            <View key={heading} className="guide-article__section">
              <Text className="shop-subtitle">{heading}</Text>
              <Text>{paragraph}</Text>
            </View>
          ))}
          <ShopButton onClick={() => setKey(undefined)}>{messages.more}</ShopButton>
        </View>
      ) : <GuideLinks onSelect={setKey} />}
      <ShopButton className="guide-home" variant="plain" onClick={() => switchSection('home')}>
        {messages.backHome}
      </ShopButton>
    </View>
  );
}
