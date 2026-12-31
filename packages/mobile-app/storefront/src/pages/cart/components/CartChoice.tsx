/** 购物车的勾选控件。选中结果由清单统一派生，按钮只反馈本次切换意图。 */
import { Image, Text, View } from '@tarojs/components';
import check from '../../../assets/icons/check.png';
import partial from '../../../assets/icons/partial.png';
import ShopButton from '../../../components/ShopButton';

/** 批量操作可传入 mixed。逐项选择只需名称，不在按钮内重复商品文案。 */
interface CartChoiceProps {
  checked: boolean | 'mixed';
  disabled: boolean;
  label: string;
  caption?: string;
  onChange: (checked: boolean) => void;
}

/** 半选时再次按下即全选。保持原生按钮语义，让键盘和触屏走相同的状态更新。 */
export default function CartChoice({ checked, disabled, label, caption, onChange }: CartChoiceProps) {
  return (
    <ShopButton
      variant="plain"
      className="cart-choice"
      label={label}
      pressed={checked}
      disabled={disabled}
      onClick={() => onChange(checked !== true)}
    >
      <View className="cart-choice__target" aria-hidden>
        <View className={checked ? 'cart-choice__mark cart-choice__mark--active' : 'cart-choice__mark'}>
          {checked && <Image className="cart-choice__symbol" src={checked === 'mixed' ? partial : check} mode="aspectFit" />}
        </View>
      </View>
      {caption && <Text>{caption}</Text>}
    </ShopButton>
  );
}
