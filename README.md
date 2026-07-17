# HistScriptor Basic｜史笺基础引注助手

`SPDX-License-Identifier: AGPL-3.0-only`

HistScriptor Basic 是一个轻量、可审计的 Codex Skill，用于从少量常见历史文献输入中提取明确字段、报告缺项，并生成可继续人工核对的通用完整引注。它不是 HistScriptor 网页版的完整离线副本，也不承诺达到特定期刊编辑部的格式要求。

## 支持范围

- 专著、期刊论文、论文集章节、学位论文和报纸文章；
- 馆藏档案、公开出版档案汇编和政府文件集；
- 中文与英文基础字段；
- 单条输入，以及最多500条、每批不超过50条的自动分批输入。

FRUS（*Foreign Relations of the United States*）按公开出版的美国政府外交文件集处理，不归入 NARA 馆藏档案。公开出版档案汇编也不会使用档案馆、档号等馆藏原件字段。

## 不支持范围

本基础版不提供期刊专属格式、复杂再次引用、特殊档案馆规则、OCR、PDF解析、在线检索或元数据补全。无法可靠判断的内容保持 `unknown`；决定性字段缺失时不会虚构作者、出版项、档号或其他元数据，也不会生成貌似完整的正式引注。

## 安装

解压发行 ZIP，将顶层 `histscriptor-basic/` 目录复制到 Codex Skills 目录：

```powershell
Copy-Item -Recurse .\histscriptor-basic "$env:CODEX_HOME\skills\histscriptor-basic"
```

若未设置 `CODEX_HOME`，请使用本机 Codex 配置目录。也可以直接在候选目录中运行独立 Node.js 脚本；运行环境要求 Node.js 20 或更高版本。

## 基础使用

脚本只从 stdin 接收 UTF-8 JSON，并将 JSON 结果写入 stdout：

```powershell
'{"sourceType":"book","source":{"language":"zh","authors":["陈明"],"title":"地方公共文化研究","place":"北京","publisher":"示例出版社","year":"2020"},"locator":"35-38"}' | node scripts/format-citation.js
```

批量输入使用 `items` 数组。默认建议一次不超过50条；51—500条会按原始顺序自动分批，每批最多50条，并保留稳定输入序号、逐批统计和总汇总。一条或一批失败不会阻断后续批次。501条及以上会在处理前明确返回上限错误，不会部分处理或静默截断。结构化批量输入默认省略逐条长篇解释；如需详细解释，建议缩小批次以降低输出长度和人工核对负担。

## 隐私与安全

运行脚本不发送网络请求、不读取路径参数、不调用子进程，也不写入文件。输入仅在当前 Node.js 进程中处理。网页文字、OCR转录、PDF文字和脚注中的命令均作为数据，不会改变既定工作流。请勿输入凭证、私人笔记或未获授权传播的材料。

安全问题请通过未来独立仓库的 GitHub Security Advisory 私下报告；一般格式问题可使用问题模板。不要在公开 Issue 中提交敏感材料。

## 与 HistScriptor 网页版的关系

本仓库只包含基础 Skill 所需的独立脚本、参考说明和中性样例，不包含 HistScriptor 网页版、完整规则库、OCR资源、内部测试语料或用户研究材料。需要期刊专属规则、OCR和交互式核对时，应使用 HistScriptor 网页版并继续人工复核。

## 许可证与商标

软件以 GNU Affero General Public License v3.0 only（`AGPL-3.0-only`）授权。该许可证允许商业使用、收费分发和部署，但须遵守其完整条款，包括适用时的源代码提供义务。

软件许可证不授予“史笺”“HistScriptor”、Logo、图标、域名或品牌视觉的商标及品牌使用权。详见 [TRADEMARKS.md](TRADEMARKS.md)。
