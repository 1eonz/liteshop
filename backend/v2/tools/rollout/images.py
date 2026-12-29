"""用显式文件清单构建本机镜像，按不可覆盖的登记 ID 核实切换与回退目标。"""

import io
import re
import tarfile
import tempfile
import zipfile
from pathlib import Path
from typing import IO

from qihe.core.config import ROOT
from qihe.core.deployment import SCHEMA_HEAD
from tools.rollout.machine import OPS, Machine, docker, local_engine

# 维护命令与迁移用到的 Python 模块。容器不包含宿主机单测、CLI 调度、基准数据或环境文件。
_MODULES = (
    "__init__",
    "hosted",
    "migration",
    "open_shop",
    "rollout/__init__",
    "rollout/recovery",
)


def _runtime_requirements() -> str:
    """检查与打包均按同一分隔行截取运行依赖，防止遗漏锁定版本或误要求安装开发工具。"""
    requirements = (ROOT / "requirements.txt").read_text("utf-8")
    runtime, marker, _ = requirements.partition("# 仅本机验证使用")
    if not marker:
        raise ValueError("请核对运行依赖清单的开发工具分隔行")
    return runtime


def _package(name: str) -> str:
    """按 Python 包名规则统一大小写和连接符，兼容 python-jose 对应的 python_jose 文件名。"""
    return re.sub(r"[-_.]+", "-", name).lower()


def _candidate(path: Path) -> tuple[str, str] | None:
    """筛掉空包、非 Linux 轮包与缺少元数据的归档。具体架构和 ABI 留给构建镜像中的 pip。"""
    fields = path.stem.split("-")
    if len(fields) not in (5, 6):
        return None
    name, version = fields[:2]
    if not any(tag == "any" or "linux" in tag for tag in fields[-1].split(".")):
        return None
    try:
        with zipfile.ZipFile(path) as wheel:
            prefix = f"{name}-{version}.dist-info/"
            for part in ("METADATA", "WHEEL"):
                if not wheel.getinfo(prefix + part).file_size:
                    return None
    except (KeyError, zipfile.BadZipFile):
        return None
    return _package(name), version


def check_wheels(wheelhouse: Path) -> int:
    """只读核对当前固定版本的直接运行依赖。不执行包代码，缺件一次列全，不回显私有路径。"""
    if not wheelhouse.is_dir():
        raise ValueError("请用 --wheels 指定已准备的离线 wheel 目录")
    available = set()
    for path in wheelhouse.glob("*.whl"):
        if path.is_symlink() or not path.is_file():
            raise ValueError("wheel 必须是本机普通文件")
        if candidate := _candidate(path):
            available.add(candidate)
    missing = []
    count = 0
    for line in _runtime_requirements().splitlines():
        pin = line.partition("#")[0].strip()
        if not pin:
            continue
        # 扩展选项会引入传递依赖，但不会改变主 wheel 的包名。
        match = re.fullmatch(r"([\w.-]+)(?:\[[\w.,-]+\])?==([\w.+-]+)", pin)
        if not match:
            raise ValueError("请按锁定版本核对运行依赖格式")
        count += 1
        if (_package(match[1]), match[2]) not in available:
            missing.append(pin)
    if not count:
        raise ValueError("运行依赖清单为空")
    if missing:
        raise ValueError("请补齐或更换对应版本的 Linux wheel：" + "、".join(missing))
    return count


def context(output: IO[bytes], wheelhouse: Path, drill: bool) -> None:
    """只打包运行源码、迁移、契约与离线依赖。运行时依赖以锁文件中开发工具分隔行之前为准。"""
    runtime = _runtime_requirements()
    if not wheelhouse.is_dir():
        raise ValueError("请核对离线 wheel 目录")
    with tarfile.open(fileobj=output, mode="w") as archive:
        content = runtime.encode()
        item = tarfile.TarInfo("requirements.txt")
        item.size = len(content)
        archive.addfile(item, io.BytesIO(content))
        files = [ROOT / "alembic.ini", *sorted((ROOT / "qihe").rglob("*.py"))]
        files.extend(sorted((ROOT / "migrations").rglob("*.py")))
        files.extend(ROOT / "tools" / f"{module}.py" for module in _MODULES)
        if drill:
            files.append(ROOT / "tools/seed.py")
        for path in files:
            if not path.is_file() or path.resolve() != path:
                raise ValueError("禁止通过链接向构建目录传入其他文件")
            archive.add(path, f"src/backend/v2/{path.relative_to(ROOT).as_posix()}")
        contract = "docs/api-contracts/v2/openapi.yaml"
        archive.add(ROOT.parents[1] / contract, "src/" + contract)
        archive.add(OPS / "Dockerfile", "Dockerfile")
        for wheel in sorted(wheelhouse.glob("*.whl")):
            if not wheel.is_file() or wheel.is_symlink():
                raise ValueError("wheel 必须是本机普通文件")
            archive.add(wheel, "wheels/" + wheel.name)
    output.seek(0)


def inspect(machine: Machine, tag: str) -> str:
    """读取本机镜像不可变 ID 和构建元数据。未知兼容版本、错误模式及挪用标签均拒绝。"""
    template = (
        '{{.Id}} {{index .Config.Labels "io.qihe.tag"}} '
        '{{index .Config.Labels "io.qihe.profile"}} {{index .Config.Labels "io.qihe.head"}}'
    )
    output = docker("image", "inspect", "--format", template, machine.image(tag))
    digest, _, metadata = output.partition(" ")
    if (
        not re.fullmatch("sha256:[a-f0-9]{64}", digest)
        or metadata != f"{tag} {machine.config.profile} {SCHEMA_HEAD}"
    ):
        raise ValueError("镜像与登记的环境或迁移版本不兼容")
    return digest


def registered(machine: Machine, tag: str) -> str:
    """核对构建时登记的不可变标识，不接受重新打标的同名镜像。"""
    machine.image(tag)
    record = machine.folder / f"{tag}.id"
    if not record.is_file():
        raise ValueError("请求的镜像未在本机登记")
    actual = inspect(machine, tag)
    if actual != record.read_text("ascii").strip():
        raise ValueError("镜像 ID 与原始登记不一致")
    return actual


def build(machine: Machine, tag: str, wheelhouse: Path) -> None:
    """构建只使用已存在的基础镜像与 Linux wheel。保留本机其他标签和所有登记记录。"""
    image = machine.image(tag)
    # 先找缺件，成功后仍须检查 Docker 是本机引擎，再执行任何镜像操作。
    check_wheels(wheelhouse)
    local_engine()
    record = machine.folder / f"{tag}.id"
    if record.exists() or docker("image", "ls", "-q", image):
        raise ValueError("镜像或登记已存在，请指定新标签")
    docker("image", "inspect", "--format", "{{.Id}}", "python:3.12-slim-bookworm")
    with tempfile.TemporaryFile(dir=machine.folder) as output:
        context(output, wheelhouse, machine.config.profile == "DRILL")
        docker(
            "build",
            "--network=none",
            "--pull=false",
            "--tag",
            image,
            "--build-arg",
            f"TAG={tag}",
            "--build-arg",
            f"PROFILE={machine.config.profile}",
            "--build-arg",
            f"SCHEMA_HEAD={SCHEMA_HEAD}",
            "-",
            source=output,
        )
    digest = inspect(machine, tag)
    with record.open("x", encoding="ascii") as stream:
        stream.write(digest + "\n")
