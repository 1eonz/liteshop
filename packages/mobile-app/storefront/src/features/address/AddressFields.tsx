/** 两个业务页面共用的受控收货信息表单。微信地址仅在主动授权后替换，取消不影响手填状态。 */
import { Text, View } from '@tarojs/components';
import FieldControl from '../../platform/FieldControl';
import type { Address } from '@liteshop/shared-types';
import { addressWords } from '../../words/address';
import { addressKeys, fieldLimits } from './model';
import { Notice } from '../../components/Feedback';
import ShopButton from '../../components/ShopButton';
import { supportsWeChat } from '../../platform/capabilities';
import type { useAddressChoice } from './useAddressChoice';
import './address.css';

/** isDefault 和保存意图由地址簿页面管理，避免结算表单无意保存。 */
interface AddressFieldsProps {
  value: Address;
  disabled?: boolean;
  /** 与父页的保存、核算按钮共用选址状态，避免选址未结束时提交上一次的内容。 */
  picker: ReturnType<typeof useAddressChoice>;
  onChange: (next: Address) => void;
}

/** 微信授权为原生一次性操作，用户拒绝后不自动拉起或覆盖输入。 */
export default function AddressFields({ value, disabled, picker, onChange }: AddressFieldsProps) {
  return (
    <View className="address-fields">
      <View className="shop-row">
        <Text className="shop-subtitle">{addressWords.manual}</Text>
        {supportsWeChat && (
          <ShopButton loading={picker.choosing} disabled={disabled} variant="plain" onClick={() => picker.choose(onChange)}>
            {addressWords.choose}
          </ShopButton>
        )}
      </View>
      <Text className="shop-note">{addressWords.contact}</Text>
      {picker.failed && <Notice text={addressWords.chooseFail} />}
      {addressKeys.map((key) => (
        <View key={key} className="address-fields__line">
          <Text className="address-fields__label">{addressWords.labels[key]}</Text>
          <FieldControl
            className="address-fields__input"
            label={addressWords.labels[key]}
            placeholder={addressWords.hints[key]}
            kind={key === 'phone' ? 'phone' : 'text'}
            limit={fieldLimits[key]}
            disabled={disabled || picker.choosing}
            value={value[key]}
            onChange={(next) => onChange({ ...value, [key]: next })}
          />
        </View>
      ))}
    </View>
  );
}
