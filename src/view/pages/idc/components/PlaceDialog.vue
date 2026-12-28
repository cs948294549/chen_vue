<template>
  <el-dialog
    :title="dialogTitle"
    :visible="visible"
    width="560px"
    :close-on-click-modal="false"
    @close="close">
    <div v-loading="loading">
      <el-form :model="form" label-width="96px" size="small">
        <el-form-item label="设备" required>
          <el-select
            v-model="form.device_id"
            filterable
            placeholder="选择未上架设备"
            style="width: 100%"
            :disabled="!!device"
            @change="handleDeviceChange">
            <el-option
              v-for="d in deviceOptions"
              :key="d.device_id"
              :label="`${d.device_name}（${d.model_name} / ${d.u_size}U / ${d.sn}）`"
              :value="d.device_id"></el-option>
          </el-select>
          <div v-if="!loading && !deviceOptions.length" class="hint-text">暂无未上架设备，请先到「设备台账」新增设备</div>
        </el-form-item>

        <el-form-item label="型号">
          <el-input :value="selectedDevice ? `${selectedDevice.model_name}（占用 ${selectedDevice.u_size}U / ${selectedDevice.rated_power_w || 0}W）` : ''" disabled placeholder="选择设备后带出型号"></el-input>
        </el-form-item>

        <el-form-item v-if="allowCabinet" label="目标机柜" required>
          <div class="cabinet-cascade">
            <el-select v-model="selectedRoomId" filterable clearable placeholder="选择机房" @change="handleRoomChange">
              <el-option v-for="r in roomOptions" :key="r.room_id"
                         :label="`${r.room_code} ${r.room_name}`" :value="r.room_id"></el-option>
            </el-select>
            <el-select v-model="selectedModuleId" filterable clearable placeholder="选择模块" :disabled="!selectedRoomId" @change="handleModuleChange">
              <el-option v-for="m in moduleOptions" :key="m.module_id"
                         :label="`${m.module_code}${m.module_name ? ' ' + m.module_name : ''}`" :value="m.module_id"></el-option>
            </el-select>
          </div>
          <el-select v-model="form.cabinet_id" filterable :disabled="!selectedModuleId" placeholder="选择机柜" style="width: 100%; margin-top: 8px" @change="handleCabinetChange">
            <el-option
              v-for="c in cabinetOptions"
              :key="c.cabinet_id"
              :label="`${c.cabinet_no}（${cabinetStatusMeta(c.status).label}，空闲 ${c.free_u}U，功率 ${c.used_power_w || 0}/${c.rated_power_w || 0}W）`"
              :value="c.cabinet_id"
              :disabled="c.status === 3"></el-option>
          </el-select>
        </el-form-item>
        <el-form-item v-else label="目标机柜">
          <el-input :value="fixedCabinetText" disabled></el-input>
        </el-form-item>

        <el-form-item label="起始 U 位" required>
          <div class="start-u-row">
            <el-select v-model="form.start_u" placeholder="选择起始 U 位" style="flex: 1" @change="handleStartChange">
              <el-option v-for="u in startOptions" :key="u" :label="startOptionLabel(u)" :value="u"></el-option>
            </el-select>
            <el-button :disabled="!validStarts.length" @click="pickFirst">找空位</el-button>
          </div>
          <div class="hint-text" v-if="freeRanges.length">当前空闲区间：{{ freeRangeText(freeRanges) }}</div>
        </el-form-item>

        <el-form-item label="占用预览">
          <div v-if="!selectedDevice || !form.start_u" class="preview-box is-muted">请选择设备与起始 U 位</div>
          <div v-else-if="isOutOfRange" class="preview-box is-bad">U{{ form.start_u }} - U{{ endU }} 越界：超出机柜总 U 数 {{ selectedCabinet ? selectedCabinet.u_height : 0 }}U</div>
          <div v-else-if="hasConflict" class="preview-box is-warn">将占用 U{{ form.start_u }} - U{{ endU }}（共 {{ uSize }}U），与现有设备冲突，仍可保存，保存后会标记冲突</div>
          <div v-else class="preview-box is-ok">将占用 U{{ form.start_u }} - U{{ endU }}（共 {{ uSize }}U），与现有设备无冲突</div>
        </el-form-item>
      </el-form>
    </div>
    <div slot="footer">
      <el-button size="small" @click="close">取消</el-button>
      <el-button size="small" type="primary" :loading="submitting" :disabled="!canSubmit" @click="submit">{{ submitText }}</el-button>
    </div>
  </el-dialog>
</template>

<script>
import idcApi from "@/api/mapis/idc_interface"
import { cabinetStatusMeta, freeRangeText } from "../idc_constants"

export default {
  name: "PlaceDialog",
  props: {
    visible: { type: Boolean, default: false },
    cabinetId: { type: [Number, String], default: null },
    startU: { type: [Number, String], default: null },
    device: { type: Object, default: null },
    allowCabinet: { type: Boolean, default: true },
    planMode: { type: Boolean, default: false }
  },
  data() {
    return {
      loading: false,
      submitting: false,
      unplacedDevices: [],
      cabinets: [],
      form: { device_id: null, cabinet_id: null, start_u: null },
      selectedRoomId: null,
      selectedModuleId: null,
      validStarts: [],
      freeRanges: []
    }
  },
  computed: {
    dialogTitle() {
      if (this.planMode) return "预上架设备"
      if (this.device && this.device.placed) return "移动设备"
      if (this.device && !this.device.placed) return "上架设备"
      return "上架设备"
    },
    submitText() {
      if (this.planMode) return "确定预上架"
      return this.device && this.device.placed ? "确定移动" : "确定上架"
    },
    deviceOptions() {
      if (this.device) return [this.device]
      return this.unplacedDevices
    },
    selectedDevice() {
      if (!this.form.device_id) return null
      if (this.device && this.device.device_id === this.form.device_id) return this.device
      return this.unplacedDevices.find(d => d.device_id === this.form.device_id) || null
    },
    uSize() {
      return this.selectedDevice ? Number(this.selectedDevice.u_size) : 0
    },
    endU() {
      if (!this.form.start_u || !this.uSize) return null
      return Number(this.form.start_u) + this.uSize - 1
    },
    selectedCabinet() {
      return this.cabinets.find(c => c.cabinet_id === Number(this.form.cabinet_id)) || null
    },
    roomOptions() {
      const seen = {}
      const list = []
      this.cabinets.forEach(c => {
        const key = c.room_id
        if (key && !seen[key]) {
          seen[key] = true
          list.push({ room_id: c.room_id, room_code: c.room_code, room_name: c.room_name })
        }
      })
      return list.sort((a, b) => String(a.room_code || "").localeCompare(String(b.room_code || "")))
    },
    moduleOptions() {
      if (!this.selectedRoomId) return []
      const seen = {}
      const list = []
      this.cabinets.forEach(c => {
        if (Number(c.room_id) !== Number(this.selectedRoomId)) return
        const key = c.module_id
        if (key && !seen[key]) {
          seen[key] = true
          list.push({ module_id: c.module_id, module_code: c.module_code, module_name: c.module_name })
        }
      })
      return list.sort((a, b) => String(a.module_code || "").localeCompare(String(b.module_code || "")))
    },
    cabinetOptions() {
      if (!this.selectedRoomId || !this.selectedModuleId) return []
      return this.cabinets.filter(c =>
        Number(c.room_id) === Number(this.selectedRoomId) &&
        Number(c.module_id) === Number(this.selectedModuleId)
      )
    },
    allStarts() {
      const uHeight = this.selectedCabinet ? Number(this.selectedCabinet.u_height) : 0
      const maxStart = uHeight - this.uSize + 1
      if (!uHeight || maxStart < 1) return []
      const list = []
      for (let u = 1; u <= maxStart; u++) list.push(u)
      return list
    },
    startOptions() {
      // 允许选择与现有设备冲突的起始 U，保存后由台账/机柜视图标记冲突
      return this.allStarts.slice().sort((a, b) => b - a)
    },
    isOutOfRange() {
      return !!this.form.start_u && this.allStarts.indexOf(Number(this.form.start_u)) < 0
    },
    hasConflict() {
      return !!this.form.start_u && !this.isOutOfRange && this.validStarts.indexOf(Number(this.form.start_u)) < 0
    },
    isValid() {
      return !!this.form.start_u && !this.isOutOfRange
    },
    canSubmit() {
      return !!(this.form.device_id && this.form.cabinet_id && this.form.start_u && this.isValid)
    },
    fixedCabinetText() {
      const cab = this.cabinets.find(c => c.cabinet_id === Number(this.form.cabinet_id))
      if (cab) return `${cab.room_code} / ${cab.module_code} / ${cab.cabinet_no}`
      return this.cabinetId ? `机柜 #${this.cabinetId}` : ""
    }
  },
  watch: {
    visible(val) {
      if (val) this.open()
    },
    device(val) {
      if (this.visible && val) {
        this.form.device_id = val.device_id
        this.refreshFree()
      }
    }
  },
  methods: {
    cabinetStatusMeta,
    freeRangeText,
    startOptionLabel(u) {
      return this.validStarts.indexOf(Number(u)) >= 0 ? `U${u}` : `U${u}（冲突）`
    },
    close() {
      this.$emit("update:visible", false)
    },
    open() {
      this.form = {
        device_id: this.device ? this.device.device_id : null,
        cabinet_id: this.cabinetId ? Number(this.cabinetId) : null,
        start_u: this.startU ? Number(this.startU) : null
      }
      this.validStarts = []
      this.freeRanges = []
      this.selectedRoomId = null
      this.selectedModuleId = null
      this.loading = true
      const pDevices = idcApi.deviceList({ placed: "unplaced", page: 1, page_size: 9999 })
      const pCabinets = idcApi.cabinetList({})
      Promise.all([pDevices, pCabinets]).then(results => {
        this.unplacedDevices = (results[0] && results[0].list) || []
        this.cabinets = results[1] || []
        if (this.form.cabinet_id) {
          const cab = this.cabinets.find(c => Number(c.cabinet_id) === Number(this.form.cabinet_id))
          if (cab) {
            this.selectedRoomId = cab.room_id
            this.selectedModuleId = cab.module_id
          }
        }
      }).catch(err => {
        this.$message.error(err.message || "加载设备失败")
      }).finally(() => {
        this.loading = false
        this.refreshFree()
      })
    },
    handleDeviceChange() {
      // 保留已选 / 预填的起始 U 位，若对新设备不合法会在预览里标红
      this.refreshFree()
    },
    handleRoomChange() {
      this.selectedModuleId = null
      this.form.cabinet_id = null
      this.form.start_u = null
      this.validStarts = []
      this.freeRanges = []
      // 机房下只有一个模块时自动选中，减少点击
      if (this.moduleOptions.length === 1) {
        this.selectedModuleId = this.moduleOptions[0].module_id
        this.handleModuleChange()
      }
    },
    handleModuleChange() {
      this.form.cabinet_id = null
      this.form.start_u = null
      this.validStarts = []
      this.freeRanges = []
      // 模块下只有一个机柜时自动选中
      if (this.cabinetOptions.length === 1) {
        this.form.cabinet_id = this.cabinetOptions[0].cabinet_id
        this.handleCabinetChange()
      }
    },
    handleCabinetChange() {
      this.form.start_u = null
      this.refreshFree()
    },
    handleStartChange() {
      // 无需额外处理，isValid 实时计算
    },
    pickFirst() {
      if (this.validStarts.length) this.form.start_u = this.validStarts[0]
    },
    refreshFree() {
      if (!this.form.cabinet_id || !this.uSize) {
        this.validStarts = []
        this.freeRanges = []
        return
      }
      const excludeId = this.device && this.device.placed ? this.device.device_id : null
      idcApi.cabinetFreeU(this.form.cabinet_id, this.uSize, excludeId).then(data => {
        this.freeRanges = (data && data.free_ranges) || []
        this.validStarts = (data && data.valid_starts) || []
        if (!this.form.start_u && this.validStarts.length) {
          this.form.start_u = this.validStarts[0]
        }
      }).catch(err => {
        this.$message.error(err.message || "获取空闲 U 位失败")
      })
    },
    submit() {
      if (!this.canSubmit) return
      this.submitting = true
      const payload = {
        device_id: this.form.device_id,
        cabinet_id: this.form.cabinet_id,
        start_u: Number(this.form.start_u)
      }
      const req = this.planMode ? idcApi.devicePlanRack(payload) : idcApi.devicePlace(payload)
      req.then(() => {
        if (this.planMode) this.$message.success("预上架成功")
        else this.$message.success(this.device && this.device.placed ? "移动成功" : "上架成功")
        this.$emit("success")
        this.close()
      }).catch(err => {
        this.$message.error(err.message || "操作失败")
      }).finally(() => {
        this.submitting = false
      })
    }
  }
}
</script>

<style scoped>
.start-u-row {
  display: flex;
  gap: 8px;
}
.cabinet-cascade {
  display: flex;
  gap: 8px;
}
.cabinet-cascade .el-select {
  flex: 1;
}
.hint-text {
  margin-top: 4px;
  font-size: 12px;
  color: #909399;
  line-height: 1.4;
}
.preview-box {
  padding: 8px 12px;
  border-radius: 4px;
  font-size: 12px;
  line-height: 1.5;
}
.preview-box.is-muted {
  background: #f4f4f5;
  color: #909399;
}
.preview-box.is-ok {
  background: #f0f9eb;
  border: 1px solid #c2e7b0;
  color: #67c23a;
}
.preview-box.is-warn {
  color: #e6a23c;
  background: #fdf6ec;
  border-color: #f5dab1;
}
.preview-box.is-bad {
  background: #fef0f0;
  border: 1px solid #fbc4c4;
  color: #f56c6c;
}
</style>
