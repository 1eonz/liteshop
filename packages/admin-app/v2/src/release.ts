/** 正式构建时仅接受单一 HTTPS 域名根，杜绝令牌随查询参数、用户信息或本机回退发出。 */
export function releaseOrigin(value: string | undefined) {
  const failure = new Error('正式构建必须指定 ADMIN_API_ORIGIN，使用完整的 HTTPS 域名根，不含路径、参数、口令或端口。')
  if (!value || !/^https:\/\/[a-z0-9.-]+\/?$/i.test(value)) throw failure
  const labels = value.replace(/^https:\/\//i, '').replace(/\/$/, '').toLowerCase().split('.')
  const domain = labels.at(-1)
  if (labels.length < 2 || !domain || !/^[a-z]{2,63}$/.test(domain)
    || ['localhost', 'local', 'internal'].includes(domain)
    || labels.some(label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) throw failure
  return new URL(value).origin
}
