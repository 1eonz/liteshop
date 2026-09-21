import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadSitePage, loadSitePageSlugs } from './site-data.server';
import { getSitePage, sitePages } from './site-data';
import sitemap from '../app/sitemap';

function response(data: unknown): Response {
  return new Response(JSON.stringify({ data }), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  });
}

afterEach(() => vi.unstubAllGlobals());

describe('官网动态数据读取', () => {
  it('读取后台页面并注入设置和导航', async () => {
    const page = {
      id: 8,
      slug: 'launch',
      title: '发布页',
      description: '发布说明',
      seo: { title: '', description: '', keywords: [] },
      components: [
        { id: 'nav', type: 'Navbar', props: { links: [] } },
        { id: 'footer', type: 'Footer', props: { groups: [] } },
      ],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.endsWith('/site/pages/launch')) return response(page);
        if (url.endsWith('/settings/site'))
          return response({ siteName: '新 LiteShop', logoUrl: '/logo.svg' });
        if (url.includes('/site/navigation?location=header')) {
          return response({ items: [{ label: '发布页', href: '/launch' }] });
        }
        if (url.includes('/site/navigation?location=footer')) {
          return response({ items: [{ label: '帮助', href: '/help' }] });
        }
        return new Response(null, { status: 404 });
      }),
    );

    const loaded = await loadSitePage('launch');
    expect(loaded?.components[0]?.props).toMatchObject({
      brandName: '新 LiteShop',
      logoUrl: '/logo.svg',
    });
    expect(loaded?.components[1]?.props).toMatchObject({ groups: [{ title: '导航' }] });
  });

  it('后台不可用时回退到已审核页面 slug', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 503 })),
    );
    const slugs = await loadSitePageSlugs();
    expect(slugs).toContain('home');
  });

  it('已下线页面的 404 不重新显示同名本地页面', async () => {
    const fetch = vi.fn(async () => new Response(null, { status: 404 }));
    vi.stubGlobal('fetch', fetch);
    expect(getSitePage('home')).not.toBeNull();
    expect(await loadSitePage('home')).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('成功返回空列表时不发布本地示例页面', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => response({ items: [] })),
    );
    expect(await loadSitePageSlugs()).toEqual([]);
    expect(await sitemap()).toEqual([]);
  });

  it('只保留有效的服务端 slug，不追加本地页面', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => response({ items: [{ slug: 'launch' }, { slug: '../private' }, null] })),
    );
    expect(await loadSitePageSlugs()).toEqual(['launch']);
  });

  it('页面服务故障仍使用已审核的同名本地页面', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(null, { status: 503 })),
    );
    expect(await loadSitePage('home')).toEqual(getSitePage('home'));
    expect(await loadSitePage('unknown-page')).toBeNull();
  });

  it('网络中断时保留原有离线回退', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    expect(await loadSitePage('home')).toEqual(getSitePage('home'));
    expect(await loadSitePageSlugs()).toEqual(Object.keys(sitePages));
  });
});
