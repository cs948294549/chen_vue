<template>
  <div style="margin: 10px;" class="session-page">
    <!-- 调度器状态 -->
    <el-row :gutter="10" class="stat-row">
      <el-col :span="4" v-for="s in statCards" :key="s.key">
        <div class="stat-card" :class="s.key" :title="s.tip">
          <div class="stat-num">{{ s.count }}</div>
          <div class="stat-label">{{ s.label }}</div>
        </div>
      </el-col>
    </el-row>

    <el-card shadow="never">
      <div slot="header" class="card-head">
        <div>
          <span class="card-title">会话列表</span>
          <span class="tip">agent 是常驻容器，session 才是任务，同一容器可并存多个任务的会话</span>
        </div>
        <div>
          <el-select v-model="filter_role" size="mini" clearable placeholder="全部角色"
                     style="width: 120px; margin-right: 8px;">
            <el-option v-for="r in roleOptions" :key="r" :label="r" :value="r"></el-option>
          </el-select>
          <el-select v-model="filter_state" size="mini" clearable placeholder="全部状态"
                     style="width: 110px; margin-right: 8px;">
            <el-option label="待命" value="idle"></el-option>
            <el-option label="执行中" value="busy"></el-option>
            <el-option label="已回收" value="closed"></el-option>
          </el-select>
          <el-select v-model="filter_task" size="mini" clearable filterable placeholder="全部任务"
                     style="width: 240px; margin-right: 8px;" @change="loadSessions">
            <el-option v-for="t in tasks" :key="t.task_id"
                       :label="t.description.substring(0, 36) + '（' + statusText(t.status) + '）'"
                       :value="t.task_id"></el-option>
          </el-select>
          <el-button size="mini" icon="el-icon-refresh" :loading="isload" @click="loadAll">刷新</el-button>
        </div>
      </div>

      <el-table :data="filteredSessions" v-loading="isload" size="mini" border max-height="560">
        <el-table-column label="身份" width="110" align="center">
          <template v-slot="scope">
            <el-tag :type="scope.row.session_role === 'teamleader' ? 'primary' : 'info'"
                    size="mini" effect="plain">
              {{ scope.row.session_role === 'teamleader' ? 'TeamLeader' : '成员' }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="role" label="角色" width="110"></el-table-column>
        <el-table-column label="状态" width="130" align="center">
          <template v-slot="scope">
            <el-tag v-if="scope.row.closed_at" type="info" size="mini">已回收</el-tag>
            <el-tag v-else-if="Number(scope.row.busy) === 1" type="warning" size="mini">
              执行 {{ scope.row.current_todo_id }}
            </el-tag>
            <el-tag v-else type="success" size="mini">待命</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="responsibility" label="职责" min-width="240" show-overflow-tooltip>
          <template v-slot="scope">
            <span v-if="scope.row.responsibility">{{ scope.row.responsibility }}</span>
            <span v-else class="muted">-</span>
          </template>
        </el-table-column>
        <el-table-column label="所在容器" width="190" show-overflow-tooltip>
          <template v-slot="scope"><span class="mono">{{ scope.row.endpoint }}</span></template>
        </el-table-column>
        <el-table-column label="会话ID" width="120">
          <template v-slot="scope">
            <el-tooltip :content="scope.row.session_id" placement="top">
              <span class="mono sid">{{ (scope.row.session_id || '').substring(0, 8) }}…</span>
            </el-tooltip>
          </template>
        </el-table-column>
        <el-table-column label="创建时间" width="140">
          <template v-slot="scope">{{ fmtTime(scope.row.created_at) }}</template>
        </el-table-column>
        <el-table-column label="最后活跃" width="140">
          <template v-slot="scope">
            <span :class="{'stale': isStale(scope.row)}">{{ fmtTime(scope.row.last_active_at) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="所属任务" width="80" align="center">
          <template v-slot="scope">
            <el-button type="text" size="mini" @click="gotoTask(scope.row)">查看</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-card>
  </div>
</template>

<script>
  import agent_api from "@/api/mapis/agent_interface.js"

  const STATUS_TEXT = {pending: '待启动', running: '执行中', done: '已完成', failed: '失败'}
  // 最后活跃超过这个秒数标灰，提示可能已被容器侧 SESSION_TIMEOUT 清掉
  const STALE_SECONDS = 1800

  export default {
    name: 'agent_session_list',
    data() {
      return {
        isload: false,
        filter_task: "",
        filter_role: "",
        filter_state: "",
        tasks: [],
        sessions: [],
        stats: {},
      };
    },
    computed: {
      statCards() {
        const s = this.stats
        return [
          {key: 'inflight', label: '执行中', count: s.inflight || 0,
            tip: '当前正在跑的 todo 数'},
          {key: 'concurrent', label: '并发上限', count: s.max_concurrent || 0,
            tip: '全局并发上限，角色级上限在角色配置里'},
          {key: 'queue', label: '调度队列', count: s.queue_size || 0,
            tip: '等待调度线程处理的信号数'},
          {key: 'pending', label: '待发消息', count: s.pending_messages || 0,
            tip: '变更/取消通知的排队数。容器侧没有取消接口，消息发出去收不回，只能等成员本轮结束后再发'},
          {key: 'buses', label: '事件总线', count: s.buses || 0,
            tip: '内存中保留的任务事件总线数'},
          {key: 'subs', label: '订阅者', count: s.subscribers || 0,
            tip: '当前订阅事件流的前端连接数'},
        ]
      },
      roleOptions() {
        const set = {}
        this.sessions.forEach(function (s) {
          if (s.role) set[s.role] = 1
        })
        return Object.keys(set).sort()
      },
      filteredSessions() {
        let list = this.sessions
        if (this.filter_role) {
          const r = this.filter_role
          list = list.filter(function (s) { return s.role === r })
        }
        if (this.filter_state) {
          const st = this.filter_state
          list = list.filter(function (s) {
            if (st === 'closed') return !!s.closed_at
            if (st === 'busy') return !s.closed_at && Number(s.busy) === 1
            return !s.closed_at && Number(s.busy) !== 1
          })
        }
        return list
      },
    },
    mounted() {
      this.loadAll()
    },
    methods: {
      loadAll() {
        this.loadTasks()
        this.loadSessions()
        this.loadStats()
      },

      loadTasks() {
        let that = this
        agent_api.getTasks({limit: 100}, {}).then(function (response) {
          if (response.data.code == 0) {
            that.tasks = response.data.data || []
          }
        }).catch(function (error) {
          console.log(error)
        })
      },

      loadSessions() {
        let post_data = {}
        if (this.filter_task) {
          post_data.task_id = this.filter_task
        }

        let that = this
        this.isload = true
        agent_api.getSessions(post_data, {}).then(function (response) {
          if (response.data.code == 0) {
            that.sessions = response.data.data || []
          } else {
            that.$message({type: 'error', message: '查询失败：' + response.data.message})
          }
          that.isload = false
        }).catch(function (error) {
          console.log(error)
          that.isload = false
        })
      },

      loadStats() {
        let that = this
        agent_api.getSchedulerStats({}).then(function (response) {
          if (response.data.code == 0) {
            that.stats = response.data.data || {}
          }
        }).catch(function (error) {
          console.log(error)
        })
      },

      gotoTask(row) {
        this.$router.push({
          path: '/pages/agent/agent_task_detail',
          query: {task_id: row.task_id}
        })
      },

      /** 未回收但长时间没活跃，容器侧可能已清掉该 session */
      isStale(row) {
        if (row.closed_at || !row.last_active_at) return false
        return (Math.floor(Date.now() / 1000) - Number(row.last_active_at)) > STALE_SECONDS
      },

      statusText(s) { return STATUS_TEXT[s] || s || '-' },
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
  /* 调度器状态卡片 */
  .stat-row { margin-bottom: 10px; }
  .stat-card {
    background: #fff;
    border: 1px solid #ebeef5;
    border-left: 3px solid #c0c4cc;
    border-radius: 4px;
    padding: 10px 14px;
    cursor: default;
  }
  .stat-card.inflight { border-left-color: #e6a23c; }
  .stat-card.concurrent { border-left-color: #409eff; }
  .stat-card.queue { border-left-color: #909399; }
  .stat-card.pending { border-left-color: #f56c6c; }
  .stat-card.buses { border-left-color: #67c23a; }
  .stat-card.subs { border-left-color: #67c23a; }
  .stat-num { font-size: 20px; font-weight: 600; line-height: 26px; color: #303133; }
  .stat-card.inflight .stat-num { color: #e6a23c; }
  .stat-card.pending .stat-num { color: #f56c6c; }
  .stat-label { font-size: 12px; color: #909399; margin-top: 2px; }

  /* 卡片头 */
  .card-head { display: flex; align-items: center; justify-content: space-between; }
  .card-title { font-size: 13px; font-weight: 600; }
  .tip { color: #909399; font-size: 12px; margin-left: 8px; font-weight: normal; }

  /* 表格 */
  .mono { font-family: Menlo, Consolas, monospace; font-size: 12px; }
  .sid { color: #606266; cursor: help; }
  .muted { color: #c0c4cc; }
  .stale { color: #c0c4cc; }
</style>
