# HistScriptor Citation｜史笺引注助手

用于生成、修改、检查和统一历史学脚注、尾注与参考文献的 Codex Skill。

本仓库是唯一公开源码与版本源。完整 Skill、Codex Plugin、RedSkill 无脚本版和 Lite Markdown 均由同一份源码本地构建。

## 范围

- 完整版包含规则引擎、56 种期刊目录、证据状态与安全降级；
- 不补造书目信息，不混用版本，不把转引写成直接查阅；
- 不保证宿主可写回 Word 原生脚注；无法安全写回时交付替换文本和 Markdown 说明。

## 本地验证

```powershell
npm test
npm run self-check
npm run release:verify
```

`release:verify` 只在临时目录构建并校验发行物，不创建或保留正式 ZIP。

## 许可证与品牌

从 v0.2.0 起，本仓库当前快照采用 [Apache-2.0](LICENSE)。v0.1.0 及其历史版本继续适用其原有 AGPL-3.0-only 许可证。

软件许可证不授予“史笺”“HistScriptor”、Logo、图标、域名或品牌视觉的商标使用权；详见 [TRADEMARKS.md](TRADEMARKS.md)。
