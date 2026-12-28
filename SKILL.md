# chen_vue 前端开发手册

面向新加入的 AI / 开发者的精简开发流程说明，适用于本项目所有业务模块。

## 1. 技术栈

- Vue 2.7 + Element UI 2.15 + Vuex + Vue Router + axios
- webpack 4 构建，`npm run dev` / `npm run build` / `npm run lint`
- Excel 导入导出使用 `xlsx`
- 页面 UI 文案统一中文；字段名、接口路径、状态枚举保持英文原样

## 2. 目录结构

```
src/
├── main.js                 # 入口：Element UI、router、store、socket
├── router/                 # 路由与权限；菜单/页面由数据库 pages 表配置
├── view/
│   ├── layout/             # 顶栏、侧边菜单、标签页布局
│   └── pages/
│       └── <模块>/         # 各业务模块页面、组件、常量
├── api/
│   ├── axios.js            # axios 实例与拦截器
│   └── mapis/
│       └── <模块>_interface.js # 模块接口封装
├── mock/                   # 仅后端未就绪时的临时 mock；后端完成后必须删除并清理引用
├── components/             # 全局复用组件
├── utils/                  # 下载、通用工具
├── vuex/                   # 全局状态
└── assets/                 # 全局样式与静态资源
```

## 3. 新增功能 / 页面流程

1. 在 `src/view/pages/<模块>/` 新建页面 `.vue`；复杂子组件放到 `src/view/pages/<模块>/components/`。
2. 在 `src/api/mapis/<模块>_interface.js` 增加接口方法，直接通过 `axios` 请求后端接口。
3. 如果后端接口尚未就绪，可临时在 `src/mock/<模块>_mock.js` 写 mock；**后端接口完成后必须改为真实接口，删除对应 mock 文件，并清理所有 import、`MOCK_ENABLED`、`USE_MOCK` 等引用，全局搜索确认无残留**，防止未知位置继续引用旧 mock。
4. **不要改 `src/router/` 和菜单**：路由与菜单由用户在数据库 `pages` 表配置，页面路径按 `/pages/<模块>/<页面文件名>` 约定，告知用户配置即可。
5. 枚举、颜色、格式化函数放 `<模块>/xxx_constants.js`；跨页面复用组件放 `src/components/`。
6. 完成后按第 7 节做语法校验，并说明改动文件和需要用户在数据库配置的页面路径。

## 4. 接口约定

统一返回结构：`{ code: 0, data, message }`，`code !== 0` 为错误。

- `src/api/mapis/xxx_interface.js`
  - `post(url, data)` 直接调用 `axios.post` 请求真实后端接口。
  - `unwrap(p)`：`code === 0` resolve `data`，否则 reject `{ code, message }`。
  - 每个接口一个方法，例如 `xxxList(params)`、`xxxSave(data)`、`xxxDelete(id)`。
- **mock 仅用于后端未就绪阶段**：后端接口完成后，前端必须切换为真实接口并删除 mock 文件，清理所有 mock import 和开关（`USE_MOCK` / `MOCK_ENABLED`），全局搜索确认无引用残留。
- 接口参数和返回字段使用 snake_case，前端页面状态字段与接口保持一致。

## 5. 页面与组件约定

- 列表页通用结构：顶部工具栏（刷新 / 导出 / 新增）→ 状态汇总卡片 → 筛选栏 → `el-table` → 分页 / 弹窗 / 抽屉。
- 弹窗用 `el-dialog`，详情用 `el-drawer`；关闭后重置表单并 `clearValidate()`。
- 危险操作（删除、确认流转等）先 `this.$confirm`。
- 页面数据变更后调用 `loadList()` / `loadDetail()` 刷新；子组件用 `$emit("changed")` 通知父级。
- 枚举状态统一放在常量文件，页面通过 `xxxMeta(status)` 获取 label / tag / color，避免散落硬编码。
- 后端返回的厂商等原始字段直接使用，不二次加工；标签颜色用哈希或常量映射，不硬编码厂商对应关系。
- 筛选条件、分页参数在请求前去掉空值（`""` / `null` / `undefined`）。

## 6. 常见功能写法

### Excel 导出

```js
import XLSX from "xlsx"

const rows = list.map(item => ({
  "名称": item.name || "",
  "状态": statusMeta(item.status).label
}))
const ws = XLSX.utils.json_to_sheet(rows)
ws["!cols"] = [{ wch: 20 }, { wch: 12 }]
const wb = XLSX.utils.book_new()
XLSX.utils.book_append_sheet(wb, ws, "数据表")
XLSX.writeFile(wb, "导出文件名.xlsx")
```

导出前确认有数据；需要全量导出时请求接口传 `page: 1, page_size: 9999`，不要只导出当前页。

### 接口对接

页面只调用 `<模块>_interface.js` 封装，不直接 `axios`。后端接口完成后必须对接真实接口，删除临时 mock 文件并清理所有引用；不要保留 `USE_MOCK` / `MOCK_ENABLED` 这类切换开关，避免后续误引用旧 mock。

## 7. 验证与协作规范

- 纯 JS 文件改完用 `node --check` 校验语法：
  `node --check src/api/mapis/xxx_interface.js`
  `node --check src/view/pages/xxx/xxx_constants.js`
- Vue 单文件组件由用户在浏览器中测试；不要本地启动 dev server、构建或导入验证，除非用户明确要求。
- 不要替用户执行 `git commit`、推送或部署。
- 修改前先读相关文件，保持现有页面风格和命名；只改与需求相关的代码。
- 回复使用中文，说明改了哪些文件、行为如何变化、需要用户配置或测试什么。

## 8. 新功能 Checklist

- [ ] 页面 / 组件已创建，路径符合 `/pages/<模块>/<页面文件名>`
- [ ] 接口封装已加到 `src/api/mapis/<模块>_interface.js`，已对接真实后端接口
- [ ] 后端完成后已删除对应 mock 文件，并清理所有 mock 引用与开关
- [ ] 常量 / 枚举集中在常量文件，空值和错误提示已处理
- [ ] 修改的 JS 文件已通过 `node --check`
- [ ] 未改动路由和菜单，已告知用户需要在数据库 `pages` 表配置的路径
- [ ] 回复中说明测试点和改动范围
