# Working on Kuusi (notes for AI assistants and new contributors)

Kuusi is a JupyterLab extension: Article, Book, Slides and Mind Map views over Markdown
files and notebooks. Facts below were checked in the repository; run the commands before
trusting a claim that depends on the current state.

## Layout

| Path | What it is |
|---|---|
| `packages/kuusi-kernel/` | Mind Map logic (TypeScript, Node tests). |
| `packages/jupyterlab-kuusi/src/` | The extension. `style/` is its CSS, `schema/` its settings schemas. |
| `packages/jupyterlab-kuusi/jupyterlab_kuusi/` | The Python package: server extension, `locale/` catalogs, the built `labextension/` (git-ignored). |
| `packages/jupyterlab-kuusi/schema-src/fragments/typography.json` | Shared typography fields; `scripts/sync_typography_schema.py` copies them into the view schemas (runs inside `build:lib`). |
| `docs/` | `markdown-guide.md` (what Kuusi reads from a file), `settings-reference.md` (generated). |

## Build, install, test

- Install the working tree into the Python that runs JupyterLab, rebuilding the
  extension: `npm run jlab:install` (takes a minute or two; restart or reload JupyterLab).
- Type check: `cd packages/jupyterlab-kuusi && npx tsc -p tsconfig.json --noEmit`.
- Unit tests of the extension are `*.test.ts` files and are **not** part of `npm test`
  or CI. Run one with `npx tsx --test src/<file>.test.ts` from `packages/jupyterlab-kuusi`.
- `npm test` = version check + kernel tests + extension build check. CI (`ci.yml`) runs
  the same plus a Playwright smoke test. As of 2026-10-17 that smoke test
  ("JupyterLab smoke E2E", waits for `example.ipynb` in the file browser) already fails
  on `main`, so a red E2E alone is not proof that a change broke something.
- Regenerate the settings reference after a schema change:
  `python3 packages/jupyterlab-kuusi/scripts/gen_settings_reference.py`.
- Do not commit build output (`lib/`, `dist/`, `labextension/`); they are git-ignored.

## Testing in a browser: never touch the real settings

A JupyterLab started with its default directories reads and **writes** the user's real
settings (`~/.jupyter/lab/user-settings/`). Writing through the settings API there
overwrites the user's files (this has happened once, to `article` and `default-openers`).
Always start a test server with its own directories:

```
JUPYTERLAB_SETTINGS_DIR=/tmp/kuusi-set JUPYTERLAB_WORKSPACES_DIR=/tmp/kuusi-ws \
  jupyter lab --no-browser --port 8899 --IdentityProvider.token=kt --ServerApp.root_dir=/tmp/kuusi-nb
```

Use a scratch directory with copies of the files you test.

Single-document mode is a separate code path: open `/doc/tree/<file>` instead of
`/lab/tree/<file>`.

## Translations

- UI strings go through `t.__("English text")` in `src/kuusiI18n.ts`. Chinese lives in
  `src/locale/zhCN.ts` (a generated file) and the catalogs under
  `jupyterlab_kuusi/locale/`.
- After adding a string, add its Chinese in `zhCN.ts`, then run
  `python3 packages/jupyterlab-kuusi/scripts/build_zh_cn_locale.py`. The script keeps
  entries that are already in `zhCN.ts`.
- The JSON catalog **must** use JupyterLab's flat layout (header under `""` with
  `language` and `plural_forms`, values as `["text"]`). A different layout made the
  plugin fail to activate under a Chinese language pack, hiding every Kuusi entry.

## Settings

- Settings are JupyterLab settings per user and per view, not per document.
- Every value goes through a normalise function (`normalize…Settings`) that corrects
  invalid input, so a new field needs: the schema, the TypeScript type, the default, the
  normaliser, and (if it affects layout) the change-detection list in the same file.
- Keep CSS variables named `--kuusi-…` and classes `jp-Kuusi…`.

## Releasing

1. Bump the version everywhere `scripts/check-versions.sh` looks (root and package
   `package.json` files, `kuusi-kernel` dependency, `src/version.ts`,
   `jupyterlab_kuusi/_version.py`), plus `package-lock.json` and the table in `README.md`.
2. Add a `## [X.Y.Z] - YYYY-MM-DD` entry to `CHANGELOG.md`; the GitHub Release text is
   taken from it.
3. Merge to `main`, then tag `vX.Y.Z` and push the tag. `publish-pypi.yml` builds, publishes
   to PyPI (trusted publisher, environment `pypi`) and creates the GitHub Release.

## Before you say "done"

- Reproduce the problem first, in a browser when it is visual.
- Check the change in the view that broke, and in the neighbouring views that share the
  code (Article, Book, Slides and Mind Map share much of the typography and menu code).
- Say what you did not verify.
