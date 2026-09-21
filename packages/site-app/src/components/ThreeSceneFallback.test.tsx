import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Hero3DBackground, Product3DViewer } from './ThreeSceneFallback';
import { messages } from '../i18n/messages';

describe('静态场景预览', () => {
  it.each([Hero3DBackground, Product3DViewer])(
    '在无设备探测的首帧保留配置图片与文字',
    (Component) => {
      const html = renderToStaticMarkup(
        createElement(Component, {
          title: '商品展示',
          description: '真实商品说明',
          fallbackUrl: '/preview.jpg',
        }),
      );
      expect(html).toContain('src="/preview.jpg"');
      expect(html).toContain('商品展示');
      expect(html).toContain('真实商品说明');
      expect(html).not.toContain('360°');
    },
  );

  it.each([Hero3DBackground, Product3DViewer])(
    '未提供图片时显示可读空态，保留内容',
    (Component) => {
      const html = renderToStaticMarkup(createElement(Component, { title: '商品展示' }));
      expect(html).toContain(messages.preview.imageMissing);
      expect(html).toContain('role="status"');
      expect(html).toContain('商品展示');
      expect(html).not.toContain('<img');
    },
  );
});
