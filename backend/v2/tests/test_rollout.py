"""本机发布脚本的拒绝分支。替换 Docker 调用，只在测试临时目录写入合成登记记录。"""

import io
import tarfile
from dataclasses import replace
from pathlib import Path

import pytest

from qihe.core.deployment import SCHEMA_HEAD
from tools.rollout import activation, images
from tools.rollout.machine import Machine, initialize, location
from tools.rollout.recovery import definition


@pytest.fixture
def machine(tmp_path: Path) -> Machine:
    """独立创建一份 DRILL 配置，避免单测误用开发者正在运行的演练实例。"""
    folder = location(tmp_path, "snapshot", False)
    initialize(folder, 18140)
    return Machine.load(folder, False)


def test_exact_enum_equivalence() -> None:
    """仅容许 PostgreSQL 16 在恢复时将枚举数组整体转换改写成逐项转换。"""
    before = "CHECK (((status)::text = ANY ((ARRAY['PAID'::character varying, 'SHIPPED'::character varying])::text[])))"
    after = "CHECK (((status)::text = ANY (ARRAY[('PAID'::character varying)::text, ('SHIPPED'::character varying)::text])))"
    assert definition(before) == definition(after)
    for wrong in (
        after.replace("PAID", "UNPAID"),
        after.replace("=", "<>"),
        after.replace("status", "other"),
        after.replace("::text", "::int"),
        after.replace(", ('SHIPPED'::character varying)::text", ""),
    ):
        assert definition(before) != definition(wrong)
    assert definition("CHECK (physical >= locked)") != definition("CHECK (physical > locked)")


def test_context_only_packages_required_files(tmp_path: Path) -> None:
    """无论工作区是否存在环境文件、测试报告和旧版工程，构建包只允许白名单源码与运行依赖。"""
    for drill in (True, False):
        data = io.BytesIO()
        images.context(data, tmp_path, drill)
        with tarfile.open(fileobj=data, mode="r") as archive:
            names = archive.getnames()
            assert "src/docs/api-contracts/v2/openapi.yaml" in names
            assert "src/backend/v2/tools/open_shop.py" in names
            assert ("src/backend/v2/tools/seed.py" in names) == drill
            for forbidden in (
                ".env",
                ".pem",
                ".key",
                "/tests/",
                "__pycache__",
                "/v1/",
                "/node_modules/",
            ):
                assert all(forbidden not in entry for entry in names)
            requirements = archive.extractfile("requirements.txt")
            assert requirements and b"pytest" not in requirements.read()


def test_unregistered_or_changed_images(machine: Machine, monkeypatch: pytest.MonkeyPatch) -> None:
    """拒绝未知标签、不同环境、旧表结构和被同名标签替换的镜像。"""
    with pytest.raises(ValueError, match="未在本机登记"):
        images.registered(machine, "r1")
    with pytest.raises(ValueError):
        machine.image("latest")
    expected = "sha256:" + "0" * 64
    (machine.folder / "r1.id").write_text(expected, encoding="ascii")

    def inspect(*args: str) -> str:
        """模拟 Docker 的结构化检查结果，不访问任何守护进程。"""
        return result

    monkeypatch.setattr(images, "docker", inspect)
    result = f"{expected} r1 DRILL {SCHEMA_HEAD}"
    assert images.registered(machine, "r1") == expected
    for invalid in (
        f"{expected} r1 RELEASE {SCHEMA_HEAD}",
        f"{expected} r1 DRILL qihe_0004",
        f"{expected} r2 DRILL {SCHEMA_HEAD}",
        f"sha256:{'1' * 64} r1 DRILL {SCHEMA_HEAD}",
    ):
        result = invalid
        with pytest.raises(ValueError):
            images.registered(machine, "r1")


def test_interrupted_switch_recovers_last_healthy(
    machine: Machine, monkeypatch: pytest.MonkeyPatch
) -> None:
    """第一次切换失败时只有一条生效记录，仍能恢复已停的旧服务，健康运行时才退到上一版。"""
    monkeypatch.setattr(activation, "registered", lambda *_: "first")
    for state in (("", "stopped"), ("second", "healthy"), ("first", "unhealthy")):
        monkeypatch.setattr(activation, "running", lambda *_, current=state: current)
        assert activation.rollback_target(machine, ["r1"]) == "r1"
    monkeypatch.setattr(activation, "running", lambda *_: ("first", "healthy"))
    with pytest.raises(ValueError):
        activation.rollback_target(machine, ["r1"])
    assert activation.rollback_target(machine, ["r1", "r2"]) == "r1"


def test_no_migration_or_activation_on_failure(
    machine: Machine, monkeypatch: pytest.MonkeyPatch
) -> None:
    """只要版本不允许、原库丢失或副本校验失败，就不能运行迁移、替换容器或追加新生效记录。"""
    (machine.folder / "00000001.active").write_text("r1", encoding="ascii")
    calls: list[tuple[str, ...]] = []

    def compose(self: Machine, tag: str, *args: str) -> str:
        """只记录动作，禁止访问真实 Docker。"""
        calls.append(args)
        return ""

    def reject(*args: object, **options: object) -> None:
        """模拟归档不完整或内容不匹配，后续不得继续。"""
        raise RuntimeError("副本不同")

    monkeypatch.setattr(Machine, "compose", compose)
    monkeypatch.setattr(activation, "registered", lambda *_: "first")
    monkeypatch.setattr(activation, "running", lambda *_: ("", "stopped"))
    monkeypatch.setattr(activation, "revision", lambda *_: "")
    with pytest.raises(RuntimeError, match="原库"):
        activation.activate(machine, "r2", rollback=False)
    monkeypatch.setattr(activation, "revision", lambda *_: "qihe_0004")
    with pytest.raises(RuntimeError, match="兼容"):
        activation.activate(machine, "r1", rollback=True)
    monkeypatch.setattr(activation, "backup", lambda *_: "snapshot")
    monkeypatch.setattr(activation, "restore", reject)
    with pytest.raises(RuntimeError, match="副本"):
        activation.activate(machine, "r2", rollback=False)
    assert activation.history(machine.folder) == ["r1"]
    assert all("migrate" not in call and "--force-recreate" not in call for call in calls)


def test_incomplete_shop_list_keeps_service(
    machine: Machine, monkeypatch: pytest.MonkeyPatch
) -> None:
    """发布清单漏店时必须在旧服务停用前退出，保留买家查单和售后。"""
    configured = replace(
        machine,
        config=replace(machine.config, profile="RELEASE", values={"STOREFRONT_SHOP_CODE": "a"}),
    )
    calls: list[tuple[str, ...]] = []

    def compose(self: Machine, tag: str, *args: str) -> str:
        """仅记录本次编排的步骤。"""
        calls.append(args)
        return ""

    monkeypatch.setattr(Machine, "compose", compose)
    monkeypatch.setattr(activation, "registered", lambda *_: "first")
    monkeypatch.setattr(activation, "revision", lambda *_: SCHEMA_HEAD)
    monkeypatch.setattr(activation, "sql", lambda *_: "a\nb")
    with pytest.raises(RuntimeError, match="遗漏"):
        activation.activate(configured, "r2", rollback=False)
    assert all("stop" not in call for call in calls)
