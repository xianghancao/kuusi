"""Tests for the read-only workspace fs. Run: python3 jupyterlab_kuusi/ai/test_workspace_fs.py"""
from __future__ import annotations

import tempfile
from pathlib import Path

from workspace_fs import list_files, read_file  # type: ignore[import-not-found]


def _tree(d: Path) -> None:
    (d / "a.md").write_text("# A", encoding="utf-8")
    (d / "sub").mkdir()
    (d / "sub" / "b.py").write_text("print(1)", encoding="utf-8")
    (d / "private").mkdir()
    (d / "private" / "secret.key").write_text("TOPSECRET", encoding="utf-8")
    (d / ".git").mkdir()
    (d / ".git" / "config").write_text("x", encoding="utf-8")
    (d / "node_modules").mkdir()
    (d / "node_modules" / "dep.js").write_text("y", encoding="utf-8")


def test_list_skips_noise_and_sorts() -> None:
    with tempfile.TemporaryDirectory() as d:
        _tree(Path(d))
        assert list_files(d) == ["a.md", "private/secret.key", "sub/b.py"]


def test_list_applies_exclude_globs() -> None:
    with tempfile.TemporaryDirectory() as d:
        _tree(Path(d))
        assert list_files(d, exclude=["private/**"]) == ["a.md", "sub/b.py"]
        assert list_files(d, exclude=["**/*.key"]) == ["a.md", "sub/b.py"]


def test_read_file_ok() -> None:
    with tempfile.TemporaryDirectory() as d:
        _tree(Path(d))
        assert read_file(d, "sub/b.py") == "print(1)"


def test_read_respects_exclude() -> None:
    with tempfile.TemporaryDirectory() as d:
        _tree(Path(d))
        raised = False
        try:
            read_file(d, "private/secret.key", exclude=["**/*.key"])
        except PermissionError:
            raised = True
        assert raised, "excluded file must not be readable"


def test_read_rejects_escape() -> None:
    with tempfile.TemporaryDirectory() as d:
        _tree(Path(d))
        for bad in ["../outside.txt", "/etc/hosts", "sub/../../x"]:
            raised = False
            try:
                read_file(d, bad)
            except (ValueError, FileNotFoundError):
                raised = True
            assert raised, f"escape not rejected: {bad}"


def test_read_missing_raises() -> None:
    with tempfile.TemporaryDirectory() as d:
        _tree(Path(d))
        raised = False
        try:
            read_file(d, "nope.txt")
        except FileNotFoundError:
            raised = True
        assert raised


def test_read_truncates_large_file() -> None:
    with tempfile.TemporaryDirectory() as d:
        big = Path(d) / "big.txt"
        big.write_text("x" * 5000, encoding="utf-8")
        out = read_file(d, "big.txt", max_bytes=1000)
        assert out.startswith("x" * 1000)
        assert "truncated" in out


if __name__ == "__main__":
    fns = [v for k, v in sorted(globals().items()) if k.startswith("test_") and callable(v)]
    failed = 0
    for fn in fns:
        try:
            fn()
            print(f"✔ {fn.__name__}")
        except Exception as e:  # noqa: BLE001
            failed += 1
            print(f"✘ {fn.__name__}: {e!r}")
    print(f"\n{len(fns) - failed}/{len(fns)} passed")
    raise SystemExit(1 if failed else 0)
