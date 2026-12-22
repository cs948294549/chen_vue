import * as THREE from 'three'
import { U_HEIGHT, DEVICE_W, DEVICE_D, TYPE_META } from './constants'

// 生成一台设备（服务器 / 交换机 / 传输设备）
export function createDevice (d, rackName) {
  const meta = TYPE_META[d.type] || TYPE_META.server
  const h = d.h * U_HEIGHT
  const group = new THREE.Group()

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x252b34, metalness: 0.65, roughness: 0.4 })
  const body = new THREE.Mesh(new THREE.BoxGeometry(DEVICE_W, h - 0.006, DEVICE_D), bodyMat)
  body.castShadow = true
  group.add(body)

  const z = DEVICE_D / 2 + 0.003

  // 前面板：深色底 + 类型细色条 + 面板细节
  const panel = new THREE.Mesh(
    new THREE.PlaneGeometry(DEVICE_W - 0.03, h - 0.014),
    new THREE.MeshStandardMaterial({ color: 0x1d232c, metalness: 0.4, roughness: 0.5 })
  )
  panel.position.set(0, 0, z)
  group.add(panel)

  const accent = new THREE.Mesh(
    new THREE.PlaneGeometry(0.012, h * 0.5),
    new THREE.MeshBasicMaterial({ color: meta.color })
  )
  accent.position.set(-DEVICE_W / 2 + 0.025, 0, z + 0.002)
  group.add(accent)

  if (d.type === 'server') {
    const bays = d.h > 1 ? 8 : 4
    const bayW = (DEVICE_W - 0.1) / bays
    const bayMat = new THREE.MeshStandardMaterial({ color: 0x11161d })
    for (let i = 0; i < bays; i++) {
      const bay = new THREE.Mesh(new THREE.PlaneGeometry(bayW * 0.85, h * 0.5), bayMat)
      bay.position.set(-DEVICE_W / 2 + 0.05 + bayW * (i + 0.5), 0, z + 0.002)
      group.add(bay)
    }
    const led = new THREE.Mesh(
      new THREE.CircleGeometry(0.006, 8),
      new THREE.MeshBasicMaterial({ color: 0x22ff88 })
    )
    led.position.set(DEVICE_W / 2 - 0.035, h * 0.25, z + 0.004)
    group.add(led)
  } else if (d.type === 'switch') {
    const cols = Math.min(24, Math.floor((DEVICE_W - 0.1) / 0.018))
    const portW = (DEVICE_W - 0.1) / cols
    const portMat = new THREE.MeshBasicMaterial({ color: 0x05090f })
    for (let i = 0; i < cols; i++) {
      const port = new THREE.Mesh(new THREE.PlaneGeometry(portW * 0.7, h * 0.3), portMat)
      port.position.set(-DEVICE_W / 2 + 0.06 + portW * (i + 0.5), 0, z + 0.002)
      group.add(port)
    }
  } else {
    const slots = 8
    const slotW = (DEVICE_W - 0.1) / slots
    const slotMat = new THREE.MeshStandardMaterial({ color: 0x0b1017 })
    for (let i = 0; i < slots; i++) {
      const slot = new THREE.Mesh(new THREE.PlaneGeometry(slotW * 0.72, h * 0.66), slotMat)
      slot.position.set(-DEVICE_W / 2 + 0.05 + slotW * (i + 0.5), 0, z + 0.002)
      group.add(slot)
      const port = new THREE.Mesh(
        new THREE.PlaneGeometry(slotW * 0.26, h * 0.14),
        new THREE.MeshBasicMaterial({ color: 0x67e8f9 })
      )
      port.position.set(-DEVICE_W / 2 + 0.05 + slotW * (i + 0.5), -h * 0.18, z + 0.004)
      group.add(port)
    }
  }

  group.userData.info = {
    name: d.name,
    type: d.type,
    typeLabel: meta.label,
    rack: rackName,
    uStart: d.u,
    uEnd: d.u + d.h - 1,
    desc: d.desc || '',
    ip: d.ip || '-',
    sn: d.sn || '-',
    group: d.group || '-'
  }

  // 选中描边（默认隐藏）
  const outline = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(DEVICE_W + 0.012, h + 0.004, DEVICE_D + 0.012)),
    new THREE.LineBasicMaterial({
      color: 0x22d3ee, transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false
    })
  )
  outline.visible = false
  group.add(outline)

  group.userData.setSelected = function (selected) {
    outline.visible = selected
  }

  return group
}
