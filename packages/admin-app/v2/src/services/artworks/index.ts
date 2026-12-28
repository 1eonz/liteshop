/** 素材库只管理本店上传的商品图。随包素材由宿主按构建环境单独提供。 */
import type { ArtworkCreate, Department } from '@liteshop/shared-types'
import { request, writeHeader } from '../http'

export const artworkService = {
  /** 每页最多六张，限制单次传输及解码的图片总量。 */
  list: (department: Department, page: number) =>
    request('listArtworks', { query: { department, page, size: 6 } }),
  /** 仅接受校验通过的原图，服务端返回独立编号和清理元数据后的缩略图。 */
  upload: (body: ArtworkCreate, id: string) =>
    request('uploadArtwork', { body, header: writeHeader(id) }),
  /** 停用前由服务端在同店锁内核对当前引用。 */
  archive: (imageKey: string, id: string) =>
    request('archiveArtwork', { path: { imageKey }, header: writeHeader(id) }),
}
