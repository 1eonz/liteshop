/** 店主团队管理入口。按页查询成员，写入后更新本页，账号属性不写入路由。 */
import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { StaffResponse } from '@liteshop/shared-types'
import Button from '../../components/Button'
import LoadBoundary from '../../components/LoadBoundary'
import Notice from '../../components/Notice'
import PageHeader from '../../components/PageHeader'
import Pagination from '../../components/Pagination'
import Table from '../../components/Table'
import usePagination from '../../hooks/usePagination'
import { common } from '../../i18n/common'
import { roleName } from '../../i18n/status'
import { teamService } from '../../services/team'
import StaffDialog from './components/StaffDialog'
import { copy } from './copy'

/** 店主行只读，改本人密码使用所有岗位共用的顶栏入口。 */
export default function TeamPage() {
  const paging = usePagination()
  const params = { page: paging.page, size: paging.size }
  const team = useQuery({ queryKey: ['team', params], queryFn: () => teamService.list(params) })
  const [editing, setEditing] = useState<StaffResponse | 'new'>()
  const [message, setMessage] = useState('')

  /** 保存后关闭表单以释放密码，再拉取服务端成员状态和版本。 */
  function saved() {
    setMessage(editing === 'new' ? copy.created : copy.updated)
    setEditing(undefined)
    void team.refetch()
  }

  return (
    <>
      <PageHeader title={common.routes.team} description={copy.intro}
        refreshing={team.isFetching} onRefresh={() => void team.refetch()} />
      <section className="surface">
        <div className="toolbar">
          <Notice tone="success">{message}</Notice>
          <Button variant="primary" onClick={() => setEditing('new')}>{copy.add}</Button>
        </div>
        <LoadBoundary query={team}>{data => <>
          <Table label={common.routes.team} actionColumn>
            <thead><tr><th>{copy.account}</th><th>{copy.role}</th><th>{copy.status}</th><th>{common.action}</th></tr></thead>
            <tbody>{data.list.map(staff => <tr key={staff.id}>
              <td>{staff.username}</td><td>{roleName[staff.position]}</td>
              <td><span className="badge" data-tone={staff.active ? undefined : 'quiet'}>
                {staff.active ? copy.active : copy.disabled}
              </span></td>
              <td>{staff.position === 'OWNER' ? copy.owner :
                <Button variant="text" onClick={() => setEditing(staff)}>{copy.edit}</Button>}</td>
            </tr>)}</tbody>
          </Table>
          <Pagination paging={paging} total={data.total} />
        </>}</LoadBoundary>
      </section>
      {editing && <StaffDialog staff={editing === 'new' ? undefined : editing}
        onClose={() => setEditing(undefined)} onSaved={saved} />}
    </>
  )
}
