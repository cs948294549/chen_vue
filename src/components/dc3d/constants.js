import * as THREE from 'three'

// 机房 3D 视图公共尺寸与配色
export const U_HEIGHT = 0.06 // 1U 高度
export const RACK_W = 0.62 // 机柜宽
export const RACK_D = 1.0 // 机柜深
export const RACK_FRAME = 0.06 // 顶/底框厚度
export const DEVICE_W = RACK_W - 0.09
export const DEVICE_D = RACK_D - 0.2

export const COLORS = {
  cyan: 0x22d3ee,
  edgeNormal: 0x7f95a8,
  rackDark: 0x151a22,
  rackSide: 0x1b222c,
  glass: 0x9fd8ff,
  glassSelected: 0x7de9ff,
  floor: 0x0c1520
}

export const TYPE_META = {
  server: { label: '服务器', color: 0x3b82f6 },
  switch: { label: '交换机', color: 0x22c55e },
  transport: { label: '传输设备', color: 0xf59e0b }
}

// 生成 Canvas 文字贴图
export function makeLabelTexture (text, opts) {
  const o = opts || {}
  const w = o.width || 256
  const h = o.height || 96
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')

  ctx.clearRect(0, 0, w, h)
  if (o.bg) {
    ctx.fillStyle = o.bg
    ctx.fillRect(8, 8, w - 16, h - 16)
  }
  if (o.border) {
    ctx.strokeStyle = o.border
    ctx.lineWidth = o.borderWidth || 4
    ctx.strokeRect(8, 8, w - 16, h - 16)
  }
  ctx.fillStyle = o.color || '#ffffff'
  ctx.font = o.font || 'bold 44px sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, w / 2, h / 2)

  const tex = new THREE.CanvasTexture(canvas)
  tex.needsUpdate = true
  return tex
}

// 机柜 U 位刻度贴图（从下往上 U1..UN），按 U 总数缓存
const uRulerCache = {}
export function getURulerTexture (totalU) {
  if (uRulerCache[totalU]) return uRulerCache[totalU]
  const rowPx = 32
  const width = 96
  const height = totalU * rowPx
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  ctx.clearRect(0, 0, width, height)
  ctx.textAlign = 'right'
  ctx.textBaseline = 'middle'
  for (let i = 1; i <= totalU; i++) {
    // 画布 y 向下，U1 在底部
    const y = height - (i - 0.5) * rowPx
    const major = i % 5 === 0
    ctx.fillStyle = major ? '#e6f7ff' : '#8fb3c9'
    ctx.font = (major ? 'bold ' : '') + '20px sans-serif'
    ctx.fillText(String(i), width - 28, y)
    ctx.fillStyle = major ? '#22d3ee' : '#4d6b80'
    ctx.fillRect(width - 20, y - 1, major ? 16 : 10, 2)
  }
  const tex = new THREE.CanvasTexture(canvas)
  tex.needsUpdate = true
  uRulerCache[totalU] = tex
  return tex
}
