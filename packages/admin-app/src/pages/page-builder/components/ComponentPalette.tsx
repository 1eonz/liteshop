import type { JSX } from 'react';
import type { StoreComponentType } from '@liteshop/shared-types';
import type { ComponentGroup, PageTemplate } from '../model/page-builder-model';
import { componentLabel } from '../model/page-builder-model';
import { messages } from '../../../i18n/messages';

const copy = messages.builder.palette;

interface ComponentPaletteProps {
  channel: 'store' | 'site';
  componentGroups: ComponentGroup[];
  pageTemplates: PageTemplate[];
  onChannelChange: (channel: 'store' | 'site') => void;
  onAddComponent: (type: StoreComponentType) => void;
  onApplyTemplate: (components: PageTemplate['components']) => void;
}

/** 搭建器左侧模式切换、组件库与模板列表。 */
export function ComponentPalette({
  channel,
  componentGroups,
  pageTemplates,
  onChannelChange,
  onAddComponent,
  onApplyTemplate,
}: ComponentPaletteProps): JSX.Element {
  return (
    <aside className="panel builder-library" aria-label={copy.library}>
      <div className="builder-mode-switch" role="group" aria-label={copy.mode}>
        <button
          className={channel === 'store' ? 'selected' : ''}
          type="button"
          aria-pressed={channel === 'store'}
          onClick={() => onChannelChange('store')}
        >
          {copy.store}
        </button>
        <button
          className={channel === 'site' ? 'selected' : ''}
          type="button"
          aria-pressed={channel === 'site'}
          onClick={() => onChannelChange('site')}
        >
          {copy.site}
        </button>
      </div>
      <div className="panel-title">
        <h2>{copy.library}</h2>
        <span>{copy.count(componentGroups.flatMap((group) => group.types).length)}</span>
      </div>
      {componentGroups.map((group) => (
        <section className="builder-library__group" key={group.label}>
          <h3>{group.label}</h3>
          <div className="builder-library__items">
            {group.types.map((type) => (
              <button
                className="builder-library__item"
                draggable
                type="button"
                key={type}
                onDragStart={(event) =>
                  event.dataTransfer.setData('application/x-liteshop-component', type)
                }
                onClick={() => onAddComponent(type)}
              >
                <span>{componentLabel(type)}</span>
              </button>
            ))}
          </div>
        </section>
      ))}
      {pageTemplates.length > 0 && (
        <div className="builder-templates">
          <h3>{copy.templates}</h3>
          {pageTemplates.map((template) => (
            <button
              className="ghost-button"
              type="button"
              key={template.key}
              onClick={() => onApplyTemplate(template.components)}
            >
              {template.label}
            </button>
          ))}
        </div>
      )}
    </aside>
  );
}
