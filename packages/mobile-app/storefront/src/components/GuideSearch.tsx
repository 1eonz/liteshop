/** 受控的原生搜索输入，内容只保留在当前页面，不持久化也不上报。 */
import { Image, Input, View } from '@tarojs/components';
import searchIcon from '../assets/icons/search.png';
import { messages } from '../i18n';
import ShopButton from './ShopButton';

interface GuideSearchProps {
  value: string;
  onChange: (next: string) => void;
}

/** 指引检索为即时匹配，清空后恢复默认内容。 */
export default function GuideSearch({ value, onChange }: GuideSearchProps) {
  return (
    <View className="guide-search">
      <Image src={searchIcon} className="shop-icon" mode="aspectFit" aria-hidden />
      <Input
        type="text"
        confirmType="search"
        value={value}
        maxlength={48}
        placeholder={messages.search}
        placeholderClass="guide-search__placeholder"
        aria-label={messages.search}
        className="guide-search__input"
        onInput={(event) => onChange(event.detail.value)}
      />
      {value && (
        <ShopButton variant="plain" className="guide-search__clear" onClick={() => onChange('')}>
          {messages.clear}
        </ShopButton>
      )}
    </View>
  );
}
