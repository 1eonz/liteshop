/** 结算阶段只提交省份和选择来试算，手填内容不自动保存到地址簿。 */
import { useState } from 'react';
import { Image, Text, View } from '@tarojs/components';
import pin from '../../../assets/icons/address.png';
import next from '../../../assets/icons/next.png';
import type { Address, QuoteResponse } from '@liteshop/shared-types';
import AddressFields from '../../../features/address/AddressFields';
import { addressError, addressSummary, cleanAddress } from '../../../features/address/model';
import { useAddresses } from '../../../features/address/useAddresses';
import { useAddressChoice } from '../../../features/address/useAddressChoice';
import { ActionBar, Notice } from '../../../components/Feedback';
import ShopButton from '../../../components/ShopButton';
import { checkoutService } from '../../../services/checkout';
import { useDebounceAction } from '../../../hooks/useDebounceAction';
import { addressWords } from '../../../words/address';
import { checkoutWords } from '../../../words/checkout';
import { errorText } from '../../../api/protocol';
import type { Selection } from '../../../store/session';

/** 表单与当前结算意图由父页持有，报价失败后保留原地址。 */
interface DeliveryFormProps {
  selection: Selection;
  campaignId?: string;
  value: Address;
  onChange: (address: Address) => void;
  onReady: (quote: QuoteResponse) => void;
}

/** 选择已保存地址时复制六项收货字段，买家仍可单独修改本单信息。 */
export default function DeliveryForm({ selection, value, campaignId, onChange, onReady }: DeliveryFormProps) {
  const addresses = useAddresses();
  const [invalid, setInvalid] = useState('');
  const quote = useDebounceAction(checkoutService.quote);
  const picker = useAddressChoice(value, quote.busy);

  /** 变更地址时移除上一次错误，下一次按新省份重新计算。 */
  function edit(address: Address) {
    setInvalid('');
    quote.clearError();
    onChange(cleanAddressFields(address));
  }

  /** 只在实际提交时规范化空白，输入期间保留空格和光标位置。 */
  function cleanAddressFields(address: Address) {
    const { name, phone, province, city, district, detail } = address;
    return { name, phone, province, city, district, detail };
  }

  /** 收货信息格式有效后，按本次选择申请有时效的报价。 */
  function estimate() {
    if (picker.choosing) return;
    const reason = addressError(value);
    setInvalid(reason);
    if (reason) return;
    const { province } = cleanAddress(value);
    void quote.run({ province, items: selection.items, ...(campaignId ? { campaignId } : {}) }).then((result) => {
      if (result) onReady(result);
    });
  }

  return (
    <View className="checkout-delivery">
      {/* 地址簿较慢时允许手填。后到的清单仅供主动选择，绝不自动覆盖已输入的收件信息。 */}
      {addresses.isPending && <Text className="shop-note" aria-live="polite">{addressWords.loading}</Text>}
      {addresses.isError && (
        <Notice text={errorText(addresses.error)} retrying={addresses.isFetching}
          onRetry={() => void addresses.refetch({ cancelRefetch: false })} />
      )}
      {/* 复核失败时仅保留本人的手填草稿，不能用上轮缓存重新列出旧地址簿。 */}
      {addresses.isSuccess && !!addresses.data.items.length && (
        <View className="shop-section">
          <Text className="shop-subtitle">{addressWords.saved}</Text>
          {addresses.data.items.map((address) => (
            <ShopButton key={address.id} className="checkout-delivery__saved" disabled={quote.busy || picker.choosing}
              variant="plain" onClick={() => edit(address)}>
              <Image className="shop-icon" src={pin} mode="aspectFit" aria-hidden />
              <Text className="shop-grow">{address.isDefault ? addressWords.standard + ' · ' : ''}{addressSummary(address)}</Text>
              <Image className="shop-chevron" src={next} mode="aspectFit" aria-hidden />
            </ShopButton>
          ))}
        </View>
      )}
      <AddressFields value={value} disabled={quote.busy} picker={picker} onChange={edit} />
      <Text className="shop-note">{addressWords.transient}</Text>
      <Text className="shop-note">{checkoutWords.beforeQuote}</Text>
      {/* 核算与最终确认分步挂载，共用底部操作栏。长地址簿下，错误也要靠近刚刚点击的核算按钮。 */}
      <ActionBar>
        <Notice text={invalid || quote.error} />
        <ShopButton className="checkout-delivery__estimate" loading={quote.busy}
          disabled={picker.choosing || quote.cooling} onClick={estimate}>
          {checkoutWords.quote}
        </ShopButton>
      </ActionBar>
    </View>
  );
}
