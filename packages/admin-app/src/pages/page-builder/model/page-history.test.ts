import { describe, expect, it } from 'vitest';
import { DEFAULT_PAGE } from './page-builder-model';
import { reducePageHistory } from './page-history';
import type { PageHistory } from './page-history';

const initial = (): PageHistory => ({ page: DEFAULT_PAGE, past: [], future: [] });
const editTitle = (state: PageHistory, title: string): PageHistory =>
  reducePageHistory(state, { type: 'edit', update: (page) => ({ ...page, title }) });

describe('页面历史', () => {
  it('编辑、撤销和重做保持完整顺序，纯转换可安全重放', () => {
    const first = editTitle(initial(), '第一版');
    const second = editTitle(first, '第二版');
    expect(first.page.title).toBe('第一版');
    const undone = reducePageHistory(second, { type: 'undo' });
    expect(undone.page.title).toBe('第一版');
    expect(reducePageHistory(second, { type: 'undo' })).toEqual(undone);
    expect(reducePageHistory(undone, { type: 'redo' }).page.title).toBe('第二版');
  });
  it('无变化保留原状态；撤销后新编辑清空重做分支', () => {
    const edited = editTitle(initial(), '新内容');
    expect(reducePageHistory(edited, { type: 'edit', update: (page) => page })).toBe(edited);
    const branched = editTitle(reducePageHistory(edited, { type: 'undo' }), '新分支');
    expect(branched.future).toEqual([]);
    expect(reducePageHistory(branched, { type: 'redo' })).toBe(branched);
  });
  it('只保留最近 50 步，空栈操作无副作用', () => {
    let state = initial();
    expect(reducePageHistory(state, { type: 'undo' })).toBe(state);
    for (let i = 1; i <= 60; i++) state = editTitle(state, String(i));
    expect(state.past).toHaveLength(50);
    for (let i = 0; i < 50; i++) state = reducePageHistory(state, { type: 'undo' });
    expect(state.page.title).toBe('10');
    expect(state.future).toHaveLength(50);
  });
  it('更换页面清空两侧历史，服务器同步保留内容撤销能力', () => {
    const edited = editTitle(initial(), '编辑内容');
    const saved = reducePageHistory(edited, {
      type: 'sync',
      page: {
        ...edited.page,
        version: 9,
        status: 'PUBLISHED',
        publishedAt: '2026-09-20T00:00:00Z',
        isHome: false,
      },
    });
    const undone = reducePageHistory(saved, { type: 'undo' });
    expect(undone.page.title).toBe(DEFAULT_PAGE.title);
    expect(undone.page).toMatchObject({
      version: 9,
      status: 'PUBLISHED',
      publishedAt: '2026-09-20T00:00:00Z',
      isHome: false,
    });
    expect(reducePageHistory(undone, { type: 'redo' }).page.version).toBe(9);
    const other = { ...DEFAULT_PAGE, id: 12, slug: 'other' };
    expect(reducePageHistory(undone, { type: 'replace', page: other })).toEqual({
      page: other,
      past: [],
      future: [],
    });
  });
});
