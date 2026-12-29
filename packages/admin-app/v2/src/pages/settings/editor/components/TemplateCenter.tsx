/** 模板中心只读本次查询，浏览时不写草稿；明确选用才把一份独立布局交给新画布。 */
import { useState } from 'react'
import { FilePlus2 } from 'lucide-react'
import type { StoreLayout, StorePagesResponse } from '@liteshop/shared-types'
import Button from '../../../../components/Button'
import Dialog from '../../../../components/Dialog'
import { editorCopy as copy } from '../copy'
import { templateBlocks, templateNames } from '../model'
import type { TemplateName } from '../model'
import StoreSample, { FixedShopArea } from './StoreSample'

/** 编辑器持有门店快照、写锁和脏稿状态，中心只选择来源，不代替编辑器提交。 */
interface TemplateCenterProps {
  shop: string
  data: StorePagesResponse
  dirty: boolean
  frozen: boolean
  onClose: () => void
  onUse: (blocks: StoreLayout) => void
}

/** 内置名称与数值页码分开处理。来源失效、达到页数上限或未保存时仍可查看和取消。 */
export default function TemplateCenter({ shop, data, dirty, frozen, onClose, onUse }: TemplateCenterProps) {
  const [source, setSource] = useState<TemplateName | number>('standard')
  const blocks = templateBlocks(data, source)
  const full = data.pages.length >= 20
  const disabled = dirty || frozen || full || !blocks

  /** 下拉框返回字符串。只允许已注册模板名和本店页面编号，不按用户输入构造外部来源。 */
  function selectSource(value: string) {
    const name = templateNames.find(item => item === value)
    if (name) return setSource(name)
    const page = data.pages.find(item => String(item.pageId) === value)
    if (page) setSource(page.pageId)
  }

  return <Dialog title={copy.center} onClose={onClose} wide>
    <div className="studio-center">
      <div className="stack">
        <label className="field">{copy.chooseTemplate}
          <select value={source} onChange={event => selectSource(event.target.value)}>
            <optgroup label={copy.builtIn}>
              {templateNames.map(name => <option key={name} value={name}>{copy.templateNames[name]}</option>)}
            </optgroup>
            {!!data.pages.length && <optgroup label={copy.drafts}>
              {data.pages.map(page => <option key={page.pageId} value={page.pageId}>{page.name}</option>)}
            </optgroup>}
          </select>
        </label>
        {blocks && <section className="stack" aria-live="polite">
          <h3>{blocks.length} {copy.count}</h3>
          {blocks.length > 0 && <ol className="studio-center-outline">
            {blocks.map((block, index) => <li key={block.id}>{index + 1}. {copy.types[block.type]}</li>)}
          </ol>}
        </section>}
        {!blocks && <p role="alert" className="risk">{copy.unavailableTemplate}</p>}
        {full && <p role="status">{copy.limitPages}</p>}
        {dirty && <p role="status">{copy.saveFirst}</p>}
        <div className="row">
          <Button variant="primary" disabled={disabled} onClick={() => {
            if (!disabled && blocks) onUse(blocks)
          }}><FilePlus2 aria-hidden />{copy.useTemplate}</Button>
          <Button onClick={onClose}>{copy.cancel}</Button>
        </div>
        <p className="muted">{copy.previewHelp}</p>
      </div>
      {blocks && <div className="studio-phone" key={source}>
        <FixedShopArea shop={shop} />
        {blocks.map(block => <div key={block.id} className="studio-block" data-preset={block.preset}>
          <StoreSample block={block} preview />
        </div>)}
      </div>}
    </div>
  </Dialog>
}
