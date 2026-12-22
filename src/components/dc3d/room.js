import * as THREE from 'three'
import { COLORS } from './constants'

// 生成机房地面、网格、通道高亮和房间外框线
export function createRoom (opts) {
  const o = Object.assign({ width: 18, depth: 16, aisleWidth: 1.1, aisles: [] }, opts || {})
  const group = new THREE.Group()

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(o.width, o.depth),
    new THREE.MeshStandardMaterial({ color: COLORS.floor, roughness: 0.9 })
  )
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  group.add(floor)

  const grid = new THREE.GridHelper(o.width, Math.round(o.width * 2), 0x1f3a4d, 0x16293a)
  grid.position.y = 0.002
  group.add(grid)

  // 房间外框（青色发光细线）
  const roomEdges = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(o.width, 3.6, o.depth)),
    new THREE.LineBasicMaterial({ color: COLORS.cyan, transparent: true, opacity: 0.55 })
  )
  roomEdges.position.y = 1.8
  group.add(roomEdges)

  // 通道高亮条
  o.aisles.forEach(z => {
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(o.width - 2, o.aisleWidth),
      new THREE.MeshBasicMaterial({
        color: 0x9fd8ff, transparent: true, opacity: 0.06, depthWrite: false
      })
    )
    strip.rotation.x = -Math.PI / 2
    strip.position.set(0, 0.004, z)
    group.add(strip)

    const halfW = (o.width - 2) / 2
    const halfD = o.aisleWidth / 2
    const borderGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-halfW, 0.006, z - halfD),
      new THREE.Vector3(halfW, 0.006, z - halfD),
      new THREE.Vector3(halfW, 0.006, z + halfD),
      new THREE.Vector3(-halfW, 0.006, z + halfD),
      new THREE.Vector3(-halfW, 0.006, z - halfD)
    ])
    const border = new THREE.Line(
      borderGeo,
      new THREE.LineBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.45 })
    )
    group.add(border)
  })

  return group
}
