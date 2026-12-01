<template>
  <div class="net-request-page">
    <!-- 筛选栏 -->
    <div class="filter-bar">
      <el-form :inline="true" :model="filterForm" size="small">
        <el-form-item label="状态">
          <el-select v-model="filterForm.status" placeholder="全部" clearable style="width: 120px;">
            <el-option label="待登记" value="pending"></el-option>
            <el-option label="已忽略" value="ignored"></el-option>
          </el-select>
        </el-form-item>

        <el-form-item label="接口状态">
          <el-select v-model="filterForm.port_status" placeholder="全部" clearable style="width: 120px;">
            <el-option label="up" value="1"></el-option>
            <el-option label="down" value="2"></el-option>
            <el-option label="testing" value="3"></el-option>
            <el-option label="未采集到" value="none"></el-option>
          </el-select>
        </el-form-item>

        <el-form-item label="网段">
          <el-input v-model="filterForm.ip" placeholder="网络地址关键字" clearable style="width: 180px;"></el-input>
        </el-form-item>

        <el-form-item label="掩码">
          <el-input v-model="filterForm.mask" placeholder="如 24" clearable style="width: 100px;"></el-input>
        </el-form-item>

        <el-form-item label="设备">
          <el-input v-model="filterForm.device" placeholder="IP或设备名" clearable style="width: 180px;"></el-input>
        </el-form-item>

        <el-form-item>
          <el-button type="primary" size="small" icon="el-icon-search" @click="loadData">查询</el-button>
          <el-button size="small" icon="el-icon-refresh" @click="handleReset">重置</el-button>
        </el-form-item>
      </el-form>
    </div>

    <!-- 请求列表 -->
    <el-card shadow="never" class="table-card">
      <div slot="header" class="clearfix">
        <span style="font-weight: bold;">网段登记请求</span>
        <span class="header-tip">
          采集到的接口地址换算成网段后与 IPAM 网段表比对，缺失的网段列在这里。
          网段消失后请求会自动清理，忽略标记只对持续存在的网段有效。
        </span>
        <div style="float: right;">
          <el-button
            v-if="selectedRows.length > 0"
            type="success"
            size="mini"
            icon="el-icon-check"
            @click="openApproveDialog">
            登记到IPAM ({{ selectedRows.length }})
          </el-button>
          <el-dropdown
            v-if="selectedRows.length > 0"
            size="mini"
            style="margin-left: 10px;"
            @command="handleBatchMark">
            <el-button type="warning" size="mini" icon="el-icon-edit">
              批量标记 ({{ selectedRows.length }}) <i class="el-icon-arrow-down el-icon--right"></i>
            </el-button>
            <el-dropdown-menu slot="dropdown">
              <el-dropdown-item command="ignored">
                <i class="el-icon-remove-outline" style="color: #909399;"></i> 忽略
              </el-dropdown-item>
              <el-dropdown-item command="pending">
                <i class="el-icon-refresh-left" style="color: #409EFF;"></i> 取消忽略
              </el-dropdown-item>
            </el-dropdown-menu>
          </el-dropdown>
          <el-button size="mini" icon="el-icon-refresh" style="margin-left: 10px;" @click="loadData">刷新</el-button>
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

        <el-table-column prop="ip" label="网段" width="170">
          <template slot-scope="scope">
            <span style="font-weight: 600;">{{ scope.row.ip }}/{{ scope.row.mask }}</span>
          </template>
        </el-table-column>

        <el-table-column prop="gateway" label="接口IP" width="140" />

        <el-table-column prop="device_name" label="来源设备" min-width="180" show-overflow-tooltip>
          <template slot-scope="scope">
            <div>{{ scope.row.device_name || '-' }}</div>
            <div class="sub-text">{{ scope.row.device_ip }}</div>
          </template>
        </el-table-column>

        <el-table-column prop="port_name" label="接口" width="150" show-overflow-tooltip />

        <el-table-column prop="port_alias" label="接口描述" min-width="180" show-overflow-tooltip>
          <template slot-scope="scope">
            {{ scope.row.port_alias || '-' }}
          </template>
        </el-table-column>

        <el-table-column prop="port_status" label="接口状态" width="90" align="center">
          <template slot-scope="scope">
            <el-tag :type="scope.row.port_status === '1' ? 'success' : 'info'" size="mini">
              {{ portStatusText(scope.row.port_status) }}
            </el-tag>
          </template>
        </el-table-column>

        <el-table-column prop="status" label="状态" width="90" align="center">
          <template slot-scope="scope">
            <el-tag :type="scope.row.status === 'pending' ? 'warning' : 'info'" size="mini">
              {{ scope.row.status === 'pending' ? '待登记' : '已忽略' }}
            </el-tag>
          </template>
        </el-table-column>

        <el-table-column prop="remark" label="备注" min-width="150" show-overflow-tooltip>
          <template slot-scope="scope">
            {{ scope.row.remark || '-' }}
          </template>
        </el-table-column>

        <el-table-column prop="handled_by" label="处理人" width="100">
          <template slot-scope="scope">
            {{ scope.row.handled_by || '-' }}
          </template>
        </el-table-column>

        <el-table-column prop="create_time" label="首次发现" width="150">
          <template slot-scope="scope">
            {{ formatTime(scope.row.create_time) }}
          </template>
        </el-table-column>

        <el-table-column prop="last_seen" label="最近采集" width="150">
          <template slot-scope="scope">
            {{ formatTime(scope.row.last_seen) }}
          </template>
        </el-table-column>

        <el-table-column label="操作" width="180" fixed="right" align="center">
          <template slot-scope="scope">
            <el-button type="text" size="mini" @click="openApproveDialog(scope.row)">登记</el-button>
            <el-button
              v-if="scope.row.status === 'pending'"
              type="text"
              size="mini"
              @click="handleMark([scope.row.id], 'ignored')">
              忽略
            </el-button>
            <el-button
              v-else
              type="text"
              size="mini"
              @click="handleMark([scope.row.id], 'pending')">
              取消忽略
            </el-button>
            <el-button type="text" size="mini" @click="openRemarkDialog(scope.row)">备注</el-button>
          </template>
        </el-table-column>
      </el-table>

      <el-pagination
        style="margin-top: 15px; text-align: right;"
        background
        :current-page.sync="currentPage"
        :page-sizes="[20, 50, 100, 200]"
        :page-size.sync="pageSize"
        layout="total, sizes, prev, pager, next, jumper"
        :total="tableData.length">
      </el-pagination>
    </el-card>

    <!-- 登记到IPAM -->
    <el-dialog title="登记网段到IPAM" :visible.sync="approveDialogVisible" width="50%">
      <el-alert
        :title="approveTipText"
        type="info"
        :closable="false"
        show-icon
        style="margin-bottom: 15px;">
      </el-alert>

      <el-table :data="approveRows" border size="mini" max-height="180" style="margin-bottom: 15px;">
        <el-table-column label="网段" width="160">
          <template slot-scope="scope">{{ scope.row.ip }}/{{ scope.row.mask }}</template>
        </el-table-column>
        <el-table-column prop="gateway" label="接口IP" width="140" />
        <el-table-column prop="device_name" label="来源设备" show-overflow-tooltip />
        <el-table-column prop="port_name" label="接口" width="140" show-overflow-tooltip />
      </el-table>

      <el-form :model="approveForm" label-width="90px" size="small">
        <el-form-item label="状态">
          <el-select v-model="approveForm.status" style="width: 100%;">
            <el-option label="使用中" value="1"></el-option>
            <el-option label="已废弃" value="2"></el-option>
            <el-option label="空闲" value="3"></el-option>
          </el-select>
        </el-form-item>
        <el-form-item label="区域">
          <el-input v-model="approveForm.location" placeholder="如 dc19 / 博兴职场" clearable></el-input>
        </el-form-item>
        <el-form-item label="用途">
          <el-input v-model="approveForm.role" placeholder="如 服务器 / 办公 / 互联" clearable></el-input>
        </el-form-item>
        <el-form-item label="业务标签">
          <el-input v-model="approveForm.label" clearable></el-input>
        </el-form-item>
        <el-form-item label="ISP">
          <el-input v-model="approveForm.isp" clearable></el-input>
        </el-form-item>
        <el-form-item label="管理员">
          <el-input v-model="approveForm.manage_user" clearable></el-input>
        </el-form-item>
        <el-form-item label="描述">
          <el-input
            v-model="approveForm.comment"
            type="textarea"
            :rows="2"
            placeholder="留空时自动填写采集来源（设备名 + 接口 + 接口描述）">
          </el-input>
        </el-form-item>
      </el-form>

      <span slot="footer">
        <el-button size="small" @click="approveDialogVisible = false">取消</el-button>
        <el-button type="primary" size="small" :loading="approving" @click="submitApprove">确定登记</el-button>
      </span>
    </el-dialog>

    <!-- 备注 -->
    <el-dialog title="修改备注" :visible.sync="remarkDialogVisible" width="35%">
      <el-form size="small" label-width="60px">
        <el-form-item label="网段">
          <span v-if="remarkRow">{{ remarkRow.ip }}/{{ remarkRow.mask }}</span>
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="remarkText" type="textarea" :rows="3" maxlength="300" show-word-limit></el-input>
        </el-form-item>
      </el-form>
      <span slot="footer">
        <el-button size="small" @click="remarkDialogVisible = false">取消</el-button>
        <el-button type="primary" size="small" @click="submitRemark">保存</el-button>
      </span>
    </el-dialog>
  </div>
</template>

<script>
import ipamApi from '@/api/mapis/ipam_interface'
import { formatTime } from '@/utils/date'

// ports.oper_statu 的取值，与采集侧一致
const PORT_STATUS_TEXT = {
  '1': 'up',
  '2': 'down',
  '3': 'testing'
}

export default {
  name: 'IpamNetRequest',

  data() {
    return {
      filterForm: {
        status: '',
        port_status: '',
        ip: '',
        mask: '',
        device: ''
      },

      loading: false,
      tableData: [],
      selectedRows: [],
      currentPage: 1,
      pageSize: 20,

      approveDialogVisible: false,
      approving: false,
      approveRows: [],
      approveForm: {
        status: '1',
        location: '',
        role: '',
        label: '',
        isp: '',
        manage_user: '',
        comment: ''
      },

      remarkDialogVisible: false,
      remarkRow: null,
      remarkText: ''
    }
  },

  computed: {
    // 接口一次返回全量，分页在前端做
    pagedData() {
      const start = (this.currentPage - 1) * this.pageSize
      return this.tableData.slice(start, start + this.pageSize)
    },

    approveTipText() {
      const count = this.approveRows.length
      return count > 1
        ? `将 ${count} 个网段登记到 IPAM 网段表，下面填写的信息会统一套用到这些网段`
        : '将该网段登记到 IPAM 网段表，网关取采集到的接口IP'
    }
  },

  mounted() {
    this.loadData()
  },

  methods: {
    formatTime(timestamp) {
      return formatTime(timestamp)
    },

    portStatusText(status) {
      return PORT_STATUS_TEXT[status] || status || '-'
    },

    // ==================== 数据加载 ====================

    loadData() {
      this.loading = true
      // 空字符串会被后端当成有效筛选条件，这里只传填了值的
      const params = {}
      Object.keys(this.filterForm).forEach(key => {
        if (this.filterForm[key]) {
          params[key] = this.filterForm[key]
        }
      })

      ipamApi.getNetRequestList(params).then(response => {
        const res = response.data
        if (res.code === 0) {
          this.tableData = res.data || []
          this.currentPage = 1
        } else {
          this.$message.error(res.message || '加载网段登记请求失败')
        }
      }).catch(error => {
        console.error('加载网段登记请求失败:', error)
        this.$message.error('加载网段登记请求失败')
      }).finally(() => {
        this.loading = false
      })
    },

    handleReset() {
      this.filterForm = { status: '', port_status: '', ip: '', mask: '', device: '' }
      this.loadData()
    },

    handleSelectionChange(selection) {
      this.selectedRows = selection
    },

    // ==================== 标记 ====================

    handleMark(ids, status) {
      const action = status === 'ignored' ? '忽略' : '取消忽略'
      ipamApi.updateNetRequest({ ids: ids, status: status }).then(response => {
        const res = response.data
        if (res.code === 0) {
          this.$message.success(`${action}成功`)
          this.loadData()
        } else {
          this.$message.error(res.message || `${action}失败`)
        }
      }).catch(error => {
        console.error(`${action}失败:`, error)
        this.$message.error(`${action}失败`)
      })
    },

    handleBatchMark(status) {
      this.handleMark(this.selectedRows.map(row => row.id), status)
    },

    openRemarkDialog(row) {
      this.remarkRow = row
      this.remarkText = row.remark || ''
      this.remarkDialogVisible = true
    },

    submitRemark() {
      ipamApi.updateNetRequest({
        ids: [this.remarkRow.id],
        remark: this.remarkText
      }).then(response => {
        const res = response.data
        if (res.code === 0) {
          this.$message.success('保存成功')
          this.remarkDialogVisible = false
          this.loadData()
        } else {
          this.$message.error(res.message || '保存失败')
        }
      }).catch(error => {
        console.error('保存备注失败:', error)
        this.$message.error('保存失败')
      })
    },

    // ==================== 登记到IPAM ====================

    // 行操作传 row，表头批量操作不传参（el-button 的 click 会把事件对象传进来，这里按有没有 ip 判断）
    openApproveDialog(row) {
      this.approveRows = row && row.ip ? [row] : this.selectedRows.slice()
      if (this.approveRows.length === 0) {
        this.$message.warning('请先选择要登记的网段')
        return
      }
      this.approveForm = {
        status: '1',
        location: '',
        role: '',
        label: '',
        isp: '',
        manage_user: '',
        comment: ''
      }
      this.approveDialogVisible = true
    },

    submitApprove() {
      this.approving = true
      const params = Object.assign(
        { ids: this.approveRows.map(row => row.id) },
        this.approveForm
      )

      ipamApi.approveNetRequests(params).then(response => {
        const res = response.data
        if (res.code === 0) {
          this.$message.success(res.message || '登记成功')
          this.approveDialogVisible = false
        } else {
          // 部分失败时把失败的网段与原因列出来，便于判断是不是已被人工录过
          const failedItems = (res.data && res.data.failed_items) || []
          if (failedItems.length > 0) {
            const detail = failedItems
              .map(item => `${item.net || item.id}: ${item.reason}`)
              .join('<br/>')
            this.$alert(detail, res.message || '登记失败', { dangerouslyUseHTMLString: true })
          } else {
            this.$message.error(res.message || '登记失败')
          }
        }
        this.loadData()
      }).catch(error => {
        console.error('登记网段失败:', error)
        this.$message.error('登记失败')
      }).finally(() => {
        this.approving = false
      })
    }
  }
}
</script>

<style scoped>
.net-request-page {
  padding: 15px;
}

.filter-bar {
  background: #fff;
  padding: 15px 15px 0;
  margin-bottom: 15px;
  border-radius: 4px;
}

.table-card {
  border-radius: 4px;
}

.header-tip {
  margin-left: 12px;
  font-size: 12px;
  color: #909399;
}

.sub-text {
  font-size: 12px;
  color: #909399;
}
</style>
