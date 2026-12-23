"""Jupyter Server extension entry for Kuusi.

Registers the Kuusi AI websocket route. (TeX compile / SyncTeX handlers live in
Life_OS/academic-toolkit, `server/tex_compile/`.)
"""

from __future__ import annotations

import importlib.util
import inspect
import json
import sys

from jupyter_server.base.handlers import JupyterHandler
from jupyter_server.utils import url_path_join


class KuusiEnvInfoHandler(JupyterHandler):
    """Read-only: the Python executable running this Jupyter server.

    Lets the frontend build an unambiguous upgrade command (`<this> -m pip
    install -U jupyterlab-kuusi`) instead of relying on whatever `pip`
    resolves to in the terminal the command runs in, which may be a
    different environment (conda base vs. an activated env, etc.)."""

    def get(self) -> None:
        # Whether this interpreter has pip: a uv-created venv does not, so
        # `<python> -m pip` would fail there and the panel must say `uv pip`.
        self.finish(
            json.dumps(
                {
                    "executable": sys.executable,
                    "hasPip": importlib.util.find_spec("pip") is not None,
                }
            )
        )


def _guard_agent_contents_save(serverapp) -> None:
    """Block JupyterLab Contents API from overwriting `.agent` ZIPs.

    The document model is a path handle only (fileFormat null / empty body). Lab
    Cmd+S or a checkpoint must not replace the real bundle with an empty file;
    saves go through the Kuusi AI websocket pack path instead — but only once
    the `.agent` file actually exists. The launcher's "AI Agent" entry creates
    a brand-new `.agent` via `contents.newUntitled()` -> `save()`; guarding
    that first save too means the placeholder file is never written, and the
    launcher's subsequent open fails with "No such file or directory".

    `ContentsManager` is sync by default (`FileContentsManager`) but async
    when `AsyncFileContentsManager` is configured, so this installs a wrapper
    matching whichever `save` the manager already has.
    """
    cm = getattr(serverapp, "contents_manager", None)
    if cm is None or getattr(cm, "_kuusi_agent_save_guard", False):
        return
    orig_save = cm.save

    def _is_agent_path(path: str) -> bool:
        return path.endswith(".agent")

    if inspect.iscoroutinefunction(orig_save):

        async def save(model, path=""):  # type: ignore[no-untyped-def]
            agent_path = (path or (model or {}).get("path") or "").strip("/")
            if _is_agent_path(agent_path) and await cm.file_exists(agent_path):
                serverapp.log.debug(
                    "jupyterlab-kuusi: ignoring Contents save for %s (owned by AI session)",
                    agent_path,
                )
                return await cm.get(agent_path, content=False)
            return await orig_save(model, path)

    else:

        def save(model, path=""):  # type: ignore[no-untyped-def]
            agent_path = (path or (model or {}).get("path") or "").strip("/")
            if _is_agent_path(agent_path) and cm.file_exists(agent_path):
                serverapp.log.debug(
                    "jupyterlab-kuusi: ignoring Contents save for %s (owned by AI session)",
                    agent_path,
                )
                return cm.get(agent_path, content=False)
            return orig_save(model, path)

    cm.save = save  # type: ignore[method-assign]
    cm._kuusi_agent_save_guard = True  # type: ignore[attr-defined]


def _load_jupyter_server_extension(serverapp) -> None:
    web_app = serverapp.web_app
    base_url = web_app.settings["base_url"]
    route = url_path_join(base_url, "kuusi-ai", "session")
    manifest_route = url_path_join(base_url, "kuusi-ai", "manifest")
    agents_route = url_path_join(base_url, "kuusi-ai", "agents")
    env_info_route = url_path_join(base_url, "kuusi", "env-info")
    web_app.add_handlers(".*$", [(env_info_route, KuusiEnvInfoHandler)])

    try:
        from .ai.handlers import (
            KuusiAiAgentsHandler,
            KuusiAiChatHandler,
            KuusiAiManifestHandler,
        )
    except Exception:  # noqa: BLE001 — AI glue is optional; never block server start
        serverapp.log.warning("jupyterlab-kuusi: Kuusi AI handlers unavailable", exc_info=True)
    else:
        web_app.add_handlers(".*$", [
            (route, KuusiAiChatHandler),
            (manifest_route, KuusiAiManifestHandler),
            (agents_route, KuusiAiAgentsHandler),
        ])
        serverapp.log.info("jupyterlab-kuusi: Kuusi AI websocket at %s", route)

    try:
        _guard_agent_contents_save(serverapp)
    except Exception:  # noqa: BLE001
        serverapp.log.warning("jupyterlab-kuusi: could not guard .agent Contents saves", exc_info=True)

    serverapp.log.info("jupyterlab-kuusi: server extension loaded")
