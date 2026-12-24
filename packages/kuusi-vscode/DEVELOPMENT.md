# Working on the VS Code extension

`extension.js` registers a custom text editor whose page is JupyterLite with the
normal Kuusi labextension, so the views have one source. `bridge/remoteEntry.js`
replaces JupyterLite's storage drive and keeps the text in step with VS Code's
document. `sync.js` has the text helpers.

    npm run build:release && bash packages/kuusi-vscode/build.sh   # needs what scripts/build-demo.sh needs
    cd packages/kuusi-vscode
    npm test
    node check.mjs              # real VS Code windows with a profile of their own
    npx @vscode/vsce package --no-dependencies

`check.mjs` types with pauses on purpose: fast typing hides sync bugs. Set
`KUUSI_VSCODE` to the VS Code program to test another one.
