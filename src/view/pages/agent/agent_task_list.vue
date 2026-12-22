<template>
  <div style="margin: 10px;" class="task-list-page">
    <!-- 状态概览 -->
    <div class="stat-row">
      <div v-for="s in statCards" :key="s.key"
           class="stat-card" :class="[s.key, {active: filter_status === s.value}]"
           @click="toggleFilter(s.value)">
        <div class="stat-num">{{ s.count }}</div>
        <div class="stat-label">{{ s.label }}</div>
      </div>
    </div>

    <el-card shadow="never">
      <div slot="header" class="card-head">
        <div>
          <span class="card-title">任务列表</span>
          <span class="tip">点击行或「详情」查看任务流，每 15 秒自动刷新</span>
        </div>
        <div>
          <el-input v-model="keyword" size="mini" clearable placeholder="搜索任务描述 / 提交人"
                    prefix-icon="el-icon-search" style="width: 220px; margin-right: 8px;"></el-input>
          <el-select v-model="filter_status" size="mini" clearable placeholder="全部状态"
                     style="width: 110px; margin-right: 8px;">
            <el-option label="待启动" value="pending"></el-option>
            <el-option label="执行中" value="running"></el-option>
            <el-option label="等待输入" value="waiting_input"></el-option>
            <el-option label="已完成" value="done"></el-option>
            <el-option label="失败" value="failed"></el-option>
          </el-select>
          <el-button size="mini" icon="el-icon-refresh" :loading="isload" @click="searchKey">刷新</el-button>
          <el-button type="primary" size="mini" icon="el-icon-plus" @click="openCreate">发布任务</el-button>
        </div>
      </div>

      <el-table :data="pagedData" v-loading="isload" size="mini" border
                row-class-name="clickable-row" @row-click="openDetail">
        <el-table-column label="状态" width="90" align="center">
          <template v-slot="scope">
            <el-tag :type="statusType(scope.row.status)" size="mini">
              {{ statusText(scope.row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="任务描述" min-width="320" show-overflow-tooltip>
          <template v-slot="scope">
            <span class="desc-text">{{ scope.row.description }}</span>
          </template>
        </el-table-column>
        <el-table-column label="进度" width="140" align="center">
          <template v-slot="scope">
            <span class="ver-tag">v{{ scope.row.todo_version }}</span>
            <span v-if="scope.row.status === 'running'" class="running-dot">执行中</span>
          </template>
        </el-table-column>
        <el-table-column prop="created_by" label="提交人" width="100"></el-table-column>
        <el-table-column label="创建时间" width="150">
          <template v-slot="scope">{{ fmtTime(scope.row.created_at) }}</template>
        </el-table-column>
        <el-table-column label="耗时" width="100" align="center">
          <template v-slot="scope">{{ duration(scope.row) }}</template>
        </el-table-column>
        <el-table-column label="操作" width="80" align="center">
          <template v-slot="scope">
            <el-button type="text" size="mini" @click.stop="openDetail(scope.row)">详情</el-button>
          </template>
        </el-table-column>
      </el-table>

      <el-pagination
        v-if="filteredData.length > page_size"
        style="display: flex; justify-content: flex-end; margin-top: 10px;"
        background
        layout="total, prev, pager, next"
        :current-page.sync="current_page"
        :page-size="page_size"
        :total="filteredData.length">
      </el-pagination>
    </el-card>

    <!-- 发布任务 -->
    <el-dialog :visible.sync="diag_flag" width="680px" append-to-body custom-class="agent-dialog">
      <div slot="title" class="dlg-title">
        <span class="dlg-name">发布任务</span>
        <span class="tip">提交后立即返回，拆解在后台进行</span>
      </div>
      <el-form size="mini" label-position="top">
        <el-form-item required>
          <span slot="label" class="form-label">
            任务描述
            <span class="label-tip">TeamLeader 会据此拆解为 todo-list 并组建团队</span>
          </span>
          <el-input type="textarea" v-model="new_task.description" :rows="7"
                    placeholder="例如：上线 DC19 机房，包含资产采购登记、网络设备配置、服务器配置和知识库更新"></el-input>
        </el-form-item>
        <el-form-item>
          <span slot="label" class="form-label">
            Trace ID
            <span class="label-tip">留空自动生成，用于串联全链路日志</span>
          </span>
          <el-input v-model="new_task.trace_id" placeholder="留空自动生成"></el-input>
        </el-form-item>
      </el-form>
      <div slot="footer">
        <el-button size="mini" @click="diag_flag = false">取消</el-button>
        <el-button type="primary" size="mini" :loading="isload" @click="submitCreate">提交并查看</el-button>
      </div>
    </el-dialog>
  </div>
</template>

<script>
  import agent_api from "@/api/mapis/agent_interface.js"

  const STATUS_TEXT = {
    pending: '待启动',
    running: '执行中',
    waiting_input: '等待输入',
    done: '已完成',
    failed: '失败'
  }

  export default {
    name: 'agent_task_list',
    data() {
      return {
        isload: false,
        filter_status: "",
        keyword: "",
        tasks: [],

        current_page: 1,
        page_size: 15,

        diag_flag: false,
        new_task: {description: "", trace_id: ""},

        timer: null,
      };
    },
    computed: {
      /** 概览统计按全量算，不受筛选影响 */
      statCards() {
        const c = {all: this.tasks.length, running: 0, waiting_input: 0, done: 0, failed: 0}
        this.tasks.forEach(function (t) {
          if (c[t.status] !== undefined) c[t.status]++
        })
        return [
          {key: 'all', label: '全部任务', count: c.all, value: ''},
          {key: 'running', label: '执行中', count: c.running, value: 'running'},
          {key: 'waiting_input', label: '等待输入', count: c.waiting_input, value: 'waiting_input'},
          {key: 'done', label: '已完成', count: c.done, value: 'done'},
          {key: 'failed', label: '失败', count: c.failed, value: 'failed'},
        ]
      },
      filteredData() {
        let list = this.tasks
        if (this.filter_status) {
          const fs = this.filter_status
          list = list.filter(function (t) { return t.status === fs })
        }
        const kw = (this.keyword || '').trim().toLowerCase()
        if (kw) {
          list = list.filter(function (t) {
            return (t.description || '').toLowerCase().indexOf(kw) >= 0
              || (t.created_by || '').toLowerCase().indexOf(kw) >= 0
          })
        }
        return list
      },
      pagedData() {
        const start = (this.current_page - 1) * this.page_size
        return this.filteredData.slice(start, start + this.page_size)
      },
    },
    watch: {
      keyword() {
        this.current_page = 1
      },
    },
    mounted() {
      this.searchKey()
      this.timer = setInterval(() => {
        this.searchKey()
      }, 15000)
    },
    beforeDestroy() {
      if (this.timer) {
        clearInterval(this.timer)
        this.timer = null
      }
    },
    methods: {
      searchKey() {
        let that = this
        this.isload = true
        agent_api.getTasks({limit: 200}, {}).then(function (response) {
          if (response.data.code == 0) {
            that.tasks = response.data.data || []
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

      /** 点概览卡片切筛选，再点一次取消 */
      toggleFilter(value) {
        this.filter_status = this.filter_status === value ? '' : value
        this.current_page = 1
      },

      openCreate() {
        this.new_task = {description: "", trace_id: ""}
        this.diag_flag = true
      },

      submitCreate() {
        let desc = (this.new_task.description || '').trim()
        if (!desc) {
          this.$message({type: 'warning', message: '任务描述不能为空'})
          return
        }

        let post_data = {description: desc}
        if (this.new_task.trace_id) {
          post_data.trace_id = this.new_task.trace_id.trim()
        }

        let that = this
        this.isload = true
        agent_api.createTask(post_data, {}).then(function (response) {
          if (response.data.code == 0) {
            that.diag_flag = false
            that.$message({type: 'success', message: '任务已提交，正在拆解'})
            // 直接跳详情，用户能立刻看到拆解过程
            that.$router.push({
              path: '/pages/agent/agent_task_detail',
              query: {task_id: response.data.data.task_id}
            })
          } else {
            that.$message({type: 'error', message: '提交失败：' + response.data.message})
          }
          that.isload = false
        }).catch(function (error) {
          console.log(error)
          that.isload = false
          that.$message({type: 'error', message: '提交失败，请重试'})
        })
      },

      openDetail(row) {
        this.$router.push({
          path: '/pages/agent/agent_task_detail',
          query: {task_id: row.task_id}
        })
      },

      // ---------- 展示辅助 ----------
      statusText(s) { return STATUS_TEXT[s] || s || '-' },
      statusType(s) {
        if (s === 'done') return 'success'
        if (s === 'failed') return 'danger'
        if (s === 'running') return 'warning'
        if (s === 'waiting_input') return 'warning'
        return 'info'
      },
      /** 已结束算实际耗时，执行中算到当前 */
      duration(row) {
        const start = Number(row.created_at)
        if (!start) return '-'
        const end = row.finished_at ? Number(row.finished_at) : Math.floor(Date.now() / 1000)
        let sec = end - start
        if (sec < 0) return '-'
        if (sec < 60) return sec + ' 秒'
        if (sec < 3600) return Math.floor(sec / 60) + ' 分'
        return Math.floor(sec / 3600) + ' 时 ' + Math.floor((sec % 3600) / 60) + ' 分'
      },
      fmtTime(ts) {
        if (!ts) return '-'
        let d = new Date(Number(ts) * 1000)
        if (isNaN(d.getTime())) return String(ts)
        let p = function (n) { return n < 10 ? '0' + n : String(n) }
        return (d.getMonth() + 1) + '-' + p(d.getDate()) + ' '
          + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds())
      },
    },
  }
</script>

<style scoped>
  /* 概览卡片 */
  .stat-row {
    display: flex;
    gap: 10px;
    margin-bottom: 10px;
  }
  .stat-card {
    flex: 1;
    background: #fff;
    border: 1px solid #ebeef5;
    border-left: 3px solid #c0c4cc;
    border-radius: 4px;
    padding: 12px 16px;
    cursor: pointer;
    transition: box-shadow 0.2s;
  }
  .stat-card:hover { box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1); }
  .stat-card.active { background: #f5f7fa; }
  .stat-card.all { border-left-color: #409eff; }
  .stat-card.running { border-left-color: #e6a23c; }
  .stat-card.waiting_input { border-left-color: #f39c12; }
  .stat-card.done { border-left-color: #67c23a; }
  .stat-card.failed { border-left-color: #f56c6c; }
  .stat-num { font-size: 22px; font-weight: 600; line-height: 28px; color: #303133; }
  .stat-card.running .stat-num { color: #e6a23c; }
  .stat-card.waiting_input .stat-num { color: #f39c12; }
  .stat-card.done .stat-num { color: #67c23a; }
  .stat-card.failed .stat-num { color: #f56c6c; }
  .stat-label { font-size: 12px; color: #909399; margin-top: 2px; }

  /* 卡片头 */
  .card-head { display: flex; align-items: center; justify-content: space-between; }
  .card-title { font-size: 13px; font-weight: 600; }
  .tip { color: #909399; font-size: 12px; margin-left: 8px; font-weight: normal; }

  /* 表格 */
  .desc-text { color: #303133; }
  .ver-tag {
    font-size: 11px; color: #909399;
    background: #f4f4f5; border-radius: 2px; padding: 1px 6px;
  }
  .running-dot { font-size: 11px; color: #e6a23c; margin-left: 6px; }
  .task-list-page /deep/ .clickable-row { cursor: pointer; }

  /* 弹窗表单 */
  .dlg-title { display: flex; align-items: baseline; }
  .dlg-name { font-size: 15px; font-weight: 600; color: #303133; }
  .form-label { font-size: 13px; color: #303133; }
  .label-tip { font-size: 12px; color: #909399; font-weight: normal; margin-left: 8px; }
</style>

<!-- 弹窗外壳样式：el-dialog 挂到 body 上，scoped 选不中，需要全局 -->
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
