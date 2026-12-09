# SchemaFence

SchemaFence 审查馆藏借展配置，并用通过审查的文档启用一套本地预览能力。登记数据来自仓库附带的 18 条合成记录。文档只含名称、标识、整数、枚举和有限的关系声明。预览在同一个本地页面运行。

## Windows 本机

使用 Node.js 22 或较新的版本。工作目录为本文件所在目录。应用没有 npm 第三方依赖，锁文件随项目提供。

```powershell
npm.cmd ci --offline --no-audit --no-fund
npm.cmd test
npm.cmd run build
npm.cmd run test:browser
npm.cmd start
```

打开 http://127.0.0.1:4173/。构建校验 JavaScript 语法，将 HTML、样式、模块和数据写入 `dist`，并生成逐文件大小及 SHA-256 清单。运行时只使用本机回环。浏览器检查会启动自己的回环服务与隔离 Chrome 配置。默认浏览器路径为 `C:/Program Files/Google/Chrome/Application/chrome.exe`。如需使用 Edge Chromium，可先设置 `$env:SCHEMA_FENCE_BROWSER` 为浏览器可执行文件的完整路径。设置 `$env:SCHEMA_FENCE_EVIDENCE` 可同时输出测量 JSON。

## 使用样本

- 借展登记。点「审查文档」和「启用预览」。在借展清单按展区筛选、按件数重排，在当前页打开单件。切换到「分区盘点」，西厅的 5 条记录合计 675 克，可进入成员列表。
- 状态盘点。通过内置样本选择器载入。它以借展状态分组，每组按登记记录计数。使用下一页查看完整分类。
- 第一版清单。审查并启用后可翻页；该版本只允许展示声明的列。

## 查看额度与审查交接

一次预览启用对应一轮审查。预览把可打开单件详情的不同登记号限定为 8 件（`app/preview/session.js` 的 `INSPECTION_LIMIT`）：

- 借展清单与分区盘点是同一轮预览，同一登记号在两个视图各打开一次仍只占一个额度，交接记录会列出它用过的全部视图。
- 打开第 9 个不同登记号会被拒绝并提示额度已满；已打开的详情不受影响。不在当前页、未先打开分组或视图没有单件能力的请求在额度检查之前被拒，不占额度。
- 切换视图、筛选、排序、翻页都不重置计数；关闭预览后重新启用会开始新一轮，额度与交接记录清零。
- 预览页的「审查交接」列出本轮实际打开过的登记号、所用视图和剩余额度，并可下载交接 JSON。记录只含成功打开过的登记号与视图标识；失败请求和任何字段值（包括无权字段）都不会写入。没有成功打开过任何件时下载按钮禁用。

可以把以下内容粘贴到左侧编辑区。

```json
{
  "version": 1,
  "title": "借展登记简表",
  "columns": ["accession", "name", "medium"],
  "pageSize": 6
}
```

把 `pageSize` 写成 13 并重新审查，可以看到准确的拒收位置和定位按钮。原文定位页可按字段名或值定位句法节点，并查看该位置的契约说明。库房字典页同时列出允许的取值和登记数据的实际分布。

第二版的 `fields` 中，每项的 `key` 必须是内置字典字段，`uses` 只接受该字段支持的用途，`label` 和 `format` 可省略。`views` 支持明细清单 `sheet` 与分组盘点 `ledger`。`start` 引用其中一个视图的标识。清单可在已启用排序的情况下声明 `order`，盘点必须声明 `groupBy` 及 `measure`。打开内置借展登记样本可查看完整第二版文档。

已审查的文档可以下载为规范 JSON，也可存为具名浏览器副本。选择「配置编排」可在原文之外修改字段和视图，写入前应用会用相同契约审查。编辑与写回都需要重新启用预览。副本恢复会重新审查，之后仍需点击启用。

## 生产入口

- `index.html` 载入 `app/ui/main.js`。
- `app/contract/review.js` 的 `reviewDocument` 解析、校验并编译草稿。
- `app/desk/workspace.js` 的 `Workspace.activate` 启用审查通过的当前修订，`Workspace.command` 分派交互。
- `app/preview/session.js` 把契约和本地登记簿变成筛选、排序、分组、成员和单件查看的预览操作，并在一次启用内按不同登记号实施查看额度、生成交接记录。
- `app/desk/composer.js` 将编排结果经相同契约写回，`app/desk/vault.js` 管理浏览器本地具名副本。
- `app/ui/handoff.js` 渲染额度与交接面板，`app/ui/download.js` 提供浏览器本地文件下载。
