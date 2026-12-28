<template>
  <div class="idc-page">
    <div class="idc-toolbar">
      <div class="idc-title">
        <i class="el-icon-monitor"></i>
        <span>设备台账</span>
        <span class="idc-count">{{ total }}</span>
      </div>
      <div>
        <el-button size="mini" icon="el-icon-refresh" :loading="loading" @click="loadList">刷新</el-button>
        <el-button size="mini" icon="el-icon-download" :loading="exporting" @click="exportExcel">导出 Excel</el-button>
        <el-button size="mini" type="primary" icon="el-icon-plus" @click="openDeviceDialog()">新增设备</el-button>
      </div>
    </div>

    <div class="view-tabs">
      <div class="view-tab" :class="{ 'is-active': activeTab === 'ledger' }" @click="activeTab = 'ledger'">
        <i class="el-icon-monitor"></i> 设备台账
      </div>
      <div class="view-tab" :class="{ 'is-active': activeTab === 'requests' }" @click="activeTab = 'requests'">
        <i class="el-icon-tickets"></i> 待录入设备
        <span v-if="pendingCount" class="tab-badge">{{ pendingCount }}</span>
      </div>
    </div>

    <template v-if="activeTab === 'ledger'">
    <div class="status-cards">
      <div
        v-for="st in statusCards"
        :key="st.value"
        class="status-card"
        :class="{ 'is-active': filters.status === st.value }"
        @click="filterByStatus(st.value)">
        <div class="status-card-label">
          <i class="status-dot" :style="{ background: deviceStatusMeta(st.value).color }"></i>
          {{ st.label }}
        </div>
        <div class="status-card-count">{{ summary[st.key] || 0 }}</div>
      </div>
      <div class="status-card is-total" :class="{ 'is-active': filters.status === '' }" @click="filterByStatus('')">
        <div class="status-card-label">全部设备</div>
        <div class="status-card-count">{{ summary.total || 0 }}</div>
      </div>
    </div>

    <div class="filter-bar">
      <el-input v-model.trim="filters.keyword" size="mini" clearable placeholder="搜索设备名 / SN / 管理IP" style="width: 220px" @keyup.enter.native="search" @clear="search"></el-input>
      <el-select v-model="filters.room_id" size="mini" clearable placeholder="机房" style="width: 130px" @change="handleRoomFilterChange">
        <el-option v-for="r in rooms" :key="r.room_id" :label="`${r.room_code} ${r.room_name}`" :value="r.room_id"></el-option>
      </el-select>
      <el-select v-model="filters.module_id" size="mini" clearable placeholder="模块" style="width: 150px" @change="handleModuleFilterChange">
        <el-option v-for="m in moduleOptions" :key="m.module_id" :label="`${m.room_code} / ${m.module_code}`" :value="m.module_id"></el-option>
      </el-select>
      <el-select v-model="filters.cabinet_id" size="mini" clearable filterable placeholder="机柜" style="width: 170px">
        <el-option v-for="c in cabinetOptions" :key="c.cabinet_id" :label="`${c.module_code} / ${c.cabinet_no}`" :value="c.cabinet_id"></el-option>
      </el-select>
      <el-select v-model="filters.device_type" size="mini" clearable placeholder="设备类型" style="width: 120px">
        <el-option v-for="t in typeOptions" :key="t.value" :label="t.label" :value="t.value"></el-option>
      </el-select>
      <el-select v-model="filters.status" size="mini" clearable placeholder="状态" style="width: 110px">
        <el-option v-for="st in statusOptions" :key="st.value" :label="st.label" :value="st.value"></el-option>
      </el-select>
      <el-button size="mini" type="primary" icon="el-icon-search" @click="search">查询</el-button>
      <el-button size="mini" icon="el-icon-refresh-left" @click="resetFilter">重置</el-button>
    </div>

    <el-table :data="list" size="small" border v-loading="loading" style="width: 100%">
      <el-table-column prop="device_name" label="设备名" min-width="130" show-overflow-tooltip fixed="left"></el-table-column>
      <el-table-column label="状态" width="90" align="center">
        <template slot-scope="s">
          <el-tag size="mini" :type="deviceStatusMeta(s.row.status).tag">{{ deviceStatusMeta(s.row.status).label }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="sn" label="SN" min-width="130" show-overflow-tooltip>
        <template slot-scope="s"><span class="mono">{{ s.row.sn }}</span></template>
      </el-table-column>
      <el-table-column label="带外管理 IP" min-width="125">
        <template slot-scope="s"><span class="mono">{{ s.row.oob_mgmt_ip || "--" }}</span></template>
      </el-table-column>
      <el-table-column label="带内管理 IP" min-width="125">
        <template slot-scope="s"><span class="mono">{{ s.row.inband_mgmt_ip || "--" }}</span></template>
      </el-table-column>
      <el-table-column prop="asset_no" label="资产编号" width="100" show-overflow-tooltip></el-table-column>
      <el-table-column label="公司资产" width="85" align="center">
        <template slot-scope="s">
          <el-tag size="mini" :type="s.row.is_company_asset === 0 ? 'info' : 'success'">{{ s.row.is_company_asset === 0 ? "否" : "是" }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="类型" width="90" align="center">
        <template slot-scope="s">
          <el-tag size="mini" :type="deviceTypeMeta(s.row.device_type).tag">{{ deviceTypeMeta(s.row.device_type).label }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="model_name" label="型号" width="110" show-overflow-tooltip></el-table-column>
      <el-table-column label="U数" width="60" align="center">
        <template slot-scope="s">{{ s.row.u_size }}U</template>
      </el-table-column>
      <el-table-column label="额定功率" width="90" align="center">
        <template slot-scope="s">{{ formatPower(s.row.rated_power_w) }}</template>
      </el-table-column>
      <el-table-column label="机房" width="80" show-overflow-tooltip>
        <template slot-scope="s">{{ s.row.room_code || "--" }}</template>
      </el-table-column>
      <el-table-column label="模块" width="90" show-overflow-tooltip>
        <template slot-scope="s">{{ s.row.module_code || "--" }}</template>
      </el-table-column>
      <el-table-column label="机柜编号" min-width="130" show-overflow-tooltip>
        <template slot-scope="s">{{ s.row.cabinet_no || "--" }}</template>
      </el-table-column>
      <el-table-column label="机柜名称" min-width="110" show-overflow-tooltip>
        <template slot-scope="s">{{ s.row.cabinet_name || "--" }}</template>
      </el-table-column>
      <el-table-column label="U 位" width="140" align="center">
        <template slot-scope="s">
          {{ formatU(s.row.start_u, s.row.end_u) }}
          <el-tooltip v-if="s.row.u_conflict" :content="conflictText(s.row)" placement="top">
            <el-tag size="mini" type="danger" style="margin-left:4px">冲突</el-tag>
          </el-tooltip>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="300" fixed="right">
        <template slot-scope="s">
          <template v-if="s.row.status === 0">
            <el-button type="text" size="mini" @click="openPlace(s.row, true)">预上架</el-button>
            <el-button type="text" size="mini" @click="openPlace(s.row, false)">直接上架</el-button>
            <el-button type="text" size="mini" @click="openDeviceDialog(s.row)">编辑</el-button>
            <el-button type="text" size="mini" class="danger-btn" @click="removeDevice(s.row)">删除</el-button>
          </template>
          <template v-else-if="s.row.status === 1">
            <el-button type="text" size="mini" @click="doStatusAction(s.row, 'confirmRack')">确认上架</el-button>
            <el-button type="text" size="mini" @click="doStatusAction(s.row, 'cancelRack')">取消预上架</el-button>
            <el-button type="text" size="mini" @click="viewLocation(s.row)">查看位置</el-button>
            <el-button type="text" size="mini" @click="openDeviceDialog(s.row)">编辑</el-button>
          </template>
          <template v-else-if="s.row.status === 2">
            <el-button type="text" size="mini" @click="viewLocation(s.row)">查看位置</el-button>
            <el-button type="text" size="mini" @click="doStatusAction(s.row, 'planUnrack')">预下架</el-button>
            <el-button type="text" size="mini" @click="openDeviceDialog(s.row)">编辑</el-button>
            <el-button type="text" size="mini" @click="unplace(s.row)">直接下架</el-button>
          </template>
          <template v-else-if="s.row.status === 3">
            <el-button type="text" size="mini" @click="doStatusAction(s.row, 'confirmUnrack')">确认下架</el-button>
            <el-button type="text" size="mini" @click="doStatusAction(s.row, 'cancelUnrack')">取消预下架</el-button>
            <el-button type="text" size="mini" @click="viewLocation(s.row)">查看位置</el-button>
            <el-button type="text" size="mini" @click="openDeviceDialog(s.row)">编辑</el-button>
          </template>
        </template>
      </el-table-column>
    </el-table>

    <div class="pager">
      <el-pagination
        :current-page="page"
        :page-sizes="[20, 50, 100]"
        :page-size="pageSize"
        layout="total, sizes, prev, pager, next"
        :total="total"
        @current-change="handlePageChange"
        @size-change="handleSizeChange"></el-pagination>
    </div>
    </template>

    <DeviceRequestPanel
      v-else
      @imported="handleRequestImported"
      @count-change="val => pendingCount = val" />

    <!-- 设备新增 / 编辑 -->
    <el-dialog :title="deviceForm.device_id ? '编辑设备' : '新增设备'" :visible.sync="deviceDialogVisible" width="560px" :close-on-click-modal="false">
      <el-form ref="deviceForm" :model="deviceForm" :rules="deviceRules" label-width="100px" size="small">
        <el-form-item label="设备名" prop="device_name">
          <el-input v-model.trim="deviceForm.device_name" placeholder="如 core_sw01"></el-input>
        </el-form-item>
        <el-form-item label="SN" prop="sn">
          <el-input v-model.trim="deviceForm.sn" placeholder="序列号，必填且唯一"></el-input>
        </el-form-item>
        <el-form-item label="带外管理 IP">
          <el-input v-model.trim="deviceForm.oob_mgmt_ip" placeholder="如 10.32.1.1"></el-input>
        </el-form-item>
        <el-form-item label="带内管理 IP">
          <el-input v-model.trim="deviceForm.inband_mgmt_ip" placeholder="如 10.32.1.101"></el-input>
        </el-form-item>
        <el-form-item label="资产编号">
          <el-input v-model.trim="deviceForm.asset_no" placeholder="CMDB 资产编号，选填"></el-input>
        </el-form-item>
        <el-form-item label="是否公司资产">
          <el-radio-group v-model="deviceForm.is_company_asset">
            <el-radio :label="1">是</el-radio>
            <el-radio :label="0">否</el-radio>
          </el-radio-group>
          <span class="inline-tip">非公司设备如运营商提供的传输设备</span>
        </el-form-item>
        <el-form-item label="型号" prop="model_id">
          <el-select v-model="deviceForm.model_id" filterable placeholder="选择型号（带出类型与占用 U 数）" style="width: 100%">
            <el-option
              v-for="m in models"
              :key="m.model_id"
              :label="`${m.model_name}（${deviceTypeMeta(m.device_type).label} / ${m.u_size}U / ${formatPower(m.rated_power_w)}）`"
              :value="m.model_id"></el-option>
          </el-select>
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="deviceForm.remark" type="textarea" :rows="2"></el-input>
        </el-form-item>
      </el-form>
      <div slot="footer">
        <el-button size="small" @click="deviceDialogVisible = false">取消</el-button>
        <el-button size="small" type="primary" :loading="deviceSaving" @click="saveDevice">确定</el-button>
      </div>
    </el-dialog>

    <PlaceDialog
      :visible.sync="placeVisible"
      :device="placeDevice"
      :allow-cabinet="true"
      :plan-mode="placePlanMode"
      @success="loadList" />
  </div>
</template>

<script>
import XLSX from "xlsx"
import idcApi from "@/api/mapis/idc_interface"
import PlaceDialog from "./components/PlaceDialog.vue"
import DeviceRequestPanel from "./components/DeviceRequestPanel.vue"
import { deviceTypeMeta, DEVICE_TYPE_OPTIONS, formatU, formatPower, deviceStatusMeta, DEVICE_STATUS_OPTIONS } from "./idc_constants"

const emptyDevice = () => ({
  device_id: null,
  device_name: "",
  sn: "",
  oob_mgmt_ip: "",
  inband_mgmt_ip: "",
  asset_no: "",
  is_company_asset: 1,
  model_id: null,
  remark: ""
})

export default {
  name: "IdcDeviceList",
  components: { PlaceDialog, DeviceRequestPanel },
  data() {
    return {
      activeTab: "ledger",
      pendingCount: 0,
      loading: false,
      exporting: false,
      rooms: [],
      modules: [],
      cabinets: [],
      models: [],
      list: [],
      total: 0,
      page: 1,
      pageSize: 20,
      filters: {
        keyword: "",
        room_id: null,
        module_id: null,
        cabinet_id: null,
        device_type: "",
        status: ""
      },
      typeOptions: DEVICE_TYPE_OPTIONS,
      statusOptions: DEVICE_STATUS_OPTIONS,
      summary: { total: 0, idle: 0, pre_rack: 0, racked: 0, pre_unrack: 0 },
      statusCards: [
        { value: 0, key: "idle", label: "空闲" },
        { value: 1, key: "pre_rack", label: "预上架" },
        { value: 2, key: "racked", label: "上架" },
        { value: 3, key: "pre_unrack", label: "预下架" }
      ],
      deviceDialogVisible: false,
      deviceSaving: false,
      deviceForm: emptyDevice(),
      deviceRules: {
        device_name: [{ required: true, message: "请输入设备名", trigger: "blur" }],
        sn: [{ required: true, message: "请输入设备 SN", trigger: "blur" }],
        model_id: [{ required: true, message: "请选择型号", trigger: "change" }]
      },
      placeVisible: false,
      placeDevice: null,
      placePlanMode: false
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
    deviceTypeMeta,
    deviceStatusMeta,
    formatU,
    formatPower,
    conflictText(row) {
      const list = (row.conflict_devices || []).map(c => `${c.device_name || c.sn}（${formatU(c.start_u, c.end_u)}）`)
      return list.length ? `与 ${list.join("、")} 位置冲突` : "U 位冲突"
    },
    init() {
      const qRoom = this.$route.query.room_id ? Number(this.$route.query.room_id) : null
      if (qRoom) this.filters.room_id = qRoom
      const qModule = this.$route.query.module_id ? Number(this.$route.query.module_id) : null
      if (qModule) this.filters.module_id = qModule
      this.loadPendingCount()
      this.loadRefs().then(() => this.loadList())
    },
    loadPendingCount() {
      idcApi.deviceRequestList({ status: "pending" }).then(list => {
        this.pendingCount = (list || []).length
      }).catch(() => {})
    },
    handleRequestImported() {
      this.loadPendingCount()
      this.loadRefs().then(() => this.loadList())
    },
    loadRefs() {
      return Promise.all([
        idcApi.roomList(),
        idcApi.moduleList({}),
        idcApi.cabinetList({}),
        idcApi.modelList()
      ]).then(results => {
        this.rooms = results[0] || []
        this.modules = results[1] || []
        this.cabinets = results[2] || []
        this.models = results[3] || []
      }).catch(err => {
        this.$message.error(err.message || "加载基础数据失败")
      })
    },
    loadSummary() {
      const params = {
        room_id: this.filters.room_id,
        module_id: this.filters.module_id,
        cabinet_id: this.filters.cabinet_id,
        device_type: this.filters.device_type
      }
      Object.keys(params).forEach(k => {
        if (params[k] === "" || params[k] === null || params[k] === undefined) delete params[k]
      })
      idcApi.deviceSummary(params).then(data => {
        this.summary = Object.assign({ total: 0, idle: 0, pre_rack: 0, racked: 0, pre_unrack: 0 }, data || {})
      }).catch(() => {})
    },
    loadList() {
      this.loading = true
      this.loadSummary()
      const payload = Object.assign({}, this.filters, { page: this.page, page_size: this.pageSize })
      Object.keys(payload).forEach(k => {
        if (payload[k] === "" || payload[k] === null || payload[k] === undefined) delete payload[k]
      })
      idcApi.deviceList(payload).then(data => {
        this.list = data.list || []
        this.total = data.total || 0
      }).catch(err => {
        this.$message.error(err.message || "加载设备列表失败")
      }).finally(() => {
        this.loading = false
      })
    },
    search() {
      this.page = 1
      this.loadList()
    },
    resetFilter() {
      this.filters = { keyword: "", room_id: null, module_id: null, cabinet_id: null, device_type: "", status: "" }
      this.page = 1
      this.loadList()
    },
    filterByStatus(status) {
      this.filters.status = this.filters.status === status ? "" : status
      this.page = 1
      this.loadList()
    },
    exportExcel() {
      this.exporting = true
      const payload = Object.assign({}, this.filters, { page: 1, page_size: 9999 })
      Object.keys(payload).forEach(k => {
        if (payload[k] === "" || payload[k] === null || payload[k] === undefined) delete payload[k]
      })
      idcApi.deviceList(payload).then(data => {
        const list = (data && data.list) || []
        if (!list.length) {
          this.$message.warning("当前没有可导出的设备")
          return
        }
        const rows = list.map(d => ({
          "状态": deviceStatusMeta(d.status).label,
          "设备名": d.device_name,
          "SN": d.sn,
          "设备类型": deviceTypeMeta(d.device_type).label,
          "型号": d.model_name || "",
          "占用U数": d.u_size ? `${d.u_size}U` : "",
          "机房": d.room_code || "",
          "模块": d.module_code || "",
          "机柜编号": d.cabinet_no || "",
          "机柜名称": d.cabinet_name || "",
          "U位": d.start_u ? formatU(d.start_u, d.end_u) : "",
          "U位冲突": d.u_conflict ? "是" : "",
          "是否公司资产": d.is_company_asset === 0 ? "否" : "是",
          "备注": d.remark || ""
        }))
        const ws = XLSX.utils.json_to_sheet(rows)
        ws["!cols"] = [
          { wch: 10 }, { wch: 24 }, { wch: 24 }, { wch: 12 }, { wch: 22 }, { wch: 10 },
          { wch: 10 }, { wch: 12 }, { wch: 16 }, { wch: 14 }, { wch: 12 }, { wch: 10 }, { wch: 12 }, { wch: 30 }
        ]
        const wb = XLSX.utils.book_new()
        XLSX.utils.book_append_sheet(wb, ws, "设备位置表")
        XLSX.writeFile(wb, this.exportFileName())
      }).catch(err => {
        this.$message.error(err.message || "导出失败")
      }).finally(() => {
        this.exporting = false
      })
    },
    exportFileName() {
      if (this.filters.module_id) {
        const mod = this.modules.find(m => m.module_id === this.filters.module_id)
        if (mod) return `${mod.room_code || ""}${mod.module_code || ""}_设备位置表.xlsx`
      }
      if (this.filters.room_id) {
        const room = this.rooms.find(r => r.room_id === this.filters.room_id)
        if (room) return `${room.room_code || ""}_设备位置表.xlsx`
      }
      return "机房设备位置表.xlsx"
    },
    handleRoomFilterChange() {
      this.filters.module_id = null
      this.filters.cabinet_id = null
    },
    handleModuleFilterChange() {
      this.filters.cabinet_id = null
    },
    handlePageChange(p) {
      this.page = p
      this.loadList()
    },
    handleSizeChange(size) {
      this.pageSize = size
      this.page = 1
      this.loadList()
    },
    openDeviceDialog(row) {
      this.deviceForm = row ? Object.assign({}, emptyDevice(), {
        device_id: row.device_id,
        device_name: row.device_name,
        sn: row.sn,
        oob_mgmt_ip: row.oob_mgmt_ip,
        inband_mgmt_ip: row.inband_mgmt_ip,
        asset_no: row.asset_no,
        is_company_asset: row.is_company_asset === 0 ? 0 : 1,
        model_id: row.model_id,
        remark: row.remark
      }) : emptyDevice()
      this.deviceDialogVisible = true
      this.$nextTick(() => {
        if (this.$refs.deviceForm) this.$refs.deviceForm.clearValidate()
      })
    },
    saveDevice() {
      this.$refs.deviceForm.validate(valid => {
        if (!valid) return
        this.deviceSaving = true
        idcApi.deviceSave(this.deviceForm).then(() => {
          this.$message.success("保存成功")
          this.deviceDialogVisible = false
          this.loadList()
          this.loadRefs()
        }).catch(err => {
          this.$message.error(err.message || "保存失败")
        }).finally(() => {
          this.deviceSaving = false
        })
      })
    },
    viewLocation(row) {
      this.$router.push({ path: "/pages/idc/cabinet_rack", query: { cabinet_id: row.cabinet_id, device_id: row.device_id } })
    },
    openPlace(row, planMode) {
      this.placeDevice = row
      this.placePlanMode = !!planMode
      this.placeVisible = true
    },
    doStatusAction(row, action) {
      const map = {
        confirmRack: { fn: idcApi.deviceConfirmRack, msg: "已确认上架", confirm: "" },
        cancelRack: { fn: idcApi.deviceCancelRack, msg: "已取消预上架", confirm: "" },
        planUnrack: { fn: idcApi.devicePlanUnrack, msg: "已标记为预下架", confirm: "" },
        cancelUnrack: { fn: idcApi.deviceCancelUnrack, msg: "已取消预下架", confirm: "" },
        confirmUnrack: { fn: idcApi.deviceConfirmUnrack, msg: "已确认下架", confirm: `确定将设备「${row.device_name}」下架吗？` }
      }
      const item = map[action]
      if (!item) return
      const run = () => item.fn.call(idcApi, row.device_id).then(() => {
        this.$message.success(item.msg)
        this.loadList()
        this.loadRefs()
      }).catch(err => {
        this.$message.error((err && err.message) || "操作失败")
      })
      if (item.confirm) {
        this.$confirm(item.confirm, "确认操作", { type: "warning" }).then(run).catch(() => {})
      } else {
        run()
      }
    },
    unplace(row) {
      this.$confirm(`确定将设备「${row.device_name}」下架吗？`, "下架设备", { type: "warning" }).then(() => {
        return idcApi.deviceUnplace(row.device_id)
      }).then(() => {
        this.$message.success("下架成功")
        this.loadList()
      }).catch(err => {
        if (err !== "cancel" && err !== "close") this.$message.error((err && err.message) || "下架失败")
      })
    },
    removeDevice(row) {
      this.$confirm(`确定删除设备「${row.device_name}」吗？`, "删除设备", { type: "warning" }).then(() => {
        return idcApi.deviceDelete(row.device_id)
      }).then(() => {
        this.$message.success("删除成功")
        this.loadList()
      }).catch(err => {
        if (err !== "cancel" && err !== "close") this.$message.error((err && err.message) || "删除失败")
      })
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
  margin-bottom: 10px;
}
.idc-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  font-weight: 600;
  color: #303133;
}
.idc-count {
  font-size: 12px;
  font-weight: normal;
  color: #909399;
  background: #f4f4f5;
  border-radius: 10px;
  padding: 1px 8px;
}
.view-tabs {
  display: flex;
  gap: 4px;
  border-bottom: 1px solid #e4e7ed;
  margin-bottom: 12px;
}
.view-tab {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 7px 14px;
  font-size: 13px;
  color: #606266;
  cursor: pointer;
  border-bottom: 2px solid transparent;
  margin-bottom: -1px;
  user-select: none;
}
.view-tab:hover {
  color: #409eff;
}
.view-tab.is-active {
  color: #409eff;
  font-weight: 600;
  border-bottom-color: #409eff;
}
.tab-badge {
  display: inline-block;
  min-width: 16px;
  height: 16px;
  line-height: 16px;
  padding: 0 4px;
  border-radius: 8px;
  background: #f56c6c;
  color: #fff;
  font-size: 11px;
  text-align: center;
  box-sizing: border-box;
}
.status-cards {
  display: flex;
  gap: 10px;
  margin-bottom: 12px;
  flex-wrap: wrap;
}
.status-card {
  min-width: 110px;
  flex: 1;
  border: 1px solid #e4e7ed;
  border-radius: 6px;
  padding: 8px 12px;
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
  margin-top: 3px;
  font-size: 20px;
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
.pager {
  margin-top: 12px;
  display: flex;
  justify-content: flex-end;
}
</style>
