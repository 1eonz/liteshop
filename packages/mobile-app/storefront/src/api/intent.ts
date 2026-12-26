/** 一次业务意图的重试键只在页面内保留。入口传入自有 DTO，字段顺序由服务组装固定。 */
export interface Intent {
  signature: string;
  id: string;
}

/** 以安全随机字节构造 UUID v4，避免不同设备或并发操作共用时间戳。 */
export function uuidFromBytes(bytes: Uint8Array) {
  if (bytes.length !== 16) throw new RangeError('生成请求标识需要 16 个随机字节');
  const values = bytes.slice();
  values[6] = (values[6] & 15) | 64;
  values[8] = (values[8] & 63) | 128;
  const hex = Array.from(values, (value) => value.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

/** 相同身份、操作和参数的失败重试沿用旧键。修改数量、地址、确认项或身份后必须换键。 */
export function resolveIntent(previous: Intent | undefined, scope: number, input: unknown, create: () => Promise<string>) {
  const signature = JSON.stringify([scope, input]);
  if (previous?.signature === signature) return Promise.resolve(previous);
  return create().then((id) => ({ signature, id }));
}
