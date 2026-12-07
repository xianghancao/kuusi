#!/usr/bin/env python3
"""Generate docs/settings-reference.md from the settings schemas.

The schemas in ``packages/jupyterlab-kuusi/schema/`` are the source of truth for
every Kuusi setting (name, type, allowed values, range, default). This script
turns them into one readable page so people and AI assistants do not have to
read raw JSON. Run it after changing a schema:

    python3 packages/jupyterlab-kuusi/scripts/gen_settings_reference.py

It only reads the schemas and writes the one Markdown file.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[3]
SCHEMA_DIR = ROOT / "packages" / "jupyterlab-kuusi" / "schema"
OUT = ROOT / "docs" / "settings-reference.md"

# Order the sections the way people meet the views.
ORDER = ["article", "book", "markdown-slides", "card", "plugin", "markdown-preview", "default-openers"]

HEADING = {
    "article": "Article",
    "book": "Book",
    "markdown-slides": "Slides",
    "card": "Card",
    "plugin": "Mind Map",
    "markdown-preview": "Markdown preview and editor",
    "default-openers": "Kuusi Settings (default openers, notebook colours, auto reload)",
}


def cell(text: Any) -> str:
    """One Markdown table cell: no pipes, no line breaks."""
    return str(text).replace("|", "\\|").replace("\n", " ").strip()


def resolve(node: dict[str, Any], defs: dict[str, Any]) -> dict[str, Any]:
    ref = node.get("$ref")
    if isinstance(ref, str) and ref.startswith("#/definitions/"):
        return {**defs.get(ref.rsplit("/", 1)[-1], {}), **{k: v for k, v in node.items() if k != "$ref"}}
    return node


def type_text(node: dict[str, Any]) -> str:
    kind = node.get("type", "")
    if "enum" in node:
        values = ", ".join(f"`{v}`" if v != "" else "`\"\"`" for v in node["enum"])
        return f"one of {values}"
    if kind in ("number", "integer"):
        lo, hi = node.get("minimum"), node.get("maximum")
        if lo is not None and hi is not None:
            return f"{kind}, {lo} to {hi}"
        return str(kind)
    if kind == "array":
        item = node.get("items", {})
        if isinstance(item, dict) and "enum" in item:
            values = ", ".join(f"`{v}`" for v in item["enum"])
            return f"list of {values}"
        return "list"
    if kind == "string" and node.get("default", None) == "":
        return "string (empty = automatic)"
    return str(kind) if kind else ""


def default_text(node: dict[str, Any]) -> str:
    if "default" not in node:
        return ""
    value = node["default"]
    if value == "":
        return "`\"\"`"
    if isinstance(value, (dict, list)):
        return "see below" if isinstance(value, dict) and value else f"`{json.dumps(value, ensure_ascii=False)}`"
    return f"`{json.dumps(value, ensure_ascii=False)}`"


def describe(node: dict[str, Any]) -> str:
    parts = [node.get("title", ""), node.get("description", "")]
    return cell(" — ".join(p for p in parts if p))


def flatten(
    props: dict[str, Any], defs: dict[str, Any], prefix: str = "", depth: int = 0
) -> list[tuple[str, dict[str, Any]]]:
    """Rows for a properties object; nested objects are expanded two levels."""
    rows: list[tuple[str, dict[str, Any]]] = []
    for name, raw in props.items():
        node = resolve(raw, defs)
        path = f"{prefix}{name}"
        if node.get("type") == "object" and "properties" in node and depth < 2:
            rows.append((path, node))
            rows.extend(flatten(node["properties"], defs, f"{path}.", depth + 1))
        else:
            rows.append((path, node))
    return rows


def section(stem: str, schema: dict[str, Any]) -> list[str]:
    defs = schema.get("definitions", {})
    props = schema.get("properties", {})
    lines = [f"## {HEADING.get(stem, stem)}", ""]
    lines.append(f"- **Settings id:** `jupyterlab-kuusi:{stem}`")
    lines.append(
        f"- **User file:** `~/.jupyter/lab/user-settings/jupyterlab-kuusi/{stem}.jupyterlab-settings`"
    )
    if schema.get("description"):
        lines.append(f"- **About:** {cell(schema['description'])}")
    lines += ["", "| Setting | Values | Default | Description |", "|---|---|---|---|"]
    for path, node in flatten(props, defs):
        if path == "toolbar":
            continue  # toolbar item lists are configured through JupyterLab, not here
        lines.append(
            f"| `{path}` | {cell(type_text(node))} | {default_text(node)} | {describe(node)} |"
        )
    lines.append("")
    return lines


def main() -> None:
    lines = [
        "# Kuusi settings reference",
        "",
        "> Generated from `packages/jupyterlab-kuusi/schema/*.json` by",
        "> `packages/jupyterlab-kuusi/scripts/gen_settings_reference.py`. Do not edit by hand.",
        "",
        "Kuusi settings are ordinary JupyterLab settings. Change them from the Kuusi menus,",
        "from **Settings → Settings Editor**, or by editing the user file named in each section",
        "(a JSON object with only the keys you want to change). Values outside the allowed",
        "range or list are corrected to the default when the settings are read.",
        "",
        "Settings belong to the user and the view, **not to a document**: the same file looks",
        "different on a machine with different settings.",
        "",
    ]
    for stem in ORDER:
        path = SCHEMA_DIR / f"{stem}.json"
        if path.exists():
            lines += section(stem, json.loads(path.read_text(encoding="utf-8")))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text("\n".join(lines).rstrip() + "\n", encoding="utf-8")
    print(f"wrote {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
