import type { StorePageSchema } from '@liteshop/shared-types';
import { PAGE_BUILDER_STORAGE_KEY, parsePageDraft } from './page-builder-model';

/** 页面身份同时包含 ID、路由和渠道，不能用只换 ID 的旧画布替代。 */
export function matchesPageIdentity(
  page: Pick<StorePageSchema, 'id' | 'slug' | 'channel'>,
  target: Pick<StorePageSchema, 'id' | 'slug' | 'channel'>,
): boolean {
  return (
    page.id === target.id &&
    page.slug === target.slug &&
    (page.channel ?? 'store') === (target.channel ?? 'store')
  );
}

/** 只恢复当前页面的草稿；旧渠道或损坏的缓存不能进入编辑器。 */
export function readMatchingPageDraft(page: StorePageSchema): StorePageSchema | null {
  try {
    const raw = window.localStorage.getItem(
      `${PAGE_BUILDER_STORAGE_KEY}:${page.channel ?? 'store'}:${page.id}`,
    );
    if (!raw) return null;
    const draft = parsePageDraft(raw);
    return draft && matchesPageIdentity(draft, page) ? draft : null;
  } catch {
    return null;
  }
}

export type DraftSaveResult = 'saved' | 'unchanged' | 'failed';

/** 每页保留草稿，另存最新草稿用于下次打开；不把存储失败报告为成功。 */
export function writePageDraft(
  page: StorePageSchema,
  storage: Pick<Storage, 'getItem' | 'setItem'>,
): DraftSaveResult {
  try {
    const content = JSON.stringify(page);
    const pageKey = `${PAGE_BUILDER_STORAGE_KEY}:${page.channel ?? 'store'}:${page.id}`;
    if (
      storage.getItem(pageKey) === content &&
      storage.getItem(PAGE_BUILDER_STORAGE_KEY) === content
    )
      return 'unchanged';
    storage.setItem(pageKey, content);
    storage.setItem(PAGE_BUILDER_STORAGE_KEY, content);
    return 'saved';
  } catch {
    return 'failed';
  }
}

/** 回调读取最新画布；普通渲染不会重置 30 秒保存周期。 */
export function startDraftAutoSave(
  readPage: () => StorePageSchema,
  onResult: (result: DraftSaveResult) => void,
): () => void {
  const timer = setInterval(() => {
    let result: DraftSaveResult;
    try {
      result = writePageDraft(readPage(), window.localStorage);
    } catch {
      result = 'failed';
    }
    onResult(result);
  }, 30_000);
  return () => clearInterval(timer);
}
