<template>
  <div class="idc-layout-page" v-loading="loading">
    <div class="layout-toolbar">
      <div class="toolbar-left">
        <span v-if="module" class="toolbar-module">{{ module.module_code }} {{ module.module_name }}</span>
        <el-button size="mini" icon="el-icon-plus" @click="openCabinetDialog()">添加机柜</el-button>
        <el-button size="mini" type="primary" icon="el-icon-check" :loading="saving" :disabled="!dirty" @click="saveLayout">保存布局</el-button>
        <el-tag v-if="dirty" size="mini" type="warning">有未保存修改</el-tag>
        <el-button size="mini" icon="el-icon-s-grid" @click="goOverview">按排查看</el-button>
      </div>
      <div class="toolbar-right">
        <span class="legend-item" v-for="lg in legends" :key="lg.label">
          <i class="legend-dot" :style="{ background: lg.bg, borderColor: lg.border }"></i>{{ lg.label }}
        </span>
        <span class="legend-item orient-legend">
          <i class="legend-edge"></i>蓝色边为机柜正面
        </span>
        <span class="zoom-label">缩放</span>
        <el-select v-model="zoom" size="mini" style="width: 86px">
          <el-option :value="0.75" label="75%"></el-option>
          <el-option :value="1" label="100%"></el-option>
          <el-option :value="1.25" label="125%"></el-option>
          <el-option :value="1.5" label="150%"></el-option>
        </el-select>
      </div>
    </div>

    <div class="layout-body">
      <!-- 左侧网格画布 -->
      <div class="canvas-panel">
        <div class="panel-title">
          布局画布<span v-if="module">（{{ module.module_code }}，网格 {{ gridCols }} × {{ gridRows }}）</span>
          <span class="panel-tip">拖拽机柜到空格子摆放，拖出网格回到未摆放列表</span>
        </div>
        <div class="canvas-scroll">
          <div v-if="module" class="grid-wrap" :style="{ gridTemplateColumns: `repeat(${gridCols}, ${cellSize}px)` }">
            <div
              v-for="cell in flatCells"
              :key="cell.x + '-' + cell.y"
              class="grid-cell"
              :class="{ 'is-occupied': !!cell.cabinet }"
              :style="{ width: cellSize + 'px', height: cellSize + 'px' }"
              @dragover.prevent="onCellDragOver($event)"
              @drop.prevent="onCellDrop(cell.x, cell.y, $event)"
              @click="cell.cabinet && selectCabinet(cell.cabinet)">
              <div
                v-if="cell.cabinet"
                class="cabinet-block"
                :class="['orient-' + cell.cabinet.orientation, { 'is-selected': selectedCabinetId === cell.cabinet.cabinet_id }]"
                :style="cabinetBlockStyle(cell.cabinet)"
                draggable="true"
                :title="cabinetTooltip(cell.cabinet)"
                @dragstart="onCabinetDragStart(cell.cabinet, $event)"
                @dragend="onDragEnd"
                @dblclick.stop="viewCabinet(cell.cabinet)">
                <div class="cabinet-no">{{ cell.cabinet.cabinet_no }}</div>
                <div v-if="cellSize >= 56" class="cabinet-desc">{{ cell.cabinet.description || cell.cabinet.cabinet_name || "" }}</div>
                <div class="cabinet-bottom">
                  <span class="cabinet-usage">{{ cell.cabinet.used_u || 0 }}/{{ cell.cabinet.u_height }}U</span>
                </div>
                <i class="front-edge" aria-hidden="true"></i>
                <span v-if="cell.cabinet.power_over" class="power-over-badge" title="机柜已用功率超过额定功率">超电</span>
                <div class="usage-bar">
                  <i :style="{ width: Math.min(100, cell.cabinet.usage_rate || 0) + '%', background: cabinetColorMeta(cell.cabinet).border }"></i>
                </div>
              </div>
            </div>
          </div>
          <el-empty v-else description="请从机房列表的模块行点击「布局」进入"></el-empty>
        </div>
      </div>

      <!-- 右侧机柜面板 -->
      <div class="side-panel">
        <div class="panel-title">机柜列表（已摆放 {{ placedCabinets.length }} / 未摆放 {{ unplacedCabinets.length }}）</div>
        <div class="side-search">
          <el-input v-model="keyword" size="mini" placeholder="搜索机柜编号 / 描述" clearable prefix-icon="el-icon-search"></el-input>
        </div>
        <div class="cabinet-lists">
          <div class="list-group-title">已摆放（{{ filteredPlaced.length }}）</div>
          <div
            v-for="c in filteredPlaced"
            :key="c.cabinet_id"
            class="list-item"
            :class="{ 'is-active': selectedCabinetId === c.cabinet_id }"
            draggable="true"
            @click="selectCabinet(c)"
            @dragstart="onCabinetDragStart(c, $event)"
            @dragend="onDragEnd">
            <span class="status-dot" :style="{ background: cabinetColorMeta(c).border }"></span>
            <span class="item-name">{{ c.cabinet_no }}</span>
            <span class="item-desc">{{ c.description || c.cabinet_name }}</span>
            <el-tag size="mini" :type="cabinetColorMeta(c).tag">{{ c.used_u || 0 }}/{{ c.u_height }}U</el-tag>
          </div>
          <div v-if="!filteredPlaced.length" class="empty-tip">暂无已摆放机柜</div>

          <div class="list-group-title" style="margin-top: 12px">未摆放（{{ filteredUnplaced.length }}）</div>
          <div
            class="unplaced-drop"
            @dragover.prevent
            @drop.prevent="onUnplacedDrop">
            <div
              v-for="c in filteredUnplaced"
              :key="c.cabinet_id"
              class="list-item is-unplaced"
              :class="{ 'is-active': selectedCabinetId === c.cabinet_id }"
              draggable="true"
              @click="selectCabinet(c)"
              @dragstart="onCabinetDragStart(c, $event)"
              @dragend="onDragEnd">
              <span class="status-dot" :style="{ background: cabinetColorMeta(c).border }"></span>
              <span class="item-name">{{ c.cabinet_no }}</span>
              <span class="item-desc">{{ c.description || c.cabinet_name }}</span>
              <span class="drag-tip">拖到网格</span>
            </div>
            <div v-if="!filteredUnplaced.length" class="empty-tip">暂无未摆放机柜，拖到此处可取消摆放</div>
          </div>
        </div>

        <!-- 选中机柜信息 -->
        <div v-if="selectedCabinet" class="selected-panel">
          <div class="selected-title">选中机柜：{{ selectedCabinet.cabinet_no }}</div>
          <div class="selected-info">
            <div><span>名称：</span>{{ selectedCabinet.cabinet_name || "--" }}</div>
            <div><span>描述：</span>{{ selectedCabinet.description || "--" }}</div>
            <div><span>总 U 数：</span>{{ selectedCabinet.u_height }}U</div>
            <div><span>已用 / 空余：</span>{{ selectedCabinet.used_u || 0 }}U / {{ selectedCabinet.free_u || 0 }}U</div>
            <div><span>设备数：</span>{{ selectedCabinet.device_count || 0 }} 台</div>
            <div>
              <span>功率：</span>{{ formatPower(selectedCabinet.used_power_w) }} / {{ formatPower(selectedCabinet.rated_power_w) }}（{{ selectedCabinet.power_rate || 0 }}%）
              <el-tag v-if="selectedCabinet.power_over" size="mini" type="danger">超电</el-tag>
            </div>
            <div><span>朝向：</span>{{ orientationMeta(selectedCabinet.orientation).arrow }} {{ orientationMeta(selectedCabinet.orientation).label }}</div>
            <div><span>状态：</span>{{ cabinetStatusMeta(selectedCabinet.status).label }}</div>
            <div class="remark-line"><span>备注：</span><div class="remark-text">{{ selectedCabinet.remark || "--" }}</div></div>
          </div>
          <div class="selected-actions">
            <el-button size="mini" type="primary" @click="viewCabinet(selectedCabinet)">查看 U 位</el-button>
            <el-button size="mini" @click="openCabinetDialog(selectedCabinet)">编辑</el-button>
            <el-button size="mini" type="danger" plain @click="removeCabinet(selectedCabinet)">删除</el-button>
          </div>
        </div>
      </div>
    </div>

    <!-- 机柜编辑弹窗 -->
    <el-dialog :title="cabinetForm.cabinet_id ? '编辑机柜' : '添加机柜'" :visible.sync="cabinetDialogVisible" width="560px" :close-on-click-modal="false">
      <el-form ref="cabinetForm" :model="cabinetForm" :rules="cabinetRules" label-width="90px" size="small">
        <el-form-item label="机柜编号" prop="cabinet_no">
          <el-input v-model.trim="cabinetForm.cabinet_no" placeholder="如 MDU1A.N1"></el-input>
        </el-form-item>
        <el-form-item label="机柜名称">
          <el-input v-model.trim="cabinetForm.cabinet_name" placeholder="选填"></el-input>
        </el-form-item>
        <el-form-item label="描述信息">
          <el-input v-model.trim="cabinetForm.description" maxlength="255" placeholder="平面图展示用，如 核心交换机柜"></el-input>
        </el-form-item>
        <el-form-item label="总 U 数" prop="u_height">
          <el-input-number v-model="cabinetForm.u_height" :min="1" :max="60" size="small"></el-input-number>
          <el-button size="mini" type="text" @click="cabinetForm.u_height = 42">42U</el-button>
          <el-button size="mini" type="text" @click="cabinetForm.u_height = 47">47U</el-button>
          <el-button size="mini" type="text" @click="cabinetForm.u_height = 48">48U</el-button>
        </el-form-item>
        <el-form-item label="额定功率" prop="rated_power_w">
          <el-input-number v-model="cabinetForm.rated_power_w" :min="0" :max="100000" :step="100" size="small"></el-input-number>
          <span class="inline-tip">W，机柜可承载的总功率</span>
        </el-form-item>
        <el-form-item label="朝向">
          <el-radio-group v-model="cabinetForm.orientation" size="small">
            <el-radio-button v-for="o in orientationOptions" :key="o.value" :label="o.value">{{ o.arrow }} {{ o.label }}</el-radio-button>
          </el-radio-group>
          <div class="inline-tip" style="margin-left: 0">正面朝向在布局图上对应边缘高亮显示</div>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="cabinetForm.status" style="width: 160px">
            <el-option v-for="s in statusOptions" :key="s.value" :label="s.label" :value="s.value"></el-option>
          </el-select>
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="cabinetForm.remark" type="textarea" :rows="4" placeholder="可填写机柜用途、供电、承重、维护注意事项等信息"></el-input>
        </el-form-item>
      </el-form>
      <div slot="footer">
        <el-button size="small" @click="cabinetDialogVisible = false">取消</el-button>
        <el-button size="small" type="primary" :loading="cabinetSaving" @click="saveCabinet">确定</el-button>
      </div>
    </el-dialog>
  </div>
</template>

<script>
import idcApi from "@/api/mapis/idc_interface"
import {
  cabinetColorMeta,
  cabinetStatusMeta,
  orientationMeta,
  formatPower,
  ORIENTATION_OPTIONS,
  CABINET_STATUS_OPTIONS
} from "./idc_constants"

const emptyCabinet = moduleId => ({
  cabinet_id: null,
  module_id: moduleId,
  cabinet_no: "",
  cabinet_name: "",
  description: "",
  u_height: 42,
  rated_power_w: 5000,
  orientation: 0,
  status: 1,
  remark: "",
  grid_x: null,
  grid_y: null
})

export default {
  name: "IdcRoomLayout",
  data() {
    return {
      loading: false,
      saving: false,
      currentModuleId: null,
      module: null,
      gridCols: 20,
      gridRows: 10,
      cabinets: [],
      layoutVersion: 0,
      dirty: false,
      zoom: 1,
      selectedCabinetId: null,
      keyword: "",
      dragCabinetId: null,
      cabinetDialogVisible: false,
      cabinetSaving: false,
      cabinetForm: emptyCabinet(null),
      cabinetRules: {
        cabinet_no: [{ required: true, message: "请输入机柜编号", trigger: "blur" }],
        u_height: [{ required: true, message: "请输入总 U 数", trigger: "change" }],
        rated_power_w: [{ required: true, message: "请输入额定功率", trigger: "change" }]
      },
      orientationOptions: ORIENTATION_OPTIONS,
      statusOptions: CABINET_STATUS_OPTIONS,
      legends: [
        { label: "正常", bg: "#e1f3d8", border: "#67c23a" },
        { label: "使用率>80%", bg: "#fdf6ec", border: "#e6a23c" },
        { label: "已满", bg: "#fef0f0", border: "#f56c6c" },
        { label: "预留", bg: "#fdf6ec", border: "#e6a23c" },
        { label: "停用", bg: "#f4f4f5", border: "#909399" },
        { label: "外部机柜", bg: "#f4f4f5", border: "#c0c4cc" },
        { label: "未摆放", bg: "#ffffff", border: "#c0c4cc" }
      ]
    }
  },
  computed: {
    cellSize() {
      return Math.round(56 * this.zoom)
    },
    flatCells() {
      const cells = []
      for (let y = 0; y < this.gridRows; y++) {
        for (let x = 0; x < this.gridCols; x++) {
          cells.push({ x, y, cabinet: this.cabinetAt(x, y) })
        }
      }
      return cells
    },
    placedCabinets() {
      return this.cabinets.filter(c => c.grid_x !== null && c.grid_y !== null)
    },
    unplacedCabinets() {
      return this.cabinets.filter(c => c.grid_x === null || c.grid_y === null)
    },
    filteredPlaced() {
      return this.filterByKeyword(this.placedCabinets)
    },
    filteredUnplaced() {
      return this.filterByKeyword(this.unplacedCabinets)
    },
    selectedCabinet() {
      return this.cabinets.find(c => c.cabinet_id === this.selectedCabinetId) || null
    }
  },
  created() {
    this.init()
  },
  watch: {
    "$route.query.module_id"(val) {
      const moduleId = val ? Number(val) : null
      if (moduleId && moduleId !== this.currentModuleId) {
        this.currentModuleId = moduleId
        this.loadLayout(moduleId)
      }
    }
  },
  methods: {
    orientationMeta,
    cabinetStatusMeta,
    cabinetColorMeta,
    formatPower,
    init() {
      const queryId = this.$route.query.module_id ? Number(this.$route.query.module_id) : null
      if (!queryId) {
        this.module = null
        this.currentModuleId = null
        return
      }
      this.currentModuleId = queryId
      this.loadLayout(queryId)
    },
    loadLayout(moduleId) {
      this.loading = true
      idcApi.moduleLayout(moduleId).then(data => {
        this.module = data.module
        this.gridCols = data.grid_cols
        this.gridRows = data.grid_rows
        this.layoutVersion = data.layout_version
        this.cabinets = (data.cabinets || []).map(c => Object.assign({}, c))
        this.dirty = false
        this.selectedCabinetId = null
      }).catch(err => {
        this.$message.error(err.message || "加载布局失败")
      }).finally(() => {
        this.loading = false
      })
    },
    cabinetAt(x, y) {
      return this.cabinets.find(c => c.grid_x === x && c.grid_y === y) || null
    },
    filterByKeyword(list) {
      const kw = this.keyword.trim().toLowerCase()
      if (!kw) return list
      return list.filter(c =>
        (c.cabinet_no || "").toLowerCase().indexOf(kw) >= 0 ||
        (c.description || "").toLowerCase().indexOf(kw) >= 0 ||
        (c.cabinet_name || "").toLowerCase().indexOf(kw) >= 0
      )
    },
    cabinetBlockStyle(cab) {
      const meta = cabinetColorMeta(cab)
      const size = this.cellSize - 4
      return {
        width: size + "px",
        height: size + "px",
        background: meta.bg,
        borderColor: meta.border
      }
    },
    cabinetTooltip(cab) {
      const meta = cabinetStatusMeta(cab.status)
      const power = `${formatPower(cab.used_power_w)} / ${formatPower(cab.rated_power_w)}${cab.power_over ? "（超电）" : ""}`
      const remark = cab.remark ? `\n备注：${cab.remark}` : ""
      return `${cab.cabinet_no}${cab.cabinet_name ? " " + cab.cabinet_name : ""}\n${cab.description || "无描述"}\n总 ${cab.u_height}U，已用 ${cab.used_u || 0}U，设备 ${cab.device_count || 0} 台\n功率：${power}\n状态：${meta.label}${remark}`
    },
    selectCabinet(cab) {
      this.selectedCabinetId = cab.cabinet_id
    },
    onCabinetDragStart(cab, e) {
      this.dragCabinetId = cab.cabinet_id
      e.dataTransfer.effectAllowed = "move"
      e.dataTransfer.setData("text/plain", String(cab.cabinet_id))
    },
    onDragEnd() {
      this.dragCabinetId = null
    },
    onCellDragOver(e) {
      e.dataTransfer.dropEffect = "move"
    },
    onCellDrop(x, y, e) {
      const id = Number(e.dataTransfer.getData("text/plain")) || this.dragCabinetId
      const cab = this.cabinets.find(c => c.cabinet_id === id)
      this.dragCabinetId = null
      if (!cab) return
      const occupied = this.cabinets.find(c => c.cabinet_id !== id && c.grid_x === x && c.grid_y === y)
      if (occupied) {
        this.$message.warning(`该位置已有摆放在此的机柜 ${occupied.cabinet_no}`)
        return
      }
      if (cab.grid_x === x && cab.grid_y === y) return
      cab.grid_x = x
      cab.grid_y = y
      this.dirty = true
      this.selectedCabinetId = cab.cabinet_id
    },
    onUnplacedDrop(e) {
      const id = Number(e.dataTransfer.getData("text/plain")) || this.dragCabinetId
      const cab = this.cabinets.find(c => c.cabinet_id === id)
      this.dragCabinetId = null
      if (!cab) return
      if (cab.grid_x === null && cab.grid_y === null) return
      cab.grid_x = null
      cab.grid_y = null
      this.dirty = true
      this.selectedCabinetId = cab.cabinet_id
    },
    saveLayout() {
      if (!this.module) return
      this.saving = true
      const payload = {
        module_id: this.module.module_id,
        layout_version: this.layoutVersion,
        cabinets: this.cabinets.map(c => ({
          cabinet_id: c.cabinet_id,
          grid_x: c.grid_x,
          grid_y: c.grid_y,
          orientation: c.orientation
        }))
      }
      idcApi.moduleLayoutSave(payload).then(data => {
        this.layoutVersion = data.layout_version
        this.dirty = false
        this.$message.success("布局已保存")
      }).catch(err => {
        this.$message.error(err.message || "保存布局失败")
      }).finally(() => {
        this.saving = false
      })
    },
    openCabinetDialog(cab) {
      if (!this.module) return
      this.cabinetForm = cab ? Object.assign({}, emptyCabinet(this.module.module_id), cab) : emptyCabinet(this.module.module_id)
      this.cabinetDialogVisible = true
      this.$nextTick(() => {
        if (this.$refs.cabinetForm) this.$refs.cabinetForm.clearValidate()
      })
    },
    saveCabinet() {
      this.$refs.cabinetForm.validate(valid => {
        if (!valid) return
        this.cabinetSaving = true
        idcApi.cabinetSave(this.cabinetForm).then(() => {
          this.$message.success("保存成功")
          this.cabinetDialogVisible = false
          this.loadLayout(this.currentModuleId)
        }).catch(err => {
          this.$message.error(err.message || "保存机柜失败")
        }).finally(() => {
          this.cabinetSaving = false
        })
      })
    },
    removeCabinet(cab) {
      this.$confirm(`确定删除机柜「${cab.cabinet_no}」吗？`, "删除机柜", { type: "warning" }).then(() => {
        return idcApi.cabinetDelete(cab.cabinet_id)
      }).then(() => {
        this.$message.success("删除成功")
        this.loadLayout(this.currentModuleId)
      }).catch(err => {
        if (err !== "cancel" && err !== "close") this.$message.error((err && err.message) || "删除失败")
      })
    },
    viewCabinet(cab) {
      this.$router.push({ path: "/pages/idc/cabinet_rack", query: { cabinet_id: cab.cabinet_id } })
    },
    goOverview() {
      if (!this.module) return
      this.$router.push({ path: "/pages/idc/room_view", query: { module_id: this.module.module_id } })
    }
  }
}
</script>

<style scoped>
.idc-layout-page {
  min-height: 100%;
  display: flex;
  flex-direction: column;
}
.toolbar-module {
  font-size: 13px;
  font-weight: 600;
  color: #303133;
  margin-right: 4px;
}
.layout-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}
.toolbar-left, .toolbar-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.legend-item {
  display: inline-flex;
  align-items: center;
  font-size: 12px;
  color: #606266;
  gap: 4px;
}
.legend-dot {
  display: inline-block;
  width: 12px;
  height: 12px;
  border: 1px solid;
  border-radius: 2px;
  box-sizing: border-box;
}
.zoom-label {
  font-size: 12px;
  color: #606266;
  margin-left: 8px;
}
.layout-body {
  display: flex;
  gap: 12px;
  flex: 1;
  min-height: 0;
  height: calc(100vh - 230px);
}
.canvas-panel {
  flex: 1;
  min-width: 0;
  min-height: 0;
  border: 1px solid #e4e7ed;
  border-radius: 4px;
  display: flex;
  flex-direction: column;
  background: #fff;
}
.panel-title {
  padding: 9px 12px;
  font-size: 13px;
  font-weight: 600;
  color: #303133;
  background: #f5f7fa;
  border-bottom: 1px solid #ebeef5;
  border-radius: 4px 4px 0 0;
  display: flex;
  align-items: center;
  gap: 8px;
}
.panel-tip {
  font-size: 11px;
  font-weight: normal;
  color: #909399;
}
.canvas-scroll {
  flex: 1;
  overflow: auto;
  padding: 16px;
  background: #fafafa;
}
.grid-wrap {
  display: grid;
  gap: 0;
  width: max-content;
}
.grid-cell {
  box-sizing: border-box;
  border: 1px dashed #e4e7ed;
  background: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
}
.grid-cell.is-occupied {
  border-style: solid;
  border-color: #ebeef5;
  background: #fafafa;
}
.cabinet-block {
  box-sizing: border-box;
  border: 1px solid;
  border-radius: 4px;
  padding: 3px 4px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  cursor: grab;
  overflow: hidden;
  position: relative;
  user-select: none;
}
.cabinet-block.is-selected {
  box-shadow: 0 0 0 2px #409eff;
}
.cabinet-no {
  font-size: 10px;
  font-weight: 600;
  color: #303133;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 1.2;
}
.cabinet-desc {
  font-size: 9px;
  color: #606266;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 1.2;
}
.cabinet-bottom {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 9px;
  color: #606266;
  line-height: 1.2;
}
.front-edge {
  position: absolute;
  background: #409eff;
  box-shadow: 0 0 5px rgba(64, 158, 255, 0.85);
  z-index: 1;
  pointer-events: none;
}
.orient-0 .front-edge { left: 10%; right: 10%; top: 0; height: 3px; }
.orient-2 .front-edge { left: 10%; right: 10%; bottom: 0; height: 3px; }
.orient-1 .front-edge { top: 10%; bottom: 10%; right: 0; width: 3px; }
.orient-3 .front-edge { top: 10%; bottom: 10%; left: 0; width: 3px; }
.legend-edge {
  display: inline-block;
  width: 14px;
  height: 14px;
  border: 3px solid #409eff;
  border-radius: 2px;
  box-sizing: border-box;
}
.usage-bar {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 3px;
  background: rgba(0, 0, 0, 0.06);
}
.usage-bar i {
  display: block;
  height: 100%;
}
.power-over-badge {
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
.inline-tip {
  margin-left: 8px;
  font-size: 12px;
  color: #909399;
}
.side-panel {
  width: 380px;
  flex-shrink: 0;
  border: 1px solid #e4e7ed;
  border-radius: 4px;
  display: flex;
  flex-direction: column;
  background: #fff;
  min-height: 0;
  max-height: 100%;
  overflow: hidden;
}
.side-search {
  padding: 10px 12px 4px;
  flex-shrink: 0;
}
.cabinet-lists {
  flex: 1 1 0;
  min-height: 120px;
  overflow-y: auto;
  padding: 4px 12px 12px;
}
.list-group-title {
  font-size: 12px;
  font-weight: 600;
  color: #303133;
  margin: 8px 0 6px;
}
.list-item {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 5px 8px;
  border-radius: 4px;
  border: 1px solid #ebeef5;
  margin-bottom: 6px;
  cursor: pointer;
  font-size: 12px;
  background: #fff;
}
.list-item:hover {
  background: #f5f7fa;
}
.list-item.is-active {
  background: #ecf5ff;
  border-color: #b3d8ff;
}
.list-item.is-unplaced {
  border-style: dashed;
}
.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}
.item-name {
  color: #303133;
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  max-width: 130px;
}
.item-desc {
  color: #909399;
  flex: 1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.drag-tip {
  font-size: 11px;
  color: #c0c4cc;
  white-space: nowrap;
}
.unplaced-drop {
  min-height: 40px;
}
.empty-tip {
  font-size: 12px;
  color: #c0c4cc;
  padding: 6px 0;
}
.selected-panel {
  border-top: 1px solid #ebeef5;
  padding: 12px;
  background: #fafafa;
  border-radius: 0 0 4px 4px;
  flex-shrink: 0;
  max-height: 50%;
  overflow-y: auto;
}
.selected-title {
  font-size: 13px;
  font-weight: 600;
  color: #303133;
  margin-bottom: 8px;
}
.selected-info {
  font-size: 12px;
  color: #606266;
  line-height: 1.8;
}
.selected-info span {
  color: #909399;
}
.remark-line {
  display: flex;
  align-items: flex-start;
}
.remark-text {
  flex: 1;
  white-space: pre-wrap;
  word-break: break-word;
  line-height: 1.6;
}
.selected-actions {
  margin-top: 10px;
  display: flex;
  gap: 6px;
}
</style>
