# 在 VS Code 里使用 Kuusi

[English](./vscode-guide.md)

准备十分钟和一个 Markdown 文件。学完后，同一份文字既能当思维导图来构思，也能排版打印、
当幻灯片讲、当卡片复习。

## 安装

目前是预览版，还没有上架扩展商店。如果你拿到的是 `.vsix` 文件：打开左侧的**扩展**栏，
点顶部的 **…**，选**从 VSIX 安装…**。想自己构建，请看
[DEVELOPMENT.md](../packages/kuusi-vscode/DEVELOPMENT.md)。

## 1. 打开一个文件

把下面的内容存成 `forest.md`，或者用你自己的、有几个标题的文件：

```markdown
# 北方针叶林

一条针叶林带环绕着地球北部。

## 树木

### 云杉

- 能在老树下慢慢长大
- 根浅

### 松树

- 喜光

## 气候

半年积雪。
```

点编辑器右上角的小树，Kuusi 就在旁边打开。（也可以右键文件，选
**Open with Kuusi to the Side**。）

## 2. 用思维导图构思

![思维导图和编辑器并排](./assets/vscode/zh-mind-map.png)

在面板顶部选 **Mind Map**。每个标题是一个节点，标题下的文字也在这个节点里。

- 缩放条上的 **⤢** 显示整张图。
- 双击节点开始编辑，改完点一下旁边的空白处。
- 选中一个节点后，按 **Tab** 加下级，按 **回车** 加同级。
- 拖动节点可以移动它，文件里对应的段落会一起移动。

现在在编辑器里打一个新标题，节点会随着输入出现。

始终只有一个文件：标签上的圆点表示未保存，保存和撤销都和平时一样。

## 3. 用文章视图阅读和打印

![文章视图](./assets/vscode/zh-article.png)

**Article** 把文字排成页面。左上角的圆形图标打开样式菜单：主题、纸张、页边距、页码、字体。

要导出 PDF，选 **Export → PDF**。页面会在浏览器里打开并弹出打印窗口，在那里选
**存储为 PDF**。

## 4. 用幻灯片演示

![幻灯片视图](./assets/vscode/slides.png)

**Slides** 从每个标题、每条 `---` 分割线开始新的一页，放不下的内容自动排到下一页。
右下角的按钮让幻灯片占满面板，**Notes** 显示讲稿备注。

## 5. 用卡片复习

![卡片视图](./assets/vscode/cards.png)

**Cards** 把标题变成问题。先想答案，点 **Flip** 翻面，再选 **Correct**（答对）或
**Incorrect**（答错）。样式菜单里的 *Priority* 顺序会让你最不熟的先出现。

## 6. 和 AI 一起写

![AI 聊天](./assets/vscode/ai-chat.png)

电脑上要先装好一个编程助手：Claude、Codex、GitHub Copilot、Cursor、Antigravity 或
OpenCode。Kuusi 没有自己的账号，也不保存密钥，用的是你在助手里的登录。

1. 在文档里点一下想插入内容的位置。
2. 点 Kuusi 面板右上角的聊天气泡。没有打开 Kuusi 面板时，按 **Ctrl+Shift+P**（Mac 是
   **Cmd+Shift+P**），运行 **Kuusi: New AI Chat**。
3. 如果提示找不到助手，点聊天顶部的问号（**Guide**）。里面有每个助手的安装命令，点 **Run**
   会在终端里执行。
4. 输入问题，例如：*把 @forest.md 里的云杉和松树做成一张小表格对比*。`@` 用来附上文件。
5. 把鼠标移到回答里的表格上，点 **+**，它就插进你的文档，位于光标所在段落的后面。

默认情况下，助手修改文件之前会先问你，你在聊天里选择允许或拒绝。输入框上方的横条可以
改这个设置。

聊天本身也是一个文件：`chat.agent`，就在文档旁边，关掉后重新打开可以接着聊。里面有全部
对话内容，不想公开的话别提交到 Git（在 `.gitignore` 里加 `*.agent`）。

## 按自己的习惯设置

面板右上角的齿轮打开 **Kuusi Settings**。在 **Views and order** 里选择显示哪些视图，排在
第一个的会默认打开。可以翻页的 **Book**（书本）默认关闭，也在这里打开。

## 遇到问题

| 现象 | 办法 |
|---|---|
| 编辑器右上角没有小树 | 文件必须是 Markdown，看右下角显示的语言。 |
| 助手明明装了却提示找不到 | 在能运行该助手的终端里用 `code .` 启动 VS Code，或者安装后重启 VS Code。 |
| 聊天里提示 “Restricted Mode” | 运行 **Workspaces: Manage Workspace Trust**，信任这个文件夹。 |
| 在思维导图里编辑后，空行变了 | Kuusi 会在章节之间保留一个空行，撤销即可恢复。 |

还是不行？[提交问题](https://github.com/xianghancao/kuusi/issues)。Kuusi 能识别哪些 Markdown
写法（公式、备注、分页），见 [Markdown 指南](./markdown-guide.md)（英文）。
