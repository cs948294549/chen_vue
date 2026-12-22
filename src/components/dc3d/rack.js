import * as THREE from 'three'
import {
  U_HEIGHT, RACK_W, RACK_D, RACK_FRAME, COLORS, makeLabelTexture, getURulerTexture
} from './constants'
import { createDevice } from './device'

// 生成机柜（暗色柜体 + 玻璃前门 + 选中描边 + 顶部名牌）
export function createRack (cfg, totalU) {
  const U = U_HEIGHT
  const bodyH = totalU * U + RACK_FRAME * 2
  const group = new THREE.Group()
  group.name = 'rack-' + cfg.name

  const materials = []
  const track = mat => { materials.push(mat); return mat }

  // --- 柜体：侧板 + 背板 + 顶/底框 ---
  const sideMat = track(new THREE.MeshStandardMaterial({
    color: COLORS.rackSide, metalness: 0.55, roughness: 0.5
  }))
  const frameMat = track(new THREE.MeshStandardMaterial({
    color: COLORS.rackDark, metalness: 0.6, roughness: 0.45
  }))

  const sideGeo = new THREE.BoxGeometry(0.03, bodyH, RACK_D)
  const left = new THREE.Mesh(sideGeo, sideMat)
  left.position.set(-RACK_W / 2 + 0.015, bodyH / 2, 0)
  left.castShadow = true
  group.add(left)
  const right = new THREE.Mesh(sideGeo, sideMat)
  right.position.set(RACK_W / 2 - 0.015, bodyH / 2, 0)
  right.castShadow = true
  group.add(right)

  const back = new THREE.Mesh(new THREE.BoxGeometry(RACK_W, bodyH, 0.03), sideMat)
  back.position.set(0, bodyH / 2, -RACK_D / 2 + 0.015)
  group.add(back)

  // 内部背板压暗，避免透过玻璃看到地板
  const innerBack = new THREE.Mesh(
    new THREE.PlaneGeometry(RACK_W - 0.06, bodyH - 0.1),
    track(new THREE.MeshStandardMaterial({ color: 0x080c12, roughness: 0.9 }))
  )
  innerBack.position.set(0, bodyH / 2, -RACK_D / 2 + 0.05)
  group.add(innerBack)

  const capGeo = new THREE.BoxGeometry(RACK_W, RACK_FRAME, RACK_D)
  const bottom = new THREE.Mesh(capGeo, frameMat)
  bottom.position.y = RACK_FRAME / 2
  bottom.castShadow = true
  group.add(bottom)
  const top = new THREE.Mesh(capGeo, frameMat)
  top.position.y = bodyH - RACK_FRAME / 2
  top.castShadow = true
  group.add(top)

  // --- 设备 ---
  const servers = []
  const deviceGroups = []
  cfg.devices.forEach(d => {
    if (d.u + d.h - 1 > totalU) return
    const dev = createDevice(d, cfg.name)
    const h = d.h * U
    const y = RACK_FRAME + (d.u - 1) * U + h / 2
    dev.position.set(0, y, RACK_D / 2 - 0.1 - (RACK_D - 0.2) / 2 - 0.04)
    dev.traverse(o => { if (o.material) track(o.material) })
    group.add(dev)
    servers.push(d)
    deviceGroups.push(dev)
  })

  // --- 前门玻璃 ---
  const glassMat = track(new THREE.MeshPhysicalMaterial({
    color: COLORS.glass, transparent: true, opacity: 0.16, roughness: 0.08,
    metalness: 0.2, depthWrite: false, side: THREE.DoubleSide
  }))
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(RACK_W - 0.06, bodyH - 0.08), glassMat)
  glass.position.set(0, bodyH / 2, RACK_D / 2 - 0.01)
  glass.userData.skipPick = true // 玻璃不参与拾取，让射线穿透到内部设备
  group.add(glass)

  // --- U 位刻度（左侧导轨，U1 在底部）---
  const rulerMat = track(new THREE.MeshBasicMaterial({
    map: getURulerTexture(totalU), transparent: true, opacity: 0.85, depthWrite: false
  }))
  const ruler = new THREE.Mesh(
    new THREE.PlaneGeometry(0.1, totalU * U),
    rulerMat
  )
  ruler.position.set(-RACK_W / 2 + 0.075, RACK_FRAME + (totalU * U) / 2, RACK_D / 2 + 0.002)
  ruler.userData.skipPick = true
  group.add(ruler)

  // --- 描边（默认细线 + 选中发光层）---
  const edgeGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(RACK_W, bodyH, RACK_D))
  const edgeMat = track(new THREE.LineBasicMaterial({
    color: COLORS.edgeNormal, transparent: true, opacity: 0.35
  }))
  const edges = new THREE.LineSegments(edgeGeo, edgeMat)
  edges.position.y = bodyH / 2
  group.add(edges)

  const glowMat = track(new THREE.LineBasicMaterial({
    color: COLORS.cyan, transparent: true, opacity: 0.55,
    blending: THREE.AdditiveBlending, depthWrite: false
  }))
  const glow = new THREE.LineSegments(edgeGeo.clone(), glowMat)
  glow.position.y = bodyH / 2
  glow.scale.set(1.035, 1.012, 1.035)
  glow.visible = false
  group.add(glow)

  // 选中时柜顶的青色顶盖高亮
  const topGlowMat = track(new THREE.MeshBasicMaterial({
    color: COLORS.cyan, transparent: true, opacity: 0.85,
    blending: THREE.AdditiveBlending, depthWrite: false
  }))
  const topGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(RACK_W + 0.02, RACK_D + 0.02),
    topGlowMat
  )
  topGlow.rotation.x = -Math.PI / 2
  topGlow.position.y = bodyH + 0.004
  topGlow.visible = false
  group.add(topGlow)

  // --- 顶部名牌（斜放）---
  const texNormal = makeLabelTexture(cfg.name, {
    width: 256, height: 96, color: '#cfdbe6', font: 'bold 42px sans-serif'
  })
  const texSelected = makeLabelTexture(cfg.name, {
    width: 256, height: 96, bg: '#22d3ee', border: '#e6fdff', borderWidth: 6,
    color: '#062a33', font: 'bold 46px sans-serif'
  })
  const labelMat = track(new THREE.MeshBasicMaterial({
    map: texNormal, transparent: true, depthWrite: false
  }))
  const label = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.17), labelMat)
  label.position.set(0, bodyH + 0.16, 0.12)
  label.rotation.x = -0.5
  group.add(label)

  // --- 选中 / 压暗控制 ---
  materials.forEach(mat => {
    mat.userData.baseOpacity = mat.transparent ? mat.opacity : 1
    mat.userData.baseTransparent = mat.transparent
  })

  const info = {
    name: cfg.name,
    row: cfg.row,
    col: cfg.col,
    totalU: totalU,
    devices: servers
  }
  group.userData.info = info
  group.userData.deviceGroups = deviceGroups

  group.userData.setSelected = function (selected) {
    edgeMat.color.setHex(selected ? COLORS.cyan : COLORS.edgeNormal)
    edgeMat.opacity = selected ? 1 : 0.35
    glow.visible = selected
    topGlow.visible = selected
    glassMat.color.setHex(selected ? COLORS.glassSelected : COLORS.glass)
    glassMat.opacity = selected ? 0.26 : 0.16
    rulerMat.opacity = selected ? 1 : 0.85
    labelMat.map = selected ? texSelected : texNormal
    labelMat.needsUpdate = true
    label.position.y = bodyH + (selected ? 0.2 : 0.16)
    const s = selected ? 1.15 : 1
    label.scale.set(s, s, s)
  }

  group.userData.setDimmed = function (dimmed) {
    materials.forEach(mat => {
      if (mat === edgeMat || mat === glowMat || mat === topGlowMat) return
      if (dimmed) {
        mat.transparent = true
        mat.opacity = (mat.userData.baseOpacity || 1) * 0.35
      } else {
        mat.transparent = mat.userData.baseTransparent
        mat.opacity = mat.userData.baseOpacity
      }
      mat.needsUpdate = true
    })
    edgeMat.opacity = dimmed ? 0.15 : 0.35
    labelMat.opacity = dimmed ? 0.35 : 1
  }

  return group
}
