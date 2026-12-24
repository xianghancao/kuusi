# Kuusi in VS Code — spike

Can the Kuusi views run inside VS Code without rewriting them? This is an
experiment (`.md` only, no AI), not a release.

`extension.js` registers a custom text editor whose page is JupyterLite with the
normal Kuusi labextension. `bridge/remoteEntry.js` replaces JupyterLite's storage
drive and keeps the text in step with VS Code's document, which is the only copy:
dirty state, Save and Undo are VS Code's. `sync.js` has the text helpers.

    bash spikes/vscode/build.sh              # needs what scripts/build-demo.sh needs
    node --test spikes/vscode/sync.test.js
    node spikes/vscode/check.mjs             # opens real VS Code windows with their own profile
    cd spikes/vscode && npx @vscode/vsce package --no-dependencies
