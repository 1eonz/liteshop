/** 列表翻页控件，当前页、总条数和服务端实际每页条数全部由调用方提供。 */
import { Text, View } from '@tarojs/components';
import ShopButton from './ShopButton';
import { feedback } from '../words/feedback';

/** 页码从 1 开始。 */
interface PaginationProps {
  page: number;
  size: number;
  total: number;
  onChange: (page: number) => void;
}

/** 总页数缩减后仍保留返回上一页入口。 */
export default function Pagination({ page, size, total, onChange }: PaginationProps) {
  const pages = Math.max(1, Math.ceil(total / size));
  if (pages === 1 && page === 1) return null;
  return (
    <View className="shop-row">
      <ShopButton variant="plain" disabled={page <= 1} onClick={() => onChange(page - 1)}>{feedback.prev}</ShopButton>
      <Text className="shop-note">{feedback.page(page, pages)}</Text>
      <ShopButton variant="plain" disabled={page >= pages} onClick={() => onChange(page + 1)}>{feedback.next}</ShopButton>
    </View>
  );
}
