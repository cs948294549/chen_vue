<template>
  <div class="idc-page">
    <div class="idc-toolbar">
      <div class="idc-title">
        <i class="el-icon-connection"></i>
        <span>布线管理</span>
        <span class="idc-count">{{ total }}</span>
        <span class="title-tip">记录设备端口 / 配线架之间的线缆，支持预布放、确认布放、预拆除、确认拆除</span>
      </div>
      <div>
        <el-button size="mini" icon="el-icon-refresh" :loading="loading" @click="refreshAll">刷新</el-button>
        <el-button size="mini" icon="el-icon-download" @click="exportExcel">导出 Excel</el-button>
        <el-button size="mini" type="primary" icon="el-icon-plus" @click="openDialog()">新增线缆</el-button>
      </div>
    </div>

    <!-- 状态汇总 -->
    <div class="status-cards">
      <div
        v-for="s in statusCards"
        :key="s.value"
        class="status-card"
        :class="{ 'is-active': filters.status === s.value }"
        @click="filterByStatus(s.value)">
        <div class="status-card-label">
          <i class="status-dot" :style="{ background: cableStatusMeta(s.value).color }"></i>
          {{ s.label }}
        </div>
        <div class="status-card-count">{{ summary[s.key] || 0 }}</div>
      </div>
      <div class="status-card is-total" :class="{ 'is-active': filters.status === '' }" @click="filterByStatus('')">
        <div class="status-card-label">全部线缆</div>
        <div class="status-card-count">{{ summary.total || 0 }}</div>
      </div>
    </div>

    <!-- 筛选 -->
    <div class="filter-bar">
      <el-input v-model.trim="filters.keyword" size="mini" clearable placeholder="线缆编号 / 端口 / 设备 / 位置" style="width: 240px" @keyup.enter.native="search" @clear="search"></el-input>
      <el-select v-model="filters.room_id" size="mini" clearable placeholder="机房" style="width: 130px" @change="handleRoomChange">
        <el-option v-for="r in rooms" :key="r.room_id" :label="`${r.room_code} ${r.room_name}`" :value="r.room_id"></el-option>
      </el-select>
      <el-select v-model="filters.module_id" size="mini" clearable placeholder="模块" style="width: 150px" @change="handleModuleChange">
        <el-option v-for="m in moduleOptions" :key="m.module_id" :label="`${m.room_code} / ${m.module_code}`" :value="m.module_id"></el-option>
      </el-select>
      <el-select v-model="filters.cabinet_id" size="mini" clearable filterable placeholder="机柜" style="width: 160px">
        <el-option v-for="c in cabinetOptions" :key="c.cabinet_id" :label="`${c.module_code} / ${c.cabinet_no}`" :value="c.cabinet_id"></el-option>
      </el-select>
      <el-select v-model="filters.device_id" size="mini" clearable filterable placeholder="设备" style="width: 170px">
        <el-option v-for="d in devices" :key="d.device_id" :label="deviceLabel(d)" :value="d.device_id"></el-option>
      </el-select>
      <el-select v-model="filters.cable_type" size="mini" clearable placeholder="类型" style="width: 100px">
        <el-option v-for="t in typeOptions" :key="t.value" :label="t.label" :value="t.value"></el-option>
      </el-select>
      <el-select v-model="filters.status" size="mini" clearable placeholder="状态" style="width: 110px">
        <el-option v-for="s in statusOptions" :key="s.value" :label="s.label" :value="s.value"></el-option>
      </el-select>
      <el-button size="mini" type="primary" icon="el-icon-search" @click="search">查询</el-button>
      <el-button size="mini" icon="el-icon-refresh-left" @click="resetFilter">重置</el-button>
    </div>

    <el-table :data="cables" size="small" border v-loading="loading" style="width: 100%">
      <el-table-column label="状态" width="90" align="center" fixed="left">
        <template slot-scope="s">
          <el-tag size="mini" :type="cableStatusMeta(s.row.status).tag">{{ cableStatusMeta(s.row.status).label }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="类型" width="75" align="center">
        <template slot-scope="s">
          <el-tag size="mini" type="info">{{ cableTypeMeta(s.row.cable_type).label }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="A 端设备" min-width="170" show-overflow-tooltip>
        <template slot-scope="s">{{ endDeviceName(s.row, "a") }}</template>
      </el-table-column>
      <el-table-column label="A 端设备 SN" min-width="175" show-overflow-tooltip>
        <template slot-scope="s"><span class="mono">{{ endSn(s.row, "a") }}</span></template>
      </el-table-column>
      <el-table-column label="A 端设备型号" min-width="150" show-overflow-tooltip>
        <template slot-scope="s">{{ endModel(s.row, "a") }}</template>
      </el-table-column>
      <el-table-column label="A 端位置" min-width="200" show-overflow-tooltip>
        <template slot-scope="s">{{ endLocation(s.row, "a") }}</template>
      </el-table-column>
      <el-table-column label="接口" min-width="160" show-overflow-tooltip>
        <template slot-scope="s">{{ endPort(s.row, "a") }}</template>
      </el-table-column>
      <el-table-column label="Z 端设备" min-width="170" show-overflow-tooltip>
        <template slot-scope="s">{{ endDeviceName(s.row, "b") }}</template>
      </el-table-column>
      <el-table-column label="Z 端设备 SN" min-width="175" show-overflow-tooltip>
        <template slot-scope="s"><span class="mono">{{ endSn(s.row, "b") }}</span></template>
      </el-table-column>
      <el-table-column label="Z 端设备型号" min-width="150" show-overflow-tooltip>
        <template slot-scope="s">{{ endModel(s.row, "b") }}</template>
      </el-table-column>
      <el-table-column label="Z 端位置" min-width="200" show-overflow-tooltip>
        <template slot-scope="s">{{ endLocation(s.row, "b") }}</template>
      </el-table-column>
      <el-table-column label="Z 端 IP/接口" min-width="150" show-overflow-tooltip>
        <template slot-scope="s">{{ endPort(s.row, "b") }}</template>
      </el-table-column>
      <el-table-column prop="operation_desc" label="操作描述" min-width="220" show-overflow-tooltip>
        <template slot-scope="s">{{ s.row.operation_desc || s.row.remark || "--" }}</template>
      </el-table-column>
      <el-table-column label="线缆编号" width="140" show-overflow-tooltip>
        <template slot-scope="s"><span class="mono">{{ s.row.cable_no || "--" }}</span></template>
      </el-table-column>
      <el-table-column label="操作" width="300" fixed="right">
        <template slot-scope="s">
          <template v-if="s.row.status === 1">
            <el-button type="text" size="mini" @click="doTransition(s.row, 'confirmDeploy')">确认布放</el-button>
            <el-button type="text" size="mini" @click="openDialog(s.row)">编辑</el-button>
            <el-button type="text" size="mini" class="danger-btn" @click="removeCable(s.row)">删除</el-button>
          </template>
          <template v-else-if="s.row.status === 2">
            <el-button type="text" size="mini" @click="doTransition(s.row, 'planRemove')">预拆除</el-button>
            <el-button type="text" size="mini" @click="openDialog(s.row)">编辑</el-button>
          </template>
          <template v-else-if="s.row.status === 3">
            <el-button type="text" size="mini" @click="doTransition(s.row, 'confirmRemove')">确认拆除</el-button>
            <el-button type="text" size="mini" @click="doTransition(s.row, 'cancelRemove')">取消预拆除</el-button>
            <el-button type="text" size="mini" @click="openDialog(s.row)">编辑</el-button>
          </template>
        </template>
      </el-table-column>
    </el-table>

    <!-- 新增 / 编辑线缆 -->
    <el-dialog :title="form.cable_id ? '编辑线缆' : '新增线缆'" :visible.sync="dialogVisible" width="760px" :close-on-click-modal="false">
      <el-form ref="form" :model="form" :rules="rules" label-width="100px" size="small">
        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="线缆编号" prop="cable_no">
              <el-input v-model.trim="form.cable_no" placeholder="选填，一般仅专线填写"></el-input>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="线缆类型" prop="cable_type">
              <el-select v-model="form.cable_type" style="width: 100%">
                <el-option v-for="t in typeOptions" :key="t.value" :label="t.label" :value="t.value"></el-option>
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>

        <div class="endpoint-box">
          <div class="endpoint-title">A 端</div>
          <el-form-item label="端点类型" required>
            <el-select v-model="form.a_end_type" style="width: 100%" @change="handleEndTypeChange('a')">
              <el-option v-for="t in endTypeOptions" :key="t.value" :label="t.label" :value="t.value"></el-option>
            </el-select>
          </el-form-item>
          <template v-if="form.a_end_type === 'device'">
            <el-form-item label="设备" required>
              <el-select v-model="form.a_device_id" filterable placeholder="选择设备" style="width: 100%">
                <el-option v-for="d in devices" :key="d.device_id" :label="deviceLabel(d)" :value="d.device_id"></el-option>
              </el-select>
            </el-form-item>
            <el-form-item label="端口名" required>
              <el-input v-model.trim="form.a_port_name" placeholder="如 Ethernet1/1、eth0"></el-input>
            </el-form-item>
          </template>
          <template v-else>
            <el-form-item label="位置 / 配线架" required>
              <el-input v-model.trim="form.a_location" placeholder="如 2F-4D-ODF01"></el-input>
            </el-form-item>
            <el-form-item label="端口 / 芯号">
              <el-input v-model.trim="form.a_port_name" placeholder="选填，如 01"></el-input>
            </el-form-item>
          </template>
        </div>

        <div class="endpoint-box">
          <div class="endpoint-title">B 端</div>
          <el-form-item label="端点类型" required>
            <el-select v-model="form.b_end_type" style="width: 100%" @change="handleEndTypeChange('b')">
              <el-option v-for="t in endTypeOptions" :key="t.value" :label="t.label" :value="t.value"></el-option>
            </el-select>
          </el-form-item>
          <template v-if="form.b_end_type === 'device'">
            <el-form-item label="设备" required>
              <el-select v-model="form.b_device_id" filterable placeholder="选择设备" style="width: 100%">
                <el-option v-for="d in devices" :key="d.device_id" :label="deviceLabel(d)" :value="d.device_id"></el-option>
              </el-select>
            </el-form-item>
            <el-form-item label="端口名" required>
              <el-input v-model.trim="form.b_port_name" placeholder="如 Ethernet1/1、eth0"></el-input>
            </el-form-item>
          </template>
          <template v-else>
            <el-form-item label="位置 / 配线架" required>
              <el-input v-model.trim="form.b_location" placeholder="如 2F-4D-ODF01"></el-input>
            </el-form-item>
            <el-form-item label="端口 / 芯号">
              <el-input v-model.trim="form.b_port_name" placeholder="选填，如 01"></el-input>
            </el-form-item>
          </template>
        </div>

        <el-row :gutter="12">
          <el-col :span="12">
            <el-form-item label="长度(m)">
              <el-input-number v-model="form.length_m" :min="0" :precision="1" :controls="false" placeholder="选填" style="width: 100%"></el-input-number>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item label="状态">
              <el-tag v-if="form.cable_id" size="mini" :type="cableStatusMeta(form.status).tag">{{ cableStatusMeta(form.status).label }}</el-tag>
              <el-tag v-else size="mini" type="warning">预布放</el-tag>
              <span class="inline-tip">状态通过列表操作按钮流转</span>
            </el-form-item>
          </el-col>
        </el-row>
        <el-form-item label="走线路径">
          <el-input v-model.trim="form.route_text" placeholder="选填，如 经 A 列走线架 / 机柜内跳线"></el-input>
        </el-form-item>
        <el-form-item label="操作描述">
          <el-input v-model.trim="form.operation_desc" type="textarea" :rows="2" placeholder="给机房的部署说明，如 新接口，预刷配置，布线时直接插好"></el-input>
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="form.remark" type="textarea" :rows="2"></el-input>
        </el-form-item>
      </el-form>
      <div slot="footer">
        <el-button size="small" @click="dialogVisible = false">取消</el-button>
        <el-button size="small" type="primary" :loading="saving" @click="saveCable">确定</el-button>
      </div>
    </el-dialog>
  </div>
</template>

<script>
import XLSX from "xlsx"
import idcApi from "@/api/mapis/idc_interface"
import {
  CABLE_TYPE_OPTIONS,
  CABLE_STATUS_OPTIONS,
  CABLE_END_TYPE_OPTIONS,
  cableTypeMeta,
  cableStatusMeta,
  cableEndpointText,
  formatU
} from "./idc_constants"

const emptyCable = () => ({
  cable_id: null,
  cable_no: "",
  cable_type: "copper",
  status: 1,
  a_end_type: "device",
  a_device_id: null,
  a_port_name: "",
  a_location: "",
  b_end_type: "device",
  b_device_id: null,
  b_port_name: "",
  b_location: "",
  length_m: null,
  route_text: "",
  operation_desc: "",
  remark: ""
})

export default {
  name: "IdcCabling",
  data() {
    return {
      loading: false,
      saving: false,
      cables: [],
      total: 0,
      summary: { total: 0, pre_deploy: 0, deployed: 0, pre_remove: 0 },
      rooms: [],
      modules: [],
      cabinets: [],
      devices: [],
      filters: {
        keyword: "",
        room_id: null,
        module_id: null,
        cabinet_id: null,
        device_id: null,
        cable_type: "",
        status: ""
      },
      typeOptions: CABLE_TYPE_OPTIONS,
      statusOptions: CABLE_STATUS_OPTIONS,
      endTypeOptions: CABLE_END_TYPE_OPTIONS,
      statusCards: [
        { value: 1, key: "pre_deploy", label: "预布放" },
        { value: 2, key: "deployed", label: "已布放" },
        { value: 3, key: "pre_remove", label: "预拆除" }
      ],
      dialogVisible: false,
      form: emptyCable(),
      rules: {
        cable_type: [{ required: true, message: "请选择线缆类型", trigger: "change" }]
      }
    }
  },
  computed: {
    moduleOptions() {
      if (!this.filters.room_id) return this.modules
      return this.modules.filter(m => m.room_id === this.filters.room_id)
    },
    cabinetOptions() {
      return this.cabinets.filter(c => {
        if (this.filters.room_id && c.room_id !== this.filters.room_id) return false
        if (this.filters.module_id && c.module_id !== this.filters.module_id) return false
        return true
      })
    }
  },
  created() {
    this.init()
  },
  methods: {
    cableTypeMeta,
    cableStatusMeta,
    cableEndpointText,
    cableLabel(row) {
      return row.cable_no || `线缆 #${row.cable_id}`
    },
    endDevice(row, end) {
      return row[end + "_end_type"] === "device" ? row[end + "_device"] || null : null
    },
    endDeviceName(row, end) {
      const dev = this.endDevice(row, end)
      if (dev) return dev.device_name || "--"
      return row[end + "_location"] || (row[end + "_end_type"] === "odf" ? "配线架" : "--")
    },
    endSn(row, end) {
      const dev = this.endDevice(row, end)
      return (dev && dev.sn) || "--"
    },
    endModel(row, end) {
      const dev = this.endDevice(row, end)
      return (dev && dev.model_name) || "--"
    },
    endLocation(row, end) {
      const dev = this.endDevice(row, end)
      if (!dev) return row[end + "_location"] || "--"
      if (!dev.cabinet_no) return "未上架"
      const parts = [dev.room_code, dev.module_code, dev.cabinet_no].filter(Boolean)
      if (dev.start_u) parts.push(formatU(dev.start_u, dev.end_u))
      return parts.join(" / ")
    },
    endPort(row, end) {
      const dev = this.endDevice(row, end)
      if (dev) return row[end + "_port_name"] || "--"
      const loc = row[end + "_location"] || ""
      const port = row[end + "_port_name"] || ""
      return [loc, port].filter(Boolean).join(" ") || "--"
    },
    deviceLabel(d) {
      const loc = d.cabinet_no ? `${d.cabinet_no}${d.start_u ? " " + (d.start_u === d.end_u ? "U" + d.start_u : "U" + d.start_u + "-U" + d.end_u) : ""}` : "未上架"
      return `${d.device_name}（${loc}）`
    },
    init() {
      this.loadRefs().then(() => {
        const qDevice = this.$route.query.device_id ? Number(this.$route.query.device_id) : null
        if (qDevice) {
          this.filters.device_id = qDevice
          this.openDialog(null, qDevice)
        }
        this.refreshAll()
      })
    },
    loadRefs() {
      return Promise.all([
        idcApi.roomList(),
        idcApi.moduleList({}),
        idcApi.cabinetList({}),
        idcApi.deviceList({ page: 1, page_size: 9999 })
      ]).then(results => {
        this.rooms = results[0] || []
        this.modules = results[1] || []
        this.cabinets = results[2] || []
        this.devices = (results[3] && results[3].list) || []
      }).catch(err => {
        this.$message.error(err.message || "加载基础数据失败")
      })
    },
    refreshAll() {
      this.loadList()
      this.loadSummary()
    },
    buildQueryParams(includeStatus) {
      const payload = Object.assign({}, this.filters)
      if (!includeStatus) payload.status = ""
      Object.keys(payload).forEach(k => {
        if (payload[k] === "" || payload[k] === null || payload[k] === undefined) delete payload[k]
      })
      return payload
    },
    loadList() {
      this.loading = true
      idcApi.cableList(this.buildQueryParams(true)).then(list => {
        this.cables = list || []
        this.total = this.cables.length
      }).catch(err => {
        this.$message.error(err.message || "加载线缆列表失败")
      }).finally(() => {
        this.loading = false
      })
    },
    loadSummary() {
      idcApi.cableSummary(this.buildQueryParams(false)).then(data => {
        this.summary = Object.assign({ total: 0, pre_deploy: 0, deployed: 0, pre_remove: 0 }, data || {})
      }).catch(() => {})
    },
    search() {
      this.loadList()
      this.loadSummary()
    },
    resetFilter() {
      this.filters = { keyword: "", room_id: null, module_id: null, cabinet_id: null, device_id: null, cable_type: "", status: "" }
      this.refreshAll()
    },
    filterByStatus(status) {
      this.filters.status = this.filters.status === status ? "" : status
      this.loadList()
    },
    handleRoomChange() {
      this.filters.module_id = null
      this.filters.cabinet_id = null
    },
    handleModuleChange() {
      this.filters.cabinet_id = null
    },
    openDialog(row, presetDeviceId) {
      if (row) {
        this.form = Object.assign({}, emptyCable(), row)
      } else {
        this.form = emptyCable()
        if (presetDeviceId) {
          this.form.a_end_type = "device"
          this.form.a_device_id = Number(presetDeviceId)
        }
      }
      this.dialogVisible = true
      this.$nextTick(() => {
        if (this.$refs.form) this.$refs.form.clearValidate()
      })
    },
    handleEndTypeChange(end) {
      this.form[end + "_device_id"] = null
      this.form[end + "_port_name"] = ""
      this.form[end + "_location"] = ""
    },
    saveCable() {
      this.$refs.form.validate(valid => {
        if (!valid) return
        this.saving = true
        idcApi.cableSave(this.form).then(() => {
          this.$message.success("保存成功")
          this.dialogVisible = false
          this.form = emptyCable()
          this.refreshAll()
        }).catch(err => {
          this.$message.error(err.message || "保存线缆失败")
        }).finally(() => {
          this.saving = false
        })
      })
    },
    removeCable(row) {
      this.$confirm(`确定删除线缆「${this.cableLabel(row)}」吗？`, "删除线缆", { type: "warning" }).then(() => {
        return idcApi.cableDelete(row.cable_id)
      }).then(() => {
        this.$message.success("删除成功")
        this.refreshAll()
      }).catch(err => {
        if (err !== "cancel" && err !== "close") this.$message.error((err && err.message) || "删除失败")
      })
    },
    doTransition(row, action) {
      const map = {
        confirmDeploy: { fn: idcApi.cableConfirmDeploy, msg: "已确认布放", confirm: "" },
        planRemove: { fn: idcApi.cablePlanRemove, msg: "已标记为预拆除", confirm: "" },
        confirmRemove: { fn: idcApi.cableConfirmRemove, msg: "已确认拆除", confirm: `确定确认拆除线缆「${this.cableLabel(row)}」吗？确认后该线缆记录将被移除。` },
        cancelRemove: { fn: idcApi.cableCancelRemove, msg: "已取消预拆除", confirm: "" }
      }
      const item = map[action]
      if (!item) return
      const run = () => item.fn.call(idcApi, row.cable_id).then(() => {
        this.$message.success(item.msg)
        this.refreshAll()
      }).catch(err => {
        this.$message.error((err && err.message) || "操作失败")
      })
      if (item.confirm) {
        this.$confirm(item.confirm, "确认操作", { type: "warning" }).then(run).catch(() => {})
      } else {
        run()
      }
    },
    exportExcel() {
      if (!this.cables.length) {
        this.$message.warning("当前没有可导出的线缆")
        return
      }
      const rows = this.cables.map(row => ({
        "状态": cableStatusMeta(row.status).label,
        "A端设备": this.endDeviceName(row, "a"),
        "A端设备SN": this.endSn(row, "a"),
        "A端设备型号": this.endModel(row, "a"),
        "A端位置": this.endLocation(row, "a"),
        "接口": this.endPort(row, "a"),
        "Z端设备": this.endDeviceName(row, "b"),
        "Z端设备SN": this.endSn(row, "b"),
        "Z端设备型号": this.endModel(row, "b"),
        "Z端位置": this.endLocation(row, "b"),
        "Z端IP/接口": this.endPort(row, "b"),
        "操作描述": row.operation_desc || row.remark || ""
      }))
      const ws = XLSX.utils.json_to_sheet(rows)
      ws["!cols"] = [
        { wch: 10 }, { wch: 22 }, { wch: 22 }, { wch: 20 }, { wch: 18 }, { wch: 22 },
        { wch: 22 }, { wch: 22 }, { wch: 20 }, { wch: 18 }, { wch: 22 }, { wch: 36 }
      ]
      const wb = XLSX.utils.book_new()
      XLSX.utils.book_append_sheet(wb, ws, "布线部署表")
      const moduleName = this.overviewModuleName()
      XLSX.writeFile(wb, `${moduleName}布线部署表.xlsx`)
    },
    overviewModuleName() {
      if (this.filters.module_id) {
        const mod = this.modules.find(m => m.module_id === this.filters.module_id)
        if (mod) return `${mod.room_code || ""}${mod.module_code || ""}_`
      }
      if (this.filters.room_id) {
        const room = this.rooms.find(r => r.room_id === this.filters.room_id)
        if (room) return `${room.room_code || ""}_`
      }
      return "机房"
    }
  }
}
</script>

<style scoped>
.idc-page {
  min-height: 100%;
}
.idc-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 12px;
  flex-wrap: wrap;
}
.idc-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  font-weight: 600;
  color: #303133;
  flex-wrap: wrap;
}
.idc-count {
  font-size: 12px;
  font-weight: normal;
  color: #909399;
  background: #f4f4f5;
  border-radius: 10px;
  padding: 1px 8px;
}
.title-tip {
  font-size: 12px;
  font-weight: normal;
  color: #909399;
  margin-left: 6px;
}
.status-cards {
  display: flex;
  gap: 10px;
  margin-bottom: 12px;
  flex-wrap: wrap;
}
.status-card {
  min-width: 120px;
  flex: 1;
  border: 1px solid #e4e7ed;
  border-radius: 6px;
  padding: 10px 14px;
  background: #fff;
  cursor: pointer;
  user-select: none;
  transition: all 0.2s;
}
.status-card:hover {
  border-color: #b3d8ff;
}
.status-card.is-active {
  border-color: #409eff;
  background: #ecf5ff;
}
.status-card.is-total {
  background: #fafafa;
}
.status-card-label {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #606266;
}
.status-dot {
  width: 9px;
  height: 9px;
  border-radius: 2px;
  display: inline-block;
}
.status-card-count {
  margin-top: 4px;
  font-size: 22px;
  font-weight: 600;
  color: #303133;
  font-variant-numeric: tabular-nums;
}
.filter-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin-bottom: 10px;
}
.mono {
  font-family: Menlo, Monaco, Consolas, monospace;
}
.danger-btn {
  color: #f56c6c;
}
.inline-tip {
  margin-left: 10px;
  font-size: 12px;
  color: #909399;
}
.endpoint-box {
  border: 1px solid #ebeef5;
  border-radius: 6px;
  padding: 10px 12px 2px;
  margin-bottom: 12px;
  background: #fafafa;
}
.endpoint-title {
  font-size: 13px;
  font-weight: 600;
  color: #303133;
  margin-bottom: 8px;
}
</style>
