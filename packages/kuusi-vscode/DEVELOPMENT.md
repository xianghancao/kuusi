# Working on the VS Code extension

`extension.js` registers a custom text editor whose page is JupyterLite with the
normal Kuusi labextension, so the views have one source. `bridge/remoteEntry.js`
replaces JupyterLite's storage drive and keeps the text in step with VS Code's
document. `sync.js` has the text helpers.

Kuusi AI: `chat.js` opens `.agent` files in the same page, which then shows a
chat (`boot.chat`). The agents run in the extension, through `ai-server.js`, a
bundle of `packages/kuusi-ai-server` that `build.sh` makes. `target.js` finds the
document that Insert writes into. The checks use a test agent in place of
Claude (`packages/kuusi-ai-server/test/fakeAgent.mjs`), so they need no account.

    npm run build:release && bash packages/kuusi-vscode/build.sh   # needs what scripts/build-demo.sh needs
    cd packages/kuusi-vscode
    npm test
    node check.mjs              # real VS Code windows with a profile of their own
    npx @vscode/vsce package --no-dependencies

Pictures for the store page, the website and the tutorials
(`docs/assets/vscode/`) come from `media/shoot.mjs`, run on a packaged `.vsix`;
`media/gif.py` makes the GIF.

`check.mjs` types with pauses on purpose: fast typing hides sync bugs. Set
`KUUSI_VSCODE` to the VS Code program to test another one.
