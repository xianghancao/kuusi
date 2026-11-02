"""Jupyter Server extension entry for Kuusi.

Registers the Kuusi AI websocket route. (TeX compile / SyncTeX handlers live in
Life_OS/academic-toolkit, `server/tex_compile/`.)
"""

from __future__ import annotations

from jupyter_server.utils import url_path_join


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

    serverapp.log.info("jupyterlab-kuusi: server extension loaded")
