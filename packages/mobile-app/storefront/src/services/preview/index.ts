/** 预览授权只在请求正文中传递，不进入业务会话、查询缓存、日志或二次导航参数。 */
import { createClient, intentHeader } from '../../api/client';
import { newId } from '../../platform/identifier';

export const previewService = {
  /** 每轮校验独立申请编号。页面离开时中止，不复用过往已获准的响应。 */
  read(code: string, signal: AbortSignal) {
    return newId().then((id) => createClient(signal)('openStorePreview', { body: { code }, header: intentHeader(id) }));
  },
};
