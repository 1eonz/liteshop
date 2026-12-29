/** 组件库与画布共用 dnd-kit 的鼠标、触控和键盘传感器。拖动中只显示落点，放下才写入一步。 */
import { useState } from 'react'
import {
  closestCenter, DndContext, DragOverlay, KeyboardSensor, MouseSensor, pointerWithin, TouchSensor,
  useDraggable, useDroppable, useSensor, useSensors,
} from '@dnd-kit/core'
import type { Announcements, CollisionDetection, DragEndEvent, UniqueIdentifier } from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { GalleryHorizontal, Image, LayoutGrid, Plus, Search, Space, Megaphone, Ticket, Images, PanelsTopLeft, Type, Columns3 } from 'lucide-react'
import type { StoreBlock } from '@liteshop/shared-types/layout'
import Button from '../../../../components/Button'
import { editorCopy as copy } from '../copy'
import { canInsert } from '../model'
import type { LayoutAction, LayoutHistory, TemplateName } from '../model'
import { templateNames } from '../model'
import StoreSample, { FixedShopArea } from './StoreSample'

const types = [
  ['SEARCH', Search], ['CAROUSEL', GalleryHorizontal], ['PRODUCT_GRID', LayoutGrid],
  ['IMAGE_AD', Image], ['SPACER', Space],
  ['CATEGORY_NAV', PanelsTopLeft], ['PRODUCT_ROW', Columns3], ['NOTICE', Megaphone],
  ['RICH_TEXT', Type], ['COUPONS', Ticket], ['ARTWORK_AD', Images],
] as const
const END = 'canvas-end'

/** 鼠标和手指必须进入真实放置区，键盘按方向挑选最近的组件。 */
const collision: CollisionDetection = args => args.pointerCoordinates ? pointerWithin(args) : closestCenter(args)

/** 组件库的拖动编号使用类型名，画布内的实例以正整数区分。 */
interface BlockToolProps {
  tool: typeof types[number]
  allowed: boolean
  onAdd: () => void
}

/** 点击与拖拽共用一个入口，避免读屏只能找到无文字的拖动柄。 */
function BlockTool({ tool: [type, Icon], allowed, onAdd }: BlockToolProps) {
  const drag = useDraggable({ id: type, disabled: !allowed })
  return <button type="button" className="button" ref={drag.setNodeRef} {...drag.attributes} {...drag.listeners}
    disabled={!allowed} aria-label={copy.add + copy.types[type]} onClick={onAdd}>
    <Icon aria-hidden />{copy.types[type]}<Plus aria-hidden />
  </button>
}

/** 接收父级统一计算的选中和指示状态，组件本身不改数组。 */
interface SortableBlockProps {
  block: StoreBlock
  index: number
  selected: boolean
  onSelect: () => void
  indicator?: 'before' | 'after'
}

/** 画布编辑态不在按钮中放置第二层交互。预览态才允许操作轮播。 */
function SortableBlock({ block, index, selected, indicator, onSelect }: SortableBlockProps) {
  const { setNodeRef, attributes, listeners, isDragging } = useSortable({ id: block.id })
  return <button className="studio-item studio-block" type="button" ref={setNodeRef}
    {...attributes} {...listeners} data-moving={isDragging} aria-pressed={selected}
    aria-label={copy.types[block.type] + ' ' + (index + 1)} data-preset={block.preset}
    data-insert={indicator} onClick={onSelect}>
    <StoreSample block={block} />
  </button>
}

/** 空布局需要展示添加提示，已有组件时只保留末尾插入点。 */
interface EndZoneProps {
  empty: boolean
}

/** 即使是空白模板也需要一个能接收拖放的区域。 */
function EndZone({ empty }: EndZoneProps) {
  const { setNodeRef, isOver } = useDroppable({ id: END })
  return <div ref={setNodeRef} className="studio-bottom" data-insert={isOver ? 'before' : undefined}>
    {empty && <p className="empty-state">{copy.empty}</p>}
  </div>
}

/** 模板替换先交给外层确认，画布上的更改通过同一条操作路径进入历史。 */
interface CanvasProps {
  frozen: boolean
  current: LayoutHistory['current']
  shop: string
  dispatch: (action: LayoutAction) => void
  onTemplate: (template: TemplateName) => void
}

/** 排序向后移动时落在目标之后，从库中插入则落在目标之前。取消拖放不生成历史。 */
export default function Canvas({ current, shop, dispatch, onTemplate, frozen }: CanvasProps) {
  const { blocks, selected } = current
  const [zoom, setZoom] = useState(100)
  const [drag, setDrag] = useState<UniqueIdentifier>()
  const [over, setOver] = useState<UniqueIdentifier>()
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const ids = blocks.map(item => item.id)
  const from = blocks.findIndex(item => item.id === drag)
  const dragging = blocks.find(item => item.id === drag)?.type ?? types.find(([type]) => type === drag)?.[0]

  /** 读屏播报使用当前可读顺序，禁止把内部的组件编号误作页内位置。 */
  const announcements: Announcements = {
    onDragStart: () => copy.picked,
    onDragOver: event => {
      if (!event.over) return
      const index = blocks.findIndex(item => item.id === event.over?.id)
      const position = index < 0 ? blocks.length + Number(typeof event.active.id === 'string') : index + 1
      return copy.moving + position + copy.position
    },
    onDragEnd: event => event.over ? copy.dropped : copy.cancelled,
    onDragCancel: () => copy.cancelled,
  }

  /** 丢弃拖动期间的展示状态，真实位置取最终事件，避免快速松手时使用上一帧的目标。 */
  function clearDrag() {
    setDrag(undefined)
    setOver(undefined)
  }

  /** 目标位置按移动前的数组计算。拖出画布、未知实例或非法类型一律忽略。 */
  function drop({ active, over: target }: DragEndEvent) {
    clearDrag()
    if (!target || active.id === target.id) return
    const at = target.id === END ? blocks.length : blocks.findIndex(item => item.id === target.id)
    if (at < 0) return
    if (typeof active.id === 'number') {
      const start = ids.indexOf(active.id)
      const after = start < at && target.id !== END
      dispatch({ kind: 'move', id: active.id, at: at + Number(after) })
      return
    }
    const tool = types.find(([type]) => type === active.id)
    if (tool) dispatch({ kind: 'add', type: tool[0], at })
  }

  return <DndContext sensors={sensors} collisionDetection={collision}
    accessibility={{ announcements, screenReaderInstructions: { draggable: copy.drag } }}
    onDragStart={event => setDrag(event.active.id)} onDragOver={event => setOver(event.over?.id)}
    onDragCancel={clearDrag} onDragEnd={drop}>
    <section className="studio-pane studio-library" aria-label={copy.components}
      aria-description={copy.libraryHelp} tabIndex={0}>
      {/* 写锁只禁用内容，外层区域仍可聚焦滚动，便于在冲突时逐块对照。 */}
      <fieldset disabled={frozen} className="stack">
        <h3>{copy.templates}</h3>
        <div className="studio-templates">
          {templateNames.map(name => <Button key={name} onClick={() => onTemplate(name)}>{copy.templateNames[name]}</Button>)}
        </div>
        <h3>{copy.components}</h3>
        <div className="studio-tools">
          {types.map(tool => <BlockTool key={tool[0]} tool={tool} allowed={canInsert(blocks, tool[0])}
            onAdd={() => dispatch({ kind: 'add', type: tool[0] })} />)}
        </div>
        <p className="muted">{copy.limit}</p>
      </fieldset>
    </section>
    <section className="studio-stage" aria-label={copy.canvas}>
      <div className="spread studio-scale">
        <span className="small numeric" role="status">{blocks.length} {copy.count}</span>
        <div className="row" role="group" aria-label={copy.zoom}>
          {[50, 75, 100].map(value => <Button variant="text" key={value}
            aria-pressed={zoom === value} onClick={() => setZoom(value)}>{value}%</Button>)}
        </div>
      </div>
      {/* 键盘说明随画布区域播报，保留各组件自己的拖动提示和可访问名称。 */}
      <div className="studio-scroll" tabIndex={0} role="group" aria-label={copy.canvas} aria-description={copy.keyboard}>
        <fieldset disabled={frozen} className="studio-phone" style={{ zoom: zoom / 100 }}>
          <FixedShopArea shop={shop} />
          <SortableContext items={ids} strategy={verticalListSortingStrategy}>
            {blocks.map((block, index) => {
              const edge = from >= 0 && from < index ? 'after' : 'before'
              return <SortableBlock key={block.id} block={block} index={index} selected={block.id === selected}
                indicator={over === block.id && drag !== over ? edge : undefined}
                onSelect={() => dispatch({ kind: 'select', id: block.id })} />
            })}
          </SortableContext>
          <EndZone empty={!blocks.length} />
        </fieldset>
      </div>
    </section>
    <DragOverlay dropAnimation={null}>{dragging && <span className="studio-drag badge">{copy.types[dragging]}</span>}</DragOverlay>
  </DndContext>
}
