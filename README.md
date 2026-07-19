# 史笺 HistScriptor Citation｜历史学论文引注与参考文献助手

**历史学论文引注与参考文献助手。**

HistScriptor Citation 用于生成、修改、检查和统一历史学论文中的脚注、尾注、引注与参考文献。它会尽量识别文献类型、区分首次全引与后续简引，并标记缺失、冲突或待核对的信息，而不是补造作者、出版项、页码、档号、DOI 或查阅经历。

- [访问 HistScriptor.site](https://histscriptor.site)
- [下载正式发行文件](https://github.com/Javert11s-hub/histscriptor-citation/releases)
- [查看完整 Skill](skills/histscriptor-citation/SKILL.md)
- [查看 56 种刊物规则数据](skills/histscriptor-citation/references/rules/catalog.json)

## 它能做什么

- 修改已有脚注，统一引注和参考文献格式；
- 处理中文与外文专著、期刊论文、论文集文章、学位论文、报刊、档案、出版档案汇编、政府文件和国际组织文件；
- 区分首次全引、后续简引、转引、复合脚注和解释性脚注；
- 按已收录的期刊规则处理常见场景，并提示规则边界；
- 根据题名页、版权页、论文首页、数据库页面或截图辅助核对版本与书目信息；
- 在信息不足时列出待核对项，而不是直接猜测。

它不会替代作者、导师、编辑部或出版机构的最终核验。

## 选择适合你的使用方式

| 你的情况 | 推荐方式 |
|---|---|
| 不懂 GitHub、Skill 或插件，只想马上使用 | 下载 **Lite Markdown**，上传给平常使用的 AI |
| 使用 Codex，希望长期调用完整规则 | 让 Codex 根据仓库链接安装 **Full Skill**，或安装 **Codex Plugin** |
| 使用其他支持 Skills、Plugins 或本地文件夹能力的 Agent | 把仓库链接发给 Agent，让它安装 **Full Skill** |
| Agent 不支持安装 Skill，但可以上传文件 | 使用 **Lite Markdown** |
| 想查看具体刊物的规则覆盖情况 | 下载期刊支持矩阵或 56 种刊物规则包 |

正式 Release 通常提供：

```text
histscriptor-citation-full-v<version>.zip
histscriptor-citation-codex-plugin-v<version>.zip
histscriptor-citation-lite-v<version>.md
histscriptor-citation-journal-support-v<version>.md
histscriptor-citation-journal-rules-v<version>.zip
SHA256SUMS.txt
release-manifest.json
```

请优先下载 Releases 中标明版本的正式文件，不要把 GitHub 自动生成的 `Source code.zip` 当作普通用户安装包。

## 零基础使用：上传 Lite Markdown

Lite Markdown 是完整 Skill 的简易单文件版本。它不需要安装，适合 ChatGPT、Claude、Gemini、Kimi、DeepSeek、通义等支持上传文件的 AI。

### 使用步骤

1. 打开 [Releases 下载页](https://github.com/Javert11s-hub/histscriptor-citation/releases)；
2. 下载名为 `histscriptor-citation-lite-v<version>.md` 的文件；
3. 打开一个新的 AI 对话，把这个 `.md` 文件拖入对话框，或点击回形针上传；
4. 粘贴自己的脚注、参考文献或书目信息；
5. 发送下面这段话：

```text
请阅读我上传的 HistScriptor Citation Lite 文件，并按照其中规则处理下面的历史学引注。

不要补造缺失信息；不确定的地方请标为“待核对”。
任务：修改／检查／统一
目标格式：填写期刊名称、GB/T、Chicago，或“沿用现有格式”
材料：
粘贴脚注、参考文献或书目信息
```

还可以直接补充：

```text
改成《历史研究》格式。
只检查问题，不要修改原文。
保留脚注中的解释文字。
这是同一文献的第二次引用。
请分别给出修订结果和修改说明。
```

Lite Markdown 通常只对当前对话有效。新建对话后，需要重新上传。

### 无法上传文件时

可以复制下面的简化提示词，再把自己的材料接在后面：

```text
你是“史笺 HistScriptor Citation”引注助手。请处理下面的历史学脚注或参考文献。

不要虚构作者、题名、版本、出版项、页码、DOI 或档号；不要混用版本；不要把转引写成直接查阅；保留解释性脚注和复合脚注中的说明文字。

信息不足时列出待核对项。用户要求“修改”时给出修订文本和修改说明；要求“检查”时只报告问题。

目标格式：
材料：
```

## Codex 使用：把仓库链接发给 Codex

最简单的方式，是让 Codex 自己读取仓库、下载正式版本并完成安装。

打开 Codex，新建一个会话，把下面这段话发给它：

```text
请从下面的 GitHub 仓库安装 HistScriptor Citation：

https://github.com/Javert11s-hub/histscriptor-citation

请先阅读 README、SKILL.md 和许可证说明，再安装最新正式版本的 Full Skill。
优先使用 GitHub Releases 中的正式文件，不要安装开发分支，也不要把整个源码仓库直接当成 Skill 安装。

请安装到 Codex 当前支持的用户级 Skills 目录。
如果已经安装旧版本，请先告诉我当前版本，不要直接覆盖。
安装完成后运行项目提供的 self-check，并告诉我：
1. 安装的版本；
2. 实际安装位置；
3. 检查是否通过；
4. 是否需要重启 Codex。

如果当前环境无法联网、下载或写入目录，请说明原因，并给出最简单的手动安装步骤。
```

Codex 可能会请求联网、下载文件或写入本地目录。确认操作内容合理后，再批准相应权限。

安装完成后，可以直接说：

```text
帮我修改下面几条历史学论文脚注。
不要补造缺失信息，不确定的地方标为待核对。
```

通常不需要每次专门点名 Skill。需要明确指定时，可以说：

```text
请使用 HistScriptor Citation 处理下面的引注。
```

### 手动安装

自动安装失败时：

1. 从 [Releases](https://github.com/Javert11s-hub/histscriptor-citation/releases) 下载名称中包含 `full` 的 ZIP；
2. 解压后找到直接包含 `SKILL.md` 的 `histscriptor-citation` 文件夹；
3. 把这个文件夹交给 Codex，并要求它安装到用户级 Skills 目录；
4. 安装后运行 `self-check`；
5. 新建会话或重启 Codex，再测试“帮我修改这几条脚注”。

### 安装指定版本

正在处理同一篇论文，希望一段时间内保持规则稳定时，可以安装固定版本：

```text
请从下面的仓库安装 HistScriptor Citation v0.2.0：

https://github.com/Javert11s-hub/histscriptor-citation

请只使用 v0.2.0 对应的正式 Release，安装 Full Skill。
如果本地已有其他版本，请先比较并告诉我，不要直接覆盖。
安装完成后运行 self-check，并报告版本、安装位置和检查结果。
```

## 其他 Agent 使用

使用 Claude Code、支持 Skills 的本地 Agent，或其他可以读取 GitHub 仓库并写入本地目录的工具时，也可以把仓库链接直接发给 Agent：

```text
请从下面的 GitHub 仓库安装 HistScriptor Citation 的最新正式 Full Skill：

https://github.com/Javert11s-hub/histscriptor-citation

请先阅读 README 和 SKILL.md，确认宿主支持的 Skills 目录，再安装包含 SKILL.md 的 histscriptor-citation 文件夹。
不要安装开发分支，不要把整个源码仓库直接当作 Skill。
如果已有旧版本，请先比较版本并征求我的确认。
安装后请运行 self-check，并报告安装位置和检查结果。
```

不同 Agent 的 Skill 目录和权限机制可能不同，因此应让宿主自己确认安装位置。

如果 Agent 不支持 Skill、Plugin 或本地文件夹安装，直接使用 Lite Markdown 即可。

## 安装后怎么使用

完整 Skill 安装后，可以直接提出自然语言要求：

```text
帮我修改这几条历史学论文脚注。
检查这篇论文的参考文献，但不要改原文。
统一成《历史研究》的格式。
这本英文书第一次和第二次分别怎么引用？
保留这条脚注的解释文字，只调整引用部分。
这条档案引注还缺什么？
```

需要限制处理范围时，可以补充：

```text
只处理第 12—20 条脚注。
不要覆盖原文件，另行生成修订文本和简明修改说明。
只检查格式，不补全缺失信息。
```

仅总结文献、翻译内容、讨论历史问题或润色正文时，本 Skill 不应只因文本中出现书名而自动介入。

## 56 种期刊规范资料

目前收录 **56 种**历史学及相关刊物：**31 种较完整规则、19 种基础支持、6 种规范导航**。

- **较完整规则**：已有较完整规范和样例，可处理常见引注；
- **基础支持**：可处理一般情况，专类文献仍需核对；
- **规范导航**：已收录可靠入口或资料线索，不承诺完整自动转换。

每次正式发行会提供：

- 一个支持矩阵 Markdown，用于查看全部刊物的支持状态；
- 一个包含 56 个独立 Markdown 文件的规则包，便于单独查阅某种刊物。

这些文件只说明支持状态、依据、范围和边界，不转载整份投稿规范或私人材料。

<details>
<summary>查看全部刊物名单</summary>

**较完整规则（31）**：

《历史研究》、《世界历史》、《近代史研究》、《中国史研究》、《史学理论研究》、《抗日战争研究》、《清史研究》、《史学月刊》、《史学集刊》、《史林》、《安徽史学》、《历史档案》、《民国档案》、《西域研究》、《文史》、《华侨华人历史研究》、《中国社会科学》、《文史哲》、《学术月刊》、《社会科学战线》、《开放时代》、《江海学刊》、《探索与争鸣》、《北京大学学报（哲学社会科学版）》、《山东大学学报（哲学社会科学版）》、《文献》、《国际汉学》、《经济社会史评论》、《自然科学史研究》、《外国问题研究》、《中国典籍与文化》。

**基础支持（19）**：

《史学史研究》、《中国经济史研究》、《中国边疆史地研究》、《中国历史地理论丛》、《当代中国史研究》、《中共党史研究》、《敦煌学辑刊》、《中国农史》、《中国藏学》、《历史教学问题》、《华东师范大学学报（哲学社会科学版）》、《复旦学报（社会科学版）》、《南京大学学报（哲学·人文科学·社会科学）》、《南开学报（哲学社会科学版）》、《古代文明》、《中国科技史杂志》、《东南文化》、《历史教学》、《中国地方志》。

**规范导航（6）**：

《中国社会经济史研究》、《中国史研究动态》、《历史评论》、《世界历史评论》、《军事历史研究》、《盐业史研究》。

</details>

## 工作原则与权限边界

1. 不虚构来源，不混用原著、译本、版次、卷册和电子载体信息；
2. 不把二手转引伪装为直接查阅；
3. 保留解释性脚注、作者限定语和复合脚注的连接关系；
4. OCR 结果只是候选信息；截图不清晰时，应补充题名页、版权页或更清晰的页面；
5. 默认不覆盖用户原文件；无法安全写回 Word 原生脚注时，应交付替换文本与修改说明；
6. 联网核验只在环境允许且来源可以识别时进行，不能替代用户实际使用的版本。

## 已知限制

- 期刊规范和实际编校要求可能变化；
- 特殊档案、古籍、政府文件和信息不完整材料仍需人工核验；
- Lite Markdown 不包含完整规则、脚本和自动检查能力；
- Agent 是否自动调用 Skill，取决于宿主平台的路由和权限；
- OCR、联网和文件写回能力取决于实际使用的平台。

## 验证与本地开发

```powershell
npm test
npm run self-check
npm run release:verify
```

`release:verify` 会在临时目录中生成并检查发行物，不保留正式 ZIP。当前验证覆盖 Skill 结构、规则引擎、证据过滤、版本匹配、Plugin、公开审计和发行构建。

## 提交意见和反馈

发现引注格式错误、期刊规范更新、安装失败或其他问题时，可以前往仓库的 [Issues 页面](https://github.com/Javert11s-hub/histscriptor-citation/issues) 提交反馈。

提交前建议先搜索是否已有相同问题。新建 Issue 时，可以简单说明：

```text
问题类型：格式错误／期刊规范更新／安装问题／功能建议
使用版本：
使用平台：
原始材料：
实际结果：
预期结果：
参考依据或公开链接：
```

不需要提供完整论文。能够复现问题的一两条引注、报错文字或脱敏截图通常已经足够。

**提交 Issue 时，请只提供脱敏、可公开复现的材料；不要上传私人研究计划、未公开档案、访问凭证或用户文件。**

需要报告安全问题时，请不要在公开 Issue 中粘贴密钥、Token、账号信息或未公开文件内容。

## 与 HistScriptor.site 的关系

本仓库与 [HistScriptor.site](https://histscriptor.site) 同属“史笺 HistScriptor”项目，但承担不同用途：

- **本仓库**维护 HistScriptor Citation 的开源 Skill、规则资料、安装包和版本记录，适合在 Codex 或其他 Agent 中长期使用；
- **HistScriptor.site** 面向不希望安装 Skill 的普通用户，提供更直观的网页操作方式。

后续将继续维护和完善网站端的机器生成引注功能，使用户能够通过粘贴书目信息、已有引注、链接或截图等方式生成和核对引用，再直接复制结果。网站与 Skill 会尽量共享相同的规则基础，但由于运行环境和交互方式不同，两者的具体能力可能不会完全一致。

需要在 Agent 中反复处理论文引注时，建议安装本仓库的完整 Skill；只想快速生成或修改少量引注时，可以优先使用 HistScriptor.site 或 Lite Markdown。

## 引用与许可证

引用信息见 [CITATION.cff](CITATION.cff)。

本仓库采用 [Apache License 2.0](LICENSE)。软件许可证不授予“史笺”“HistScriptor”、Logo、图标、域名或品牌视觉的使用权，详见 [TRADEMARKS.md](TRADEMARKS.md)。

## 致谢

特别感谢 Zotero 中文社区长期维护和整理中文 CSL 样式的前辈与贡献者。你们细致、持续且开放的工作，为中文学术写作和引注规范化提供了重要基础，也为 HistScriptor Citation 的形成带来了许多启发。
