/** 规格和购物车共用的受控整数步进器。不执行写请求，不把移除商品隐藏在减号里。 */
import { Text, View } from '@tarojs/components';
import { feedback } from '../words/feedback';
import ShopButton from './ShopButton';

/** max 是当前可选上限；过量的旧值仍允许向下调整。 */
interface QuantityInputProps {
  value: number;
  max: number;
  disabled?: boolean;
  onChange: (quantity: number) => void;
}

/** 限制最小一件。若库存下降，一次减量直接回到可用上限。 */
export default function QuantityInput({ value, max, disabled, onChange }: QuantityInputProps) {
  return (
    <View className="quantity-input">
      <ShopButton
        variant="plain"
        label={feedback.subtract}
        disabled={disabled || value <= 1 || max < 1}
        onClick={() => onChange(Math.min(value - 1, max))}
      >
        <Text>−</Text>
      </ShopButton>
      <Text className="quantity-input__value">{value}</Text>
      <ShopButton
        variant="plain"
        label={feedback.add}
        disabled={disabled || value >= max}
        onClick={() => onChange(value + 1)}
      >
        <Text>+</Text>
      </ShopButton>
    </View>
  );
}
