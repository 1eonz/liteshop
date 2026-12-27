/** 构建时核准按店、类目绑定的静物图。只将本渠道允许的本地文件交给 Taro，客户端不接收原始清单或目录。 */
import { isAbsolute, join, resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import type { Department } from '@liteshop/shared-types';
import { validShopCode, type resolveEnvironment } from './environment.ts';

/** 内置插图仅供本机和固定示例域名单店离线验收，不能为其他门店补图。 */
const examples: Record<Department, string[]> = {
  DAILY: ['towel', 'bottle', 'mask', 'pouch'], PRIVATE: ['massage', 'ring'], OTC: ['vitamin', 'ointment', 'lozenge'],
};

/** 每份素材只与一种监管类目关联。店号和键仅来自受控构建配置。 */
interface ApprovedAsset {
  shop: string;
  department: Department;
  key: string;
}

/** 解析服务端同形的 QIHE_APPROVED_ARTWORK，包含未选门店的键也不得重用。 */
export function approvedArtwork(listing: string): ApprovedAsset[] {
  const invalid = new Error('请核对 QIHE_APPROVED_ARTWORK 的门店、类目和唯一的非演示素材键');
  let raw: unknown;
  try {
    raw = JSON.parse(listing);
  } catch {
    throw invalid;
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw invalid;
  const keys = new Set(Object.values(examples).flat());
  const result: ApprovedAsset[] = [];
  for (const [shop, sections] of Object.entries(raw)) {
    if (!validShopCode(shop) || !sections || typeof sections !== 'object' || Array.isArray(sections)) throw invalid;
    for (const [department, entries] of Object.entries(sections)) {
      if (department !== 'DAILY' && department !== 'OTC' && department !== 'PRIVATE') throw invalid;
      if (!Array.isArray(entries)) throw invalid;
      for (const key of entries) {
        if (typeof key !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/.test(key) || keys.has(key)) throw invalid;
        keys.add(key);
        result.push({ shop, department, key });
      }
    }
  }
  return result;
}

/** 只编译当前渠道可用的图片。正式空清单可开空店，缺文件或错误图片则不能生成带货包。 */
export function buildArtwork(options: ReturnType<typeof resolveEnvironment>, listing?: string, directory?: string) {
  const shops = options.shops.map((item) => item.code);
  const demo = options.local || (options.origin === 'https://shop.example.org' && options.shopCode === 'qihe'
    && shops.length === 1 && !listing && !directory);
  const assets = demo ? shops.flatMap((shop) => Object.entries(examples).flatMap(([department, keys]) =>
    keys.map((key) => ({ shop, department, key })))) : approvedArtwork(listing || '{}');
  const selected = assets.filter((item) => shops.includes(item.shop) && !(options.publicOnly && item.department === 'PRIVATE'));
  const root = demo ? resolve('src/assets/products') : directory;
  const files = new Map<string, string>();
  const index: Record<string, string> = {};
  for (const { shop, department, key } of selected) {
    if (!root || !isAbsolute(root)) throw new Error('请配置 STOREFRONT_ARTWORK_DIR 的绝对路径');
    const file = join(root, key + '.jpg');
    const bytes = readFileSync(file);
    if (bytes.length < 4 || bytes.readUInt16BE(0) !== 0xffd8 || bytes.readUInt16BE(bytes.length - 2) !== 0xffd9) {
      throw new Error('核准素材需要完整的 JPG 文件');
    }
    // 使用固定目录和公开键。路径与服务端回传值彻底分离，两个演示店也只复制一份相同文件。
    const target = 'artwork/' + key + '.jpg';
    files.set(target, file);
    index[shop + ':' + department + ':' + key] = '/' + target;
  }
  if (!options.publicOnly) files.set('artwork/private.png', resolve('src/assets/icons/private.png'));
  return { index, files };
}
