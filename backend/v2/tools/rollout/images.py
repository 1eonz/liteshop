"""用显式文件清单构建本机镜像，按不可覆盖的登记 ID 核实切换与回退目标。"""

import io
import re
import tarfile
import tempfile
from pathlib import Path
from typing import IO

from qihe.core.config import ROOT
from qihe.core.deployment import SCHEMA_HEAD
from tools.rollout.machine import OPS, Machine, docker

# 维护命令与迁移用到的 Python 模块。容器不包含宿主机单测、CLI 调度、基准数据或环境文件。
_MODULES = (
    "__init__",
    "hosted",
    "migration",
    "open_shop",
    "rollout/__init__",
    "rollout/recovery",
)


def context(output: IO[bytes], wheelhouse: Path, drill: bool) -> None:
    """只打包运行源码、迁移、契约与离线依赖。运行时依赖以锁文件中开发工具分隔行之前为准。"""
    requirements = (ROOT / "requirements.txt").read_text("utf-8")
    runtime, marker, _ = requirements.partition("# 仅本机验证使用")
    if not marker or not wheelhouse.is_dir():
        raise ValueError("请核对现有依赖和离线 wheel 目录")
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
