<template>
  <div style="margin: 10px;" class="task-detail-page">
    <div v-if="!task_id" class="empty-tip">缺少 task_id 参数，请从任务列表进入</div>

    <template v-else>
      <!-- 概要（页面最顶端固定：任务标题 + 状态） -->
      <el-card shadow="never" class="box">
        <div class="summary-head">
          <div class="summary-title">{{ task.description || '-' }}</div>
          <div class="summary-tags">
            <el-tag :type="statusType(displayStatus)" size="mini">{{ statusText(displayStatus) }}</el-tag>
            <el-tag type="info" size="mini">todo v{{ task.todo_version }}</el-tag>
            <el-tag :type="live_ok ? 'success' : 'info'" size="mini">
              {{ live_ok ? '实时连接中' : '实时连接断开' }}
            </el-tag>
            <el-button size="mini" icon="el-icon-back" @click="goBack">返回任务列表</el-button>
            <el-button size="mini" icon="el-icon-refresh" @click="loadAll">刷新</el-button>
          </div>
        </div>
        <div class="summary-meta">
          <span><label>Trace</label>{{ task.trace_id }}</span>
          <span><label>提交人</label>{{ task.created_by || '-' }}</span>
          <span><label>创建时间</label>{{ fmtTime(task.created_at) }}</span>
          <span v-if="task.finished_at"><label>结束时间</label>{{ fmtTime(task.finished_at) }}</span>
        </div>
      </el-card>

      <!-- 最终结论：结论没出来就不展示 -->
      <el-card v-if="task.result" shadow="never" class="box conclusion-box">
        <div class="result-title">最终结论</div>
        <pre class="pre">{{ task.result }}</pre>
      </el-card>

      <!-- 等待用户输入提示 -->
      <div v-if="task.status === 'waiting_input'" class="waiting-banner">
        <div class="wb-head">
          <i class="el-icon-question"></i>
          <span>TeamLeader 需要你补充信息</span>
        </div>
        <div class="wb-question">{{ input_question }}</div>
        <div class="wb-hint">请在下方「给 TeamLeader 留言」栏回复，回复后任务会自动继续</div>
      </div>

      <!-- 主区域：左图形化 + 右交互记录 -->
      <div class="main-area">
        <!-- 图形化展示 -->
        <div class="graph-area" v-loading="isload">
          <div class="graph-head">
            <div>
              <span class="card-title">任务流</span>
              <span class="tip">共 {{ todos.length }} 项 · 点击任务卡片查看详情</span>
            </div>
          </div>

          <div class="graph-scroll">
            <div class="graph-canvas" :style="{width: layout.width + 'px', height: layout.height + 'px'}">
              <svg class="graph-svg" :width="layout.width" :height="layout.height">
                <defs>
                  <marker id="dep-arrow" viewBox="0 0 10 10" refX="9" refY="5"
                          markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                    <path d="M 0 0 L 10 5 L 0 10 z" fill="#e6a23c"></path>
                  </marker>
                </defs>
                <!-- 会话连线：TeamLeader ↔ Member -->
                <path v-for="(d, i) in layout.sessionLines" :key="'s' + i"
                      :d="d" class="flow-line session-line"></path>
                <!-- 归属连线：Member → 名下 todo 列 -->
                <line v-for="(l, i) in layout.ownerLines" :key="'o' + i"
                      :x1="l.x" :y1="l.y1" :x2="l.x" :y2="l.y2"
                      class="flow-line owner-line"></line>
                <!-- 依赖连线：todo 之间 -->
                <path v-for="(d, i) in layout.depLines" :key="'d' + i"
                      :d="d.d" class="flow-line dep-line"
                      marker-end="url(#dep-arrow)"></path>
              </svg>

              <!-- TeamLeader 节点 -->
              <div class="node tl-node" :style="nodeStyle(layout.tl)" @click="openNode(teamleaderSession)">
                <div class="node-title">TeamLeader</div>
                <div class="node-sub">{{ tlSub }}</div>
              </div>

              <!-- Member 节点 -->
              <div v-for="(m, i) in layout.members" :key="'m' + i"
                   class="node member-node"
                   :class="{closed: m.session.closed, busy: Number(m.session.busy) === 1}"
                   :style="nodeStyle(m)"
                   :title="m.session.responsibility || ''"
                   @click="openNode(m.session)">
                <div class="node-title">{{ m.session.role }}</div>
                <div class="node-sub">
                  <span v-if="m.session.closed">已回收</span>
                  <span v-else-if="Number(m.session.busy) === 1">执行 {{ m.session.current_todo_id }}</span>
                  <span v-else>待命</span>
                </div>
              </div>

              <!-- todo 卡片：在所属成员节点下方按先后顺序纵向排列 -->
              <div v-for="c in layout.cards" :key="'t' + c.todo.todo_id"
                   class="todo-card" :class="'todo-' + c.todo.status"
                   :style="nodeStyle(c)"
                   @click="openTodo(c.todo)">
                <div class="tcard-top">
                  <span class="tcard-id">{{ c.todo.todo_id }}</span>
                  <el-tag v-if="c.todo.type === 'query'" size="mini" type="warning" effect="plain">问询</el-tag>
                </div>
                <div class="tcard-title">{{ c.todo.title || c.todo.content }}</div>
                <div class="tcard-status">{{ todoText(c.todo.status) }}</div>
              </div>
            </div>
          </div>
        </div>

        <!-- 数据流指示 -->
        <div class="flow-divider" title="数据流：图形区与交互记录实时同步">
          <span class="fd-label">数据流</span>
          <span class="fd-arrow">→</span>
        </div>

        <!-- 交互记录（图旁边） -->
        <div class="inter-area">
          <div class="graph-head">
            <div>
              <span class="card-title">交互记录</span>
              <span class="tip">实时刷新 · 点击查看全文</span>
            </div>
            <el-button size="mini" type="text" @click="loadInteractions">刷新</el-button>
          </div>
          <div class="inter-list" :style="{maxHeight: layout.height + 'px'}">
            <div v-for="(it, i) in interactions" :key="i"
                 class="inter-item" :class="'ct-' + it.content_type"
                 @click="openPayload(it)">
              <div class="it-top">
                <span class="it-time">{{ fmtTime(it.created_at) }}</span>
                <span class="it-dir">{{ partyText(it.from_party) }} → {{ partyText(it.to_party) }}</span>
                <span v-if="it.todo_id" class="it-todo">{{ it.todo_id }}</span>
              </div>
              <div class="it-body">{{ (it.payload || '').substring(0, 120) }}</div>
            </div>
            <div v-if="!interactions.length" class="empty">暂无交互记录</div>
          </div>
        </div>
      </div>

      <!-- 给 TeamLeader 留言（可折叠） -->
      <el-card shadow="never" class="box">
        <div slot="header" class="card-head">
          <div>
            <span class="card-title">给 TeamLeader 留言</span>
            <span class="tip">它会据此调整任务清单</span>
          </div>
          <el-button size="mini" type="text" @click="msg_open = !msg_open">
            {{ msg_open ? '收起' : '展开' }}
          </el-button>
        </div>
        <div v-show="msg_open">
          <el-input type="textarea" v-model="user_message" :rows="3" size="mini"
                    :disabled="finished"
                    placeholder="例如：T3 先别做，等我确认机柜位置"></el-input>
          <div class="msg-actions">
            <el-button type="primary" size="mini" :loading="sending" :disabled="finished"
                       @click="sendMessage">发送</el-button>
            <span class="tip">已派发的任务停不下来，只能阻止后续动作</span>
          </div>
          <div v-if="leader_reply" class="reply-box">
            <div class="reply-title">TeamLeader 回复</div>
            <pre class="pre">{{ leader_reply }}</pre>
          </div>
        </div>
      </el-card>
    </template>

    <!-- 单条 todo 详情 -->
    <el-dialog :visible.sync="todo_flag" width="780px" append-to-body
               custom-class="agent-dialog" :show-close="true">
      <div slot="title" class="dlg-title">
        <span class="dlg-id">{{ cur_todo.todo_id }}</span>
        <span class="dlg-name">{{ cur_todo.title || '任务详情' }}</span>
        <el-tag :type="todoTagType(cur_todo.status)" size="mini">{{ todoText(cur_todo.status) }}</el-tag>
      </div>
      <div v-if="cur_todo.todo_id" class="dlg-body">
        <div class="field-row">
          <div class="field">
            <span class="f-label">依赖</span>
            <span class="f-value">
              <template v-if="(cur_todo.deps || []).length">
                <el-tag v-for="d in cur_todo.deps" :key="d" size="mini" effect="plain"
                        style="margin-right: 4px;">{{ d }}</el-tag>
              </template>
              <span v-else class="f-muted">无</span>
            </span>
          </div>
          <div class="field">
            <span class="f-label">派发时间</span>
            <span class="f-value">{{ fmtTime(cur_todo.dispatched_at) || '-' }}</span>
          </div>
          <div class="field">
            <span class="f-label">结束时间</span>
            <span class="f-value">{{ fmtTime(cur_todo.finished_at) || '-' }}</span>
          </div>
        </div>

        <div class="sec">
          <div class="sec-title">任务内容</div>
          <pre class="pre">{{ cur_todo.content }}</pre>
        </div>

        <div v-if="cur_todo.result" class="sec">
          <div class="sec-title">执行结果</div>
          <pre class="pre pre-result">{{ cur_todo.result }}</pre>
        </div>

        <div v-if="cur_todo.error" class="sec">
          <div class="sec-title err">失败原因</div>
          <pre class="pre pre-error">{{ cur_todo.error }}</pre>
        </div>
      </div>
    </el-dialog>

    <!-- 交互内容全文 -->
    <el-dialog :visible.sync="payload_flag" width="780px" append-to-body
               custom-class="agent-dialog">
      <div slot="title" class="dlg-title" v-if="cur_payload">
        <span class="dlg-name">交互内容</span>
        <el-tag :type="ctTagType(cur_payload.content_type)" size="mini">
          {{ ctText(cur_payload.content_type) }}
        </el-tag>
        <el-tag v-if="cur_payload.todo_id" size="mini" effect="plain">{{ cur_payload.todo_id }}</el-tag>
      </div>
      <div v-if="cur_payload" class="dlg-body">
        <div class="dir-bar">
          <span class="dir-node">{{ partyText(cur_payload.from_party) }}</span>
          <span class="dir-arrow">→</span>
          <span class="dir-node">{{ partyText(cur_payload.to_party) }}</span>
          <span class="dir-time">{{ fmtTime(cur_payload.created_at) }}</span>
        </div>
        <div class="sec">
          <pre class="pre pre-tall">{{ cur_payload.payload }}</pre>
        </div>
      </div>
    </el-dialog>

    <!-- 节点（会话）信息 -->
    <el-dialog :visible.sync="node_flag" width="620px" append-to-body
               custom-class="agent-dialog">
      <div slot="title" class="dlg-title" v-if="cur_node">
        <span class="dlg-name">{{ cur_node.role || '会话' }}</span>
        <el-tag :type="cur_node.session_role === 'teamleader' ? 'primary' : 'info'" size="mini">
          {{ cur_node.session_role === 'teamleader' ? 'TeamLeader' : '成员' }}
        </el-tag>
        <el-tag v-if="cur_node.closed" type="info" size="mini">已回收</el-tag>
        <el-tag v-else-if="Number(cur_node.busy) === 1" type="warning" size="mini">执行中</el-tag>
        <el-tag v-else type="success" size="mini">待命</el-tag>
      </div>
      <div v-if="cur_node" class="dlg-body">
        <div class="kv-list">
          <div class="kv-row">
            <span class="f-label">会话 ID</span>
            <span class="f-value mono">{{ cur_node.session_id || '-' }}</span>
          </div>
          <div class="kv-row" v-if="cur_node.endpoint">
            <span class="f-label">所在容器</span>
            <span class="f-value mono">{{ cur_node.endpoint }}</span>
          </div>
          <div class="kv-row">
            <span class="f-label">当前任务</span>
            <span class="f-value">
              <el-tag v-if="cur_node.current_todo_id" size="mini" effect="plain">
                {{ cur_node.current_todo_id }}
              </el-tag>
              <span v-else class="f-muted">无</span>
            </span>
          </div>
          <div class="kv-row">
            <span class="f-label">职责</span>
            <span class="f-value">{{ cur_node.responsibility || '-' }}</span>
          </div>
        </div>

        <div class="sec" v-if="nodeTodos.length">
          <div class="sec-title">名下任务（{{ nodeTodos.length }}）</div>
          <div class="node-todos">
            <div v-for="t in nodeTodos" :key="t.todo_id" class="nt-item"
                 :class="'todo-' + t.status" @click="openTodo(t)">
              <span class="nt-id">{{ t.todo_id }}</span>
              <span class="nt-title">{{ t.title || t.content }}</span>
              <el-tag :type="todoTagType(t.status)" size="mini">{{ todoText(t.status) }}</el-tag>
            </div>
          </div>
        </div>
      </div>
    </el-dialog>
  </div>
</template>

<script>
  import agent_api from "@/api/mapis/agent_interface.js"

  const STATUS_TEXT = {
    pending: '待启动', running: '执行中', querying: '问询中', waiting_input: '等待输入',
    done: '已完成', failed: '失败'
  }
  const TODO_TEXT = {
    pending: '待执行', ready: '待派发', running: '执行中',
    done: '已完成', failed: '失败', cancelled: '已取消'
  }
  // 需要监听的 SSE 事件名，事件只用于触发刷新
  const EVENT_NAMES = [
    'task_created', 'plan_ready', 'todo_dispatched', 'todo_done',
    'todo_failed', 'plan_updated', 'leader_message', 'task_done', 'resync',
    'input_required',
  ]

  export default {
    name: 'agent_task_detail',
    data() {
      return {
        isload: false,
        sending: false,
        task: {},
        todos: [],
        sessions: [],
        interactions: [],
        user_message: "",
        leader_reply: "",
        msg_open: true,

        todo_flag: false,
        cur_todo: {},

        payload_flag: false,
        cur_payload: null,

        node_flag: false,
        cur_node: null,

        source: null,
        live_ok: false,
        refreshTimer: null,
        input_question: "",   // TeamLeader 最近一次 request_input 的问题
      };
    },
    computed: {
      task_id() {
        return (this.$route && this.$route.query && this.$route.query.task_id) || ''
      },
      finished() {
        return this.task.status === 'done' || this.task.status === 'failed'
      },
      members() {
        return this.sessions.filter(function (s) {
          return s.session_role === 'member'
        })
      },
      /** 显示状态：running 时细化为「问询中」或「执行中」 */
      displayStatus() {
        if (this.task.status === 'running') {
          const running = this.todos.filter(function (t) { return t.status === 'running' })
          if (running.length > 0 && running.every(function (t) { return t.type === 'query' })) {
            return 'querying'
          }
        }
        return this.task.status
      },
      teamleaderSession() {
      },
      /** 当前查看节点名下的 todo，弹窗里列出来 */
      nodeTodos() {
        if (!this.cur_node) return []
        const sid = this.cur_node.session_id
        return this.todos.filter(function (t) {
          return t.assignee_session_id === sid
        })
      },
      tlSub() {
        const sid = this.task.teamleader_session_id || ''
        const st = STATUS_TEXT[this.task.status] || '-'
        return (sid ? sid.substring(0, 8) + '… · ' : '') + st
      },
      /**
       * 图形化布局：由 todos / members 计算节点位置与连线
       * TeamLeader 在上居中，Member 在下方横向分布，todo 卡片在所属成员节点下按序纵向排列
       */
      layout() {
        const colW = 210, gap = 40
        const nodeW = 190, nodeH = 60
        const cardW = 170, cardH = 54, cardGap = 14
        const tlW = 220, tlH = 66
        const memberY = 140
        const todoTop = memberY + nodeH + 36

        const members = this.members
        const grouped = {}
        members.forEach(function (m) { grouped[m.session_id] = [] })
        const orphan = []
        this.todos.forEach(function (t) {
          if (grouped[t.assignee_session_id]) grouped[t.assignee_session_id].push(t)
          else orphan.push(t)
        })

        const cols = members.map(function (m) {
          return {session: m, todos: grouped[m.session_id] || []}
        })
        if (orphan.length) {
          cols.push({
            session: {session_id: '__orphan__', role: '未分配', session_role: 'member', closed: false, busy: 0},
            todos: orphan
          })
        }

        const n = cols.length
        const width = Math.max(n > 0 ? n * colW + (n - 1) * gap : 520, 520)

        const memberNodes = []
        const cards = []
        const cardIndex = {}
        const ownerLines = []

        cols.forEach(function (col, i) {
          const baseX = i * (colW + gap)
          const mx = baseX + (colW - nodeW) / 2
          const cx = baseX + colW / 2
          memberNodes.push({session: col.session, x: mx, y: memberY, w: nodeW, h: nodeH})

          const colCards = col.todos.map(function (t, k) {
            const card = {
              todo: t,
              x: cx - cardW / 2,
              y: todoTop + k * (cardH + cardGap),
              w: cardW,
              h: cardH
            }
            cards.push(card)
            cardIndex[t.todo_id] = card
            return card
          })

          if (colCards.length) {
            const last = colCards[colCards.length - 1]
            ownerLines.push({x: cx, y1: memberY + nodeH, y2: last.y + last.h / 2})
          }
        })

        const maxCards = cols.reduce(function (m, c) {
          return Math.max(m, c.todos.length)
        }, 0)
        const height = todoTop + maxCards * (cardH + cardGap) + 10

        const tl = {x: (width - tlW) / 2, y: 0, w: tlW, h: tlH}

        // 会话连线：TeamLeader 底部 → 每个成员顶部
        const sessionLines = memberNodes.map(function (m) {
          const sx = tl.x + tl.w / 2
          const sy = tl.y + tl.h
          const mx = m.x + m.w / 2
          const my = m.y
          const midY = sy + (my - sy) / 2
          return 'M ' + sx + ' ' + sy + ' L ' + sx + ' ' + midY
            + ' L ' + mx + ' ' + midY + ' L ' + mx + ' ' + my
        })

        // 依赖连线：由前置 todo 指向依赖它的 todo
        const that = this
        const depLines = []
        this.todos.forEach(function (t) {
          (t.deps || []).forEach(function (depId) {
            const a = cardIndex[depId]
            const b = cardIndex[t.todo_id]
            if (a && b) depLines.push({d: that.depPath(a, b)})
          })
        })

        return {
          width: width,
          height: height,
          tl: tl,
          members: memberNodes,
          cards: cards,
          sessionLines: sessionLines,
          ownerLines: ownerLines,
          depLines: depLines
        }
      },
    },
    watch: {
      task_id() {
        // 同一页面切到另一个任务时重新拉数据、重连事件流
        this.disconnect()
        this.task = {}
        this.todos = []
        this.sessions = []
        this.interactions = []
        this.leader_reply = ""
        this.user_message = ""
        this.input_question = ""
        if (this.task_id) {
          this.loadAll()
          this.connect()
        }
      },
    },
    mounted() {
      if (this.task_id) {
        this.loadAll()
        this.connect()
      }
    },
    beforeDestroy() {
      this.disconnect()
      if (this.refreshTimer) {
        clearTimeout(this.refreshTimer)
        this.refreshTimer = null
      }
    },
    methods: {
      goBack() {
        this.$router.push('/pages/agent/agent_task_list')
      },

      // ---------- 数据加载 ----------
      loadAll() {
        if (!this.task_id) return
        let that = this
        this.isload = true
        agent_api.getTaskDetail({task_id: this.task_id}, {}).then(function (response) {
          if (response.data.code == 0) {
            let d = response.data.data
            that.task = d
            that.todos = d.todos || []
            that.sessions = d.sessions || []
          } else {
            that.$message({type: 'error', message: '查询失败：' + response.data.message})
          }
          that.isload = false
        }).catch(function (error) {
          console.log(error)
          that.isload = false
        })
        this.loadInteractions()
      },

      loadInteractions() {
        if (!this.task_id) return
        let that = this
        agent_api.getInteractions({task_id: this.task_id, limit: 300}, {}).then(function (response) {
          if (response.data.code == 0) {
            that.interactions = response.data.data || []
          }
        }).catch(function (error) {
          console.log(error)
        })
      },

      // ---------- SSE ----------
      /*
       * EventSource 自带断线重连，重连时自动带 Last-Event-ID 头，
       * 后端据此补发遗漏的事件。
       */
      connect() {
        if (this.source || !this.task_id) {
          return
        }
        let that = this
        try {
          this.source = new EventSource(agent_api.getEventsUrl(this.task_id))
        } catch (e) {
          console.log('事件流创建失败', e)
          return
        }

        this.source.onopen = function () {
          that.live_ok = true
        }
        this.source.onerror = function () {
          that.live_ok = false
        }

        EVENT_NAMES.forEach(function (name) {
          that.source.addEventListener(name, function (e) {
            that.onEvent(name, e)
          })
        })
      },

      disconnect() {
        if (this.source) {
          this.source.close()
          this.source = null
        }
        this.live_ok = false
      },

      onEvent(name, e) {
        this.live_ok = true
        let data = {}
        try {
          data = JSON.parse(e.data)
        } catch (err) {
          data = {}
        }

        if (name === 'leader_message' && data.message) {
          this.leader_reply = data.message
        }

        if (name === 'input_required' && data.question) {
          this.input_question = data.question
        }

        // 每个事件都意味着有新的交互记录，去抖后统一刷新
        if (this.refreshTimer) return
        let that = this
        this.refreshTimer = setTimeout(function () {
          that.refreshTimer = null
          that.loadAll()
        }, 300)
      },

      // ---------- 交互 ----------
      sendMessage() {
        let msg = (this.user_message || '').trim()
        if (!msg) {
          this.$message({type: 'warning', message: '请输入消息内容'})
          return
        }

        let that = this
        this.sending = true
        agent_api.sendTaskMessage({task_id: this.task_id, message: msg}, {}).then(function (response) {
          if (response.data.code == 0) {
            that.user_message = ""
            that.leader_reply = response.data.data.reply || ""
            that.$message({type: 'success', message: '已送达 TeamLeader'})
            that.loadAll()
          } else {
            that.$message({type: 'error', message: '发送失败：' + response.data.message})
          }
          that.sending = false
        }).catch(function (error) {
          console.log(error)
          that.sending = false
          that.$message({type: 'error', message: '发送失败，请重试'})
        })
      },

      openTodo(todo) {
        let that = this
        agent_api.getTodoDetail({task_id: this.task_id, todo_id: todo.todo_id}, {}).then(function (response) {
          if (response.data.code == 0) {
            that.cur_todo = response.data.data
            that.todo_flag = true
          } else {
            that.$message({type: 'error', message: '查询失败：' + response.data.message})
          }
        }).catch(function (error) {
          console.log(error)
        })
      },

      openPayload(it) {
        this.cur_payload = it
        this.payload_flag = true
      },

      openNode(session) {
        if (!session) return
        this.cur_node = session
        this.node_flag = true
      },

      // ---------- 图形辅助 ----------
      nodeStyle(o) {
        return {left: o.x + 'px', top: o.y + 'px', width: o.w + 'px', height: o.h + 'px'}
      },

      /** 依赖连线路径：按两个卡片中心的相对位置选锚点，画一条贝塞尔曲线 */
      depPath(a, b) {
        const acx = a.x + a.w / 2, acy = a.y + a.h / 2
        const bcx = b.x + b.w / 2, bcy = b.y + b.h / 2
        const dx = bcx - acx, dy = bcy - acy

        if (Math.abs(dx) >= Math.abs(dy)) {
          const sx = dx > 0 ? a.x + a.w : a.x
          const tx = dx > 0 ? b.x : b.x + b.w
          const c = Math.max(30, Math.abs(tx - sx) * 0.4)
          return 'M ' + sx + ' ' + acy
            + ' C ' + (sx + (dx > 0 ? c : -c)) + ' ' + acy
            + ', ' + (tx - (dx > 0 ? c : -c)) + ' ' + bcy
            + ', ' + tx + ' ' + bcy
        }
        const sy = dy > 0 ? a.y + a.h : a.y
        const ty = dy > 0 ? b.y : b.y + b.h
        const c2 = Math.max(20, Math.abs(ty - sy) * 0.4)
        return 'M ' + acx + ' ' + sy
          + ' C ' + acx + ' ' + (sy + (dy > 0 ? c2 : -c2))
          + ', ' + bcx + ' ' + (ty - (dy > 0 ? c2 : -c2))
          + ', ' + bcx + ' ' + ty
      },

      // ---------- 展示辅助 ----------
      roleOf(session_id) {
        let s = this.sessions.filter(function (x) {
          return x.session_id === session_id
        })
        return s.length ? s[0].role : '-'
      },
      partyText(party) {
        if (!party) return '-'
        if (party === 'platform') return '平台'
        let parts = party.split(':')
        if (parts[0] === 'teamleader') return 'TeamLeader'
        if (parts[0] === 'user') return '用户 ' + (parts[1] || '')
        if (parts[0] === 'member') {
          return '成员 ' + this.roleOf(parts.slice(1).join(':'))
        }
        return party
      },
      statusText(s) { return STATUS_TEXT[s] || s || '-' },
      statusType(s) {
        if (s === 'done') return 'success'
        if (s === 'failed') return 'danger'
        if (s === 'running' || s === 'waiting_input' || s === 'querying') return 'warning'
        return 'info'
      },
      todoText(s) { return TODO_TEXT[s] || s || '-' },
      todoTagType(s) {
        return {
          done: 'success', running: 'warning', failed: 'danger',
          pending: 'info', ready: 'info', cancelled: 'info'
        }[s] || 'info'
      },
      ctTagType(t) {
        return {
          command: 'primary', result: 'success', notify: 'warning', error: 'danger'
        }[t] || 'info'
      },
      ctText(t) {
        return {command: '指令', result: '结果', notify: '通知', error: '错误'}[t] || t
      },
      fmtTime(ts) {
        if (!ts) return ''
        let d = new Date(Number(ts) * 1000)
        if (isNaN(d.getTime())) return String(ts)
        let p = function (n) { return n < 10 ? '0' + n : String(n) }
        return p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' '
          + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds())
      },
    },
  }
</script>

<style scoped>
  .empty-tip {
    color: #909399;
    font-size: 13px;
    padding: 30px;
    text-align: center;
  }

  .box { margin-bottom: 10px; }

  /* 概要 */
  .summary-head { display: flex; align-items: flex-start; justify-content: space-between; }
  .summary-title { font-size: 15px; font-weight: 600; line-height: 22px; margin-right: 12px; word-break: break-all; }
  .summary-tags { display: flex; align-items: center; flex-shrink: 0; }
  .summary-tags > * { margin-left: 6px; }
  .summary-meta { margin-top: 8px; color: #909399; font-size: 12px; display: flex; flex-wrap: wrap; }
  .summary-meta span { margin-right: 18px; }
  .summary-meta label { color: #c0c4cc; margin-right: 4px; }

  /* 最终结论 */
  .conclusion-box { background: #f0f9eb; border-left: 3px solid #67c23a; }
  .result-title { font-size: 12px; color: #67c23a; font-weight: 600; margin-bottom: 6px; }

  /* 等待用户输入 banner */
  .waiting-banner {
    background: #fdf6ec;
    border: 1px solid #f3d19e;
    border-left: 4px solid #e6a23c;
    border-radius: 4px;
    padding: 12px 16px;
    margin-bottom: 10px;
    animation: wbPulse 2s ease-in-out infinite;
  }
  @keyframes wbPulse {
    0%, 100% { box-shadow: 0 0 0 0 rgba(230, 162, 60, 0); }
    50% { box-shadow: 0 0 0 4px rgba(230, 162, 60, 0.15); }
  }
  .wb-head {
    font-size: 13px; font-weight: 600; color: #e6a23c;
    display: flex; align-items: center; margin-bottom: 8px;
  }
  .wb-head i { margin-right: 6px; font-size: 16px; }
  .wb-question {
    font-size: 13px; color: #303133;
    background: #fff; border: 1px solid #f3d19e;
    border-radius: 3px; padding: 8px 12px;
    margin-bottom: 6px; white-space: pre-wrap; word-break: break-all;
  }
  .wb-hint { font-size: 12px; color: #909399; }

  /* 卡片头 */
  .card-head { display: flex; align-items: center; justify-content: space-between; }
  .card-title { font-size: 13px; font-weight: 600; }
  .tip { color: #909399; font-size: 12px; margin-left: 8px; font-weight: normal; }

  /* 主区域 */
  .main-area { display: flex; align-items: stretch; margin-bottom: 10px; }

  /* 图形区 */
  .graph-area {
    flex: 1;
    min-width: 0;
    border: 1px dashed #d0d0d0;
    border-radius: 4px;
    padding: 10px;
    background: #fafafa;
  }
  .graph-head {
    display: flex; align-items: center; justify-content: space-between;
    margin-bottom: 8px;
  }
  .graph-scroll { overflow-x: auto; }
  .graph-canvas { position: relative; min-height: 240px; }

  .graph-svg { position: absolute; left: 0; top: 0; pointer-events: none; overflow: visible; }
  .flow-line { fill: none; }
  .session-line { stroke: #b1b3b8; stroke-width: 2; stroke-dasharray: 6 4; animation: flowDash 1.2s linear infinite; }
  .owner-line { stroke: #82b366; stroke-width: 2; stroke-dasharray: 6 4; animation: flowDash 1.2s linear infinite; }
  .dep-line { stroke: #e6a23c; stroke-width: 2; stroke-dasharray: 6 4; animation: flowDash 1.2s linear infinite; }
  @keyframes flowDash { to { stroke-dashoffset: -20; } }

  /* 节点 */
  .node {
    position: absolute;
    box-sizing: border-box;
    border-radius: 6px;
    display: flex; flex-direction: column;
    align-items: center; justify-content: center;
    font-size: 12px;
    overflow: hidden;
    cursor: pointer;
  }
  .node:hover { box-shadow: 0 1px 4px rgba(0, 0, 0, 0.18); }
  .node-title { font-weight: 600; }
  .node-sub { color: #606266; font-size: 11px; margin-top: 2px; }
  .tl-node { background: #e1d5e7; border: 1px solid #9673a6; }
  .member-node { background: #d5e8d4; border: 1px solid #82b366; }
  .member-node.closed { opacity: 0.55; }
  .member-node.busy { box-shadow: 0 0 0 2px #f3d19e; }

  /* todo 卡片 */
  .todo-card {
    position: absolute;
    box-sizing: border-box;
    border: 1px solid #d3d4d6;
    border-radius: 4px;
    padding: 3px 8px;
    cursor: pointer;
    font-size: 12px;
    overflow: hidden;
  }
  .todo-card:hover { box-shadow: 0 1px 4px rgba(0, 0, 0, 0.15); }
  .todo-done { background: #f0f9eb; border-color: #b3e19d; }
  .todo-running { background: #fdf6ec; border-color: #f3d19e; }
  .todo-failed { background: #fef0f0; border-color: #fbc4c4; }
  .todo-pending, .todo-ready { background: #f4f4f5; border-color: #d3d4d6; }
  .todo-cancelled { background: #f4f4f5; border-color: #e9e9eb; color: #c0c4cc; }
  .tcard-top { display: flex; justify-content: space-between; align-items: center; line-height: 16px; }
  .tcard-id { color: #909399; font-size: 11px; }
  .tcard-title { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; line-height: 16px; }
  .tcard-status { font-size: 11px; color: #909399; line-height: 14px; }

  /* 数据流指示 */
  .flow-divider {
    width: 34px; flex-shrink: 0;
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    color: #409eff;
  }
  .fd-label { font-size: 11px; writing-mode: vertical-rl; letter-spacing: 2px; margin-bottom: 4px; }
  .fd-arrow { font-size: 18px; animation: fdMove 1.2s ease-in-out infinite; }
  @keyframes fdMove {
    0% { opacity: 0.2; transform: translateX(-3px); }
    50% { opacity: 1; transform: translateX(3px); }
    100% { opacity: 0.2; transform: translateX(-3px); }
  }

  /* 交互记录 */
  .inter-area {
    width: 520px; flex-shrink: 0;
    display: flex; flex-direction: column;
    border: 1px dashed #d0d0d0;
    border-radius: 4px;
    padding: 10px;
    background: #ffffff;
  }
  .inter-list { overflow-y: auto; flex: 1; }
  .inter-item {
    border-left: 3px solid #d3d4d6;
    border-radius: 2px;
    padding: 5px 8px;
    margin-bottom: 6px;
    font-size: 12px;
    cursor: pointer;
    background: #f4f4f5;
  }
  .inter-item:hover { box-shadow: 0 1px 4px rgba(0, 0, 0, 0.12); }
  .ct-command { background: #ecf5ff; border-left-color: #409eff; }
  .ct-result { background: #f0f9eb; border-left-color: #67c23a; }
  .ct-notify { background: #fdf6ec; border-left-color: #e6a23c; }
  .ct-error { background: #fef0f0; border-left-color: #f56c6c; }
  .it-top { display: flex; align-items: center; flex-wrap: wrap; }
  .it-time { color: #909399; margin-right: 6px; }
  .it-dir { color: #303133; }
  .it-todo { margin-left: 6px; color: #409eff; }
  .it-body { color: #606266; margin-top: 2px; word-break: break-all; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .empty { color: #c0c4cc; font-size: 12px; text-align: center; padding-top: 30px; }

  /* 留言 */
  .msg-actions { margin-top: 8px; display: flex; align-items: center; }
  .reply-box { margin-top: 10px; padding: 8px 10px; background: #f4f4f5; border-radius: 3px; }
  .reply-title { font-size: 12px; color: #909399; margin-bottom: 4px; }

  /* 通用 */
  .pre {
    white-space: pre-wrap;
    word-break: break-all;
    font-size: 12px;
    line-height: 19px;
    margin: 0;
    padding: 10px 12px;
    max-height: 260px;
    overflow: auto;
    background: #fafafa;
    border: 1px solid #ebeef5;
    border-radius: 3px;
    font-family: Menlo, Consolas, monospace;
  }
  .kv { font-size: 13px; margin-bottom: 6px; }

  /* ---------- 弹窗 ---------- */
  .dlg-title { display: flex; align-items: center; }
  .dlg-title > * { margin-right: 8px; }
  .dlg-id {
    font-size: 12px; color: #409eff; font-weight: 600;
    background: #ecf5ff; border: 1px solid #a0cfff;
    border-radius: 3px; padding: 1px 7px;
  }
  .dlg-name { font-size: 15px; font-weight: 600; color: #303133; }
  .dlg-body { font-size: 13px; }

  /* 横排字段 */
  .field-row {
    display: flex; flex-wrap: wrap;
    background: #fafafa; border-radius: 4px;
    padding: 8px 12px; margin-bottom: 12px;
  }
  .field { margin-right: 32px; display: flex; align-items: center; }
  .f-label { color: #909399; font-size: 12px; margin-right: 6px; }
  .f-value { color: #303133; font-size: 12px; }
  .f-muted { color: #c0c4cc; }
  .mono { font-family: Menlo, Consolas, monospace; }

  /* 竖排字段 */
  .kv-list {
    background: #fafafa; border-radius: 4px;
    padding: 4px 12px; margin-bottom: 12px;
  }
  .kv-row {
    display: flex; align-items: flex-start;
    padding: 7px 0; border-bottom: 1px solid #f0f0f0;
  }
  .kv-row:last-child { border-bottom: none; }
  .kv-row .f-label { width: 72px; flex-shrink: 0; line-height: 18px; }
  .kv-row .f-value { flex: 1; line-height: 18px; word-break: break-all; }

  /* 分块 */
  .sec { margin-bottom: 12px; }
  .sec:last-child { margin-bottom: 0; }
  .sec-title {
    font-size: 12px; color: #606266; font-weight: 600;
    margin-bottom: 6px; padding-left: 7px;
    border-left: 3px solid #409eff;
  }
  .sec-title.err { border-left-color: #f56c6c; color: #f56c6c; }

  .pre-result { background: #f0f9eb; border-color: #e1f3d8; }
  .pre-error { background: #fef0f0; border-color: #fde2e2; color: #f56c6c; }
  .pre-tall { max-height: 420px; }

  /* 方向条 */
  .dir-bar {
    display: flex; align-items: center;
    background: #fafafa; border-radius: 4px;
    padding: 8px 12px; margin-bottom: 12px;
    font-size: 12px;
  }
  .dir-node { color: #303133; font-weight: 600; }
  .dir-arrow { color: #409eff; margin: 0 10px; font-size: 14px; }
  .dir-time { color: #909399; margin-left: auto; }

  /* 节点名下任务 */
  .node-todos { max-height: 240px; overflow-y: auto; }
  .nt-item {
    display: flex; align-items: center;
    padding: 6px 10px; margin-bottom: 5px;
    border: 1px solid #ebeef5; border-radius: 3px;
    cursor: pointer; font-size: 12px;
  }
  .nt-item:hover { box-shadow: 0 1px 4px rgba(0, 0, 0, 0.12); }
  .nt-id { color: #909399; width: 42px; flex-shrink: 0; }
  .nt-title {
    flex: 1; margin-right: 8px;
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  }
</style>

<!-- 弹窗外壳样式：el-dialog 挂到 body 上，scoped 选不中，需要全局 -->
<style>
  .agent-dialog {
    border-radius: 6px;
  }
  .agent-dialog .el-dialog__header {
    padding: 14px 20px;
    border-bottom: 1px solid #ebeef5;
  }
  .agent-dialog .el-dialog__body {
    padding: 16px 20px 20px;
  }
  .agent-dialog .el-dialog__headerbtn {
    top: 16px;
  }
</style>
