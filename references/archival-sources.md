# Archival source boundaries

## 馆藏未刊档案

`archival_record` 表示仍以档案馆层级和档号定位的原件。至少保留 `repository` 与 `referenceCode`；题名、日期、系列和 folio 只在原文明确时加入。

## 公开出版档案汇编

`published_document_collection` 是正式出版物，使用编纂者、题名、卷册、出版地、出版社和年份。不得加入档案馆、全宗、Box、Folder 或 folio。

## 政府文件集

`government_document_series` 是政府机构公开出版的文件或连续系列。FRUS 固定归入此类，其机构通常为 U.S. Department of State，题名为 Foreign Relations of the United States。FRUS 不属于 NARA 馆藏档案，不得生成 Record Group、Box 或 Folder。

遇到特殊档案馆层级、复杂国家体系或无法拆解的档号时，保留原始档号并标记“需要进一步核验”，不要猜测层级。
