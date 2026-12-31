/** 个人页菜单和结算选券共用的门店服务入口。图标只作提示，整行保留按钮语义。 */
import { Image, Text } from '@tarojs/components';
import next from '../../assets/icons/next.png';
import ShopButton from '../../components/ShopButton';
import './store.css';

/** 跳转入口省略 expanded，原位展开的面板由调用方控制开合与禁用状态。 */
interface StoreLinkProps {
  icon: string;
  title: string;
  onClick: () => void;
  expanded?: boolean;
  disabled?: boolean;
}

/** 右箭头表示进入下一级，面板展开时朝上提示可收起。长标题可换行，不缩小触摸范围。 */
export default function StoreLink({ icon, title, onClick, expanded, disabled }: StoreLinkProps) {
  return (
    <ShopButton className="store-link" variant="plain" onClick={onClick} disabled={disabled} pressed={expanded}>
      <Image src={icon} mode="aspectFit" className="store-link__icon" aria-hidden />
      <Text className="shop-grow">{title}</Text>
      <Image src={next} mode="aspectFit" className={expanded ? 'shop-chevron store-link__up' : 'shop-chevron'} aria-hidden />
    </ShopButton>
  );
}
