<template>
  <div class="room-view-page" v-loading="loading">
    <div class="view-header">
      <div class="header-row">
        <div class="header-left">
          <i class="el-icon-s-grid"></i>
          <span class="page-title">机房总览</span>
          <span v-if="overview && overview.module" class="current-module">{{ overview.module.module_code }} {{ overview.module.module_name }}</span>
        </div>
        <div class="header-right">
          <el-button size="mini" icon="el-icon-back" @click="goLayout">模块布局</el-button>
          <el-button size="mini" icon="el-icon-refresh" @click="loadOverview">刷新</el-button>
        </div>
      </div>

      <div class="toolbar-row">
        <el-button-group class="view-switch">
          <el-button size="mini" :type="displayMode === 'layout' ? 'primary' : ''" @click="displayMode = 'layout'">布局俯视图</el-button>
          <el-button size="mini" :type="displayMode === 'rows' ? 'primary' : ''" @click="displayMode = 'rows'">按排展示</el-button>
        </el-button-group>
        <span class="divider"></span>
        <span
          v-for="s in statusList"
          :key="s.value"
          class="status-filter"
          :class="{ 'is-off': !statusFilter[s.value] }"
          @click="toggleStatus(s.value)">
          <i class="status-square" :style="{ background: s.color }"></i>{{ s.label }}
        </span>
        <template v-if="displayMode === 'rows'">
          <span class="divider"></span>
          <el-button size="mini" :type="viewMode === 'expand' ? 'primary' : ''" @click="viewMode = 'expand'">全部展开</el-button>
          <el-button size="mini" :type="viewMode === 'summary' ? 'primary' : ''" @click="viewMode = 'summary'">机柜总览</el-button>
          <span class="divider"></span>
          <span class="toolbar-label">机柜大小</span>
          <el-select v-model="cabinetSize" size="mini" style="width: 90px">
            <el-option label="放大" value="large"></el-option>
            <el-option label="标准" value="normal"></el-option>
            <el-option label="缩小" value="small"></el-option>
          </el-select>
          <el-checkbox v-model="placeSelect" size="mini" style="margin-left: 8px">上架选位</el-checkbox>
          <span class="toolbar-axis">排方向：{{ rowAxisLabel }}</span>
          <span class="toolbar-hint">↔ 左右滑动或点击排号下方的箭头，查看其他机柜</span>
        </template>
        <template v-else>
          <span class="divider"></span>
          <span class="toolbar-label">缩放</span>
          <el-button-group>
            <el-button size="mini" icon="el-icon-minus" :disabled="layoutZoom <= LAYOUT_ZOOM_LEVELS[0]" @click="zoomOut"></el-button>
            <el-button size="mini" @click="layoutZoom = 1" title="点击恢复 100%">{{ Math.round(layoutZoom * 100) }}%</el-button>
            <el-button size="mini" icon="el-icon-plus" :disabled="layoutZoom >= LAYOUT_ZOOM_LEVELS[LAYOUT_ZOOM_LEVELS.length - 1]" @click="zoomIn"></el-button>
          </el-button-group>
          <span class="toolbar-hint">俯视图展示模块网格中的机柜位置，Ctrl/⌘ + 滚轮或按钮缩放，放大可查看机柜描述，点击机柜查看详情</span>
        </template>
      </div>
    </div>

    <div v-if="displayMode === 'layout'" class="layout-view">
      <template v-if="overview && overview.module">
        <div class="layout-head">
          <span class="layout-title">布局俯视图</span>
          <span class="layout-sub">模块 {{ overview.module.module_code }} · 网格 {{ overview.module.grid_cols }} × {{ overview.module.grid_rows }}</span>
        </div>
        <div class="layout-scroll" @wheel="onLayoutWheel">
          <div class="layout-grid" :style="{ gridTemplateColumns: `repeat(${overview.module.grid_cols}, ${layoutCellSize}px)` }">
            <div
              v-for="cell in layoutCells"
              :key="cell.x + '-' + cell.y"
              class="layout-cell"
              :style="{ width: layoutCellSize + 'px', height: layoutCellSize + 'px' }">
              <div
                v-if="cell.cabinet"
                class="layout-cabinet"
                :class="['orient-' + cell.cabinet.orientation, { 'is-selected': layoutSelectedCabinet && layoutSelectedCabinet.cabinet_id === cell.cabinet.cabinet_id, 'is-disabled': cell.cabinet.status === 3 }]"
                :style="layoutCabinetStyle(cell.cabinet)"
                :title="cabinetTooltip(cell.cabinet)"
                @click="openLayoutCabinet(cell.cabinet)">
                <span class="layout-cabinet-no">{{ cell.cabinet.cabinet_no }}</span>
                <span class="layout-cabinet-desc">{{ cell.cabinet.description || cell.cabinet.cabinet_name || "" }}</span>
                <span class="layout-cabinet-usage">{{ cell.cabinet.used_u || 0 }}/{{ cell.cabinet.u_height }}U</span>
                <i class="front-edge"></i>
                <span v-if="cell.cabinet.power_over" class="layout-power-over">超电</span>
              </div>
            </div>
          </div>
        </div>
      </template>
    </div>

    <div v-else-if="overview && overview.rows && overview.rows.length" class="rows-wrap">
      <div v-for="row in visibleRows" :key="row.row_no" class="row-block">
        <div class="row-label">
          <div class="row-label-text">第{{ row.row_no }}排</div>
          <el-button size="mini" icon="el-icon-arrow-left" @click="scrollRow(row, -1)"></el-button>
          <el-button size="mini" icon="el-icon-arrow-right" @click="scrollRow(row, 1)"></el-button>
        </div>
        <div class="row-scroll" :ref="'rowScroll' + row.row_no">
          <template v-for="item in row.items">
            <div
              v-if="item.type === 'empty'"
              :key="'empty-' + item.from"
              class="empty-slot"
              :title="`空 ${item.count} 个位置（${row.axis === 1 ? 'y' : 'x'}=${item.from}~${item.to}）`">
              <span class="empty-slot-text">空{{ item.count }}格</span>
            </div>
            <div
              v-else
              :key="item.cabinet.cabinet_id"
              class="cabinet-card"
              :class="{ 'is-disabled': item.cabinet.status === 3 }"
              :style="{ width: sizeConf.cardWidth + 'px' }">
              <div class="card-head" :title="item.cabinet.description || ''">
                <span class="status-square" :style="{ background: cabinetColorMeta(item.cabinet).border }"></span>
                <span class="cabinet-no" @click="goCabinet(item.cabinet)">{{ item.cabinet.cabinet_no }}</span>
                <span v-if="item.cabinet.status !== 3" class="detail-link" @click="goCabinet(item.cabinet)">详情</span>
              </div>
              <div v-if="viewMode === 'expand'" class="card-rack">
                <RackFront
                  :u-height="item.cabinet.u_height"
                  :devices="item.cabinet.devices"
                  :row-height="sizeConf.rowHeight"
                  :show-scale="sizeConf.showScale"
                  :cabinet-color="cabinetStatusMeta(item.cabinet.status).color"
                  :compact="true"
                  @u-click="u => handleUClick(item.cabinet, u)"
                  @device-click="d => openDevice(d)" />
              </div>
              <div v-else class="card-mini" :style="{ height: item.cabinet.u_height * sizeConf.rowHeight + 'px' }">
                <div class="mini-rate">{{ item.cabinet.usage_rate || 0 }}%</div>
                <div class="mini-text">已用 {{ item.cabinet.used_u || 0 }}U / {{ item.cabinet.u_height }}U</div>
                <div class="mini-text">{{ item.cabinet.device_count || 0 }} 台设备</div>
              </div>
              <div class="card-foot">
                <span>{{ item.cabinet.used_u || 0 }}/{{ item.cabinet.u_height }} ({{ item.cabinet.usage_rate || 0 }}%)</span>
                <span class="card-power" :class="{ 'is-over': item.cabinet.power_over }">
                  {{ formatPower(item.cabinet.used_power_w) }} / {{ formatPower(item.cabinet.rated_power_w) }}{{ item.cabinet.power_over ? " 超电" : "" }}
                </span>
                <span class="card-desc" :title="item.cabinet.description">{{ item.cabinet.description || "" }}</span>
              </div>
            </div>
          </template>
        </div>
      </div>
    </div>
    <el-empty v-else-if="!loading" :description="currentModuleId ? '当前模块暂无已摆放机柜' : '请从机房列表的模块行点击「按排查看」进入'"></el-empty>

    <div v-if="overview && overview.unplaced_count > 0" class="unplaced-note">
      <i class="el-icon-info"></i> 还有 {{ overview.unplaced_count }} 个机柜未在模块布局中摆放{{ displayMode === "rows" ? "，不参与按排查看" : "，不显示在俯视图中" }}。
    </div>

    <el-drawer :visible.sync="cabinetInfoVisible" direction="rtl" size="460px">
      <div slot="title" class="drawer-title">
        <i class="el-icon-s-grid"></i>
        <span>{{ layoutSelectedCabinet ? layoutSelectedCabinet.cabinet_no : "机柜信息" }}</span>
        <el-tag v-if="layoutSelectedCabinet" size="mini" :type="cabinetStatusMeta(layoutSelectedCabinet.status).tag">{{ cabinetStatusMeta(layoutSelectedCabinet.status).label }}</el-tag>
      </div>
      <div v-if="layoutSelectedCabinet" class="cabinet-info-drawer">
        <el-descriptions :column="1" size="small" border>
          <el-descriptions-item label="所属机房 / 模块">
            {{ overview && overview.room ? overview.room.room_code + " " + overview.room.room_name : "--" }} / {{ overview && overview.module ? overview.module.module_code : "--" }}
          </el-descriptions-item>
          <el-descriptions-item label="机柜编号">{{ layoutSelectedCabinet.cabinet_no }}</el-descriptions-item>
          <el-descriptions-item label="机柜名称">{{ layoutSelectedCabinet.cabinet_name || "--" }}</el-descriptions-item>
          <el-descriptions-item label="描述">{{ layoutSelectedCabinet.description || "--" }}</el-descriptions-item>
          <el-descriptions-item label="状态">{{ cabinetStatusMeta(layoutSelectedCabinet.status).label }}</el-descriptions-item>
          <el-descriptions-item label="朝向">{{ orientationMeta(layoutSelectedCabinet.orientation).arrow }} {{ orientationMeta(layoutSelectedCabinet.orientation).label }}</el-descriptions-item>
          <el-descriptions-item label="位置">第 {{ layoutSelectedCabinet.grid_x + 1 }} 列，第 {{ layoutSelectedCabinet.grid_y + 1 }} 行</el-descriptions-item>
          <el-descriptions-item label="U 位">
            {{ layoutSelectedCabinet.used_u || 0 }}U / {{ layoutSelectedCabinet.u_height }}U（空余 {{ layoutSelectedCabinet.free_u || 0 }}U，{{ layoutSelectedCabinet.usage_rate || 0 }}%）
          </el-descriptions-item>
          <el-descriptions-item label="功率">
            {{ formatPower(layoutSelectedCabinet.used_power_w) }} / {{ formatPower(layoutSelectedCabinet.rated_power_w) }}（{{ layoutSelectedCabinet.power_rate || 0 }}%）
            <el-tag v-if="layoutSelectedCabinet.power_over" size="mini" type="danger" style="margin-left: 6px">超电</el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="设备数">{{ layoutSelectedCabinet.device_count || 0 }} 台</el-descriptions-item>
          <el-descriptions-item label="备注">
            <div class="remark-text">{{ layoutSelectedCabinet.remark || "--" }}</div>
          </el-descriptions-item>
        </el-descriptions>

        <div class="cabinet-device-title">机柜内设备（{{ (layoutSelectedCabinet.devices || []).length }}）</div>
        <el-table :data="layoutSelectedCabinet.devices || []" size="mini" border max-height="260">
          <el-table-column prop="device_name" label="设备名" min-width="110" show-overflow-tooltip></el-table-column>
          <el-table-column label="状态" width="80" align="center">
            <template slot-scope="s">
              <el-tag size="mini" :type="deviceStatusMeta(s.row.status).tag">{{ deviceStatusMeta(s.row.status).label }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="model_name" label="型号" width="100" show-overflow-tooltip></el-table-column>
          <el-table-column label="U 位" width="85" align="center">
            <template slot-scope="s">{{ formatU(s.row.start_u, s.row.end_u) }}</template>
          </el-table-column>
          <el-table-column label="功率" width="70" align="center">
            <template slot-scope="s">{{ formatPower(s.row.rated_power_w) }}</template>
          </el-table-column>
        </el-table>

        <div class="cabinet-info-actions">
          <el-button type="primary" size="small" icon="el-icon-view" @click="goSelectedCabinet">查看 U 位</el-button>
          <el-button size="small" @click="cabinetInfoVisible = false">关闭</el-button>
        </div>
      </div>
    </el-drawer>

    <PlaceDialog
      :visible.sync="placeVisible"
      :cabinet-id="placeCabinetId"
      :start-u="placeStartU"
      :device="placeDevice"
      :allow-cabinet="placeAllowCabinet"
      @success="loadOverview" />

    <DeviceDrawer
      :visible.sync="drawerVisible"
      :device-id="drawerDeviceId"
      @move="handleMove"
      @place="handleMove"
      @unplace="handleUnplace"
      @delete="handleDelete"
      @changed="loadOverview" />
  </div>
</template>

<script>
import idcApi from "@/api/mapis/idc_interface"
import RackFront from "./components/RackFront.vue"
import PlaceDialog from "./components/PlaceDialog.vue"
import DeviceDrawer from "./components/DeviceDrawer.vue"
import { cabinetColorMeta, cabinetStatusMeta, formatPower, orientationMeta, deviceStatusMeta, formatU } from "./idc_constants"

const LAYOUT_ZOOM_LEVELS = [0.5, 0.75, 1, 1.25, 1.5, 2]

export default {
  name: "IdcRoomView",
  components: { RackFront, PlaceDialog, DeviceDrawer },
  data() {
    return {
      loading: false,
      currentModuleId: null,
      overview: null,
      displayMode: "layout",
      layoutZoom: 1,
      LAYOUT_ZOOM_LEVELS,
      viewMode: "expand",
      cabinetSize: "normal",
      placeSelect: false,
      statusFilter: { 0: true, 1: true, 2: true, 3: true },
      statusList: [
        { value: 0, label: "停用", color: "#909399" },
        { value: 1, label: "启用", color: "#2f9e6e" },
        { value: 2, label: "预留", color: "#e6a23c" },
        { value: 3, label: "外部机柜", color: "#909399" }
      ],
      cabinetInfoVisible: false,
      layoutSelectedCabinet: null,
      drawerVisible: false,
      drawerDeviceId: null,
      placeVisible: false,
      placeCabinetId: null,
      placeStartU: null,
      placeDevice: null,
      placeAllowCabinet: false
    }
  },
  computed: {
    layoutCellSize() {
      return Math.round(58 * this.layoutZoom)
    },
    sizeConf() {
      if (this.cabinetSize === "large") return { cardWidth: 176, rowHeight: 12, showScale: true }
      if (this.cabinetSize === "small") return { cardWidth: 130, rowHeight: 7, showScale: false }
      return { cardWidth: 152, rowHeight: 10, showScale: true }
    },
    layoutCells() {
      if (!this.overview || !this.overview.module) return []
      const cols = this.overview.module.grid_cols || 0
      const rows = this.overview.module.grid_rows || 0
      const map = {}
      ;(this.overview.rows || []).forEach(row => {
        (row.cabinets || []).forEach(c => {
          if (c.grid_x !== null && c.grid_y !== null && this.statusFilter[c.status] !== false) {
            map[c.grid_x + "_" + c.grid_y] = c
          }
        })
      })
      const cells = []
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          cells.push({ x, y, cabinet: map[x + "_" + y] || null })
        }
      }
      return cells
    },
    rowAxisLabel() {
      const axis = this.overview && this.overview.module ? this.overview.module.row_axis : 0
      return axis === 1 ? "纵向（按网格列分组）" : "横向（按网格行分组）"
    },
    visibleRows() {
      if (!this.overview || !this.overview.rows) return []
      const axis = this.overview && this.overview.module ? this.overview.module.row_axis : 0
      return this.overview.rows.map(row => {
        const cabinets = row.cabinets.filter(c => this.statusFilter[c.status] !== false)
        const items = []
        if (cabinets.length) {
          const placed = cabinets.filter(c => (axis === 1 ? c.grid_y : c.grid_x) !== null && (axis === 1 ? c.grid_y : c.grid_x) !== undefined)
          const unplaced = cabinets.filter(c => placed.indexOf(c) < 0)
          placed.sort((a, b) => (axis === 1 ? a.grid_y - b.grid_y : a.grid_x - b.grid_x))
          let prevPos = null
          placed.forEach(c => {
            const pos = axis === 1 ? c.grid_y : c.grid_x
            if (prevPos !== null && pos - prevPos > 1) {
              items.push({ type: "empty", from: prevPos + 1, to: pos - 1, count: pos - prevPos - 1 })
            }
            items.push({ type: "cabinet", pos, cabinet: c })
            prevPos = pos
          })
          unplaced.forEach(c => items.push({ type: "cabinet", pos: null, cabinet: c }))
        }
        return Object.assign({}, row, { cabinets, items, axis })
      }).filter(row => row.items.length > 0)
    }
  },
  created() {
    this.init()
  },
  watch: {
    "$route.query.module_id"(val) {
      const moduleId = val ? Number(val) : null
      if (moduleId !== this.currentModuleId) {
        this.currentModuleId = moduleId
        this.overview = null
        if (moduleId) this.loadOverview()
      }
    }
  },
  methods: {
    cabinetColorMeta,
    cabinetStatusMeta,
    formatPower,
    orientationMeta,
    deviceStatusMeta,
    formatU,
    openLayoutCabinet(cab) {
      if (cab && cab.status === 3) return
      this.layoutSelectedCabinet = cab
      this.cabinetInfoVisible = true
    },
    zoomIn() {
      const next = LAYOUT_ZOOM_LEVELS.find(z => z > this.layoutZoom + 0.001)
      if (next) this.layoutZoom = next
    },
    zoomOut() {
      const prev = LAYOUT_ZOOM_LEVELS.slice().reverse().find(z => z < this.layoutZoom - 0.001)
      if (prev) this.layoutZoom = prev
    },
    onLayoutWheel(e) {
      if (!(e.ctrlKey || e.metaKey)) return
      e.preventDefault()
      if (e.deltaY < 0) this.zoomIn()
      else this.zoomOut()
    },
    goSelectedCabinet() {
      if (!this.layoutSelectedCabinet) return
      this.cabinetInfoVisible = false
      this.goCabinet(this.layoutSelectedCabinet)
    },
    layoutCabinetStyle(cab) {
      const meta = cabinetColorMeta(cab)
      return { background: meta.bg, borderColor: meta.border }
    },
    cabinetTooltip(cab) {
      const meta = cabinetStatusMeta(cab.status)
      const power = `${formatPower(cab.used_power_w)} / ${formatPower(cab.rated_power_w)}${cab.power_over ? "（超电）" : ""}`
      const remark = cab.remark ? `\n备注：${cab.remark}` : ""
      return `${cab.cabinet_no}${cab.cabinet_name ? " " + cab.cabinet_name : ""}\n${cab.description || "无描述"}\n总 ${cab.u_height}U，已用 ${cab.used_u || 0}U，设备 ${cab.device_count || 0} 台\n功率：${power}\n状态：${meta.label}${remark}`
    },
    init() {
      const qModule = this.$route.query.module_id ? Number(this.$route.query.module_id) : null
      if (!qModule) {
        this.currentModuleId = null
        this.overview = null
        return
      }
      this.currentModuleId = qModule
      this.loadOverview()
    },
    loadOverview() {
      if (!this.currentModuleId) return
      this.loading = true
      return idcApi.moduleOverview(this.currentModuleId).then(data => {
        this.overview = data
      }).catch(err => {
        this.$message.error(err.message || "加载按排查看数据失败")
      }).finally(() => {
        this.loading = false
      })
    },
    toggleStatus(status) {
      this.$set(this.statusFilter, status, !this.statusFilter[status])
    },
    scrollRow(row, dir) {
      const ref = this.$refs["rowScroll" + row.row_no]
      const el = Array.isArray(ref) ? ref[0] : ref
      if (!el) return
      el.scrollLeft += dir * Math.max(200, el.clientWidth * 0.8)
    },
    goCabinet(cab) {
      if (cab && cab.status === 3) return
      this.$router.push({ path: "/pages/idc/cabinet_rack", query: { cabinet_id: cab.cabinet_id } })
    },
    goLayout() {
      this.$router.push({ path: "/pages/idc/room_layout", query: { module_id: this.currentModuleId } })
    },
    handleUClick(cab, u) {
      if (!this.placeSelect) return
      if (cab.status === 3) return
      if (cab.status !== 1) {
        this.$message.warning("当前机柜不是启用状态，不能上架设备")
        return
      }
      this.placeCabinetId = cab.cabinet_id
      this.placeStartU = u
      this.placeDevice = null
      this.placeAllowCabinet = false
      this.placeVisible = true
    },
    openDevice(d) {
      this.drawerDeviceId = d.device_id
      this.drawerVisible = true
    },
    handleMove(dev) {
      this.drawerVisible = false
      this.placeCabinetId = dev.cabinet_id
      this.placeStartU = null
      this.placeDevice = dev
      this.placeAllowCabinet = true
      this.placeVisible = true
    },
    handleUnplace(dev) {
      this.$confirm(`确定将设备「${dev.device_name}」下架吗？`, "下架设备", { type: "warning" }).then(() => {
        return idcApi.deviceUnplace(dev.device_id)
      }).then(() => {
        this.$message.success("下架成功")
        this.drawerVisible = false
        this.loadOverview()
      }).catch(err => {
        if (err !== "cancel" && err !== "close") this.$message.error((err && err.message) || "下架失败")
      })
    },
    handleDelete() {
      // 在架设备不允许删除，抽屉里不会展示删除按钮
    }
  }
}
</script>

<style scoped>
.room-view-page {
  min-height: 100%;
}
.view-header {
  margin-bottom: 12px;
}
.header-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}
.header-left, .header-right {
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
.current-module {
  font-size: 13px;
  font-weight: 600;
  color: #303133;
}
.module-tip {
  font-size: 12px;
  color: #909399;
  margin-left: 6px;
}
.module-chips {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.module-chip {
  padding: 5px 12px;
  border: 1px solid #dcdfe6;
  border-radius: 4px;
  font-size: 12px;
  color: #606266;
  cursor: pointer;
  background: #fff;
  user-select: none;
}
.module-chip:hover {
  border-color: #b3d8ff;
  color: #409eff;
}
.module-chip.is-active {
  background: #2f8f6b;
  border-color: #2f8f6b;
  color: #fff;
}
.toolbar-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  padding: 8px 10px;
  background: #f5f7fa;
  border-radius: 4px;
}
.divider {
  width: 1px;
  height: 16px;
  background: #dcdfe6;
  display: inline-block;
}
.status-filter {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: #606266;
  cursor: pointer;
  user-select: none;
}
.status-filter.is-off {
  opacity: 0.35;
  text-decoration: line-through;
}
.status-square {
  display: inline-block;
  width: 12px;
  height: 12px;
  border-radius: 2px;
  flex-shrink: 0;
}
.toolbar-label {
  font-size: 12px;
  color: #606266;
}
.toolbar-hint {
  font-size: 12px;
  color: #909399;
  margin-left: auto;
}
.toolbar-axis {
  font-size: 12px;
  color: #606266;
  background: #fff;
  border: 1px solid #dcdfe6;
  border-radius: 3px;
  padding: 2px 8px;
}
.layout-view {
  min-height: 200px;
}
.layout-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
}
.layout-title {
  font-size: 13px;
  font-weight: 600;
  color: #303133;
}
.layout-sub {
  font-size: 12px;
  color: #909399;
}
.layout-scroll {
  overflow: auto;
  border: 1px solid #e4e7ed;
  border-radius: 6px;
  background: #fafafa;
  padding: 16px;
}
.layout-grid {
  display: grid;
  width: max-content;
}
.layout-cell {
  box-sizing: border-box;
  border: 1px dashed #e4e7ed;
  background: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
}
.layout-cabinet {
  position: relative;
  width: calc(100% - 4px);
  height: calc(100% - 4px);
  box-sizing: border-box;
  border: 1px solid;
  border-radius: 4px;
  padding: 3px 4px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  cursor: pointer;
  overflow: hidden;
}
.layout-cabinet:hover {
  box-shadow: 0 0 0 2px #409eff;
}
.layout-cabinet.is-disabled {
  cursor: not-allowed;
  filter: grayscale(0.4);
}
.layout-cabinet.is-disabled:hover {
  box-shadow: none;
}
.layout-cabinet.is-selected {
  box-shadow: 0 0 0 2px #409eff;
}
.layout-cabinet-no {
  font-size: 10px;
  font-weight: 600;
  color: #303133;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 1.2;
}
.layout-cabinet-desc {
  font-size: 9px;
  color: #606266;
  line-height: 1.2;
  white-space: normal;
  word-break: break-all;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.layout-cabinet-usage {
  font-size: 9px;
  color: #606266;
  line-height: 1.2;
}
.layout-cabinet .front-edge {
  position: absolute;
  background: #409eff;
  box-shadow: 0 0 5px rgba(64, 158, 255, 0.85);
  z-index: 1;
  pointer-events: none;
}
.layout-cabinet.orient-0 .front-edge { left: 10%; right: 10%; top: 0; height: 3px; }
.layout-cabinet.orient-2 .front-edge { left: 10%; right: 10%; bottom: 0; height: 3px; }
.layout-cabinet.orient-1 .front-edge { top: 10%; bottom: 10%; right: 0; width: 3px; }
.layout-cabinet.orient-3 .front-edge { top: 10%; bottom: 10%; left: 0; width: 3px; }
.layout-power-over {
  position: absolute;
  right: 2px;
  top: 2px;
  font-size: 8px;
  line-height: 1;
  color: #fff;
  background: #f56c6c;
  border-radius: 2px;
  padding: 1px 2px;
}
.rows-wrap {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.row-block {
  display: flex;
  border: 1px solid #dbe3ea;
  border-radius: 6px;
  background: #eef3f7;
  padding: 10px;
  gap: 10px;
}
.row-label {
  width: 78px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  background: #fff;
  border: 1px solid #dbe3ea;
  border-radius: 4px;
  padding: 10px 4px;
  box-sizing: border-box;
}
.row-label-text {
  font-size: 13px;
  font-weight: 600;
  color: #303133;
}
.row-scroll {
  flex: 1;
  min-width: 0;
  display: flex;
  gap: 12px;
  overflow-x: auto;
  padding-bottom: 4px;
}
.empty-slot {
  flex-shrink: 0;
  box-sizing: border-box;
  width: 44px;
  border: 1px dashed #c0c4cc;
  border-radius: 4px;
  background: repeating-linear-gradient(45deg, #f5f7fa 0 6px, #fafafa 6px 12px);
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 120px;
  color: #909399;
  font-size: 11px;
  user-select: none;
}
.cabinet-card {
  flex-shrink: 0;
  background: #fff;
  border: 1px solid #d0d7de;
  border-radius: 4px;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.cabinet-card.is-disabled {
  background: #f4f4f5;
  border-color: #dcdfe6;
  color: #909399;
  filter: grayscale(0.4);
}
.cabinet-card.is-disabled .cabinet-no {
  cursor: not-allowed;
  color: #909399;
}
.card-head {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 5px 6px;
  border-bottom: 1px solid #ebeef5;
  font-size: 12px;
}
.cabinet-no {
  font-weight: 600;
  color: #303133;
  cursor: pointer;
  flex: 1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.detail-link {
  font-size: 11px;
  color: #409eff;
  cursor: pointer;
  flex-shrink: 0;
}
.card-rack {
  padding: 4px;
}
.card-mini {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  background: #1e242b;
  color: #c9d1d9;
  box-sizing: border-box;
}
.mini-rate {
  font-size: 22px;
  font-weight: 600;
  color: #fff;
}
.mini-text {
  font-size: 11px;
  color: #8b949e;
}
.card-foot {
  padding: 4px 6px;
  border-top: 1px solid #ebeef5;
  font-size: 11px;
  color: #303133;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.card-desc {
  color: #909399;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.card-power {
  font-size: 10px;
  color: #606266;
}
.card-power.is-over {
  color: #f56c6c;
  font-weight: 600;
}
.unplaced-note {
  margin-top: 10px;
  font-size: 12px;
  color: #909399;
}
.drawer-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 15px;
  font-weight: 600;
  color: #303133;
}
.cabinet-info-drawer {
  padding: 0 20px 20px;
}
.cabinet-device-title {
  margin: 16px 0 8px;
  font-size: 13px;
  font-weight: 600;
  color: #303133;
}
.cabinet-info-actions {
  margin-top: 16px;
  display: flex;
  gap: 10px;
}
.remark-text {
  white-space: pre-wrap;
  word-break: break-word;
  line-height: 1.6;
}
</style>
