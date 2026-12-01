/*
 * 配置管理弹窗「设备配置列表」导出 Excel
 * 四个标准规则页面（ACL / 地址组 / 端口组 / 前缀）共用同一套列定义
 */

import XLSX from 'xlsx'
import { formatTimestamp } from './spec_format'

const STATUS_LABEL = {
  matched: '已匹配',
  matched_other: '匹配其他标准',
  drifted: '配置漂移'
}

// 中文按两字符宽度估算列宽
function textWidth(v) {
  const s = v === null || v === undefined ? '' : String(v)
  let w = 0
  for (let i = 0; i < s.length; i++) w += s.charCodeAt(i) > 127 ? 2 : 1
  return w
}

function stamp() {
  const d = new Date()
  const p = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`
}

// 文件名里去掉非法字符
function safeName(name) {
  return String(name || '未命名').replace(/[\\/:*?"<>|]/g, '_')
}

const COLUMNS = [
  { label: '设备IP', value: r => r.device_ip || '' },
  { label: '设备名称', value: r => r.device_name || '' },
  { label: '厂商', value: r => r.vendor || '' },
  { label: '匹配状态', value: r => STATUS_LABEL[r.match_status] || r.match_status || '' },
  { label: '设备指纹', value: r => r.fingerprint || '' },
  { label: '条目数量', value: r => (r.entry_count === null || r.entry_count === undefined ? '' : r.entry_count) },
  { label: '采集时间', value: r => formatTimestamp(r.collected_at) }
]

/**
 * @param {Array} devices 要导出的设备列表（传当前筛选后的列表）
 * @param {String} title 标准规则名称，用于文件名
 */
export function exportDeviceListExcel(devices, title) {
  const aoa = [COLUMNS.map(c => c.label)]
  ;(devices || []).forEach(row => aoa.push(COLUMNS.map(c => c.value(row))))

  const sheet = XLSX.utils.aoa_to_sheet(aoa)
  sheet['!cols'] = COLUMNS.map((c, i) => {
    const max = aoa.reduce((m, row) => Math.max(m, textWidth(row[i])), 4)
    return { wch: Math.min(60, max + 2) }
  })

  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, sheet, '设备配置')
  XLSX.writeFile(wb, `设备配置_${safeName(title)}_${stamp()}.xlsx`)
}
