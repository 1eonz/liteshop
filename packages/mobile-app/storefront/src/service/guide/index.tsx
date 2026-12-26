/** 购物服务与公开指南。直接访问缺少上页时也能通过首页入口离开。 */
import { useState } from 'react';
import { Text, View } from '@tarojs/components';
import { useRouter } from '@tarojs/taro';
import { GuideLinks } from '../../features/guides/GuideLinks';
import StoreScreen from '../../features/store/StoreScreen';
import StoreDisclosure from '../../features/store/StoreDisclosure';
import ShopButton from '../../components/ShopButton';
import SearchField from '../../components/SearchField';
import { readGuideKey } from '../../features/guides/model';
import { messages } from '../../i18n';

/** 使用白名单查找公开词条，未匹配时保留检索和本店联系方式。 */
export default function PublicGuide() {
  const { params } = useRouter();
  const [key, setKey] = useState(() => readGuideKey(params.topic));
  const [query, setQuery] = useState('');
  const topic = key && messages.topics[key];
  return (
    <StoreScreen>
      {(shop) => (
        <>
          <View className="guide-intro">
            <Text className="shop-title">{topic?.title ?? messages.guideIntro}</Text>
            <Text className="shop-note">{topic?.subtitle ?? messages.guideHint}</Text>
          </View>
          <StoreDisclosure shop={shop} expanded />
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
          ) : (
            <>
              <SearchField value={query} onChange={setQuery} placeholder={messages.search} />
              <GuideLinks query={query} onSelect={setKey} />
            </>
          )}
        </>
      )}
    </StoreScreen>
  );
}
