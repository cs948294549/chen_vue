export const DEVICE_TYPE_META = {
  server: { label: "服务器", color: "#409eff", bg: "#d9ecff", border: "#409eff", tag: "" },
  "网络设备": { label: "网络设备", color: "#67c23a", bg: "#e1f3d8", border: "#67c23a", tag: "success" }
}

export const DEVICE_TYPE_OPTIONS = Object.keys(DEVICE_TYPE_META).map(value => ({
  value,
  label: DEVICE_TYPE_META[value].label
}))

export function deviceTypeMeta(type) {
  return DEVICE_TYPE_META[type] || {
    label: type || "未知",
    color: "#909399",
    bg: "#f4f4f5",
    border: "#909399",
    tag: "info"
  }
}

export const CABINET_STATUS_META = {
  0: { label: "停用", color: "#76848b", bg: "#f4f4f5", border: "#76848b", tag: "info" },
  1: { label: "启用", color: "#26966c", bg: "#e1f3d8", border: "#26966c", tag: "success" },
  2: { label: "预留", color: "#e5b73a", bg: "#fdf6ec", border: "#e5b73a", tag: "warning" },
  3: { label: "外部机柜", color: "#909399", bg: "#f4f4f5", border: "#c0c4cc", tag: "info" }
}

export function cabinetStatusMeta(status) {
  return CABINET_STATUS_META[status] || CABINET_STATUS_META[1]
}

export const CABINET_STATUS_OPTIONS = [0, 1, 2, 3].map(value => ({
  value,
  label: CABINET_STATUS_META[value].label
}))

export const ORIENTATION_OPTIONS = [
  { value: 0, label: "上", arrow: "↑" },
  { value: 1, label: "右", arrow: "→" },
  { value: 2, label: "下", arrow: "↓" },
  { value: 3, label: "左", arrow: "←" }
]

export function orientationMeta(value) {
  return ORIENTATION_OPTIONS.find(o => o.value === value) || ORIENTATION_OPTIONS[0]
}

// U 位展示：U31-U34；单 U 显示 U42
export function formatU(startU, endU) {
  if (!startU) return "--"
  if (!endU || startU === endU) return `U${startU}`
  return `U${startU}-U${endU}`
}

export function formatUsage(cabinet) {
  if (!cabinet || !cabinet.u_height) return "0/0 (0%)"
  return `${cabinet.used_u || 0}/${cabinet.u_height} (${cabinet.usage_rate || 0}%)`
}

// 机柜在布局画布 / 按排查看中的展示颜色
export function cabinetColorMeta(cabinet) {
  const st = cabinetStatusMeta(cabinet.status)
  if (cabinet.status !== 1) return st
  if ((cabinet.usage_rate || 0) >= 100) return { label: "已满", color: "#f56c6c", bg: "#fef0f0", border: "#f56c6c", tag: "danger" }
  if ((cabinet.usage_rate || 0) >= 80) return { label: "使用率高", color: "#e6a23c", bg: "#fdf6ec", border: "#e6a23c", tag: "warning" }
  return { label: "正常", color: "#2f9e6e", bg: "#e1f3d8", border: "#67c23a", tag: "success" }
}

export function freeRangeText(ranges) {
  if (!ranges || !ranges.length) return "无"
  return ranges.map(r => (r.start_u === r.end_u ? `U${r.start_u}` : `U${r.start_u}-U${r.end_u}`)).join("、")
}

// 机柜内设备样式（前端可选，决定 U 位面板上的硬盘位 / 端口 / 模块外观）
export const RACK_STYLE_OPTIONS = [
  { value: "server", label: "服务器（硬盘位）" },
  { value: "server-dense", label: "服务器（高密度盘位）" },
  { value: "storage", label: "存储设备" },
  { value: "switch", label: "交换机（电口）" },
  { value: "switch-fiber", label: "交换机（光口）" },
  { value: "router", label: "路由器" },
  { value: "firewall", label: "防火墙" },
  { value: "transport", label: "传输设备" },
  { value: "other", label: "其他 / 通用" }
]

export function rackStyleMeta(style) {
  return RACK_STYLE_OPTIONS.find(o => o.value === style) || { value: style || "other", label: style || "其他 / 通用" }
}

export function defaultRackStyle(deviceType) {
  const map = { server: "server", "网络设备": "switch" }
  return map[deviceType] || "other"
}

// ==================== 布线 ====================
export const CABLE_TYPE_OPTIONS = [
  { value: "fiber", label: "光纤" },
  { value: "copper", label: "网线" },
  { value: "power", label: "电源线" },
  { value: "other", label: "其他" }
]

export function cableTypeMeta(type) {
  return CABLE_TYPE_OPTIONS.find(o => o.value === type) || { value: type || "other", label: type || "其他" }
}

export const CABLE_STATUS_META = {
  1: { label: "预布放", color: "#e6a23c", tag: "warning" },
  2: { label: "已布放", color: "#26966c", tag: "success" },
  3: { label: "预拆除", color: "#f56c6c", tag: "danger" }
}

export function cableStatusMeta(status) {
  return CABLE_STATUS_META[status] || CABLE_STATUS_META[1]
}

export const CABLE_STATUS_OPTIONS = [1, 2, 3].map(value => ({
  value,
  label: CABLE_STATUS_META[value].label
}))

export const CABLE_END_TYPE_OPTIONS = [
  { value: "device", label: "设备端口" },
  { value: "odf", label: "配线架 / ODF" },
  { value: "other", label: "其他端点" }
]

// 线缆端点展示文本
export function cableEndpointText(cable, end) {
  if (!cable) return "--"
  const type = cable[end + "_end_type"] || "device"
  const port = cable[end + "_port_name"] || ""
  if (type === "device") {
    const dev = cable[end + "_device"]
    if (!dev) return "--"
    let loc = ""
    if (dev.cabinet_no) {
      loc = ` / ${dev.cabinet_no}${dev.start_u ? " " + formatU(dev.start_u, dev.end_u) : ""}`
    } else {
      loc = " / 未上架"
    }
    return `${dev.device_name}${loc} / ${port || "--"}`
  }
  const location = cable[end + "_location"] || "--"
  return port ? `${location} / ${port}` : location
}

// ==================== 功率 ====================
export function formatPower(w) {
  if (w === null || w === undefined || w === "") return "--"
  return `${Number(w)}W`
}

export function powerRateColor(rate) {
  if (rate >= 100) return "#f56c6c"
  if (rate >= 80) return "#e6a23c"
  return "#67c23a"
}

// ==================== 设备状态 ====================
export const DEVICE_STATUS_META = {
  0: { label: "空闲", color: "#909399", tag: "info" },
  1: { label: "预上架", color: "#e6a23c", tag: "warning" },
  2: { label: "上架", color: "#26966c", tag: "success" },
  3: { label: "预下架", color: "#f56c6c", tag: "danger" }
}

export function deviceStatusMeta(status) {
  return DEVICE_STATUS_META[status] || DEVICE_STATUS_META[0]
}

export const DEVICE_STATUS_OPTIONS = [0, 1, 2, 3].map(value => ({
  value,
  label: DEVICE_STATUS_META[value].label
}))
