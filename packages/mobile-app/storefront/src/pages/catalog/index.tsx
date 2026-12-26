/** 分类页展示可公开浏览的服务主题，访客可检索或直接进入分包阅读。 */
import { useState } from 'react';
import { View } from '@tarojs/components';
import { GuideLinks } from '../../components/GuideLinks';
import GuideSearch from '../../components/GuideSearch';
import ShopHeader from '../../components/ShopHeader';
import { messages } from '../../i18n';

/** 搜索状态仅由当前 tab 持有，避免跨页面共享搜索词。 */
export default function StorefrontCatalog() {
  const [query, setQuery] = useState('');
  return (
    <View className="shop-page">
      <ShopHeader title={messages.catalog} />
      <GuideSearch value={query} onChange={setQuery} />
      <GuideLinks query={query} />
    </View>
  );
}
