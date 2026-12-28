"""商城草稿、发布快照与操作的契约。仅接受当前客户端已编译的布局，不接收脚本和交易数据。"""

from typing import Annotated, Literal, Self

from pydantic import AfterValidator, BeforeValidator, Field, StringConstraints, model_validator

from qihe.schemas.common import Input, Output, Revision


def _integer(value: object) -> int:
    """字面量校验前排除 True、1.0 等与整数相等的值，避免跨端解释不一致。"""
    if not isinstance(value, int) or isinstance(value, bool):
        raise ValueError("配置项要求整数")
    return value


class StoreBanner(Input):
    """图片及点击目标均用枚举。公示、类目权限和价格由展示渠道实时读取。"""

    art: Literal["RITUAL", "CARE", "HEALTH"]
    target: Literal["DAILY", "CATALOG", "GUIDE"]


class _Block(Input):
    """页内组件编号和当前版本。引入新版本时保留历史判读，禁止猜测未知版本的行为。"""

    id: int = Field(strict=True, ge=1, le=2147483647)
    version: Annotated[Literal[1], BeforeValidator(_integer)]
    preset: Literal["PLAIN", "TINT"]


class SearchBlock(_Block):
    """搜索按钮仅选择占位文字，与实际买家关键词分开。"""

    type: Literal["SEARCH"]
    hint: Literal["PRODUCT", "KEYWORD"]


class CarouselBlock(_Block):
    """轮播帧按原顺序渲染，间隔为毫秒，必须使用客户端支持的三档之一。"""

    type: Literal["CAROUSEL"]
    slides: list[StoreBanner] = Field(min_length=2, max_length=5)
    interval_ms: Annotated[Literal[3000, 5000, 8000], BeforeValidator(_integer)]


class ProductGridBlock(_Block):
    """仅决定商品来源和网格尺寸，不允许配置具体受限商品、价格或购买资格。"""

    type: Literal["PRODUCT_GRID"]
    source: Literal["FEATURED", "DAILY"]
    count: Annotated[Literal[2, 4, 6, 8], BeforeValidator(_integer)]
    columns: Annotated[Literal[1, 2], BeforeValidator(_integer)]


class ImageAdBlock(_Block):
    """单张广告使用和轮播相同的素材与跳转白名单。"""

    type: Literal["IMAGE_AD"]
    banner: StoreBanner


class SpacerBlock(_Block):
    """辅助空白只允许三档主题间距，不能指定绝对位置或遮挡经营公示。"""

    type: Literal["SPACER"]
    size: Literal["SMALL", "MEDIUM", "LARGE"]


# 分类型检查必需字段及额外属性，任意一块不合法时拒绝整份提交。
type StoreBlock = Annotated[
    SearchBlock | CarouselBlock | ProductGridBlock | ImageAdBlock | SpacerBlock,
    Field(discriminator="type"),
]


def _layout(blocks: list[StoreBlock]) -> list[StoreBlock]:
    """同页编号必须唯一，每页限制搜索入口及需要实时请求商品的网格个数。"""
    if len({block.id for block in blocks}) != len(blocks):
        raise ValueError("页内组件编号重复")
    if sum(block.type == "SEARCH" for block in blocks) > 1:
        raise ValueError("每页最多一个搜索框")
    if sum(block.type == "PRODUCT_GRID" for block in blocks) > 3:
        raise ValueError("每页最多三个商品网格")
    return blocks


# 限制单次文档体积。空数组可以保存为草稿，必须在发布前补充内容。
type StoreLayout = Annotated[list[StoreBlock], Field(max_length=20), AfterValidator(_layout)]
type PageName = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=32)
]


class StoreDraft(Output):
    """仅管理端可见页面名称，pageId 由本店新建成功后的装修修订号分配。"""

    page_id: Revision
    name: PageName
    components: StoreLayout


class StoreHome(Output):
    """快照只能包含页面号、生效时的修订号和已校验布局。读取旧快照时也要复核。"""

    page_id: Revision
    revision: Revision
    components: StoreLayout

    @model_validator(mode="after")
    def visible(self) -> Self:
        """无实际内容的快照按不可展示处理，避免访客进入空白页。"""
        if not any(block.type != "SPACER" for block in self.components):
            raise ValueError("发布前请添加非空白组件")
        return self


class StorePagesResponse(Output):
    """当前经营工作区的整店装修状态，业务修订号与门店营业开关版本独立。"""

    revision: Revision
    pages: list[StoreDraft] = Field(max_length=20)
    published: StoreHome | None
    previous: StoreHome | None


class StorePagesUpdate(Input):
    """每次只接受一个动作，发布直接复制已保存草稿，不能夹带新布局。"""

    revision: Revision
    action: Literal["CREATE", "SAVE", "PUBLISH", "DELETE", "WITHDRAW", "RESTORE"]
    page_id: Revision | None = None
    name: PageName | None = None
    components: StoreLayout | None = None

    @model_validator(mode="after")
    def exact_fields(self) -> Self:
        """同时核查显式字段集合和空值，防止遗漏必需字段或给其他操作附带 null。"""
        expected = {"revision", "action"}
        if self.action in ("SAVE", "PUBLISH", "DELETE"):
            expected.add("page_id")
        if self.action in ("CREATE", "SAVE"):
            expected.update(("name", "components"))
        if self.model_fields_set != expected or any(getattr(self, key) is None for key in expected):
            raise ValueError("动作与提交字段不匹配")
        return self
