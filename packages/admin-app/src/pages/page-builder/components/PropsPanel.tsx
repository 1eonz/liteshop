import type { ChangeEvent, JSX } from 'react';
import type { StoreComponentSchema, StorePageSchema } from '@liteshop/shared-types';
import { componentLabel } from '../model/page-builder-model';
import { messages } from '../../../i18n/messages';

const copy = messages.builder.inspector;

interface PropsPanelProps {
  page: StorePageSchema;
  selected: StoreComponentSchema | null;
  isSite: boolean;
  onPropChange: (key: string, value: string) => void;
  onStyleChange: (key: string, value: string) => void;
  onAnimationChange: (type: string) => void;
  onSeoChange: (key: 'title' | 'description', value: string) => void;
}

/** 右侧组件属性、设计 Token、动画和 SEO 编辑面板。 */
export function PropsPanel({
  page,
  selected,
  isSite,
  onPropChange,
  onStyleChange,
  onAnimationChange,
  onSeoChange,
}: PropsPanelProps): JSX.Element {
  const contentKey =
    selected?.type === 'RichText'
      ? 'text'
      : selected?.type === 'SearchBar'
        ? 'placeholder'
        : 'title';
  const contentValue = selected ? String(selected.props[contentKey] ?? '') : '';
  const handleSeo =
    (key: 'title' | 'description') =>
    (event: ChangeEvent<HTMLInputElement>): void =>
      onSeoChange(key, event.target.value);

  return (
    <aside className="panel builder-inspector" aria-label={copy.panel}>
      <div className="panel-title">
        <h2>{copy.title}</h2>
        <span>{selected ? componentLabel(selected.type) : copy.unselected}</span>
      </div>
      {selected ? (
        <>
          <label className="builder-field">
            {copy.content}
            <input
              value={contentValue}
              onChange={(event) => onPropChange(contentKey, event.target.value)}
            />
          </label>
          <label className="builder-field">
            {copy.background}
            <select
              value={selected.style.backgroundColor ?? ''}
              onChange={(event) => onStyleChange('backgroundColor', event.target.value)}
            >
              <option value="">{copy.defaultBackground}</option>
              <option value="var(--color-primary-50)">{copy.brandLight}</option>
              <option value="var(--color-warning-50)">{copy.warningLight}</option>
              <option value="var(--color-surface)">{copy.surface}</option>
            </select>
          </label>
          <label className="builder-field">
            {copy.radius}
            <select
              value={selected.style.borderRadius ?? ''}
              onChange={(event) => onStyleChange('borderRadius', event.target.value)}
            >
              <option value="">{copy.defaultRadius}</option>
              <option value="var(--radius-md)">{copy.mediumRadius}</option>
              <option value="var(--radius-lg)">{copy.largeRadius}</option>
              <option value="var(--radius-full)">{copy.pill}</option>
            </select>
          </label>
          <label className="builder-field">
            {copy.padding}
            <select
              value={selected.style.padding ?? ''}
              onChange={(event) => onStyleChange('padding', event.target.value)}
            >
              <option value="">{copy.defaultPadding}</option>
              <option value="var(--spacing-3)">{copy.compact}</option>
              <option value="var(--spacing-4)">{copy.normal}</option>
              <option value="var(--spacing-5)">{copy.spacious}</option>
            </select>
          </label>
          {isSite && (
            <>
              <label className="builder-field">
                {copy.motion}
                <select
                  value={selected.animation?.type ?? 'none'}
                  onChange={(event) => onAnimationChange(event.target.value)}
                >
                  <option value="none">{copy.none}</option>
                  <option value="fade-up">{copy.fadeUp}</option>
                  <option value="fade-down">{copy.fadeDown}</option>
                  <option value="fade-left">{copy.fadeLeft}</option>
                  <option value="fade-right">{copy.fadeRight}</option>
                  <option value="zoom-in">{copy.zoomIn}</option>
                </select>
              </label>
              <label className="builder-field">
                {copy.seoTitle}
                <input
                  value={String(page.seo?.title ?? '')}
                  maxLength={120}
                  onChange={handleSeo('title')}
                />
              </label>
              <label className="builder-field">
                {copy.seoDescription}
                <input
                  value={String(page.seo?.description ?? '')}
                  maxLength={300}
                  onChange={handleSeo('description')}
                />
              </label>
            </>
          )}
        </>
      ) : (
        <p className="feedback">{copy.selectHint}</p>
      )}
    </aside>
  );
}
