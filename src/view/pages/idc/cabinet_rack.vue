<template>
  <div class="rack-page" v-loading="loading">
    <div class="rack-toolbar">
      <div class="toolbar-left">
        <i class="el-icon-cpu"></i>
        <span class="page-title">机柜 U 位</span>
        <el-button size="mini" icon="el-icon-back" @click="goBack">返回布局</el-button>
        <el-button size="mini" icon="el-icon-s-grid" @click="goOverview">按排查看</el-button>
      </div>
      <div class="toolbar-right">
        <el-button size="mini" icon="el-icon-refresh" @click="loadDetail">刷新</el-button>
        <el-button size="mini" type="primary" icon="el-icon-upload2" :disabled="!cabinet || cabinet.status !== 1" @click="openPlaceDialog(null, null)">上架设备</el-button>
      </div>
    </div>

    <div v-if="cabinet" class="rack-body">
      <!-- 左侧 U 位视图 -->
      <div class="rack-panel">
        <div class="rack-summary">
          <div class="summary-line">
            <span>机房：<b>{{ cabinet.room_code }} {{ cabinet.room_name }}</b></span>
            <span>模块：<b>{{ cabinet.module_code }}</b></span>
            <span>机柜：<b>{{ cabinet.cabinet_no }}</b></span>
            <el-tag size="mini" :type="statusMeta.tag">{{ statusMeta.label }}</el-tag>
          </div>
          <div class="summary-line">
            <span>总 U：<b>{{ cabinet.u_height }}U</b></span>
            <span>已用：<b>{{ cabinet.used_u || 0 }}U</b></span>
            <span>空余：<b>{{ cabinet.free_u || 0 }}U</b></span>
            <span>设备数：<b>{{ cabinet.device_count || 0 }}</b></span>
            <el-tag v-if="conflictCount" size="mini" type="danger">U位冲突 {{ conflictCount }} 台</el-tag>
          </div>
          <div class="summary-line">
            <span>描述：{{ cabinet.description || "--" }}</span>
            <span>空闲区间：{{ freeRangeText(freeRanges) }}</span>
          </div>
          <div class="summary-line">
            <span>额定功率：<b>{{ formatPower(cabinet.rated_power_w) }}</b></span>
            <span>已用功率：<b>{{ formatPower(cabinet.used_power_w) }}</b></span>
            <span>功率负载率：<b :style="{ color: cabinet.power_over ? '#f56c6c' : '#303133' }">{{ cabinet.power_rate || 0 }}%</b></span>
            <el-tag v-if="cabinet.power_over" size="mini" type="danger">超电</el-tag>
          </div>
        </div>

        <div class="rack-scroll">
          <div ref="rackWrap" class="rack-wrap" @dragover.prevent="onRackDragOver" @drop.prevent="onRackDrop">
            <RackFront
              :u-height="cabinet.u_height"
              :devices="devices"
              :row-height="15"
              :cabinet-color="statusMeta.color"
              draggable
              :highlight="highlightRange"
              :drop-highlight="dropPreview"
              @u-click="onUClick"
              @device-click="onDeviceClick"
              @device-dragstart="onDeviceDragStart"
              @device-dragend="clearDropPreview" />
          </div>
        </div>
        <div class="rack-tip">
          <i class="el-icon-info"></i>
          点击空闲 U 位可上架设备；拖动设备块到目标 U 位可移动；点击设备块查看详情。
        </div>
      </div>

      <!-- 右侧信息 -->
      <div class="right-panel">
        <div class="card">
          <div class="card-title">机柜信息</div>
          <div class="card-body info-grid">
            <div><span>所属机房</span>{{ cabinet.room_code }} {{ cabinet.room_name }}</div>
            <div><span>所属模块</span>{{ cabinet.module_code }} {{ cabinet.module_name }}</div>
            <div><span>机柜编号</span>{{ cabinet.cabinet_no }}</div>
            <div><span>机柜名称</span>{{ cabinet.cabinet_name || "--" }}</div>
            <div><span>描述</span>{{ cabinet.description || "--" }}</div>
            <div><span>额定功率</span>{{ formatPower(cabinet.rated_power_w) }}</div>
            <div><span>已用功率</span>{{ formatPower(cabinet.used_power_w) }}（{{ cabinet.power_rate || 0 }}%）<el-tag v-if="cabinet.power_over" size="mini" type="danger" style="margin-left:6px">超电</el-tag></div>
            <div><span>朝向</span>{{ orientationMeta(cabinet.orientation).arrow }} {{ orientationMeta(cabinet.orientation).label }}</div>
            <div class="info-full"><span>备注</span><div class="remark-text">{{ cabinet.remark || "--" }}</div></div>
          </div>
        </div>

        <div class="card device-card">
          <div class="card-title">
            机柜内设备（{{ devices.length }}）
          </div>
          <div class="card-body table-body">
            <el-table :data="devices" size="mini" border height="100%" @row-click="onDeviceClick">
              <el-table-column prop="device_name" label="设备名" min-width="110" show-overflow-tooltip>
                <template slot-scope="s">
                  <span class="link-text">{{ s.row.device_name }}</span>
                </template>
              </el-table-column>
              <el-table-column label="状态" width="80" align="center">
                <template slot-scope="s">
                  <el-tag size="mini" :type="deviceStatusMeta(s.row.status).tag">{{ deviceStatusMeta(s.row.status).label }}</el-tag>
                </template>
              </el-table-column>
              <el-table-column prop="model_name" label="型号" width="100" show-overflow-tooltip></el-table-column>
              <el-table-column label="U 位" width="130" align="center">
                <template slot-scope="s">
                  {{ formatU(s.row.start_u, s.row.end_u) }}
                  <el-tooltip v-if="s.row.u_conflict" :content="conflictText(s.row)" placement="top">
                    <el-tag size="mini" type="danger" style="margin-left:4px">冲突</el-tag>
                  </el-tooltip>
                </template>
              </el-table-column>
              <el-table-column label="功率" width="75" align="center">
                <template slot-scope="s">{{ formatPower(s.row.rated_power_w) }}</template>
              </el-table-column>
              <el-table-column label="类型" width="85" align="center">
                <template slot-scope="s">
                  <el-tag size="mini" :type="deviceTypeMeta(s.row.device_type).tag">{{ deviceTypeMeta(s.row.device_type).label }}</el-tag>
                </template>
              </el-table-column>
            </el-table>
          </div>
        </div>
      </div>
    </div>

    <el-empty v-else description="请从机房布局或机房总览点击机柜进入"></el-empty>

    <PlaceDialog
      :visible.sync="placeVisible"
      :cabinet-id="currentCabinetId"
      :start-u="placeStartU"
      :device="moveDevice"
      :allow-cabinet="allowCabinet"
      @success="handlePlaceSuccess" />

    <DeviceDrawer
      :visible.sync="drawerVisible"
      :device-id="drawerDeviceId"
      @move="handleMove"
      @place="handleMove"
      @unplace="handleUnplace"
      @changed="loadDetail" />
  </div>
</template>

<script>
import idcApi from "@/api/mapis/idc_interface"
import RackFront from "./components/RackFront.vue"
import PlaceDialog from "./components/PlaceDialog.vue"
import DeviceDrawer from "./components/DeviceDrawer.vue"
import {
  cabinetStatusMeta,
  orientationMeta,
  formatU,
  formatPower,
  freeRangeText,
  deviceTypeMeta,
  deviceStatusMeta
} from "./idc_constants"

export default {
  name: "IdcCabinetRack",
  components: { RackFront, PlaceDialog, DeviceDrawer },
  data() {
    return {
      loading: false,
      currentCabinetId: null,
      cabinet: null,
      devices: [],
      freeRanges: [],
      drawerVisible: false,
      drawerDeviceId: null,
      placeVisible: false,
      placeStartU: null,
      moveDevice: null,
      allowCabinet: false,
      dragDevice: null,
      dropPreview: null,
      selectedDeviceId: null
    }
  },
  computed: {
    statusMeta() {
      return this.cabinet ? cabinetStatusMeta(this.cabinet.status) : cabinetStatusMeta(1)
    },
    conflictCount() {
      return (this.devices || []).filter(d => d.u_conflict).length
    },
    highlightRange() {
      if (!this.selectedDeviceId) return null
      const dev = this.devices.find(d => d.device_id === this.selectedDeviceId)
      if (!dev) return null
      return { start_u: dev.start_u, end_u: dev.end_u }
    }
  },
  watch: {
    "$route.query.cabinet_id"(val) {
      const cabinetId = val ? Number(val) : null
      if (cabinetId !== this.currentCabinetId) {
        this.currentCabinetId = cabinetId
        this.devices = []
        this.cabinet = null
        this.selectedDeviceId = null
        if (cabinetId) this.loadDetail()
      }
    },
    "$route.query.device_id"(val) {
      if (val && this.cabinet) {
        this.selectedDeviceId = Number(val)
        this.openDeviceDrawer(Number(val))
      }
    }
  },
  created() {
    this.init()
  },
  methods: {
    formatU,
    formatPower,
    freeRangeText,
    deviceTypeMeta,
    deviceStatusMeta,
    orientationMeta,
    conflictText(row) {
      const list = (row.conflict_devices || []).map(c => `${c.device_name || c.sn}（${formatU(c.start_u, c.end_u)}）`)
      return list.length ? `与 ${list.join("、")} 位置冲突` : "U 位冲突"
    },
    init() {
      const queryId = this.$route.query.cabinet_id ? Number(this.$route.query.cabinet_id) : null
      if (!queryId) {
        this.currentCabinetId = null
        this.cabinet = null
        return
      }
      this.currentCabinetId = queryId
      this.loadDetail()
    },
    loadDetail() {
      if (!this.currentCabinetId) return
      this.loading = true
      return idcApi.cabinetDetail(this.currentCabinetId).then(data => {
        this.cabinet = data.cabinet
        this.devices = data.devices || []
        this.freeRanges = data.free_ranges || []
        const qDevice = this.$route.query.device_id ? Number(this.$route.query.device_id) : null
        if (qDevice) {
          this.selectedDeviceId = qDevice
          if (this.devices.some(d => d.device_id === qDevice)) this.openDeviceDrawer(qDevice)
        }
      }).catch(err => {
        this.$message.error(err.message || "加载机柜详情失败")
      }).finally(() => {
        this.loading = false
      })
    },
    goBack() {
      this.$router.push({ path: "/pages/idc/room_layout", query: { module_id: this.cabinet ? this.cabinet.module_id : undefined } })
    },
    goOverview() {
      this.$router.push({ path: "/pages/idc/room_view", query: { module_id: this.cabinet ? this.cabinet.module_id : undefined } })
    },
    onUClick(u) {
      if (!this.cabinet) return
      if (this.cabinet.status !== 1) {
        this.$message.warning("当前机柜不是启用状态，不能上架设备")
        return
      }
      this.selectedDeviceId = null
      this.openPlaceDialog(u, null, false)
    },
    onDeviceClick(d) {
      this.selectedDeviceId = d.device_id
      this.openDeviceDrawer(d.device_id)
    },
    openDeviceDrawer(deviceId) {
      this.drawerDeviceId = deviceId
      this.drawerVisible = true
    },
    openPlaceDialog(startU, device, allowCabinet) {
      this.placeStartU = startU
      this.moveDevice = device
      this.allowCabinet = !!allowCabinet
      this.placeVisible = true
    },
    handlePlaceSuccess() {
      this.selectedDeviceId = null
      this.loadDetail()
    },
    handleMove(dev) {
      this.drawerVisible = false
      this.openPlaceDialog(null, dev, true)
    },
    handleUnplace(dev) {
      this.$confirm(`确定将设备「${dev.device_name}」从机柜下架吗？`, "下架设备", { type: "warning" }).then(() => {
        return idcApi.deviceUnplace(dev.device_id)
      }).then(() => {
        this.$message.success("下架成功")
        this.drawerVisible = false
        this.selectedDeviceId = null
        this.loadDetail()
      }).catch(err => {
        if (err !== "cancel" && err !== "close") this.$message.error((err && err.message) || "下架失败")
      })
    },
    onDeviceDragStart(dev, e) {
      this.dragDevice = dev
      this.dropPreview = null
      e.dataTransfer.effectAllowed = "move"
      e.dataTransfer.setData("text/plain", String(dev.device_id))
    },
    clearDropPreview() {
      this.dropPreview = null
    },
    calcDropStartU(clientY, dev) {
      // 以内层机框为基准：外层 rack-container 还有内边距和柜框边框，直接用外层顶部会导致落点偏移
      const frameEl = this.$refs.rackWrap ? this.$refs.rackWrap.querySelector(".rack-frame") : null
      const rect = (frameEl || this.$refs.rackWrap).getBoundingClientRect()
      const rowHeight = 15
      const rawRow = Math.floor((clientY - rect.top) / rowHeight)
      const rowIndex = Math.max(0, Math.min(this.cabinet.u_height - 1, rawRow))
      const topU = this.cabinet.u_height - rowIndex
      const maxStart = Math.max(1, this.cabinet.u_height - dev.u_size + 1)
      let startU = topU - dev.u_size + 1
      startU = Math.max(1, Math.min(maxStart, startU))
      return startU
    },
    onRackDragOver(e) {
      if (!this.dragDevice || !this.cabinet) return
      const dev = this.dragDevice
      const startU = this.calcDropStartU(e.clientY, dev)
      const endU = startU + (Number(dev.u_size) || 1) - 1
      const occupied = this.devices.some(d =>
        d.device_id !== dev.device_id && d.start_u <= endU && d.end_u >= startU
      )
      const valid = this.cabinet.status === 1
      const prev = this.dropPreview
      if (!prev || prev.start_u !== startU || prev.end_u !== endU || prev.valid !== valid || prev.conflict !== occupied) {
        this.dropPreview = { start_u: startU, end_u: endU, valid, conflict: occupied }
      }
    },
    onRackDrop(e) {
      if (!this.dragDevice || !this.cabinet) return
      const dev = this.dragDevice
      this.dragDevice = null
      this.dropPreview = null
      if (this.cabinet.status !== 1) {
        this.$message.warning("当前机柜不是启用状态，不能移动设备")
        return
      }
      const startU = this.calcDropStartU(e.clientY, dev)
      idcApi.devicePlace({
        device_id: dev.device_id,
        cabinet_id: this.currentCabinetId,
        start_u: startU
      }).then(() => {
        this.$message.success("移动成功")
        this.loadDetail()
      }).catch(err => {
        this.$message.error(err.message || "移动失败")
      })
    }
  }
}
</script>

<style scoped>
.rack-page {
  min-height: 100%;
  display: flex;
  flex-direction: column;
}
.rack-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 12px;
  flex-wrap: wrap;
}
.toolbar-left, .toolbar-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.page-title {
  font-size: 16px;
  font-weight: 600;
  color: #303133;
}
.rack-body {
  display: flex;
  gap: 12px;
  flex: 1;
  min-height: 0;
}
.rack-panel {
  width: 560px;
  flex-shrink: 0;
  border: 1px solid #e4e7ed;
  border-radius: 4px;
  background: #fff;
  display: flex;
  flex-direction: column;
  padding: 12px;
  box-sizing: border-box;
}
.rack-summary {
  background: #f5f7fa;
  border-radius: 4px;
  padding: 8px 10px;
  margin-bottom: 10px;
}
.summary-line {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  font-size: 12px;
  color: #606266;
  line-height: 1.8;
}
.rack-scroll {
  flex: 1;
  overflow-y: auto;
  display: flex;
  justify-content: center;
  padding: 4px 0;
}
.rack-wrap {
  width: 220px;
}
.rack-tip {
  margin-top: 8px;
  font-size: 12px;
  color: #909399;
}
.right-panel {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.card {
  border: 1px solid #e4e7ed;
  border-radius: 4px;
  background: #fff;
  overflow: hidden;
}
.card-title {
  padding: 9px 12px;
  font-size: 13px;
  font-weight: 600;
  color: #303133;
  background: #f5f7fa;
  border-bottom: 1px solid #ebeef5;
}
.card-body {
  padding: 12px;
}
.info-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px 16px;
  font-size: 12px;
  color: #606266;
}
.info-grid span {
  display: inline-block;
  width: 72px;
  color: #909399;
}
.info-full {
  grid-column: 1 / -1;
  display: flex;
  align-items: flex-start;
}
.remark-text {
  flex: 1;
  white-space: pre-wrap;
  word-break: break-word;
  line-height: 1.6;
}
.device-card {
  flex: 1;
  min-height: 240px;
  display: flex;
  flex-direction: column;
}
.table-body {
  flex: 1;
  min-height: 0;
  padding: 0;
}
.link-text {
  color: #409eff;
  cursor: pointer;
}
</style>
