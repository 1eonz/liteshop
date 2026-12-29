/** 场景码和预览到期时间均严格核验。授权失效时拒绝继续展示。 */
import type { StoreHome } from '@liteshop/shared-types';
import { publishedHome } from '../../pages/home/layout.ts';

/** 微信 scene 仅允许原始的 32 位小写十六进制场景标识，不支持 URL、店号或自由文本。 */
export function validPreviewCode(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);
}

/** 缺少到期时间的响应不能用作预览。内容与公开首页使用同一封闭组件校验。 */
export function activePreview(value: StoreHome, now = Date.now()) {
  if (!value || !('previewExpiresAt' in value) || typeof value.previewExpiresAt !== 'string') return;
  const deadline = Date.parse(value.previewExpiresAt);
  if (!Number.isFinite(deadline) || deadline <= now) return;
  const home = publishedHome(value);
  if (home) return { home, deadline, expiresAt: value.previewExpiresAt };
}
