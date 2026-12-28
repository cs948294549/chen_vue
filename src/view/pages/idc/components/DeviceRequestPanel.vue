<template>
  <div class="request-panel">
    <div class="filter-bar">
      <el-select v-model="filterForm.status" size="mini" clearable placeholder="状态" style="width: 120px">
        <el-option label="待录入" value="pending"></el-option>
        <el-option label="已忽略" value="ignored"></el-option>
      </el-select>
      <el-select v-model="filterForm.source" size="mini" clearable placeholder="来源" style="width: 140px">
        <el-option label="CMDB" value="cmdb"></el-option>
        <el-option label="线上数据" value="online"></el-option>
        <el-option label="CMDB + 线上" value="cmdb+online"></el-option>
      </el-select>
      <el-input v-model.trim="filterForm.keyword" size="mini" clearable placeholder="搜索 SN / 设备名 / 厂商 / 型号 / IP" style="width: 260px" @keyup.enter.native="loadData" @clear="loadData"></el-input>
      <el-button size="mini" type="primary" icon="el-icon-search" @click="loadData">查询</el-button>
      <el-button size="mini" icon="el-icon-refresh-left" @click="handleReset">重置</el-button>
    </div>

    <div class="request-card">
      <div class="request-header">
        <div class="header-left">
          <span class="header-title">待录入设备</span>
          <span class="header-tip">后端定时扫描 CMDB 与线上数据，按 SN 与设备台账比对；未录入台账的设备会进入这里，补充信息后批量录入。</span>
        </div>
        <div class="header-right">
          <el-button v-if="selectedRows.length > 0" type="success" size="mini" icon="el-icon-check" @click="openApproveDialog">录入台账 ({{ selectedRows.length }})</el-button>
          <el-button v-if="selectedRows.length > 0" type="warning" size="mini" icon="el-icon-edit" @click="handleBatchMark('ignored')">批量忽略</el-button>
          <el-button v-if="selectedRows.length > 0" size="mini" icon="el-icon-refresh-left" @click="handleBatchMark('pending')">取消忽略</el-button>
          <el-button size="mini" icon="el-icon-refresh" :loading="loading" @click="loadData">刷新</el-button>
        </div>
      </div>

      <el-table
        ref="requestTable"
        v-loading="loading"
        :data="pagedData"
        border
        stripe
        size="small"
        @selection-change="handleSelectionChange">
        <el-table-column type="selection" width="45" align="center" />
        <el-table-column prop="sn" label="SN" width="140" show-overflow-tooltip>
          <template slot-scope="s"><span class="mono">{{ s.row.sn }}</span></template>
        </el-table-column>
        <el-table-column prop="device_name" label="设备名" min-width="130" show-overflow-tooltip></el-table-column>
        <el-table-column label="厂商 / 型号" min-width="160" show-overflow-tooltip>
          <template slot-scope="s">{{ [s.row.vendor, s.row.model_name].filter(Boolean).join(" ") || "--" }}</template>
        </el-table-column>
        <el-table-column label="带外管理 IP" width="130">
          <template slot-scope="s"><span class="mono">{{ s.row.oob_mgmt_ip || "--" }}</span></template>
        </el-table-column>
        <el-table-column label="带内管理 IP" width="130">
          <template slot-scope="s"><span class="mono">{{ s.row.inband_mgmt_ip || "--" }}</span></template>
        </el-table-column>
        <el-table-column prop="asset_no" label="资产编号" width="100" show-overflow-tooltip>
          <template slot-scope="s">{{ s.row.asset_no || "--" }}</template>
        </el-table-column>
        <el-table-column label="来源" width="110" align="center">
          <template slot-scope="s">
            <el-tag size="mini" type="info">{{ sourceLabel(s.row.source) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="90" align="center">
          <template slot-scope="s">
            <el-tag size="mini" :type="s.row.status === 'pending' ? 'warning' : 'info'">{{ s.row.status === "pending" ? "待录入" : "已忽略" }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="first_seen" label="首次发现" width="150" show-overflow-tooltip></el-table-column>
        <el-table-column prop="last_seen" label="最近扫描" width="150" show-overflow-tooltip></el-table-column>
        <el-table-column prop="remark" label="备注" min-width="140" show-overflow-tooltip>
          <template slot-scope="s">{{ s.row.remark || "--" }}</template>
        </el-table-column>
        <el-table-column label="操作" width="180" fixed="right" align="center">
          <template slot-scope="s">
            <el-button type="text" size="mini" @click="openApproveDialog(s.row)">录入</el-button>
            <el-button v-if="s.row.status === 'pending'" type="text" size="mini" @click="handleMark([s.row.request_id], 'ignored')">忽略</el-button>
            <el-button v-else type="text" size="mini" @click="handleMark([s.row.request_id], 'pending')">取消忽略</el-button>
            <el-button type="text" size="mini" @click="openRemarkDialog(s.row)">备注</el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="pager">
        <el-pagination
          :current-page.sync="currentPage"
          :page-sizes="[20, 50, 100]"
          :page-size.sync="pageSize"
          layout="total, sizes, prev, pager, next"
          :total="tableData.length"></el-pagination>
      </div>
    </div>

    <!-- 录入设备台账 -->
    <el-dialog title="录入设备台账" :visible.sync="approveDialogVisible" width="920px" :close-on-click-modal="false">
      <el-alert type="info" :closable="false" show-icon style="margin-bottom: 12px">
        <template slot="title">
          将 {{ approveRows.length }} 条待录入设备录入设备台账：型号统一选择，套用到所选设备；带外管理 IP、带内管理 IP、资产编号按每台设备单独填写（已预填扫描值，可直接修改）；SN、设备名取记录中的值。
        </template>
      </el-alert>

      <el-table :data="approveRows" border size="mini" max-height="300" style="margin-bottom: 12px">
        <el-table-column prop="sn" label="SN" width="130" show-overflow-tooltip></el-table-column>
        <el-table-column prop="device_name" label="设备名" width="120" show-overflow-tooltip></el-table-column>
        <el-table-column label="带外管理 IP" width="150">
          <template slot-scope="s">
            <el-input v-model.trim="s.row.oob_mgmt_ip" size="mini" placeholder="带外管理 IP"></el-input>
          </template>
        </el-table-column>
        <el-table-column label="带内管理 IP" width="150">
          <template slot-scope="s">
            <el-input v-model.trim="s.row.inband_mgmt_ip" size="mini" placeholder="带内管理 IP"></el-input>
          </template>
        </el-table-column>
        <el-table-column label="资产编号" width="130">
          <template slot-scope="s">
            <el-input v-model.trim="s.row.asset_no" size="mini" placeholder="资产编号"></el-input>
          </template>
        </el-table-column>
        <el-table-column label="来源" width="100" align="center">
          <template slot-scope="s">{{ sourceLabel(s.row.source) }}</template>
        </el-table-column>
      </el-table>

      <el-form ref="approveForm" :model="approveForm" :rules="approveRules" label-width="100px" size="small">
        <el-form-item label="设备型号" prop="model_id">
          <el-select v-model="approveForm.model_id" filterable placeholder="选择型号（带出设备类型与占用 U 数）" style="width: 100%">
            <el-option
              v-for="m in models"
              :key="m.model_id"
              :label="`${m.model_name}（${deviceTypeMeta(m.device_type).label} / ${m.u_size}U / ${formatPower(m.rated_power_w)}）`"
              :value="m.model_id"></el-option>
          </el-select>
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="approveForm.remark" type="textarea" :rows="2" placeholder="统一备注，留空使用记录中的备注"></el-input>
        </el-form-item>
      </el-form>

      <div slot="footer">
        <el-button size="small" @click="approveDialogVisible = false">取消</el-button>
        <el-button type="primary" size="small" :loading="approving" @click="submitApprove">确定录入</el-button>
      </div>
    </el-dialog>

    <!-- 备注 -->
    <el-dialog title="修改备注" :visible.sync="remarkDialogVisible" width="420px">
      <el-form size="small" label-width="70px">
        <el-form-item label="设备">
          <span v-if="remarkRow">{{ remarkRow.device_name }}（{{ remarkRow.sn }}）</span>
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="remarkText" type="textarea" :rows="3" maxlength="300" show-word-limit></el-input>
        </el-form-item>
      </el-form>
      <div slot="footer">
        <el-button size="small" @click="remarkDialogVisible = false">取消</el-button>
        <el-button type="primary" size="small" @click="submitRemark">保存</el-button>
      </div>
    </el-dialog>
  </div>
</template>

<script>
import idcApi from "@/api/mapis/idc_interface"
import { deviceTypeMeta, formatPower } from "../idc_constants"

const emptyApproveForm = () => ({
  model_id: null,
  remark: ""
})

export default {
  name: "DeviceRequestPanel",
  data() {
    return {
      loading: false,
      tableData: [],
      selectedRows: [],
      currentPage: 1,
      pageSize: 20,
      filterForm: {
        status: "pending",
        source: "",
        keyword: ""
      },
      models: [],
      approveDialogVisible: false,
      approving: false,
      approveRows: [],
      approveForm: emptyApproveForm(),
      approveRules: {
        model_id: [{ required: true, message: "请选择设备型号", trigger: "change" }]
      },
      remarkDialogVisible: false,
      remarkRow: null,
      remarkText: ""
    }
  },
  computed: {
    pagedData() {
      const start = (this.currentPage - 1) * this.pageSize
      return this.tableData.slice(start, start + this.pageSize)
    }
  },
  created() {
    this.loadModels()
    this.loadData()
  },
  methods: {
    deviceTypeMeta,
    formatPower,
    sourceLabel(source) {
      if (source === "cmdb") return "CMDB"
      if (source === "online") return "线上数据"
      if (source === "cmdb+online") return "CMDB + 线上"
      return source || "--"
    },
    loadModels() {
      idcApi.modelList().then(list => {
        this.models = list || []
      }).catch(() => {})
    },
    loadData() {
      this.loading = true
      const params = {}
      Object.keys(this.filterForm).forEach(key => {
        if (this.filterForm[key]) params[key] = this.filterForm[key]
      })
      idcApi.deviceRequestList(params).then(list => {
        this.tableData = list || []
        this.currentPage = 1
        if (this.filterForm.status === "pending") this.$emit("count-change", this.tableData.length)
        else this.loadPendingCount()
      }).catch(err => {
        this.$message.error((err && err.message) || "加载待录入设备失败")
      }).finally(() => {
        this.loading = false
      })
    },
    loadPendingCount() {
      idcApi.deviceRequestList({ status: "pending" }).then(list => {
        this.$emit("count-change", (list || []).length)
      }).catch(() => {})
    },
    handleReset() {
      this.filterForm = { status: "pending", source: "", keyword: "" }
      this.loadData()
    },
    handleSelectionChange(selection) {
      this.selectedRows = selection
    },
    handleMark(ids, status) {
      const action = status === "ignored" ? "忽略" : "取消忽略"
      idcApi.deviceRequestUpdate({ ids: ids, status: status }).then(() => {
        this.$message.success(`${action}成功`)
        this.loadData()
      }).catch(err => {
        this.$message.error((err && err.message) || `${action}失败`)
      })
    },
    handleBatchMark(status) {
      if (!this.selectedRows.length) return
      this.handleMark(this.selectedRows.map(r => r.request_id), status)
    },
    openRemarkDialog(row) {
      this.remarkRow = row
      this.remarkText = row.remark || ""
      this.remarkDialogVisible = true
    },
    submitRemark() {
      idcApi.deviceRequestUpdate({
        ids: [this.remarkRow.request_id],
        remark: this.remarkText
      }).then(() => {
        this.$message.success("保存成功")
        this.remarkDialogVisible = false
        this.loadData()
      }).catch(err => {
        this.$message.error((err && err.message) || "保存失败")
      })
    },
    openApproveDialog(row) {
      const rows = row && row.sn ? [row] : this.selectedRows.slice()
      if (!rows.length) {
        this.$message.warning("请先选择要录入的设备")
        return
      }
      this.approveRows = rows.map(r => Object.assign({}, r, {
        oob_mgmt_ip: r.oob_mgmt_ip || "",
        inband_mgmt_ip: r.inband_mgmt_ip || "",
        asset_no: r.asset_no || ""
      }))
      this.approveForm = emptyApproveForm()
      this.approveDialogVisible = true
      this.$nextTick(() => {
        if (this.$refs.approveForm) this.$refs.approveForm.clearValidate()
      })
    },
    submitApprove() {
      this.$refs.approveForm.validate(valid => {
        if (!valid) return
        this.approving = true
        const params = {
          model_id: this.approveForm.model_id,
          remark: this.approveForm.remark,
          items: this.approveRows.map(r => ({
            request_id: r.request_id,
            oob_mgmt_ip: r.oob_mgmt_ip,
            inband_mgmt_ip: r.inband_mgmt_ip,
            asset_no: r.asset_no
          }))
        }
        idcApi.deviceRequestApprove(params).then(data => {
          const failed = (data && data.failed_items) || []
          if (failed.length) {
            const detail = failed.map(item => `${item.sn || item.id}: ${item.reason}`).join("<br/>")
            this.$alert(detail, "部分设备录入失败", { dangerouslyUseHTMLString: true })
          } else {
            this.$message.success(`已录入 ${(data && data.success_count) || 0} 台设备`)
          }
          this.approveDialogVisible = false
          this.loadData()
          this.$emit("imported")
        }).catch(err => {
          this.$message.error((err && err.message) || "录入失败")
        }).finally(() => {
          this.approving = false
        })
      })
    }
  }
}
</script>

<style scoped>
.request-panel {
  min-height: 100%;
}
.filter-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  margin-bottom: 10px;
}
.request-card {
  border: 1px solid #ebeef5;
  border-radius: 4px;
  padding: 12px;
  background: #fff;
}
.request-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
  flex-wrap: wrap;
}
.header-left {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.header-title {
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}
.header-tip {
  font-size: 12px;
  color: #909399;
}
.header-right {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.mono {
  font-family: Menlo, Monaco, Consolas, monospace;
}
.pager {
  margin-top: 12px;
  display: flex;
  justify-content: flex-end;
}
</style>
