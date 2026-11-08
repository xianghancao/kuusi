"""Jupyter Server extension entry for Kuusi.

Registers the Kuusi AI websocket route. (TeX compile / SyncTeX handlers live in
Life_OS/academic-toolkit, `server/tex_compile/`.)
"""

from __future__ import annotations

from jupyter_server.utils import url_path_join


def _guard_agent_contents_save(serverapp) -> None:
    """Block JupyterLab Contents API from overwriting `.agent` ZIPs.

    The document model is a path handle only (fileFormat null / empty body). Lab
    Cmd+S or a checkpoint must not replace the real bundle with an empty file;
    saves go through the Kuusi AI websocket pack path instead.
    """
    cm = getattr(serverapp, "contents_manager", None)
    if cm is None or getattr(cm, "_kuusi_agent_save_guard", False):
        return
    orig_save = cm.save

    def save(model, path=""):  # type: ignore[no-untyped-def]
        agent_path = (path or (model or {}).get("path") or "").strip("/")
        if agent_path.endswith(".agent"):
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

    try:
        from .ai.handlers import KuusiAiChatHandler
    except Exception:  # noqa: BLE001 — AI glue is optional; never block server start
        serverapp.log.warning("jupyterlab-kuusi: Kuusi AI handlers unavailable", exc_info=True)
    else:
        web_app.add_handlers(".*$", [(route, KuusiAiChatHandler)])
        serverapp.log.info("jupyterlab-kuusi: Kuusi AI websocket at %s", route)

    try:
        _guard_agent_contents_save(serverapp)
    except Exception:  # noqa: BLE001
        serverapp.log.warning("jupyterlab-kuusi: could not guard .agent Contents saves", exc_info=True)

    serverapp.log.info("jupyterlab-kuusi: server extension loaded")
