/** 受控的原生搜索输入，内容只保留在当前页面，不持久化也不上报。 */
import { Image, View } from '@tarojs/components';
import FieldControl from '../platform/FieldControl';
import searchIcon from '../assets/icons/search.png';
import { messages } from '../i18n';
import ShopButton from './ShopButton';

/** 由搜索页持有实时输入，商品检索与帮助检索分开指定提示。 */
interface SearchFieldProps {
  value: string;
  placeholder: string;
  onChange: (next: string) => void;
}

/** 使用原生输入的搜索键，清空时通知外层恢复默认内容。 */
export default function SearchField({ value, onChange, placeholder }: SearchFieldProps) {
  return (
    <View className="guide-search">
      <Image src={searchIcon} className="shop-icon" mode="aspectFit" aria-hidden />
      <FieldControl
        kind="search"
        value={value}
        limit={64}
        placeholder={placeholder}
        label={placeholder}
        className="guide-search__input"
        onChange={onChange}
      />
      {value && (
        <ShopButton variant="plain" className="guide-search__clear" onClick={() => onChange('')}>
          {messages.clear}
        </ShopButton>
      )}
    </View>
  );
}
