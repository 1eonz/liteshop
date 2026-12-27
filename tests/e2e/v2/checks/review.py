"""只读检查 v2 服务端与本机验收工具。使用语法树，避免把示例文字和注释误当作真实导入。"""

import ast
import re
from pathlib import Path

SUITE = Path(__file__).resolve().parents[1]
BACKEND = SUITE.parents[2] / "backend" / "v2"
LAYERS = {
    "api": {"repositories", "models"},
    "services": {"models", "api"},
    "repositories": {"api", "services"},
    "models": {"api", "services", "repositories"},
    "schemas": {"models", "api", "services", "repositories"},
}


def inspect_file(file: Path, errors: list[str]) -> int:
    """按实际模块位置核对中文职责、分层和异常处理。只报告相对位置与固定原因。"""
    module = ast.parse(file.read_text(encoding="utf-8-sig"), filename=file.name)
    owner = BACKEND if file.is_relative_to(BACKEND) else SUITE
    path = file.relative_to(owner)
    layer = path.parts[1] if path.parts[0] == "qihe" else ""
    count = 0
    for node in ast.walk(module):
        location = f"{path.as_posix()}:{getattr(node, 'lineno', 1)}"
        if isinstance(
            node, (ast.Module, ast.ClassDef, ast.FunctionDef, ast.AsyncFunctionDef)
        ):
            count += 1
            if not re.search(r"[\u3400-\u9fff]", ast.get_docstring(node) or ""):
                errors.append(location + " 缺中文说明")
        if (
            isinstance(node, ast.ExceptHandler)
            and len(node.body) == 1
            and isinstance(node.body[0], ast.Pass)
        ):
            errors.append(location + " 不应静默跳过异常")
        if isinstance(node, ast.ImportFrom):
            base = list(path.parts[: -node.level]) if node.level else []
            prefix = base + (node.module or "").split(".") if node.module else base
            imports = [prefix + [item.name] for item in node.names]
        elif isinstance(node, ast.Import):
            imports = [item.name.split(".") for item in node.names]
        else:
            continue
        for parts in imports:
            if parts[:1] in (["app"], ["backend"]):
                errors.append(location + " 不应导入旧应用")
            if (
                len(parts) > 1
                and parts[0] == "qihe"
                and parts[1] in LAYERS.get(layer, set())
            ):
                errors.append(location + " 跨层导入")
    return count


def main() -> None:
    """分目录枚举自有代码，空目录或缺失目录不能因为零违规而误报通过。"""
    files = []
    for name in ("qihe", "tools", "tests", "migrations"):
        sources = list((BACKEND / name).rglob("*.py"))
        if not sources:
            raise SystemExit("缺少本机服务端源码")
        files.extend(sources)
    files.extend([SUITE / "support" / "sandbox.py", Path(__file__)])
    errors: list[str] = []
    count = sum(inspect_file(path, errors) for path in files)
    print(f"Python 自有文件 {len(files)}，模块与具名声明 {count}")
    if errors:
        raise SystemExit("\n".join(errors))


if __name__ == "__main__":
    main()
