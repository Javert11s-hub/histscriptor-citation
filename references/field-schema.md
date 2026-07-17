# Field schema

通用字段包括 `sourceType`、`language`、`authors`、`editors`、`translators`、`title`、`containerTitle`、`place`、`publisher`、`year`、`volume`、`issue`、`pages`、`doi` 和 `url`。

档案相关字段：

- 馆藏原件：`repository`、`collection`、`series`、`referenceCode`、`fileTitle`、`documentDate`、`folio`。
- 出版汇编：`compilers`、`title`、`volume`、`place`、`publisher`、`year`。
- 政府文件集：`institutions`、`title`、`publicationPeriod`、`subtitle`、`volume`、`part`、`place`、`publisher`、`year`。

决定性字段：

| 类型 | 缺少时停止生成 |
| --- | --- |
| 专著 | 作者、题名、出版地、出版社、年份 |
| 期刊论文 | 作者、题名、刊名、年份 |
| 论文集章节 | 作者、章节题名、文集题名、出版地、出版社、年份 |
| 学位论文 | 作者、题名、授予机构、年份 |
| 报纸 | 作者、题名、报纸名、日期 |
| 馆藏档案 | 档案馆、档号 |
| 出版档案汇编 | 编纂者、题名、出版社、年份 |
| 政府文件集 | 机构、系列题名、年份 |

页码、卷期、学位层级、文档日期等缺失时可以生成不含该项的草稿，但必须报告。未知字段保留在 `extraFields`，不得丢弃或擅自映射。
