/** 素材只在随包发布的白名单内查找。私密用品仅绘制中性外盒，未获得商品记录前不展示。 */
import bottle from '../../assets/products/bottle.jpg';
import lozenge from '../../assets/products/lozenge.jpg';
import mask from '../../assets/products/mask.jpg';
import massage from '../../assets/products/massage.jpg';
import ointment from '../../assets/products/ointment.jpg';
import pouch from '../../assets/products/pouch.jpg';
import ring from '../../assets/products/ring.jpg';
import towel from '../../assets/products/towel.jpg';
import vitamin from '../../assets/products/vitamin.jpg';

const originals = { bottle, lozenge, mask, massage, ointment, pouch, ring, towel, vitamin };

/** 未知键与空键不加载图片，不允许把服务端字符串用作网络地址。 */
export function productArt(key: string) {
  return Object.prototype.hasOwnProperty.call(originals, key) ? originals[key as keyof typeof originals] : undefined;
}
