<template>
  <el-drawer
    :visible="visible"
    direction="rtl"
    size="480px"
    :wrapper-closable="true"
    @close="close">
    <div slot="title" class="drawer-title">
      <i class="el-icon-cpu"></i>
      <span>{{ detail.device_name || "设备详情" }}</span>
      <el-tag v-if="detail.device_id" size="mini" :type="deviceStatusMeta(detail.status).tag">{{ deviceStatusMeta(detail.status).label }}</el-tag>
    </div>
    <div v-loading="loading" class="drawer-body">
      <template v-if="detail.device_id">
        <el-descriptions :column="1" size="small" border>
          <el-descriptions-item label="设备名">{{ detail.device_name }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag size="mini" :type="deviceStatusMeta(detail.status).tag">{{ deviceStatusMeta(detail.status).label }}</el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="SN"><span class="mono">{{ detail.sn }}</span></el-descriptions-item>
          <el-descriptions-item label="带外管理 IP"><span class="mono">{{ detail.oob_mgmt_ip || "--" }}</span></el-descriptions-item>
          <el-descriptions-item label="带内管理 IP"><span class="mono">{{ detail.inband_mgmt_ip || "--" }}</span></el-descriptions-item>
          <el-descriptions-item label="资产编号">{{ detail.asset_no || "--" }}</el-descriptions-item>
          <el-descriptions-item label="是否公司资产">{{ detail.is_company_asset === 0 ? "否" : "是" }}</el-descriptions-item>
          <el-descriptions-item label="设备类型">
            <el-tag size="mini" :type="typeMeta.tag">{{ typeMeta.label }}</el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="型号">{{ detail.model_name }}（{{ detail.u_size }}U）</el-descriptions-item>
          <el-descriptions-item label="额定功率">{{ formatPower(detail.rated_power_w) }}</el-descriptions-item>
          <el-descriptions-item label="机房 / 模块">{{ detail.room_code || "--" }} / {{ detail.module_code || "--" }}</el-descriptions-item>
          <el-descriptions-item label="机柜">{{ detail.cabinet_no || "--" }}</el-descriptions-item>
          <el-descriptions-item label="U 位">
            {{ formatU(detail.start_u, detail.end_u) }}
            <el-tag v-if="detail.u_conflict" size="mini" type="danger" style="margin-left:6px">U位冲突</el-tag>
            <div v-if="detail.u_conflict" class="conflict-tip">{{ conflictText }}</div>
          </el-descriptions-item>
          <el-descriptions-item label="备注">{{ detail.remark || "--" }}</el-descriptions-item>
        </el-descriptions>

        <div class="cable-section">
          <div class="cable-title">
            <span><i class="el-icon-connection"></i> 关联线缆（{{ cables.length }}）</span>
            <el-button type="text" size="mini" @click="goCabling">新增 / 管理布线</el-button>
          </div>
          <el-table v-if="cables.length" :data="cables" size="mini" border>
            <el-table-column prop="cable_no" label="线缆编号" min-width="110" show-overflow-tooltip></el-table-column>
            <el-table-column label="对端" min-width="150" show-overflow-tooltip>
              <template slot-scope="s">{{ otherEndpoint(s.row) }}</template>
            </el-table-column>
            <el-table-column label="状态" width="70" align="center">
              <template slot-scope="s">
                <el-tag size="mini" :type="cableStatusMeta(s.row.status).tag">{{ cableStatusMeta(s.row.status).label }}</el-tag>
              </template>
            </el-table-column>
          </el-table>
          <div v-else class="cable-empty">暂无关联线缆</div>
        </div>

        <div class="drawer-actions">
          <template v-if="detail.status === 0">
            <el-button size="small" type="primary" icon="el-icon-upload2" @click="$emit('place', detail)">上架</el-button>
            <el-button size="small" type="danger" plain icon="el-icon-delete" @click="$emit('delete', detail)">删除</el-button>
          </template>
          <template v-else-if="detail.status === 1">
            <el-button size="small" type="primary" icon="el-icon-check" :loading="statusLoading" @click="handleStatusAction('confirmRack')">确认上架</el-button>
            <el-button size="small" icon="el-icon-close" :loading="statusLoading" @click="handleStatusAction('cancelRack')">取消预上架</el-button>
          </template>
          <template v-else-if="detail.status === 2">
            <el-button size="small" type="primary" icon="el-icon-rank" @click="$emit('move', detail)">移动</el-button>
            <el-button size="small" icon="el-icon-download" @click="$emit('unplace', detail)">直接下架</el-button>
            <el-button size="small" type="warning" plain icon="el-icon-bottom" :loading="statusLoading" @click="handleStatusAction('planUnrack')">预下架</el-button>
          </template>
          <template v-else-if="detail.status === 3">
            <el-button size="small" type="primary" icon="el-icon-check" :loading="statusLoading" @click="handleStatusAction('confirmUnrack')">确认下架</el-button>
            <el-button size="small" icon="el-icon-close" :loading="statusLoading" @click="handleStatusAction('cancelUnrack')">取消预下架</el-button>
          </template>
        </div>
      </template>
    </div>
  </el-drawer>
</template>

<script>
import idcApi from "@/api/mapis/idc_interface"
import { deviceTypeMeta, formatU, formatPower, cableStatusMeta, cableEndpointText, deviceStatusMeta } from "../idc_constants"

export default {
  name: "DeviceDrawer",
  props: {
    visible: { type: Boolean, default: false },
    deviceId: { type: [Number, String], default: null }
  },
  data() {
    return {
      loading: false,
      statusLoading: false,
      detail: {},
      cables: []
    }
  },
  computed: {
    typeMeta() {
      return deviceTypeMeta(this.detail.device_type)
    },
    conflictText() {
      const list = (this.detail.conflict_devices || []).map(c => `${c.device_name || c.sn}（${formatU(c.start_u, c.end_u)}）`)
      return list.length ? `与 ${list.join("、")} 位置冲突，请核对实际位置` : "该设备 U 位与机柜内其他设备冲突，请核对实际位置"
    }
  },
  watch: {
    visible(val) {
      if (val && this.deviceId) this.loadDetail()
    },
    deviceId(val) {
      if (this.visible && val) this.loadDetail()
    }
  },
  methods: {
    formatU,
    formatPower,
    deviceStatusMeta,
    cableStatusMeta,
    close() {
      this.$emit("update:visible", false)
    },
    otherEndpoint(cable) {
      const isA = Number(cable.a_device_id) === Number(this.deviceId)
      return cableEndpointText(cable, isA ? "b" : "a")
    },
    goCabling() {
      this.$emit("update:visible", false)
      this.$router.push({ path: "/pages/idc/cabling", query: { device_id: this.deviceId } })
    },
    handleStatusAction(action) {
      const map = {
        confirmRack: { fn: idcApi.deviceConfirmRack, msg: "已确认上架", confirm: "" },
        cancelRack: { fn: idcApi.deviceCancelRack, msg: "已取消预上架", confirm: "" },
        planUnrack: { fn: idcApi.devicePlanUnrack, msg: "已标记为预下架", confirm: "" },
        cancelUnrack: { fn: idcApi.deviceCancelUnrack, msg: "已取消预下架", confirm: "" },
        confirmUnrack: { fn: idcApi.deviceConfirmUnrack, msg: "已确认下架", confirm: `确定将设备「${this.detail.device_name}」下架吗？` }
      }
      const item = map[action]
      if (!item) return
      const run = () => {
        this.statusLoading = true
        return item.fn.call(idcApi, this.detail.device_id).then(() => {
          this.$message.success(item.msg)
          this.loadDetail()
          this.$emit("changed")
        }).catch(err => {
          this.$message.error((err && err.message) || "操作失败")
        }).finally(() => {
          this.statusLoading = false
        })
      }
      if (item.confirm) {
        this.$confirm(item.confirm, "确认操作", { type: "warning" }).then(run).catch(() => {})
      } else {
        run()
      }
    },
    loadDetail() {
      this.loading = true
      this.cables = []
      idcApi.deviceDetail(this.deviceId).then(data => {
        this.detail = data || {}
      }).catch(err => {
        this.$message.error(err.message || "加载设备详情失败")
      }).finally(() => {
        this.loading = false
      })
      idcApi.cableList({ device_id: this.deviceId }).then(list => {
        this.cables = list || []
      }).catch(() => {})
    },
    refresh() {
      if (this.visible && this.deviceId) this.loadDetail()
    }
  }
}
</script>

<style scoped>
.drawer-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 15px;
  font-weight: 600;
  color: #303133;
}
.drawer-body {
  padding: 0 20px 20px;
  min-height: 200px;
}
.mono {
  font-family: Menlo, Monaco, Consolas, monospace;
}
.drawer-actions {
  margin-top: 18px;
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}
.cable-section {
  margin-top: 18px;
}
.cable-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
  font-weight: 600;
  color: #303133;
  margin-bottom: 8px;
}
.cable-empty {
  font-size: 12px;
  color: #909399;
  padding: 6px 0;
}

.conflict-tip {
  margin-top: 4px;
  color: #f56c6c;
  font-size: 12px;
  line-height: 1.5;
}
</style>
