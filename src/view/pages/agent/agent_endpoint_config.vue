<template>
  <div style="margin: 10px;">
    <el-card shadow="never">
      <div slot="header" class="card-head">
        <div>
          <span class="card-title">角色配置</span>
          <span class="tip">平台按 role 查 IP:PORT 调用容器；teamleader 这条是必须的，没有它无法创建任务</span>
        </div>
        <div>
          <el-button type="success" size="mini" :loading="isload" @click="searchKey(true)">探活刷新</el-button>
          <el-button size="mini" @click="searchKey(false)">刷新</el-button>
          <el-button type="primary" size="mini" icon="el-icon-plus" @click="openCreate">新增角色</el-button>
        </div>
      </div>

      <el-table :data="table_data" v-loading="isload" size="mini" border>
        <el-table-column label="状态" width="80" align="center">
          <template v-slot="scope">
            <el-tag :type="Number(scope.row.enable) === 1 ? 'success' : 'info'" size="mini">
              {{ Number(scope.row.enable) === 1 ? '启用' : '停用' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="role" label="角色标识" width="120"></el-table-column>
        <el-table-column prop="label" label="名称" width="110"></el-table-column>
        <el-table-column prop="description" label="角色描述" min-width="220" show-overflow-tooltip>
          <template v-slot="scope">
            <span v-if="scope.row.description">{{ scope.row.description }}</span>
            <span v-else class="muted">未填写</span>
          </template>
        </el-table-column>
        <el-table-column label="容器地址" width="200" show-overflow-tooltip>
          <template v-slot="scope">
            <span class="mono">{{ scope.row.endpoint }}</span>
          </template>
        </el-table-column>
        <el-table-column label="认证" width="80" align="center">
          <template v-slot="scope">
            <el-tag :type="scope.row.has_token ? 'warning' : 'info'" size="mini" effect="plain">
              {{ scope.row.has_token ? '已配置' : '无' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="并发 / 超时" width="110" align="center">
          <template v-slot="scope">
            <span>{{ scope.row.max_concurrent }} 并发</span>
            <span class="muted"> / {{ Math.round(Number(scope.row.todo_timeout || 0) / 60) }}分</span>
          </template>
        </el-table-column>
        <el-table-column label="健康" min-width="180">
          <template v-slot="scope">
            <span v-if="!scope.row.health" class="muted">— 未探活</span>
            <div v-else-if="scope.row.health.ok" class="health-ok">
              <i class="el-icon-success"></i>
              正常 · 会话 {{ scope.row.health.activeSessions }} · 进程 {{ scope.row.health.activeProcesses }}
            </div>
            <div v-else class="health-err">
              <i class="el-icon-error"></i>
              {{ scope.row.health.error || '异常' }}
            </div>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="140" align="center">
          <template v-slot="scope">
            <el-button type="text" size="mini" @click="checkHealth(scope.row)">探活</el-button>
            <el-button type="text" size="mini" @click="openUpdate(scope.row)">修改</el-button>
            <el-button type="text" size="mini" class="del-btn" @click="deleteRow(scope.row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>

    <!-- 新增/修改弹窗 -->
    <el-dialog :visible.sync="diag_flag" width="620px" append-to-body custom-class="agent-dialog">
      <div slot="title" class="dlg-title">
        <span class="dlg-name">{{ is_create ? '新增角色' : '修改角色 · ' + form.role }}</span>
      </div>
      <el-form :model="form" size="mini" label-position="top" class="endpoint-form">
        <el-row :gutter="16">
          <el-col :span="12">
            <el-form-item required>
              <span slot="label" class="form-label">角色标识
                <span class="label-tip">英文小写，创建后不可修改</span>
              </span>
              <el-input v-model="form.role" :disabled="!is_create"
                        placeholder="如 network / server / asset"></el-input>
            </el-form-item>
          </el-col>
          <el-col :span="12">
            <el-form-item required>
              <span slot="label" class="form-label">角色名称</span>
              <el-input v-model="form.label" placeholder="中文名，如 网络agent"></el-input>
            </el-form-item>
          </el-col>
        </el-row>

        <el-form-item>
          <span slot="label" class="form-label">角色描述
            <span class="label-tip">TeamLeader 据此决定什么任务派给这个角色</span>
          </span>
          <el-input v-model="form.description" type="textarea" :rows="3"
                    placeholder="例如：网络设备配置、互联、IP 规划，可查询设备并提交变更工单"></el-input>
        </el-form-item>

        <el-form-item required>
          <span slot="label" class="form-label">容器地址
            <span class="label-tip">平台调它的 /agent/chat</span>
          </span>
          <el-input v-model="form.endpoint" placeholder="http://10.1.2.3:3001"></el-input>
        </el-form-item>

        <el-form-item>
          <span slot="label" class="form-label">容器认证 Token
            <span class="label-tip">对应 AGENT_AUTH_TOKEN；{{ is_create ? '不开认证则留空' : '留空表示不修改' }}</span>
          </span>
          <el-input v-model="form.auth_token" type="password" show-password
                    :placeholder="is_create ? '容器未开认证则留空' : '留空表示不修改'"></el-input>
        </el-form-item>

        <el-row :gutter="16">
          <el-col :span="10">
            <el-form-item>
              <span slot="label" class="form-label">并发上限
                <span class="label-tip">不能超过容器的 MAX_CONCURRENT_SESSIONS</span>
              </span>
              <el-input-number v-model="form.max_concurrent" :min="1" :max="50" style="width: 100%;"></el-input-number>
            </el-form-item>
          </el-col>
          <el-col :span="10">
            <el-form-item>
              <span slot="label" class="form-label">任务超时（秒）
                <span class="label-tip">超时后标记失败</span>
              </span>
              <el-input-number v-model="form.todo_timeout" :min="60" :max="86400" :step="300" style="width: 100%;"></el-input-number>
            </el-form-item>
          </el-col>
          <el-col :span="4">
            <el-form-item>
              <span slot="label" class="form-label">启用</span>
              <div style="padding-top: 4px;">
                <el-switch v-model="form.enable"></el-switch>
              </div>
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
      <div slot="footer">
        <el-button size="mini" @click="diag_flag = false">取消</el-button>
        <el-button type="primary" size="mini" :loading="isload" @click="submitForm">确认</el-button>
      </div>
    </el-dialog>
  </div>
</template>

<script>
  import agent_api from "@/api/mapis/agent_interface.js"

  export default {
    name: 'agent_endpoint_config',
    data() {
      return {
        isload: false,
        table_data: [],

        diag_flag: false,
        is_create: true,
        form: {},
      };
    },
    mounted() {
      this.searchKey(false)
    },
    methods: {
      /** check_health 为真时后端逐个探活，慢一些，所以默认不带 */
      searchKey(check_health) {
        let that = this
        this.isload = true
        agent_api.getEndpoints({"check_health": !!check_health}, {}).then(function (response) {
          if (response.data.code == 0) {
            that.table_data = response.data.data || []
          } else {
            that.$message({type: 'error', message: '查询失败：' + response.data.message})
          }
          that.isload = false
        }).catch(function (error) {
          console.log(error)
          that.isload = false
          that.$message({type: 'error', message: '查询失败，请重试'})
        })
      },

      openCreate() {
        this.is_create = true
        this.form = {
          role: "", label: "", description: "", endpoint: "", auth_token: "",
          max_concurrent: 5, todo_timeout: 1800, enable: true
        }
        this.diag_flag = true
      },

      openUpdate(row) {
        this.is_create = false
        this.form = {
          role: row.role,
          label: row.label,
          description: row.description || "",
          endpoint: row.endpoint,
          auth_token: "",  // 后端不回传，留空表示不修改
          max_concurrent: Number(row.max_concurrent),
          todo_timeout: Number(row.todo_timeout),
          enable: Number(row.enable) === 1
        }
        this.diag_flag = true
      },

      submitForm() {
        if (!this.form.role || !this.form.label || !this.form.endpoint) {
          this.$message({type: 'warning', message: '角色标识、名称、容器地址都不能为空'})
          return
        }
        if (!/^https?:\/\//.test(this.form.endpoint)) {
          this.$message({type: 'warning', message: '容器地址要带 http:// 或 https://'})
          return
        }

        let post_data = Object.assign({}, this.form)
        if (!this.is_create && !post_data.auth_token) {
          delete post_data.auth_token
        }

        let that = this
        this.isload = true
        let req = this.is_create
          ? agent_api.addEndpoint(post_data, {})
          : agent_api.updateEndpoint(post_data, {})

        req.then(function (response) {
          if (response.data.code == 0) {
            that.diag_flag = false
            that.searchKey(false)
            that.$message({type: 'success', message: that.is_create ? '添加完成' : '更新完成'})
          } else {
            that.$message({type: 'error', message: '操作失败：' + response.data.message})
          }
          that.isload = false
        }).catch(function (error) {
          console.log(error)
          that.isload = false
          that.$message({type: 'error', message: '操作失败，请重试'})
        })
      },

      deleteRow(row) {
        this.$confirm('删除角色 ' + row.role + ' ？该角色还有活跃会话时会被拒绝', '提示', {
          confirmButtonText: '确定', cancelButtonText: '取消', type: 'warning'
        }).then(() => {
          let that = this
          this.isload = true
          agent_api.deleteEndpoint({"role": row.role}, {}).then(function (response) {
            if (response.data.code == 0) {
              that.searchKey(false)
              that.$message({type: 'success', message: '删除完成'})
            } else {
              that.$message({type: 'error', message: '删除失败：' + response.data.message})
            }
            that.isload = false
          }).catch(function (error) {
            console.log(error)
            that.isload = false
            that.$message({type: 'error', message: '删除失败，请重试'})
          })
        }).catch(() => {})
      },

      checkHealth(row) {
        let that = this
        agent_api.checkEndpointHealth({"role": row.role}, {}).then(function (response) {
          if (response.data.code == 0) {
            let h = response.data.data
            // 写回当前行，不整表刷新
            row.health = h
            if (h.ok) {
              that.$message({
                type: 'success',
                message: row.label + ' 正常，活跃会话 ' + h.activeSessions + '，活跃进程 ' + h.activeProcesses
              })
            } else {
              that.$message({type: 'error', message: row.label + ' 异常：' + (h.error || '未知')})
            }
          } else {
            that.$message({type: 'error', message: '探活失败：' + response.data.message})
          }
        }).catch(function (error) {
          console.log(error)
          that.$message({type: 'error', message: '探活失败，请重试'})
        })
      },
    },
  }
</script>

<style scoped>
  .card-head { display: flex; align-items: center; justify-content: space-between; }
  .card-title { font-size: 13px; font-weight: 600; }
  .tip { color: #909399; font-size: 12px; margin-left: 8px; }
  .muted { color: #c0c4cc; font-size: 12px; }
  .mono { font-family: Menlo, Consolas, monospace; font-size: 12px; }

  .health-ok { color: #67c23a; font-size: 12px; }
  .health-err { color: #f56c6c; font-size: 12px; }
  .del-btn { color: #f56c6c; }

  /* 弹窗表单 */
  .dlg-title { display: flex; align-items: center; }
  .dlg-name { font-size: 15px; font-weight: 600; color: #303133; }
  .endpoint-form { padding-top: 4px; }
  .form-label { font-size: 13px; color: #303133; }
  .label-tip { font-size: 12px; color: #909399; font-weight: normal; margin-left: 6px; }
</style>

<style>
  .agent-dialog .el-dialog__header {
    padding: 14px 20px;
    border-bottom: 1px solid #ebeef5;
  }
  .agent-dialog .el-dialog__body {
    padding: 16px 20px;
  }
  .agent-dialog .el-dialog__footer {
    padding: 10px 20px 16px;
    border-top: 1px solid #ebeef5;
  }
</style>
