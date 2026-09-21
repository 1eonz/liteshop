import type { DragEvent, JSX } from 'react';
import type { StoreComponentSchema, StorePageSchema } from '@liteshop/shared-types';
import type { ManagedPageSummary } from '../../../service/pages';
import { messages } from '../../../i18n/messages';
import { componentLabel, pagePreviewUrl, previewCopy } from '../model/page-builder-model';

interface BuilderCanvasProps {
  page: StorePageSchema;
  pages: ManagedPageSummary[];
  selectedId: string | null;
  zoom: number;
  isSite: boolean;
  busy: boolean;
  canPersist: boolean;
  isDirty: boolean;
  copyingPage: boolean;
  settingHome: boolean;
  componentTypes: StoreComponentSchema['type'][];
  onPageChange: (pageId: number) => void;
  onSelect: (id: string) => void;
  onDropComponent: (type: StoreComponentSchema['type']) => void;
  onMove: (direction: -1 | 1) => void;
  onDuplicate: () => void;
  onRemove: () => void;
  onCopyPage: () => void;
  onSetHome: () => void;
}

const copy = messages.builder;

/** 结构预览保留选择、排序与拖放；按钮提供完整键盘替代路径。 */
export function BuilderCanvas({
  page,
  pages,
  selectedId,
  zoom,
  isSite,
  busy,
  canPersist,
  isDirty,
  copyingPage,
  settingHome,
  componentTypes,
  onPageChange,
  onSelect,
  onDropComponent,
  onMove,
  onDuplicate,
  onRemove,
  onCopyPage,
  onSetHome,
}: BuilderCanvasProps): JSX.Element {
  const handleDrop = (event: DragEvent<HTMLElement>): void => {
    event.preventDefault();
    if (busy) return;
    const type = event.dataTransfer.getData(
      'application/x-liteshop-component',
    ) as StoreComponentSchema['type'];
    if (componentTypes.includes(type)) onDropComponent(type);
  };
  return (
    <section className="builder-canvas-wrap" aria-label={copy.canvas}>
      <div className="builder-canvas-wrap__bar">
        <label>
          {copy.page}
          <select
            value={canPersist ? page.id : ''}
            disabled={busy}
            onChange={(event) => event.target.value && onPageChange(Number(event.target.value))}
          >
            <option value="" disabled>
              {copy.localDraft} · {page.name ?? page.slug}
            </option>
            {pages
              .filter((item) => (item.channel ?? 'store') === (page.channel ?? 'store'))
              .map((item) => (
                <option value={item.id} key={item.id}>
                  {item.name} · /{item.slug}
                </option>
              ))}
          </select>
        </label>
        {isSite ? (
          <span className="builder-hint">{copy.sitePreviewUnavailable}</span>
        ) : (
          <a
            className="ghost-button builder-preview-link"
            href={pagePreviewUrl(page)}
            target="_blank"
            rel="noopener noreferrer"
          >
            {copy.preview}
          </a>
        )}
        <button
          className="ghost-button"
          type="button"
          disabled={busy || !canPersist || isDirty}
          title={isDirty ? copy.saveFirst : undefined}
          onClick={onCopyPage}
        >
          {copyingPage ? copy.copying : copy.copy}
        </button>
        <button
          className="ghost-button"
          type="button"
          disabled={busy || !canPersist || isDirty || page.isHome}
          title={isDirty ? copy.saveFirst : undefined}
          onClick={onSetHome}
        >
          {settingHome ? copy.settingHome : copy.home}
        </button>
      </div>
      <p className="builder-hint">{copy.structureHint}</p>
      <div className="builder-canvas-viewport">
        <div
          className={isSite ? 'builder-canvas builder-canvas--site' : 'builder-canvas'}
          onDragOver={(event) => event.preventDefault()}
          onDrop={handleDrop}
          style={{ transform: 'scale(' + zoom + ')' }}
        >
          {page.components.length ? (
            page.components.map((component, index) => (
              <article
                className={
                  component.id === selectedId
                    ? 'builder-item builder-item--selected'
                    : 'builder-item'
                }
                key={component.id}
                style={component.style}
              >
                <button
                  className="builder-item__select"
                  type="button"
                  disabled={busy}
                  aria-pressed={component.id === selectedId}
                  onClick={() => onSelect(component.id)}
                >
                  <span className="builder-item__head">
                    <strong>{componentLabel(component.type)}</strong>
                    <span>{index + 1}</span>
                  </span>
                  <span className="builder-item__copy">{previewCopy(component)}</span>
                </button>
                {component.id === selectedId && (
                  <div className="builder-item__actions">
                    <button
                      className="ghost-button"
                      type="button"
                      onClick={() => onMove(-1)}
                      disabled={busy || index === 0}
                    >
                      {copy.moveUp}
                    </button>
                    <button
                      className="ghost-button"
                      type="button"
                      onClick={() => onMove(1)}
                      disabled={busy || index === page.components.length - 1}
                    >
                      {copy.moveDown}
                    </button>
                    <button
                      className="ghost-button"
                      type="button"
                      disabled={busy}
                      onClick={onDuplicate}
                    >
                      {copy.duplicate}
                    </button>
                    <button
                      className="danger-button"
                      type="button"
                      disabled={busy}
                      onClick={onRemove}
                    >
                      {copy.remove}
                    </button>
                  </div>
                )}
              </article>
            ))
          ) : (
            <div className="builder-empty">
              <strong>{copy.empty}</strong>
              <span>{copy.emptyHint}</span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
