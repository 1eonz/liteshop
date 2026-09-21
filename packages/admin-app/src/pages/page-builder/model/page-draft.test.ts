import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_PAGE,
  DEFAULT_SITE_PAGE,
  PAGE_BUILDER_STORAGE_KEY,
  parsePageDraft,
} from './page-builder-model';
import {
  matchesPageIdentity,
  readMatchingPageDraft,
  startDraftAutoSave,
  writePageDraft,
} from './page-draft';

function setupStorage() {
  const values = new Map<string, string>();
  const storage = {
    getItem: vi.fn((key: string) => values.get(key) ?? null),
    setItem: vi.fn((key: string, value: string) => {
      values.set(key, value);
    }),
  };
  vi.stubGlobal('window', { localStorage: storage });
  return storage;
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('页面草稿', () => {
  it('每页草稿独立保留，无变化不重复写入', () => {
    const storage = setupStorage();
    expect(writePageDraft(DEFAULT_PAGE, storage)).toBe('saved');
    expect(writePageDraft(DEFAULT_PAGE, storage)).toBe('unchanged');
    expect(storage.setItem).toHaveBeenCalledTimes(2);
    writePageDraft(DEFAULT_SITE_PAGE, storage);
    expect(readMatchingPageDraft(DEFAULT_PAGE)).toEqual(DEFAULT_PAGE);
    expect(readMatchingPageDraft(DEFAULT_SITE_PAGE)).toEqual(DEFAULT_SITE_PAGE);
  });
  it('ID、路由或渠道不一致的草稿不能覆盖目标页面', () => {
    const storage = setupStorage();
    const target = { ...DEFAULT_PAGE, id: 8 };
    for (const wrong of [
      { ...target, id: 9 },
      { ...target, slug: 'other' },
      { ...target, channel: 'site' as const },
    ]) {
      expect(matchesPageIdentity(wrong, target)).toBe(false);
      storage.setItem(PAGE_BUILDER_STORAGE_KEY + ':store:8', JSON.stringify(wrong));
      expect(readMatchingPageDraft(target)).toBeNull();
    }
    expect(matchesPageIdentity(target, { ...target, channel: undefined })).toBe(true);
  });
  it('损坏缓存只在存储边界拒绝，不让无效组件进入画布', () => {
    for (const raw of [
      '{',
      'null',
      JSON.stringify({ ...DEFAULT_PAGE, components: [null] }),
      JSON.stringify({
        ...DEFAULT_PAGE,
        components: [{ id: 'x', type: 'Missing', props: {}, style: {} }],
      }),
    ]) {
      expect(parsePageDraft(raw)).toBeNull();
    }
    expect(parsePageDraft(JSON.stringify(DEFAULT_PAGE))).toEqual(DEFAULT_PAGE);
  });
  it('30 秒读取最新画布，继续编辑不重置计时，停止后不再写', () => {
    const storage = setupStorage();
    vi.useFakeTimers();
    let page = DEFAULT_PAGE;
    const result = vi.fn();
    const stop = startDraftAutoSave(() => page, result);
    vi.advanceTimersByTime(20_000);
    page = { ...DEFAULT_PAGE, title: '新的标题' };
    vi.advanceTimersByTime(10_000);
    expect(result).toHaveBeenLastCalledWith('saved');
    expect(readMatchingPageDraft(page)?.title).toBe('新的标题');
    vi.advanceTimersByTime(30_000);
    expect(result).toHaveBeenLastCalledWith('unchanged');
    expect(storage.setItem).toHaveBeenCalledTimes(2);
    stop();
    vi.advanceTimersByTime(30_000);
    expect(result).toHaveBeenCalledTimes(2);
  });
  it('存储满或不可访问时报告失败，不报保存成功', () => {
    const storage = setupStorage();
    storage.setItem.mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    expect(writePageDraft(DEFAULT_PAGE, storage)).toBe('failed');
    vi.useFakeTimers();
    vi.stubGlobal('window', {
      get localStorage() {
        throw new Error('SecurityError');
      },
    });
    const result = vi.fn();
    const stop = startDraftAutoSave(() => DEFAULT_PAGE, result);
    vi.advanceTimersByTime(30_000);
    expect(result).toHaveBeenCalledWith('failed');
    stop();
  });
});
