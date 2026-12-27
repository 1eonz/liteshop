"""开店命令。仅从启用隐藏输入的本机终端读取口令，禁止通过参数、标准输入重定向或日志传递。"""

import argparse
import asyncio
import getpass
import sys
import warnings

from qihe.core.config import Settings
from qihe.core.errors import ApiError
from qihe.services.provision import open_shop


def main(config: Settings | None = None, args_list: list[str] | None = None) -> None:
    """由维护人确认店号、店主和独立随机口令；失败只输出固定提示，不展开数据库异常。"""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--code", required=True)
    parser.add_argument("--name", required=True)
    parser.add_argument("--owner", required=True)
    args = parser.parse_args(args_list)
    if not sys.stdin.isatty():
        raise SystemExit("请从本机交互终端开店")
    with warnings.catch_warnings():
        warnings.simplefilter("error", getpass.GetPassWarning)
        password = getpass.getpass(
            "请输入本店独立生成的随机口令（至少 12 个字符、最多 72 个 UTF-8 字节）"
        )
        if password != getpass.getpass("请再次输入"):
            raise SystemExit("两次输入不一致")
    try:
        asyncio.run(
            open_shop(config or Settings.load(), args.code, args.name, args.owner, password)
        )
    except (ValueError, ApiError):
        raise SystemExit("开店未完成，请核对是否重复、门店所属渠道和输入要求") from None
    except Exception:
        raise SystemExit("请核对迁移和数据库状态，未确认成功前请先查原店号") from None
    print("开店成功。请登录运营台登记本店经营资料。")


if __name__ == "__main__":
    main()
