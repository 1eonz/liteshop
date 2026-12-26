/** 平台安全随机数仅用于本机设备身份和一次意图标识。缺少能力时拒绝提交。 */
import Taro from '@tarojs/taro';
import { uuidFromBytes } from '../api/intent';
import { platformResult } from './bridge';

/** 向宿主请求 16 字节随机值，生成契约要求的 UUID。 */
export function newId() {
  // 微信侧 Taro 有时直接转发 wx.getRandomValues，不能假定宿主返回 Promise。
  return platformResult<{ randomValues: ArrayBuffer }>((callbacks) =>
    Taro.getRandomValues({ length: 16, ...callbacks }),
  ).then(({ randomValues }) => uuidFromBytes(new Uint8Array(randomValues)));
}
