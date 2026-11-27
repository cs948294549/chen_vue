// 参数清单相关的纯工具函数与界面字典 —— 两个页面共用，不涉及网络请求

export const PARAM_TYPES = [
  { value: 'string', label: '文本' },
  { value: 'int', label: '数字' },
  { value: 'select', label: '单选' },
  { value: 'string-list', label: '文本列表' },
  { value: 'port-list', label: '端口列表' },
  { value: 'table', label: '明细表' },
  { value: 'json-text', label: 'JSON' }
]

export const PARAM_TYPE_LABEL = PARAM_TYPES.reduce(function (m, t) {
  m[t.value] = t.label
  return m
}, {})

// 明细表(table)列的控件类型 —— 比 PARAM_TYPES 窄，列本身不能再嵌套表/JSON
export const COLUMN_TYPES = [
  { value: 'string', label: '文本' },
  { value: 'int', label: '数字' },
  { value: 'select', label: '单选' },
  { value: 'port-list', label: '端口列表' }
]

export const PARAM_SCOPES = [
  { value: 'batch', label: '批次级', help: '整个批次填一次' },
  { value: 'group', label: '单元级', help: '一组设备共用' },
  { value: 'device', label: '设备级', help: '每台设备各自填写' }
]

export const SCOPE_LABEL = PARAM_SCOPES.reduce(function (m, s) {
  m[s.value] = s.label
  return m
}, {})

export function visibleColumns(param, paramKeys) {
  const keys = paramKeys || []
  return (param.columns || []).filter(function (c) {
    return !c.needs || keys.indexOf(c.needs) >= 0
  })
}
