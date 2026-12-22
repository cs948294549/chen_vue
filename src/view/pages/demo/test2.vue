<template>
  <div class="dc3d-page">
    <!-- 顶部统计条 -->
    <div class="dc3d-topbar">
      <b>2F-4D · 图纸布局</b>
      <span>{{ rackTotal }} 台机柜 · {{ serverTotal }} 台服务器</span>
      <span class="dot green"></span>启用 109
      <span class="dot orange"></span>预留 10
    </div>

    <!-- 左侧控制面板 -->
    <div class="dc3d-panel">
      <div class="panel-title">机房 3D 视图</div>
      <div class="panel-row">
        <span class="label">机柜 U 数</span>
        <el-select v-model="totalU" size="mini" style="width: 90px">
          <el-option v-for="n in [24, 42, 47]" :key="n" :label="n + 'U'" :value="n" />
        </el-select>
      </div>
      <div class="panel-row">
        <el-button size="mini" @click="resetView">重置视角</el-button>
      </div>
      <div class="tip">左键旋转 · 滚轮缩放 · 右键平移 · 点击机柜选中</div>
    </div>

    <!-- 选中机柜卡片 -->
    <div v-if="selected" class="dc3d-card">
      <div class="card-head">
        <span class="card-title">{{ selected.name }}</span>
        <span class="card-count">{{ selected.devices.length }} 台服务器</span>
      </div>
      <div class="card-actions">
        <el-button type="success" size="small" icon="el-icon-box" @click="focusSelected">进入立体视图</el-button>
        <el-button size="small" icon="el-icon-full-screen" @click="backToOverview">返回全图</el-button>
      </div>
      <div class="card-tip">点选机柜内设备查看详情，点下方服务器可定位。</div>
      <div v-if="selectedDevice" class="device-detail">
        <div class="dd-title">{{ selectedDevice.name }} <span>· U{{ selectedDevice.uStart }}-U{{ selectedDevice.uEnd }}</span></div>
        <div class="dd-line">类型：{{ selectedDevice.typeLabel }}　业务 IP：{{ selectedDevice.ip }}</div>
        <div class="dd-line">序列号：{{ selectedDevice.sn }}　业务组：{{ selectedDevice.group }}</div>
      </div>
      <table class="card-table">
        <thead>
          <tr><th>U 位</th><th>业务 IP / 序列号</th><th>型号 / 业务组</th></tr>
        </thead>
        <tbody>
          <tr
            v-for="d in selected.devices"
            :key="d.name + d.u"
            class="device-row"
            :class="{ active: selectedDevice && selectedDevice.name === d.name && selectedDevice.uStart === d.u }"
            @click="selectDeviceByData(d)"
          >
            <td class="td-u">U{{ d.u }}</td>
            <td>
              <div>{{ d.ip || '-' }}</div>
              <div class="sub">{{ d.sn || '-' }}</div>
            </td>
            <td>
              <div>{{ d.name }}</div>
              <div class="sub">{{ d.group || '-' }}</div>
            </td>
          </tr>
          <tr v-if="!selected.devices.length">
            <td colspan="3" class="empty">该机柜暂无设备</td>
          </tr>
        </tbody>
      </table>
    </div>

    <div ref="container" class="dc3d-canvas"></div>
  </div>
</template>

<script>
import * as THREE from 'three'
import { RACK_W, RACK_D } from '../../../components/dc3d/constants'
import { createRack } from '../../../components/dc3d/rack'
import { createRoom } from '../../../components/dc3d/room'

const ROWS = 5
const COLS = 8
const X_SPACING = RACK_W + 0.3
const Z_SPACING = RACK_D + 1.3

// 用机柜名生成稳定的伪随机种子
function seedOf (str) {
  let h = 0
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0
  return h
}

// 生成机房机柜布局与设备
function buildLayout () {
  const layout = []
  const used = {}
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const name = String.fromCharCode(65 + r) + String(c + 1).padStart(3, '0')
      const cfg = {
        name,
        row: r + 1,
        col: c + 1,
        x: (c - (COLS - 1) / 2) * X_SPACING,
        z: (r - (ROWS - 1) / 2) * Z_SPACING,
        devices: []
      }
      if (name === 'E004') {
        cfg.devices = [
          { type: 'server', name: 'PowerEdge R720xd', u: 30, h: 2, ip: '10.32.208.171', sn: '72WS342', group: 'discard' }
        ]
      } else {
        let seed = seedOf(name)
        const rand = () => {
          seed = (seed * 1103515245 + 12345) >>> 0
          return seed / 4294967296
        }
        let u = 41
        if (rand() < 0.85) {
          cfg.devices.push({ type: 'switch', name: 'CSW-' + name, u: u, h: 1, ip: '10.32.0.' + (r * COLS + c + 1), sn: '-' })
          u -= 2
        }
        const n = Math.floor(rand() * 6)
        for (let i = 0; i < n && u > 2; i++) {
          const h = rand() < 0.5 ? 2 : 1
          cfg.devices.push({
            type: 'server',
            name: rand() < 0.4 ? 'PowerEdge R740' : 'PowerEdge R720xd',
            u: u - h + 1,
            h,
            ip: '10.32.' + (100 + r * 4 + c) + '.' + (10 + i),
            sn: 'SN' + (100000 + Math.floor(rand() * 899999)),
            group: ['计算', '存储', '缓存', '管理'][Math.floor(rand() * 4)]
          })
          u -= h + 1
        }
      }
      used[name] = cfg
      layout.push(cfg)
    }
  }
  return { layout, used }
}

export default {
  name: 'test2',
  data () {
    return {
      totalU: 42,
      selected: null,
      selectedDevice: null,
      rackTotal: 0,
      serverTotal: 0
    }
  },
  watch: {
    totalU () {
      this.rebuild()
    }
  },
  mounted () {
    this.initScene()
    this.buildRoom()
    this.rebuild()
    this.animate()
    window.addEventListener('resize', this.onResize)
  },
  beforeDestroy () {
    window.removeEventListener('resize', this.onResize)
    if (this.raf) cancelAnimationFrame(this.raf)
    if (this.renderer) this.renderer.dispose()
  },
  methods: {
    // ---------- 场景初始化 ----------
    initScene () {
      const container = this.$refs.container
      const w = container.clientWidth || 800
      const h = container.clientHeight || 600

      this.scene = new THREE.Scene()
      this.scene.background = new THREE.Color(0x070e16)
      this.scene.fog = new THREE.Fog(0x070e16, 18, 34)

      this.camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 100)

      this.renderer = new THREE.WebGLRenderer({ antialias: true })
      this.renderer.setPixelRatio(window.devicePixelRatio)
      this.renderer.setSize(w, h)
      this.renderer.shadowMap.enabled = true
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
      container.appendChild(this.renderer.domElement)

      // 灯光
      this.scene.add(new THREE.AmbientLight(0x8899aa, 0.45))
      const hemi = new THREE.HemisphereLight(0xbfe3ff, 0x0a1220, 0.55)
      this.scene.add(hemi)
      const dirLight = new THREE.DirectionalLight(0xffffff, 0.85)
      dirLight.position.set(8, 14, 10)
      dirLight.castShadow = true
      dirLight.shadow.mapSize.set(1024, 1024)
      dirLight.shadow.camera.left = -12
      dirLight.shadow.camera.right = 12
      dirLight.shadow.camera.top = 12
      dirLight.shadow.camera.bottom = -12
      this.scene.add(dirLight)
      const fill = new THREE.DirectionalLight(0x6fb7ff, 0.3)
      fill.position.set(-8, 6, -8)
      this.scene.add(fill)

      // 简易轨道控制
      this.orbit = { target: new THREE.Vector3(0, 1.1, 0), radius: 16, theta: 0.55, phi: 1.0 }
      this.bindControls()
    },

    bindControls () {
      const el = this.renderer.domElement
      const raycaster = new THREE.Raycaster()
      const mouse = new THREE.Vector2()
      let mode = null
      let lastX = 0
      let lastY = 0
      let downX = 0
      let downY = 0
      let moved = false

      this.pickTarget = (clientX, clientY) => {
        const rect = el.getBoundingClientRect()
        mouse.x = ((clientX - rect.left) / rect.width) * 2 - 1
        mouse.y = -((clientY - rect.top) / rect.height) * 2 + 1
        raycaster.setFromCamera(mouse, this.camera)
        raycaster.params.Line.threshold = 0.001
        if (!this.rackGroup) return null
        const hits = raycaster.intersectObjects(this.rackGroup.children, true)
        // 只取可见的实体面，排除描边线框和隐藏的高亮层
        const hit = hits.find(h => {
          if (!h.object.isMesh) return false
          if (h.object.userData.skipPick) return false
          let o = h.object
          while (o && o !== this.rackGroup) {
            if (!o.visible) return false
            o = o.parent
          }
          return true
        })
        if (!hit) return null
        // 先看是不是命中了机柜里的设备
        let device = hit.object
        while (device && device.parent && !device.userData.setSelected) device = device.parent
        // 找所属机柜
        let obj = hit.object
        while (obj && obj.parent !== this.rackGroup) obj = obj.parent
        const rack = obj && obj.userData.info ? obj : null
        if (!rack) return null
        const dev = device && device !== rack && device.parent === rack ? device : null
        return { rack, device: dev }
      }

      el.addEventListener('contextmenu', e => e.preventDefault())
      el.addEventListener('pointerdown', e => {
        mode = e.button === 2 || e.shiftKey ? 'pan' : 'rotate'
        lastX = downX = e.clientX
        lastY = downY = e.clientY
        moved = false
        el.setPointerCapture(e.pointerId)
      })
      el.addEventListener('pointerup', e => {
        mode = null
        try { el.releasePointerCapture(e.pointerId) } catch (err) {}
        if (!moved && e.button === 0) {
          const t = this.pickTarget(e.clientX, e.clientY)
          if (t) {
            this.selectRack(t.rack)
            if (t.device) this.selectDevice(t.device)
            else this.clearDeviceSelection()
          } else {
            this.clearSelection()
          }
        }
      })
      el.addEventListener('pointermove', e => {
        if (mode) {
          const dx = e.clientX - lastX
          const dy = e.clientY - lastY
          lastX = e.clientX
          lastY = e.clientY
          if (Math.abs(e.clientX - downX) + Math.abs(e.clientY - downY) > 4) moved = true
          if (mode === 'rotate') {
            this.orbit.theta -= dx * 0.006
            this.orbit.phi = Math.min(Math.PI * 0.49, Math.max(0.12, this.orbit.phi - dy * 0.006))
          } else {
            const scale = this.orbit.radius * 0.0016
            const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrix, 0)
            const up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrix, 1)
            this.orbit.target.addScaledVector(right, -dx * scale)
            this.orbit.target.addScaledVector(up, dy * scale)
          }
          this.updateCamera()
        } else {
          el.style.cursor = this.pickTarget(e.clientX, e.clientY) ? 'pointer' : 'default'
        }
      })
      el.addEventListener('wheel', e => {
        e.preventDefault()
        this.orbit.radius = Math.min(40, Math.max(2, this.orbit.radius * (e.deltaY > 0 ? 1.1 : 0.9)))
        this.updateCamera()
      }, { passive: false })
      this.updateCamera()
    },

    updateCamera () {
      const { target, radius, theta, phi } = this.orbit
      this.camera.position.set(
        target.x + radius * Math.sin(phi) * Math.sin(theta),
        target.y + radius * Math.cos(phi),
        target.z + radius * Math.sin(phi) * Math.cos(theta)
      )
      this.camera.lookAt(target)
    },

    resetView () {
      this.orbit.target.set(0, 1.1, 0)
      this.orbit.radius = 16
      this.orbit.theta = 0.55
      this.orbit.phi = 1.0
      this.updateCamera()
    },

    // ---------- 机房 ----------
    buildRoom () {
      const aisleZ = []
      for (let r = 0; r < ROWS - 1; r++) {
        aisleZ.push(((r + 0.5) - (ROWS - 1) / 2) * Z_SPACING)
      }
      this.roomGroup = createRoom({
        width: 18,
        depth: ROWS * Z_SPACING + 2,
        aisleWidth: 0.95,
        aisles: aisleZ
      })
      this.scene.add(this.roomGroup)
    },

    // ---------- 机柜 ----------
    rebuild () {
      if (this.rackGroup) {
        this.scene.remove(this.rackGroup)
        this.rackGroup.traverse(o => {
          if (o.geometry) o.geometry.dispose()
          if (o.material && o.material.map) o.material.map.dispose()
        })
      }
      this.rackGroup = new THREE.Group()
      this.scene.add(this.rackGroup)
      this.selectedRack = null
      this.selected = null

      const { layout } = buildLayout()
      let serverTotal = 0
      layout.forEach(cfg => {
        const rack = createRack(cfg, this.totalU)
        rack.position.set(cfg.x, 0, cfg.z)
        this.rackGroup.add(rack)
        serverTotal += cfg.devices.filter(d => d.type === 'server').length
      })
      this.rackTotal = layout.length
      this.serverTotal = serverTotal
    },

    selectRack (rackGroup) {
      if (this.selectedRack === rackGroup) return
      this.clearDeviceSelection()
      this.rackGroup.children.forEach(g => {
        g.userData.setSelected(g === rackGroup)
        g.userData.setDimmed(g !== rackGroup)
      })
      this.selectedRack = rackGroup
      this.selected = rackGroup.userData.info
    },

    selectDevice (deviceGroup) {
      if (!deviceGroup || !deviceGroup.userData.info) return
      if (this.selectedDeviceGroup === deviceGroup) return
      this.clearDeviceSelection()
      deviceGroup.userData.setSelected(true)
      this.selectedDeviceGroup = deviceGroup
      this.selectedDevice = deviceGroup.userData.info
    },

    clearDeviceSelection () {
      if (this.selectedDeviceGroup) {
        this.selectedDeviceGroup.userData.setSelected(false)
      }
      this.selectedDeviceGroup = null
      this.selectedDevice = null
    },

    selectDeviceByData (d) {
      if (!this.selectedRack) return
      const list = this.selectedRack.userData.deviceGroups || []
      const dev = list.find(g => g.userData.info && g.userData.info.name === d.name && g.userData.info.uStart === d.u)
      if (dev) this.selectDevice(dev)
    },

    focusSelected () {
      if (!this.selectedRack) return
      const p = this.selectedRack.position
      this.orbit.target.set(p.x, 1.35, p.z)
      this.orbit.radius = 3.4
      this.orbit.theta = 0
      this.orbit.phi = 1.35
      this.updateCamera()
    },

    backToOverview () {
      this.clearSelection()
      this.resetView()
    },

    clearSelection () {
      this.clearDeviceSelection()
      if (this.selectedRack) {
        this.rackGroup.children.forEach(g => {
          g.userData.setSelected(false)
          g.userData.setDimmed(false)
        })
      }
      this.selectedRack = null
      this.selected = null
    },

    onResize () {
      const container = this.$refs.container
      if (!container || !this.renderer) return
      const w = container.clientWidth
      const h = container.clientHeight
      this.camera.aspect = w / h
      this.camera.updateProjectionMatrix()
      this.renderer.setSize(w, h)
    },

    animate () {
      this.raf = requestAnimationFrame(this.animate)
      this.renderer.render(this.scene, this.camera)
    }
  }
}
</script>

<style scoped>
.dc3d-page {
  position: relative;
  width: 100%;
  height: calc(100vh - 80px);
  min-height: 520px;
  overflow: hidden;
  background: #070e16;
}
.dc3d-canvas {
  width: 100%;
  height: 100%;
}
.dc3d-topbar {
  position: absolute;
  top: 16px;
  left: 16px;
  right: 16px;
  z-index: 10;
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 12px 18px;
  border-radius: 8px;
  background: rgba(11, 22, 34, 0.85);
  border: 1px solid #1e3a4f;
  color: #b7c9d9;
  font-size: 13px;
}
.dc3d-topbar b {
  color: #e6f2fb;
  font-size: 15px;
  margin-right: 8px;
}
.dot {
  display: inline-block;
  width: 9px;
  height: 9px;
  margin-right: -8px;
  border-radius: 2px;
}
.dot.green { background: #2bb673; }
.dot.orange { background: #d99a2b; }

.dc3d-panel {
  position: absolute;
  top: 80px;
  left: 16px;
  z-index: 10;
  width: 200px;
  padding: 14px 16px;
  border-radius: 8px;
  background: rgba(11, 22, 34, 0.85);
  border: 1px solid #1e3a4f;
  color: #b7c9d9;
  font-size: 13px;
}
.panel-title {
  margin-bottom: 12px;
  font-size: 15px;
  font-weight: 600;
  color: #e2e8f0;
}
.panel-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}
.panel-row .label { color: #8ea3b5; }
.tip {
  margin-top: 8px;
  font-size: 12px;
  color: #5f798d;
  line-height: 1.5;
}

.dc3d-card {
  position: absolute;
  top: 80px;
  left: 232px;
  z-index: 10;
  width: 360px;
  padding: 16px 18px;
  border-radius: 10px;
  background: #ffffff;
  color: #1f2937;
  box-shadow: 0 8px 30px rgba(0, 0, 0, 0.45);
  font-size: 13px;
}
.card-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}
.card-title {
  font-size: 17px;
  font-weight: 700;
  color: #0f172a;
}
.card-count {
  color: #6b7280;
  font-size: 13px;
}
.card-actions {
  display: flex;
  gap: 10px;
  margin-bottom: 10px;
}
.card-actions .el-button {
  flex: 1;
}
.card-tip {
  color: #6b7280;
  font-size: 12px;
  margin-bottom: 10px;
}
.card-table {
  width: 100%;
  border-collapse: collapse;
}
.card-table th {
  text-align: left;
  color: #6b7280;
  font-weight: 500;
  font-size: 12px;
  padding: 6px 4px;
  border-bottom: 1px solid #e5e7eb;
}
.card-table td {
  padding: 8px 4px;
  vertical-align: top;
  border-bottom: 1px solid #f1f5f9;
}
.card-table .td-u {
  color: #15803d;
  font-weight: 600;
}
.card-table .sub {
  color: #6b7280;
  font-size: 12px;
}
.card-table .empty {
  color: #9ca3af;
  text-align: center;
  padding: 12px 0;
}
.device-row {
  cursor: pointer;
}
.device-row:hover {
  background: #f0fdf4;
}
.device-row.active {
  background: #dcfce7;
}
.device-detail {
  margin-bottom: 10px;
  padding: 10px 12px;
  border-radius: 6px;
  background: #f0fdf4;
  border: 1px solid #bbf7d0;
  line-height: 1.8;
}
.device-detail .dd-title {
  font-weight: 600;
  color: #166534;
}
.device-detail .dd-title span {
  font-weight: 400;
  color: #4b5563;
}
.device-detail .dd-line {
  color: #374151;
  font-size: 12px;
}
</style>
