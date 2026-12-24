<template>
  <div class="route-path-page">
    <div class="page-header">
      <div class="page-title">路由路径追踪</div>
      <div class="legend">
        <span class="legend-item" v-for="h in legendHops" :key="h">
          <i class="legend-dot" :style="{ background: hopColor(h) }"></i>hop {{ h }}
        </span>
        <span class="legend-item"><i class="legend-dot legend-dot-unknown"></i>未归属下一跳</span>
      </div>
    </div>

    <div class="query-bar">
      <div class="query-item">
        <span class="query-label">源 IP</span>
        <el-input v-model.trim="src" size="small" placeholder="如 10.16.6.143" style="width: 200px" @keyup.enter.native="query"></el-input>
      </div>
      <div class="query-item">
        <span class="query-label">目标 IP</span>
        <el-input v-model.trim="dst" size="small" placeholder="如 100.64.0.100" style="width: 200px" @keyup.enter.native="query"></el-input>
      </div>
      <div class="query-item">
        <span class="query-label">实时返回</span>
        <el-switch v-model="streaming" :disabled="querying"></el-switch>
      </div>
      <el-button type="primary" size="small" :loading="querying" @click="query">查询</el-button>
      <el-button v-if="querying" size="small" @click="stopQuery">停止</el-button>
      <el-button size="small" :disabled="!nodes.length" @click="fitView">适应画布</el-button>
      <el-button size="small" @click="resetGraph">重置</el-button>
      <el-button size="small" icon="el-icon-tickets" @click="openRecords">查询记录</el-button>
      <span class="query-status" v-if="statusText">{{ statusText }}</span>
    </div>

    <el-alert v-if="errorMsg" :title="errorMsg" type="error" show-icon :closable="true" @close="errorMsg = ''" class="error-alert"></el-alert>

    <div class="main-area">
      <div class="canvas-wrap" ref="canvasWrap">
        <div v-if="!nodes.length && !querying" class="canvas-empty">
          输入源 IP 和目标 IP，查询转发路径
        </div>
        <div v-if="querying && !nodes.length" class="canvas-loading">
          <i class="el-icon-loading"></i> 正在逐跳查询，请稍候…
        </div>

        <svg
          v-if="nodes.length"
          class="topo-svg"
          @wheel.prevent="onWheel"
          @mousedown="onMouseDown"
          @mousemove="onMouseMove"
          @mouseup="onMouseUp"
          @mouseleave="onMouseUp">
          <g :transform="'translate(' + tx + ',' + ty + ') scale(' + scale + ')'">
            <!-- hop 列背景 -->
            <g v-for="col in columns" :key="'col-' + col.hop">
              <rect
                :x="col.x - 20"
                :y="10"
                :width="NODE_W + 40"
                :height="canvasHeight - 20"
                :fill="hopColor(col.hop)"
                opacity="0.06"
                rx="8" />
              <text :x="col.x - 12" :y="30" class="col-title" :fill="hopColor(col.hop)">hop {{ col.hop }}</text>
            </g>

            <!-- 链路 -->
            <g v-for="e in edgeViews" :key="e.key" :class="['edge', { active: isEdgeActive(e), dim: isEdgeDim(e) }]" @click.stop="openLinkDetail(e.link)">
              <path :d="e.path" fill="none" stroke="transparent" stroke-width="16" />
              <path
                :d="e.path"
                fill="none"
                :stroke="hopColor(e.link.hop)"
                :stroke-width="e.width"
                marker-end="url(#rp-arrow)" />
              <text :x="e.labelX" :y="e.labelY" class="edge-label" text-anchor="middle">
                hop {{ e.link.hop }}
              </text>
            </g>

            <!-- 节点 -->
            <g
              v-for="n in nodeViews"
              :key="n.ip"
              :class="['node', { active: selectedNode && selectedNode.ip === n.ip, dim: hoverNodeIp && hoverNodeIp !== n.ip && !isNeighbor(n.ip) }]"
              @mouseenter="hoverNodeIp = n.ip"
              @mouseleave="hoverNodeIp = null"
              @click.stop="selectNode(n)">
              <rect
                :x="n.x"
                :y="n.y"
                :width="NODE_W"
                :height="NODE_H"
                rx="6"
                :fill="n.sysname ? '#ffffff' : '#fafafa'"
                :stroke="hopColor(n.hop)"
                stroke-width="2"
                :stroke-dasharray="n.sysname ? '' : '5 4'" />
              <rect :x="n.x" :y="n.y" :width="4" :height="NODE_H" rx="2" :fill="hopColor(n.hop)" />
              <text :x="n.x + 12" :y="n.y + 22" class="node-name">{{ n.sysname || '未归属设备' }}</text>
              <text :x="n.x + 12" :y="n.y + 40" class="node-ip">{{ n.ip }}</text>
              <text :x="n.x + 12" :y="n.y + 56" class="node-hop">hop {{ n.hop }}</text>
            </g>
          </g>
          <defs>
            <marker id="rp-arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto" markerUnits="strokeWidth">
              <path d="M0,0 L0,8 L8,4 z" fill="#666" />
            </marker>
          </defs>
        </svg>
      </div>
    </div>

    <!-- 节点/链路详情抽屉 -->
    <el-drawer
      title="详情"
      :visible.sync="detailDrawerVisible"
      direction="rtl"
      size="30%">
      <div class="detail-drawer-body">
        <div v-if="selectedLink" class="detail-block">
          <div class="detail-row"><span class="k">链路</span><span class="v">{{ selectedLink.source }} → {{ selectedLink.target }}</span></div>
          <div class="detail-row"><span class="k">本端设备</span><span class="v">{{ nodeName(selectedLink.source) || '-' }} <span class="ip-muted">({{ selectedLink.source }})</span></span></div>
          <div class="detail-row"><span class="k">对端设备</span><span class="v">{{ nodeName(selectedLink.target) || '-' }} <span class="ip-muted">({{ selectedLink.target }})</span></span></div>
          <div class="detail-row"><span class="k">源接口</span><span class="v">{{ selectedLink.source_if || '-' }}</span></div>
          <div class="detail-row"><span class="k">目标接口</span><span class="v">{{ selectedLink.target_if || '-' }}</span></div>
          <div class="detail-row"><span class="k">下一跳</span><span class="v">{{ selectedLink.nexthop }}</span></div>
          <div class="detail-row"><span class="k">hop</span><span class="v">{{ selectedLink.hop }}</span></div>
          <div class="link-actions">
            <span class="action-side">本端</span>
            <el-button size="mini" icon="el-icon-document" :loading="portQueryKey === 'local|cfg'" @click="showPortConfig('local')">本端配置</el-button>
            <el-button size="mini" icon="el-icon-monitor" :loading="portQueryKey === 'local|int'" @click="showPortStatus('local')">本端状态</el-button>
            <el-button size="mini" icon="el-icon-data-line" @click="showEchartFlow('local')">本端实时流量</el-button>
            <el-button size="mini" icon="el-icon-time" @click="showHistoryFlow('local')">本地历史流量</el-button>
          </div>
          <div class="link-actions">
            <span class="action-side">对端</span>
            <el-button size="mini" icon="el-icon-document" :loading="portQueryKey === 'remote|cfg'" @click="showPortConfig('remote')">对端配置</el-button>
            <el-button size="mini" icon="el-icon-monitor" :loading="portQueryKey === 'remote|int'" @click="showPortStatus('remote')">对端状态</el-button>
            <el-button size="mini" icon="el-icon-data-line" @click="showEchartFlow('remote')">对端实时流量</el-button>
            <el-button size="mini" icon="el-icon-time" @click="showHistoryFlow('remote')">对端历史流量</el-button>
          </div>
        </div>
        <div v-else-if="selectedNode" class="detail-block">
          <div class="detail-row">
            <span class="k">设备名</span>
            <span class="v">{{ selectedNode.sysname || '-' }}
              <el-button type="text" size="mini" icon="el-icon-monitor" style="margin-left: 8px" @click="openDevicePanel(selectedNode.ip)">设备详情</el-button>
            </span>
          </div>
          <div class="detail-row"><span class="k">管理 IP</span><span class="v">{{ selectedNode.ip }}</span></div>
          <div class="detail-row"><span class="k">hop</span><span class="v">{{ selectedNode.hop }}</span></div>
          <div v-if="deviceDetailLoading" class="detail-row"><span class="k">设备信息</span><span class="v">加载中…</span></div>
          <template v-else-if="deviceDetail">
            <div class="detail-row"><span class="k">厂商</span><span class="v">{{ deviceDetail.vendor || '-' }}</span></div>
            <div class="detail-row"><span class="k">硬件</span><span class="v">{{ deviceDetail.hardware || '-' }}</span></div>
            <div class="detail-row"><span class="k">软件版本</span><span class="v">{{ deviceDetail.version || '-' }}</span></div>
            <div class="detail-row"><span class="k">特性</span><span class="v">{{ deviceDetail.features || '-' }}</span></div>
            <div class="detail-row"><span class="k">运行时间</span><span class="v">{{ deviceDetail.uptime || '-' }}</span></div>
            <div class="detail-row"><span class="k">sysdesc</span><span class="v">{{ deviceDetail.sysdesc || '-' }}</span></div>
          </template>
          <div v-else class="detail-row"><span class="k">设备信息</span><span class="v">未在设备表中找到</span></div>
        </div>
        <div v-else class="side-empty">点击画布中的节点或链路查看详情</div>

        <!-- 选中节点：只展示与该设备相关的链路，按方向分组 -->
        <template v-if="selectedNode">
          <div class="side-title" style="margin-top: 14px">去向链路 ({{ outgoingLinks.length }})</div>
          <div class="link-list link-list-half">
            <div
              v-for="(l, i) in outgoingLinks"
              :key="'out-' + i"
              :class="['link-row', { active: highlightedLink === l }]"
              @click="highlightLink(l)">
              <span class="link-hop" :style="{ color: hopColor(l.hop) }">hop {{ l.hop }}</span>
              <span class="link-text">{{ selectedNode.ip }}[{{ l.source_if }}] → {{ l.target }}[{{ l.target_if }}]</span>
              <span class="link-nh">{{ l.nexthop }}</span>
            </div>
            <div v-if="!outgoingLinks.length" class="side-empty">暂无</div>
          </div>
          <div class="side-title" style="margin-top: 14px">来源链路 ({{ incomingLinks.length }})</div>
          <div class="link-list link-list-half">
            <div
              v-for="(l, i) in incomingLinks"
              :key="'in-' + i"
              :class="['link-row', { active: highlightedLink === l }]"
              @click="highlightLink(l)">
              <span class="link-hop" :style="{ color: hopColor(l.hop) }">hop {{ l.hop }}</span>
              <span class="link-text">{{ l.source }}[{{ l.source_if }}] → {{ selectedNode.ip }}[{{ l.target_if }}]</span>
              <span class="link-nh">{{ l.nexthop }}</span>
            </div>
            <div v-if="!incomingLinks.length" class="side-empty">暂无</div>
          </div>
        </template>

        <!-- 未选中链路/节点：展示全部链路 -->
        <template v-else-if="!selectedLink">
          <div class="side-title" style="margin-top: 14px">链路列表 ({{ links.length }})</div>
          <div class="link-list">
            <div
              v-for="(l, i) in links"
              :key="'ll-' + i"
              :class="['link-row', { active: highlightedLink === l }]"
              @click="highlightLink(l)">
              <span class="link-hop" :style="{ color: hopColor(l.hop) }">hop {{ l.hop }}</span>
              <span class="link-text">{{ l.source }}[{{ l.source_if }}] → {{ l.target }}[{{ l.target_if }}]</span>
              <span class="link-nh">{{ l.nexthop }}</span>
            </div>
            <div v-if="!links.length" class="side-empty">暂无链路</div>
          </div>
        </template>
        <div class="side-summary">节点 {{ nodes.length }} 个 / 链路 {{ links.length }} 条</div>
      </div>
    </el-drawer>

    <!-- 设备详情大抽屉：与拓扑页/告警页共用 DeviceDetailPanel -->
    <el-drawer
      :visible.sync="devicePanelVisible"
      direction="rtl"
      size="70%"
      custom-class="route-path-device-drawer"
      :wrapperClosable="false"
      destroy-on-close
      append-to-body>
      <div slot="title" class="drawer-title">
        <i class="el-icon-monitor"></i>设备详情
        <span class="drawer-ip">{{ devicePanelIp }}</span>
        <el-button type="text" size="mini" icon="el-icon-top-right" @click="openFullDetail">在新页面打开</el-button>
      </div>
      <DeviceDetailPanel v-if="devicePanelVisible" :ip="devicePanelIp"></DeviceDetailPanel>
    </el-drawer>

    <!-- 实时流量 -->
    <el-dialog :visible.sync="dialogFlowVisible" width="1280px" top="8vh" append-to-body>
      <div slot="title" class="dialog-title">
        <i class="el-icon-data-line"></i>实时流量
        <span class="flow-target">{{ flowPortInfo.sysname }} <span class="mono">{{ flowPortInfo.if_name }}</span></span>
        <span class="interval-tag">采集间隔 {{ flowInterval }}s</span>
      </div>
      <div v-if="flowPortInfo.alias" class="flow-alias"><i class="el-icon-price-tag"></i>{{ flowPortInfo.alias }}</div>
      <div v-if="dialogFlowVisible" class="flow-charts">
        <div class="flow-chart">
          <echart_flow chartsname="route_path_flow_band" :port_info="flowPortInfo" :interval="flowInterval" chartswidth="600px" chartsheight="300px"></echart_flow>
        </div>
        <div class="flow-chart">
          <echart_error chartsname="route_path_flow_error" :port_info="flowPortInfo" :interval="flowInterval" chartswidth="600px" chartsheight="300px"></echart_error>
        </div>
      </div>
    </el-dialog>

    <!-- 历史流量 -->
    <el-dialog :visible.sync="dialogHistoryFlowVisible" width="1100px" top="8vh" append-to-body>
      <div slot="title" class="dialog-title">
        <i class="el-icon-time"></i>历史流量
        <span class="flow-target">{{ historyFlowPortInfo.sysname }} <span class="mono">{{ historyFlowPortInfo.if_name }}</span></span>
      </div>
      <div v-if="historyFlowPortInfo.alias" class="flow-alias"><i class="el-icon-price-tag"></i>{{ historyFlowPortInfo.alias }}</div>
      <port_traffic v-if="dialogHistoryFlowVisible" :port_info="historyFlowPortInfo"></port_traffic>
    </el-dialog>

    <!-- 接口配置 / 状态查询结果 -->
    <el-dialog :visible.sync="portDialogVisible" :width="portDialogWidth" top="8vh" append-to-body>
      <div slot="title" class="dialog-title">
        <i :class="portDialogIcon"></i>{{ portDialogTitle }}
        <span class="flow-target">{{ portDialogDev }} <span class="mono">{{ portDialogIfName }}</span></span>
      </div>
      <div v-loading="portDialogLoading" class="port-output-wrap">
        <el-input class="port-output" type="textarea" resize="none" readonly :rows="portDialogRows" v-model="portDialogText"></el-input>
      </div>
      <div slot="footer">
        <el-button size="small" icon="el-icon-document-copy" :disabled="!portDialogText" @click="copyPortOutput">复制结果</el-button>
        <el-button size="small" type="primary" @click="portDialogVisible = false">关闭</el-button>
      </div>
    </el-dialog>

    <!-- 查询记录抽屉 -->
    <el-drawer
      title="查询记录"
      :visible.sync="recordsDrawerVisible"
      direction="rtl"
      size="65%"
      :wrapper-closable="true">
      <div class="records-drawer-body">
        <div class="records-header">
          <el-input v-model.trim="filters.src" size="mini" placeholder="源 IP" style="width: 150px" clearable @keyup.enter.native="searchRecords"></el-input>
          <el-input v-model.trim="filters.dst" size="mini" placeholder="目标 IP" style="width: 150px" clearable @keyup.enter.native="searchRecords"></el-input>
          <el-input v-model.trim="filters.operator" size="mini" placeholder="查询人" style="width: 120px" clearable @keyup.enter.native="searchRecords"></el-input>
          <el-button size="mini" type="primary" @click="searchRecords">查询</el-button>
          <el-button size="mini" @click="resetRecordFilters">重置</el-button>
          <el-button size="mini" type="danger" :disabled="!selectedRecordIds.length" @click="deleteRecords(selectedRecordIds)">批量删除</el-button>
        </div>
        <el-table
          :data="records"
          v-loading="recordLoading"
          size="mini"
          border
          @selection-change="onRecordSelectionChange">
          <el-table-column type="selection" width="45"></el-table-column>
          <el-table-column prop="id" label="ID" width="70"></el-table-column>
          <el-table-column prop="src" label="源 IP" width="140"></el-table-column>
          <el-table-column prop="dst" label="目标 IP" width="140"></el-table-column>
          <el-table-column prop="node_count" label="节点数" width="80"></el-table-column>
          <el-table-column prop="link_count" label="链路数" width="80"></el-table-column>
          <el-table-column prop="operator" label="查询人" min-width="140" show-overflow-tooltip></el-table-column>
          <el-table-column label="查询时间" width="170">
            <template slot-scope="scope">{{ formatTime(scope.row.created_at) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="150">
            <template slot-scope="scope">
              <el-button type="text" size="mini" @click="viewRecord(scope.row)">查看拓扑</el-button>
              <el-button type="text" size="mini" style="color: #f56c6c" @click="deleteRecords([scope.row.id])">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
        <div class="pagination-wrap">
          <el-pagination
            background
            small
            layout="total, prev, pager, next"
            :total="recordTotal"
            :current-page="page"
            :page-size="pageSize"
            @current-change="onPageChange">
          </el-pagination>
        </div>
      </div>
    </el-drawer>
  </div>
</template>

<script>
import collector_api from '@/api/mapis/collector_interface'
import DeviceDetailPanel from '@/components/device/DeviceDetailPanel.vue'
import echart_flow from '@/components/echarts/echart_single_flow.vue'
import echart_error from '@/components/echarts/echart_single_error.vue'
import port_traffic from '@/components/echarts/echart_port_traffic.vue'

const NODE_W = 180
const NODE_H = 64
const COL_GAP = 260
const ROW_GAP = 100
const PAD = 40
const HOP_COLORS = ['#4b6cb7', '#2e8b57', '#b7791f', '#7c4dcc', '#1f8a9e', '#c05621', '#2b6cb0', '#805ad5']

export default {
  name: 'RoutePathPage',
  components: { DeviceDetailPanel, echart_flow, echart_error, port_traffic },
  data() {
    return {
      NODE_W: NODE_W,
      NODE_H: NODE_H,
      src: '',
      dst: '',
      streaming: true,
      querying: false,
      statusText: '',
      errorMsg: '',
      nodes: [],
      links: [],
      selectedNode: null,
      selectedLink: null,
      highlightedLink: null,
      hoverNodeIp: null,
      abortController: null,
      scale: 1,
      tx: 0,
      ty: 0,
      dragging: false,
      dragStartX: 0,
      dragStartY: 0,
      dragOriginTx: 0,
      dragOriginTy: 0,
      // 记录
      detailDrawerVisible: false,
      recordsDrawerVisible: false,
      deviceDetail: null,
      deviceDetailLoading: false,
      devicePanelVisible: false,
      devicePanelIp: '',
      // 链路本端操作
      portQueryKey: '',
      portDialogVisible: false,
      portDialogLoading: false,
      portDialogTitle: '',
      portDialogIcon: 'el-icon-document',
      portDialogWidth: '960px',
      portDialogDev: '',
      portDialogIfName: '',
      portDialogText: '',
      portDialogRows: 24,
      dialogFlowVisible: false,
      flowPortInfo: {},
      flowInterval: 15,
      dialogHistoryFlowVisible: false,
      historyFlowPortInfo: {},
      filters: { src: '', dst: '', operator: '' },
      page: 1,
      pageSize: 10,
      recordTotal: 0,
      records: [],
      recordLoading: false,
      selectedRecordIds: []
    }
  },
  computed: {
    legendHops() {
      const hops = {}
      this.nodes.forEach(function (n) { hops[n.hop] = true })
      return Object.keys(hops).map(Number).sort(function (a, b) { return a - b })
    },
    // 选中节点的去向链路：本设备为 source
    outgoingLinks() {
      if (!this.selectedNode) return []
      const ip = this.selectedNode.ip
      return this.links.filter(function (l) { return l.source === ip })
    },
    // 选中节点的来源链路：本设备为 target
    incomingLinks() {
      if (!this.selectedNode) return []
      const ip = this.selectedNode.ip
      return this.links.filter(function (l) { return l.target === ip })
    },
    layout() {
      const byHop = {}
      this.nodes.forEach(function (n) {
        if (!byHop[n.hop]) byHop[n.hop] = []
        byHop[n.hop].push(n)
      })
      const hopList = Object.keys(byHop).map(Number).sort(function (a, b) { return a - b })
      const posMap = {}
      let maxRows = 0
      const columns = []
      hopList.forEach(function (hop, colIdx) {
        const list = byHop[hop].slice().sort(function (a, b) {
          if (a.ip < b.ip) return -1
          if (a.ip > b.ip) return 1
          return 0
        })
        maxRows = Math.max(maxRows, list.length)
        const x = PAD + colIdx * (NODE_W + COL_GAP)
        columns.push({ hop: hop, x: x })
        list.forEach(function (n, rowIdx) {
          posMap[n.ip] = { x: x, y: PAD + rowIdx * (NODE_H + ROW_GAP) }
        })
      })
      const height = PAD * 2 + Math.max(maxRows, 1) * (NODE_H + ROW_GAP)
      return { posMap: posMap, columns: columns, height: height }
    },
    canvasHeight() {
      return this.layout.height
    },
    columns() {
      return this.layout.columns
    },
    nodeViews() {
      const posMap = this.layout.posMap
      return this.nodes.map(function (n) {
        const p = posMap[n.ip] || { x: PAD, y: PAD }
        return Object.assign({}, n, { x: p.x, y: p.y })
      })
    },
    edgeViews() {
      const posMap = this.layout.posMap
      const pairCount = {}
      this.links.forEach(function (l) {
        const key = l.source + '|' + l.target
        pairCount[key] = (pairCount[key] || 0) + 1
      })
      const pairIndex = {}
      const views = []
      this.links.forEach(function (l, idx) {
        const sp = posMap[l.source]
        const tp = posMap[l.target]
        if (!sp || !tp) return
        const pairKey = l.source + '|' + l.target
        const idxInPair = pairIndex[pairKey] || 0
        pairIndex[pairKey] = idxInPair + 1
        const count = pairCount[pairKey] || 1
        const offset = (idxInPair - (count - 1) / 2) * 16

        let sx, sy, ex, ey, path, labelX, labelY
        if (tp.x > sp.x) {
          sx = sp.x + NODE_W
          sy = sp.y + NODE_H / 2
          ex = tp.x
          ey = tp.y + NODE_H / 2
          const c1x = sx + (ex - sx) * 0.45
          const c2x = ex - (ex - sx) * 0.45
          path = 'M' + sx + ',' + sy + ' C' + c1x + ',' + (sy + offset * 2) + ' ' + c2x + ',' + (ey + offset * 2) + ' ' + ex + ',' + ey
          labelX = (sx + ex) / 2
          labelY = (sy + ey) / 2 + offset
        } else {
          // 同列或反向：从右侧绕出再进入
          sx = sp.x + NODE_W
          sy = sp.y + NODE_H / 2
          ex = tp.x + NODE_W
          ey = tp.y + NODE_H / 2
          const c1x = sx + 90 + Math.abs(offset) * 2
          const c2x = ex + 90 + Math.abs(offset) * 2
          path = 'M' + sx + ',' + sy + ' C' + c1x + ',' + (sy + offset * 2) + ' ' + c2x + ',' + (ey + offset * 2) + ' ' + ex + ',' + ey
          labelX = (sx + ex) / 2 + 70 + Math.abs(offset) * 2
          labelY = (sy + ey) / 2 + offset
        }
        views.push({
          key: 'e-' + idx,
          link: l,
          path: path,
          labelX: labelX,
          labelY: labelY,
          width: 2
        })
      })
      return views
    }
  },
  created() {
    this.loadRecords()
  },
  methods: {
    hopColor(hop) {
      const idx = Math.max(Number(hop) - 1, 0) % HOP_COLORS.length
      return HOP_COLORS[idx]
    },
    nodeName(ip) {
      const node = this.nodes.find(function (n) { return n.ip === ip })
      return node ? (node.sysname || '') : ''
    },
    isValidIp(ip) {
      if (!ip) return false
      const parts = ip.split('.')
      if (parts.length !== 4) return false
      return parts.every(function (p) {
        return /^\d{1,3}$/.test(p) && Number(p) <= 255
      })
    },
    query() {
      if (this.querying) return
      if (!this.isValidIp(this.src) || !this.isValidIp(this.dst)) {
        this.errorMsg = '请输入合法的源 IP 和目标 IP'
        return
      }
      this.errorMsg = ''
      this.selectedNode = null
      this.selectedLink = null
      this.highlightedLink = null
      this.nodes = []
      this.links = []
      this.statusText = '正在查询…'
      this.querying = true
      if (this.streaming) {
        this.queryStream()
      } else {
        this.queryFull()
      }
    },
    queryStream() {
      const that = this
      this.abortController = new AbortController()
      collector_api.streamRoutePath({ src: this.src, dst: this.dst }, {
        signal: this.abortController.signal,
        onEvent: function (name, payload) {
          if (name === 'start') {
            that.statusText = '开始查询…'
          } else if (name === 'waiting') {
            that.statusText = payload.message || '该查询正在进行中，等待结果'
          } else if (name === 'progress') {
            that.mergeDelta(payload.nodes || [], payload.links || [])
            that.statusText = '已查到 hop ' + payload.hop + '，继续查询…'
          } else if (name === 'done') {
            that.nodes = payload.nodes || []
            that.links = payload.links || []
            that.statusText = '查询完成'
            that.querying = false
            that.fitView()
          } else if (name === 'error') {
            that.errorMsg = payload.message || '查询失败'
            that.statusText = ''
            that.querying = false
          }
        }
      }).then(function () {
        that.querying = false
      }).catch(function (err) {
        if (err && err.name === 'AbortError') {
          that.statusText = '已停止查询'
        } else {
          that.errorMsg = '流式查询失败: ' + (err && err.message ? err.message : err)
          that.statusText = ''
        }
        that.querying = false
      })
    },
    queryFull() {
      const that = this
      collector_api.getRoutePath({ src: this.src, dst: this.dst }).then(function (res) {
        if (res.data && res.data.code === 0) {
          const data = res.data.data || {}
          that.nodes = data.nodes || []
          that.links = data.links || []
          that.statusText = '查询完成'
          that.fitView()
        } else {
          that.errorMsg = (res.data && res.data.message) || '查询失败'
          that.statusText = ''
        }
      }).catch(function (err) {
        that.errorMsg = '查询失败: ' + (err && err.message ? err.message : err)
        that.statusText = ''
      }).finally(function () {
        that.querying = false
      })
    },
    stopQuery() {
      if (this.abortController) {
        this.abortController.abort()
        this.abortController = null
      }
      this.querying = false
    },
    mergeDelta(newNodes, newLinks) {
      const nodeMap = {}
      this.nodes.forEach(function (n) { nodeMap[n.ip] = n })
      newNodes.forEach(function (n) {
        if (!nodeMap[n.ip]) {
          nodeMap[n.ip] = Object.assign({}, n)
        } else if (n.hop < nodeMap[n.ip].hop) {
          nodeMap[n.ip] = Object.assign({}, nodeMap[n.ip], { hop: n.hop })
        }
      })
      this.nodes = Object.keys(nodeMap).map(function (k) { return nodeMap[k] })

      const linkMap = {}
      const linkKey = function (l) { return [l.source, l.source_if, l.target, l.target_if].join('|') }
      this.links.forEach(function (l) { linkMap[linkKey(l)] = l })
      newLinks.forEach(function (l) {
        const k = linkKey(l)
        if (!linkMap[k]) {
          linkMap[k] = Object.assign({}, l)
        } else if (l.hop < linkMap[k].hop) {
          linkMap[k] = Object.assign({}, linkMap[k], { hop: l.hop })
        }
      })
      this.links = Object.keys(linkMap).map(function (k) { return linkMap[k] })
    },
    resetGraph() {
      this.stopQuery()
      this.nodes = []
      this.links = []
      this.selectedNode = null
      this.selectedLink = null
      this.highlightedLink = null
      this.statusText = ''
      this.errorMsg = ''
      this.scale = 1
      this.tx = 0
      this.ty = 0
    },
    selectNode(n) {
      const that = this
      this.selectedNode = n
      this.selectedLink = null
      this.highlightedLink = null
      this.detailDrawerVisible = true
      this.deviceDetail = null
      if (!n.ip) return
      this.deviceDetailLoading = true
      collector_api.getDevs({ host: n.ip }).then(function (res) {
        if (that.selectedNode !== n) return
        if (res.data && res.data.code === 0) {
          const list = res.data.data || []
          that.deviceDetail = list.length ? list[0] : null
        } else {
          that.deviceDetail = null
        }
      }).catch(function () {
        if (that.selectedNode === n) that.deviceDetail = null
      }).finally(function () {
        if (that.selectedNode === n) that.deviceDetailLoading = false
      })
    },
    // 点击画布上的链路：图上高亮 + 打开抽屉展示链路信息
    openLinkDetail(l) {
      this.highlightedLink = l
      this.selectedLink = l
      this.selectedNode = null
      this.detailDrawerVisible = true
    },
    // 其他位置点击链路：只在图上高亮，不改抽屉数据
    highlightLink(l) {
      this.highlightedLink = this.highlightedLink === l ? null : l
    },
    // 打开设备详情大抽屉（DeviceDetailPanel）
    openDevicePanel(ip) {
      if (!ip) return
      this.devicePanelIp = ip
      this.devicePanelVisible = true
    },
    openFullDetail() {
      if (!this.devicePanelIp) return
      const route = this.$router.resolve({ path: '/pages/device/device_detail', query: { dev: this.devicePanelIp } })
      window.open(route.href, '_blank')
    },
    // ==================== 链路两端操作（复用 EdgeDetailDialog 逻辑） ====================
    getLinkEndpoint(side) {
      const l = this.selectedLink
      if (!l) return null
      if (side === 'remote') {
        const targetNode = this.nodes.find(function (n) { return n.ip === l.target })
        const unresolved = !l.target_if || !targetNode || !targetNode.sysname
        if (unresolved) {
          this.$message.error('对端为未归属设备，无法查询')
          return null
        }
        if (!l.target || !l.target_if) return null
        return { ip: l.target, if_name: l.target_if }
      }
      if (!l.source || !l.source_if) {
        this.$message.error('本端接口信息缺失，无法查询')
        return null
      }
      return { ip: l.source, if_name: l.source_if }
    },
    showPortConfig(side) {
      const ep = this.getLinkEndpoint(side)
      if (!ep) return
      this.queryPort(side + '|cfg', ep.ip, ep.if_name, () => collector_api.getCurrentInterface({ ip: ep.ip, if_name: ep.if_name }, {}))
    },
    showPortStatus(side) {
      const ep = this.getLinkEndpoint(side)
      if (!ep) return
      this.queryPort(side + '|int', ep.ip, ep.if_name, () => collector_api.getInterface({ ip: ep.ip, if_name: ep.if_name }, {}))
    },
    queryPort(key, ip, ifName, request) {
      const that = this
      const isCfg = key.endsWith('|cfg')
      this.portQueryKey = key
      this.portDialogVisible = false
      this.portDialogTitle = (isCfg ? '接口配置 - ' : '接口状态 - ') + ifName
      this.portDialogIcon = isCfg ? 'el-icon-document' : 'el-icon-monitor'
      this.portDialogWidth = isCfg ? '960px' : '860px'
      this.portDialogDev = ip
      this.portDialogIfName = ifName
      this.portDialogText = ''
      this.portDialogRows = 24
      this.portDialogVisible = true
      this.portDialogLoading = true
      request().then(function (response) {
        const res = response.data || {}
        const text = res.data === undefined || res.data === null ? '' : String(res.data)
        that.portDialogText = text
        that.portDialogRows = Math.max(Math.min(text.split('\n').length, 30), 8)
        if (res.code !== 0 && !text) {
          that.$message.error(res.message || '查询失败')
        }
      }).catch(function (error) {
        console.error('查询端口信息失败:', error)
        that.$message.error('查询失败，请重试')
        that.portDialogVisible = false
      }).finally(function () {
        that.portDialogLoading = false
        that.portQueryKey = ''
      })
    },
    copyPortOutput() {
      const text = this.portDialogText
      if (!text) return
      const done = () => this.$message({ type: 'success', message: '已复制', duration: 1500 })
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(done)
        return
      }
      const ta = document.createElement('textarea')
      ta.value = text
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      document.body.removeChild(ta)
      done()
    },
    // 根据链路一端（ip + if_name）补齐 port_id / alias，供流量组件使用
    buildEndpointPortInfo(side) {
      const ep = this.getLinkEndpoint(side)
      if (!ep) return Promise.resolve(null)
      const l = this.selectedLink
      const base = {
        ip: ep.ip,
        if_name: ep.if_name,
        sysname: side === 'remote' ? (this.nodes.find(function (n) { return n.ip === l.target }) || {}).sysname || ep.ip : ep.ip,
        alias: ''
      }
      return collector_api.getPorts_ex({ ip: ep.ip }, {}).then(function (resp) {
        const r = resp.data || {}
        const ports = r.code === 0 && Array.isArray(r.data) ? r.data : []
        const port = ports.find(function (p) { return p.if_name === ep.if_name })
        if (port) {
          base.port_id = port.port_id
          base.sysname = port.sysname || base.sysname
          base.alias = port.alias || ''
        }
        return base
      }).catch(function () {
        return base
      })
    },
    showEchartFlow(side) {
      const that = this
      this.buildEndpointPortInfo(side).then(function (info) {
        if (!info) return
        that.dialogFlowVisible = false
        that.flowPortInfo = info
        that.flowInterval = 15
        that.dialogFlowVisible = true
      })
    },
    showHistoryFlow(side) {
      const that = this
      this.buildEndpointPortInfo(side).then(function (info) {
        if (!info) return
        if (info.port_id === undefined || info.port_id === null || info.port_id === '') {
          that.$message({ type: 'warning', message: '该端口缺少端口索引（port_id），无法查询历史流量' })
          return
        }
        that.dialogHistoryFlowVisible = false
        that.historyFlowPortInfo = info
        that.dialogHistoryFlowVisible = true
      })
    },
    isEdgeActive(e) {
      if (this.highlightedLink === e.link) return true
      if (this.selectedNode) {
        return e.link.source === this.selectedNode.ip || e.link.target === this.selectedNode.ip
      }
      return false
    },
    isEdgeDim(e) {
      if (this.highlightedLink) return this.highlightedLink !== e.link
      if (this.selectedNode) {
        return e.link.source !== this.selectedNode.ip && e.link.target !== this.selectedNode.ip
      }
      if (this.hoverNodeIp) {
        return e.link.source !== this.hoverNodeIp && e.link.target !== this.hoverNodeIp
      }
      return false
    },
    isNeighbor(ip) {
      const hover = this.hoverNodeIp
      if (!hover) return false
      return this.links.some(function (l) {
        return (l.source === hover && l.target === ip) || (l.target === hover && l.source === ip)
      })
    },
    fitView() {
      const that = this
      this.$nextTick(function () {
        const wrap = that.$refs.canvasWrap
        if (!wrap) return
        const cw = wrap.clientWidth || 800
        const ch = wrap.clientHeight || 600
        const cols = that.columns.length
        const contentW = PAD * 2 + Math.max(cols, 1) * (NODE_W + COL_GAP)
        const contentH = that.canvasHeight
        const scaleX = cw / contentW
        const scaleY = ch / contentH
        const s = Math.min(scaleX, scaleY, 1)
        that.scale = s > 0 ? s : 1
        that.tx = Math.max((cw - contentW * that.scale) / 2, 10)
        that.ty = 10
      })
    },
    onWheel(evt) {
      const delta = evt.deltaY > 0 ? -0.1 : 0.1
      const next = Math.min(Math.max(this.scale + delta, 0.2), 3)
      this.scale = next
    },
    onMouseDown(evt) {
      this.dragging = true
      this.dragStartX = evt.clientX
      this.dragStartY = evt.clientY
      this.dragOriginTx = this.tx
      this.dragOriginTy = this.ty
    },
    onMouseMove(evt) {
      if (!this.dragging) return
      this.tx = this.dragOriginTx + (evt.clientX - this.dragStartX)
      this.ty = this.dragOriginTy + (evt.clientY - this.dragStartY)
    },
    onMouseUp() {
      this.dragging = false
    },
    formatTime(ts) {
      if (!ts) return '-'
      const d = new Date(Number(ts) * 1000)
      const pad = function (v) { return v < 10 ? '0' + v : '' + v }
      return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' +
        pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds())
    },
    // ---------- 记录 ----------
    openRecords() {
      this.recordsDrawerVisible = true
      this.page = 1
      this.loadRecords()
    },
    loadRecords() {
      const that = this
      this.recordLoading = true
      collector_api.getRoutePathRecords({
        src: this.filters.src,
        dst: this.filters.dst,
        operator: this.filters.operator,
        page: this.page,
        page_size: this.pageSize
      }).then(function (res) {
        if (res.data && res.data.code === 0) {
          const data = res.data.data || {}
          that.records = data.list || []
          that.recordTotal = data.total || 0
        }
      }).catch(function (err) {
        console.log('加载查询记录失败', err)
      }).finally(function () {
        that.recordLoading = false
      })
    },
    searchRecords() {
      this.page = 1
      this.loadRecords()
    },
    resetRecordFilters() {
      this.filters = { src: '', dst: '', operator: '' }
      this.page = 1
      this.loadRecords()
    },
    onPageChange(p) {
      this.page = p
      this.loadRecords()
    },
    onRecordSelectionChange(rows) {
      this.selectedRecordIds = rows.map(function (r) { return r.id })
    },
    viewRecord(row) {
      const that = this
      collector_api.getRoutePathRecordDetail(row.id).then(function (res) {
        if (res.data && res.data.code === 0) {
          const data = res.data.data || {}
          that.src = data.src || ''
          that.dst = data.dst || ''
          that.nodes = data.nodes || []
          that.links = data.links || []
          that.selectedNode = null
          that.selectedLink = null
          that.highlightedLink = null
          that.recordsDrawerVisible = false
          that.statusText = '已加载记录 #' + data.id
          that.fitView()
        }
      }).catch(function (err) {
        console.log('加载记录详情失败', err)
      })
    },
    deleteRecords(ids) {
      const that = this
      this.$confirm('确认删除选中的 ' + ids.length + ' 条查询记录？', '提示', {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      }).then(function () {
        return collector_api.deleteRoutePathRecords(ids)
      }).then(function (res) {
        if (res.data && res.data.code === 0) {
          that.$message.success('删除成功')
          that.loadRecords()
        } else {
          that.$message.error((res.data && res.data.message) || '删除失败')
        }
      }).catch(function () {})
    }
  }
}
</script>

<style scoped>
.route-path-page {
  padding: 12px 16px;
  background: #f5f7fa;
  min-height: 100%;
  box-sizing: border-box;
}
.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
}
.page-title {
  font-size: 18px;
  font-weight: 600;
  color: #1f2d3d;
}
.legend {
  font-size: 12px;
  color: #606266;
}
.legend-item {
  margin-left: 12px;
  display: inline-flex;
  align-items: center;
}
.legend-dot {
  display: inline-block;
  width: 10px;
  height: 10px;
  border-radius: 2px;
  margin-right: 4px;
}
.legend-dot-unknown {
  background: #fafafa;
  border: 1px dashed #999;
}
.query-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  background: #fff;
  border: 1px solid #e4e7ed;
  border-radius: 4px;
  padding: 10px 12px;
  margin-bottom: 10px;
}
.query-item {
  display: flex;
  align-items: center;
}
.query-label {
  font-size: 13px;
  color: #606266;
  margin-right: 6px;
}
.query-status {
  font-size: 12px;
  color: #409eff;
  margin-left: 6px;
}
.error-alert {
  margin-bottom: 10px;
}
.main-area {
  display: flex;
  gap: 12px;
  height: 560px;
}
.canvas-wrap {
  flex: 1;
  position: relative;
  background: #fafbfc;
  border: 1px solid #e4e7ed;
  border-radius: 4px;
  overflow: hidden;
}
.canvas-empty, .canvas-loading {
  position: absolute;
  left: 0;
  right: 0;
  top: 45%;
  text-align: center;
  color: #909399;
  font-size: 13px;
}
.topo-svg {
  width: 100%;
  height: 100%;
  cursor: grab;
  user-select: none;
}
.topo-svg:active {
  cursor: grabbing;
}
.col-title {
  font-size: 12px;
  font-weight: 600;
}
.node {
  cursor: pointer;
  transition: opacity 0.15s;
}
.node.dim {
  opacity: 0.35;
}
.edge {
  cursor: pointer;
  transition: opacity 0.15s;
}
.edge.dim {
  opacity: 0.25;
}
.edge.active path:nth-child(2) {
  stroke-width: 3;
}
.edge-label {
  font-size: 11px;
  fill: #606266;
  pointer-events: none;
}
.node-name {
  font-size: 12px;
  font-weight: 600;
  fill: #1f2d3d;
}
.node-ip {
  font-size: 11px;
  fill: #606266;
}
.node-hop {
  font-size: 10px;
  fill: #909399;
}
.detail-drawer-body {
  padding: 0 16px 16px;
  box-sizing: border-box;
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.side-title {
  font-size: 14px;
  font-weight: 600;
  color: #1f2d3d;
  margin-bottom: 8px;
}
.detail-block {
  background: #f7f9fc;
  border: 1px solid #d9e2ef;
  border-radius: 4px;
  padding: 8px 10px;
  font-size: 12px;
}
.detail-row {
  display: flex;
  line-height: 22px;
}
.detail-row .k {
  width: 68px;
  color: #909399;
  flex-shrink: 0;
}
.detail-row .v {
  color: #303133;
  word-break: break-all;
}
.ip-muted {
  color: #909399;
  font-size: 11px;
}
.side-empty {
  color: #909399;
  font-size: 12px;
  text-align: center;
  padding: 20px 0;
}
.link-list {
  flex: 1;
  overflow-y: auto;
  border: 1px solid #ebeef5;
  border-radius: 4px;
}
.link-list-half {
  flex: 0 0 auto;
  max-height: 180px;
}
.link-row {
  padding: 5px 8px;
  border-bottom: 1px solid #f2f4f7;
  font-size: 11px;
  cursor: pointer;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
}
.link-row:hover {
  background: #f5f7fa;
}
.link-row.active {
  background: #ecf5ff;
}
.link-hop {
  font-weight: 600;
  margin-right: 6px;
}
.link-text {
  color: #303133;
  flex: 1;
  word-break: break-all;
}
.link-nh {
  color: #909399;
  margin-left: 6px;
}
.side-summary {
  font-size: 12px;
  color: #909399;
  padding-top: 8px;
}
.records-drawer-body {
  padding: 0 16px 16px;
  box-sizing: border-box;
  height: 100%;
  display: flex;
  flex-direction: column;
  overflow: auto;
}
.records-header {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 8px;
}
.pagination-wrap {
  margin-top: 8px;
  text-align: right;
}
.drawer-title {
  display: flex;
  align-items: center;
  font-size: 16px;
  font-weight: 600;
  color: #303133;
}
.drawer-title > i {
  margin-right: 6px;
  color: #409eff;
}
.drawer-ip {
  margin: 0 12px 0 10px;
  font-size: 13px;
  font-weight: normal;
  color: #606266;
  font-family: Menlo, Consolas, "Courier New", monospace;
}
.link-actions {
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px dashed #dcdfe6;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.action-side {
  font-size: 12px;
  font-weight: 600;
  color: #909399;
  margin-right: 2px;
}
.link-actions .el-button {
  margin-left: 0;
}
.mono {
  font-family: Menlo, Consolas, "Courier New", monospace;
}
.dialog-title {
  display: flex;
  align-items: center;
  font-size: 16px;
  font-weight: 600;
  color: #303133;
}
.dialog-title > i {
  margin-right: 6px;
  color: #409eff;
}
.flow-target {
  margin-left: 12px;
  font-size: 13px;
  font-weight: normal;
  color: #606266;
}
.interval-tag {
  margin-left: 10px;
  padding: 0 8px;
  height: 20px;
  line-height: 20px;
  font-size: 12px;
  font-weight: normal;
  border-radius: 10px;
  color: #e6a23c;
  background: #fdf6ec;
}
.flow-alias {
  margin: -6px 0 10px;
  font-size: 12px;
  color: #909399;
}
.flow-alias i {
  margin-right: 4px;
}
.flow-charts {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
}
.flow-chart {
  margin-bottom: 10px;
  padding: 6px;
  border: 1px solid #ebeef5;
  border-radius: 6px;
}
.port-output-wrap {
  min-height: 120px;
}
.port-output /deep/ .el-textarea__inner {
  padding: 10px 12px;
  font-family: Menlo, Consolas, "Courier New", monospace;
  font-size: 12px;
  line-height: 1.6;
  color: #d4d4d4;
  background-color: #1e1e1e;
  border-color: #1e1e1e;
}
</style>
