import type { JSX, KeyboardEvent } from 'react';
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  StoreComponentSchema,
  StoreComponentType,
  StorePageSchema,
} from '@liteshop/shared-types';
import { useDebounceAction } from '../../hooks/useDebounceAction';
import { messages } from '../../i18n/messages';
import {
  COMPONENT_GROUPS,
  DEFAULT_PAGE,
  DEFAULT_SITE_PAGE,
  PAGE_BUILDER_MAX_HISTORY,
  PAGE_TEMPLATES,
  SITE_COMPONENT_GROUPS,
  readPageDraft,
} from './model/page-builder-model';
import { matchesPageIdentity, readMatchingPageDraft, writePageDraft } from './model/page-draft';
import { BuilderCanvas } from './components/BuilderCanvas';
import { ComponentPalette } from './components/ComponentPalette';
import { PropsPanel } from './components/PropsPanel';
import { useAutoSave } from './hooks/useAutoSave';
import { usePageHistory } from './hooks/usePageHistory';
import {
  copyManagedPage,
  getManagedPage,
  listManagedPages,
  publishManagedPage,
  saveManagedPage,
  setManagedHome,
} from '../../service/pages';

const copy = messages.builder;
type WriteCommand = 'save' | 'publish' | 'copy' | 'home';
type BuilderCommand =
  | { type: WriteCommand }
  | { type: 'load'; id: number }
  | { type: 'channel'; channel: 'store' | 'site' };

/** 所有跨页和服务器操作共用一把忙碌锁；编辑状态与服务器快照各自只有一份。 */
export function PageBuilderPage(): JSX.Element {
  const [notice, setNotice] = useState<string>(copy.loaded);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [operation, setOperation] = useState<BuilderCommand['type'] | null>(null);
  const [savedPage, setSavedPage] = useState<StorePageSchema | null>(null);
  const { page, replacePage, syncPage, pageRef, history, future, updatePage, undo, redo } =
    usePageHistory(readPageDraft, PAGE_BUILDER_MAX_HISTORY);
  const queryClient = useQueryClient();
  const pagesQuery = useQuery({ queryKey: ['admin-pages'], queryFn: listManagedPages });
  const pages = pagesQuery.data ?? [];
  const channel = page.channel ?? 'store';
  const isSite = channel === 'site';
  const componentGroups = isSite ? SITE_COMPONENT_GROUPS : COMPONENT_GROUPS;
  const selected = useMemo(
    () => page.components.find((component) => component.id === selectedId) ?? null,
    [page.components, selectedId],
  );
  const isDirty = savedPage === null || JSON.stringify(page) !== JSON.stringify(savedPage);
  const canPersist = savedPage !== null && matchesPageIdentity(page, savedPage);

  useAutoSave(pageRef, setNotice);

  const persistDraft = (): ReturnType<typeof writePageDraft> => {
    try {
      return writePageDraft(pageRef.current, window.localStorage);
    } catch {
      return 'failed';
    }
  };

  const loadPage = async (id: number): Promise<void> => {
    const summary = pages.find((item) => item.id === id);
    if (!summary) throw new Error(copy.pageFailed);
    const loaded = await queryClient.fetchQuery({
      queryKey: ['admin-page', id],
      queryFn: () => getManagedPage(id),
      staleTime: 0,
    });
    if (!matchesPageIdentity(loaded, summary)) throw new Error(copy.pageFailed);
    const draft = readMatchingPageDraft(loaded);
    const restore =
      draft &&
      JSON.stringify(draft) !== JSON.stringify(loaded) &&
      window.confirm(copy.restoreDraft);
    replacePage(
      restore
        ? {
            ...draft,
            version: loaded.version,
            status: loaded.status,
            publishedAt: loaded.publishedAt,
            isHome: loaded.isHome,
          }
        : loaded,
    );
    setSavedPage(loaded);
    setSelectedId(null);
    setNotice(restore ? copy.restored : copy.pageLoaded);
  };

  const mutation = useMutation({
    retry: 0,
    mutationFn: async (command: WriteCommand) => {
      const current = pageRef.current;
      if (command === 'save') return saveManagedPage(current);
      if (command === 'publish') return publishManagedPage(current.id);
      if (command === 'home') return setManagedHome(current.id);
      return copyManagedPage(current.id, {
        slug: current.slug + '-copy',
        name: copy.copyName(current.name ?? current.slug),
      });
    },
  });

  const executeCommand = async (command: BuilderCommand): Promise<void> => {
    setOperation(command.type);
    try {
      if (command.type === 'load' || command.type === 'channel') {
        if (command.type === 'channel' && command.channel === channel) return;
        if (isDirty && !window.confirm(copy.confirmSwitch)) return;
        if (persistDraft() === 'failed' && isDirty) {
          setNotice(copy.draftFailed);
          return;
        }
        if (command.type === 'load') await loadPage(command.id);
        else {
          const target =
            pages.find((item) => (item.channel ?? 'store') === command.channel && item.isHome) ??
            pages.find((item) => (item.channel ?? 'store') === command.channel);
          if (target) await loadPage(target.id);
          else {
            const fallback = command.channel === 'site' ? DEFAULT_SITE_PAGE : DEFAULT_PAGE;
            replacePage(readMatchingPageDraft(fallback) ?? fallback);
            setSavedPage(null);
            setSelectedId(null);
            setNotice(copy.noPage);
          }
        }
        return;
      }
      if (!canPersist) {
        setNotice(copy.selectPage);
        return;
      }
      // 发布、复制和设首页操作针对服务器版本，要求先明确保存当前编辑。
      if (command.type !== 'save' && isDirty) {
        setNotice(copy.saveFirst);
        return;
      }
      const result = await mutation.mutateAsync(command.type);
      if (command.type !== 'copy') {
        syncPage(result);
        setSavedPage(result);
        try {
          if (writePageDraft(result, window.localStorage) === 'failed') {
            setNotice(copy.serverSavedDraftFailed);
          } else {
            setNotice(
              command.type === 'save'
                ? copy.saved(result.version)
                : command.type === 'publish'
                  ? copy.published
                  : copy.homeSet,
            );
          }
        } catch {
          setNotice(copy.serverSavedDraftFailed);
        }
      } else setNotice(copy.copied(result.slug));
      void queryClient.invalidateQueries({ queryKey: ['admin-pages'] });
    } catch {
      if (command.type === 'save')
        setNotice(persistDraft() === 'failed' ? copy.allSaveFailed : copy.saveFailed);
      else
        setNotice(
          command.type === 'publish'
            ? copy.publishFailed
            : command.type === 'copy'
              ? copy.copyFailed
              : command.type === 'home'
                ? copy.homeFailed
                : copy.pageFailed,
        );
    } finally {
      setOperation(null);
    }
  };
  const [runCommand, busy] = useDebounceAction(executeCommand, 1000);

  const editPage = (updater: (current: StorePageSchema) => StorePageSchema): void => {
    if (busy) return;
    updatePage(updater);
    setNotice(copy.unsaved);
  };
  const addComponent = (type: StoreComponentType): void => {
    const component: StoreComponentSchema = { id: crypto.randomUUID(), type, props: {}, style: {} };
    editPage((current) => ({ ...current, components: [...current.components, component] }));
    setSelectedId(component.id);
  };
  const removeSelected = (): void => {
    if (!selected) return;
    editPage((current) => ({
      ...current,
      components: current.components.filter((component) => component.id !== selected.id),
    }));
    setSelectedId(null);
  };
  const duplicateSelected = (): void => {
    if (!selected) return;
    const duplicate = { ...selected, id: crypto.randomUUID() };
    editPage((current) => {
      const components = [...current.components];
      components.splice(
        components.findIndex((component) => component.id === selected.id) + 1,
        0,
        duplicate,
      );
      return { ...current, components };
    });
    setSelectedId(duplicate.id);
  };
  const moveSelected = (direction: -1 | 1): void => {
    editPage((current) => {
      const index = current.components.findIndex((component) => component.id === selectedId);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= current.components.length) return current;
      const components = [...current.components];
      [components[index], components[target]] = [components[target], components[index]];
      return { ...current, components };
    });
  };
  const updateSelected = (
    update: (component: StoreComponentSchema) => StoreComponentSchema,
  ): void => {
    if (!selected) return;
    editPage((current) => {
      const next = update(selected);
      if (next === selected) return current;
      return {
        ...current,
        components: current.components.map((component) =>
          component.id === selected.id ? next : component,
        ),
      };
    });
  };
  const handleKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    if (
      busy ||
      (event.target instanceof HTMLElement &&
        event.target.closest('input, textarea, select, [contenteditable="true"]'))
    )
      return;
    if (event.ctrlKey || event.metaKey) {
      const key = event.key.toLowerCase();
      if (key === 'z' || key === 'y') {
        event.preventDefault();
        if (key === 'y' || event.shiftKey) {
          redo();
          setNotice(copy.redone);
        } else {
          undo();
          setNotice(copy.undone);
        }
      }
    } else if (event.key === 'Delete' && selected) {
      event.preventDefault();
      removeSelected();
    }
  };

  return (
    <div className="editor-page builder-page" onKeyDown={handleKeyDown} aria-busy={busy}>
      <header className="builder-toolbar">
        <div>
          <p>{isSite ? copy.site : copy.store}</p>
          <h1>{isSite ? copy.siteTitle : copy.storeTitle}</h1>
        </div>
        <div className="builder-toolbar__actions" aria-label={copy.tools}>
          <button
            className="ghost-button"
            type="button"
            disabled={busy || !history.length}
            onClick={() => {
              undo();
              setNotice(copy.undone);
            }}
          >
            {copy.undo}
          </button>
          <button
            className="ghost-button"
            type="button"
            disabled={busy || !future.length}
            onClick={() => {
              redo();
              setNotice(copy.redone);
            }}
          >
            {copy.redo}
          </button>
          <button
            className="ghost-button"
            type="button"
            disabled={busy}
            onClick={() => setZoom((value) => (value >= 1 ? 0.75 : value + 0.25))}
          >
            {copy.zoom} {Math.round(zoom * 100)}%
          </button>
          <button
            className="secondary-button"
            type="button"
            disabled={busy || !canPersist}
            onClick={() => void runCommand({ type: 'save' })}
          >
            {operation === 'save' ? copy.saving : copy.save}
          </button>
          <button
            className="primary-action"
            type="button"
            disabled={busy || !canPersist || !isSite || isDirty}
            title={isDirty ? copy.saveFirst : undefined}
            onClick={() => void runCommand({ type: 'publish' })}
          >
            {operation === 'publish' ? copy.publishing : isSite ? copy.publish : copy.autoPublish}
          </button>
        </div>
      </header>
      <p className="list-status" role="status" aria-live="polite">
        {operation === 'load' || operation === 'channel' ? copy.loading : notice}
      </p>
      {!canPersist && <p className="builder-hint">{copy.selectPage}</p>}
      {pagesQuery.isError && (
        <div className="feedback error-state" role="alert">
          {copy.listFailed}
          <button
            className="ghost-button"
            type="button"
            disabled={busy || pagesQuery.isFetching}
            onClick={() => void pagesQuery.refetch()}
          >
            {copy.retry}
          </button>
        </div>
      )}
      <fieldset className="builder-workspace" disabled={busy}>
        <legend className="visually-hidden">{copy.tools}</legend>
        <div className="builder-layout">
          <ComponentPalette
            channel={channel}
            componentGroups={componentGroups}
            pageTemplates={isSite ? [] : PAGE_TEMPLATES}
            onChannelChange={(next) => void runCommand({ type: 'channel', channel: next })}
            onAddComponent={addComponent}
            onApplyTemplate={(components) => {
              editPage((current) => ({
                ...current,
                components: components.map((component) => ({
                  ...component,
                  id: crypto.randomUUID(),
                })),
              }));
              setSelectedId(null);
            }}
          />
          <BuilderCanvas
            page={page}
            pages={pages}
            selectedId={selectedId}
            zoom={zoom}
            isSite={isSite}
            busy={busy}
            canPersist={canPersist}
            isDirty={isDirty}
            copyingPage={operation === 'copy'}
            settingHome={operation === 'home'}
            componentTypes={componentGroups.flatMap((group) => group.types)}
            onPageChange={(id) => void runCommand({ type: 'load', id })}
            onSelect={setSelectedId}
            onDropComponent={addComponent}
            onMove={moveSelected}
            onDuplicate={duplicateSelected}
            onRemove={removeSelected}
            onCopyPage={() => void runCommand({ type: 'copy' })}
            onSetHome={() => void runCommand({ type: 'home' })}
          />
          <PropsPanel
            page={page}
            selected={selected}
            isSite={isSite}
            onPropChange={(key, value) =>
              updateSelected((component) =>
                component.props[key] === value
                  ? component
                  : { ...component, props: { ...component.props, [key]: value } },
              )
            }
            onStyleChange={(key, value) =>
              updateSelected((component) =>
                component.style[key] === value
                  ? component
                  : { ...component, style: { ...component.style, [key]: value } },
              )
            }
            onAnimationChange={(type) =>
              updateSelected((component) =>
                component.animation?.type === type
                  ? component
                  : { ...component, animation: { enabled: type !== 'none', type } },
              )
            }
            onSeoChange={(key, value) =>
              editPage((current) =>
                current.seo?.[key] === value
                  ? current
                  : { ...current, seo: { ...current.seo, [key]: value } },
              )
            }
          />
        </div>
      </fieldset>
    </div>
  );
}
