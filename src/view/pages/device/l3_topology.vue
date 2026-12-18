<template>
  <div class="l3-topo">
    <header class="toolbar">
      <div class="tb-group">
        <span class="tb-label">域</span>
        <div class="chips">
          <button
            v-for="d in domainList"
            :key="d.key"
            :class="['chip', { active: !!selectedDomains[d.key] }]"
            @click="toggleDomain(d.key)">
            {{ d.label }}
          </button>
        </div>
      </div>
      <div class="tb-group">
        <button class="btn-refresh" @click="fetchRouters">刷新</button>
        <span v-if="loading" class="tb-label">加载中...</span>
        <span v-else-if="error" class="tb-label error">{{ error }}</span>
      </div>
    </header>

    <div class="canvas-wrap" v-if="!loading && currentDomain">
      <svg
        width="100%"
        height="100%"
        preserveAspectRatio="xMidYMid meet"
        :viewBox="`0 0 ${W} ${H}`"
        @wheel="onWheel"
        @mousedown="onDown"
        @mousemove="onMove"
        @mouseup="onUp"
        @mouseleave="onUp">
        <defs>
          <marker id="arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto" markerUnits="strokeWidth">
            <path d="M0,0 L0,6 L6,3 z" fill="#666" />
          </marker>
        </defs>

        <g :transform="innerTransform">
          <!-- Canvas frame -->
          <rect
            :x="0"
            :y="0"
            :width="W"
            :height="H"
            fill="none"
            stroke="#c8ccd0"
            stroke-width="1.5"
            vector-effect="non-scaling-stroke"
            class="canvas-frame" />

          <!-- Layer bands -->
          <rect
            v-for="band in layerBands"
            :key="band.key || band.no"
            :x="band.x"
            :y="band.y"
            :width="band.w"
            :height="band.h"
            :fill="band.color"
            class="layer-band" />

          <!-- Layer labels -->
          <text
            v-for="band in layerBands"
            :key="`lbl-${band.key || band.no}`"
            :x="band.x + 10"
            :y="band.y + band.h / 2"
            class="layer-label"
            dominant-baseline="middle">
            {{ band.label }}
          </text>

          <!-- Domain headers (multi-domain view) -->
          <text
            v-for="h in domainHeaders"
            :key="`hdr-${h.key}`"
            :x="h.x + 10"
            :y="h.y"
            class="domain-title">
            {{ h.label }}
          </text>

          <!-- Edges -->
          <g v-for="e in edgeViews" :key="e.id" :class="['edge', { active: e.active, dim: e.dim }]">
            <path
              class="edge-hit"
              :d="e.path"
              fill="none"
              stroke="transparent"
              stroke-width="16"
              @click="openEdge(e)" />
            <path
              class="edge-line"
              :d="e.path"
              :stroke="e.color"
              :stroke-width="e.width"
              :stroke-dasharray="e.dash"
              fill="none"
              marker-end="url(#arrow)"
              @click="openEdge(e)" />
            <text
              v-if="e.labelText"
              :x="e.labelX"
              :y="e.labelY"
              class="edge-label"
              text-anchor="middle">
              {{ e.labelText }}
            </text>
          </g>

          <!-- Nodes -->
          <g
            v-for="n in nodeViews"
            :key="n.key"
            :class="['node', { active: n.active }]"
            @mouseenter="hoverNodeKey = n.key"
            @mouseleave="hoverNodeKey = null">
            <rect
              :x="n.x"
              :y="n.y"
              :width="n.w"
              :height="n.h"
              :fill="n.fill"
              :stroke="n.stroke"
              :stroke-width="n.strokeW"
              rx="4"
              @click="onNodeClick(n)" />
            <!-- Left color bar -->
            <rect
              v-if="!n.node.external"
              :x="n.x"
              :y="n.y"
              :width="4"
              :height="n.h"
              :fill="n.barColor"
              rx="4"
              @click="onNodeClick(n)" />
            <text :x="n.x + (n.node.external ? n.w / 2 : 10)" :y="n.y + 18" class="node-name" :text-anchor="n.node.external ? 'middle' : 'start'" @click="onNodeClick(n)">
              {{ n.name }}
            </text>
            <text :x="n.x + (n.node.external ? n.w / 2 : 10)" :y="n.y + 34" class="node-sub" :text-anchor="n.node.external ? 'middle' : 'start'" @click="onNodeClick(n)">
              {{ n.sub }}
            </text>
            <!-- Member count badge -->
            <g v-if="n.memberCount && n.memberCount > 1 && !n.expanded">
              <circle
                :cx="n.x + n.w - 12"
                :cy="n.y + 12"
                r="10"
                fill="#0366d6"
                stroke="#fff"
                stroke-width="2"
                @click="onNodeClick(n)" />
              <text
                :x="n.x + n.w - 12"
                :y="n.y + 12"
                class="node-badge"
                text-anchor="middle"
                dominant-baseline="middle"
                @click="onNodeClick(n)">
                {{ n.memberCount }}
              </text>
            </g>
            <!-- Expand/collapse button -->
            <g v-if="n.expandable" class="node-expand-btn" @click.stop="onToggleClick(n)">
              <rect
                :x="n.x + n.w - 46"
                :y="n.y + n.h - 18"
                width="40"
                height="14"
                rx="2"
                fill="#0366d6"
                opacity="0.9" />
              <text
                :x="n.x + n.w - 26"
                :y="n.y + n.h - 10"
                fill="#fff"
                font-size="10"
                text-anchor="middle"
                dominant-baseline="middle">
                {{ n.expanded ? '收起' : '展开 ›' }}
              </text>
            </g>
          </g>
        </g>
      </svg>
    </div>

    <!-- Drawer -->
    <transition name="drawer">
      <div v-if="drawer" class="drawer">
        <header class="drawer-header">
          <h3>{{ drawer.title }}</h3>
          <button class="close-btn" @click="closeDrawer">×</button>
        </header>
        <div class="drawer-body">
          <!-- 节点详情 -->
          <template v-if="drawer.type === 'node'">
            <section>
              <h4>基本信息</h4>
              <p><strong>group_key:</strong> {{ drawer.node.group_key }}</p>
              <p v-if="drawer.node.asn"><strong>ASN:</strong> {{ drawer.node.asn }}</p>
              <p><strong>类型:</strong> {{ drawer.node.external ? 'external' : 'internal' }}</p>
              <p v-if="drawer.node.layer_no != null"><strong>层:</strong> {{ drawer.node.layer_no }}</p>
              <p v-if="drawer.node.sub"><strong>说明:</strong> {{ drawer.node.sub }}</p>
              <p v-if="drawer.node.children_domain"><strong>关联域:</strong> {{ drawer.node.children_domain }}</p>
            </section>
            <section v-if="drawer.node.alias_missing">
              <p style="color: #d73a49;">⚠️ 该节点未在布局规则中定义</p>
            </section>

            <section v-if="drawer.devices.length">
              <h4>设备列表 ({{ drawer.devices.length }})</h4>
              <div v-for="d in drawer.devices" :key="d.ip" class="detail-card">
                <div class="detail-title">
                  <strong>{{ d.sysname }}</strong>
                  <span class="detail-ip">{{ d.ip }}</span>
                  <span v-if="d.vendor" class="detail-muted">{{ d.vendor }}</span>
                </div>
                <div v-for="(r, i) in d.routers" :key="i" class="router-item">
                  <span class="proto-tag" :style="{ color: PROTO_COLORS[r.type] || '#666' }">{{ (r.type || '').toUpperCase() }}</span>
                  <span v-if="r.vrf">vrf {{ r.vrf }}</span>
                  <span v-if="r.asn != null">AS{{ r.asn }}</span>
                  <span v-if="r.process_id != null">pid {{ r.process_id }}</span>
                  <span v-if="r.area && r.area.length">{{ areaText(r) }}</span>
                  <span v-if="r.router_id">rid {{ r.router_id }}</span>
                  <div v-if="r.networks && r.networks.length" class="router-sub-block">
                    <div class="router-sub-label">networks</div>
                    <ul class="router-sub-list">
                      <li v-for="(n, j) in r.networks" :key="j">{{ networkText(n) }}</li>
                    </ul>
                  </div>
                  <div v-if="r.redistribute && r.redistribute.length" class="router-sub-block">
                    <div class="router-sub-label">redistribute</div>
                    <ul class="router-sub-list">
                      <li v-for="(rd, j) in r.redistribute" :key="j">{{ redistributeText(rd) }}</li>
                    </ul>
                  </div>
                </div>
              </div>
            </section>

            <section v-if="drawer.peers.length">
              <h4>邻居 Peer ({{ drawer.peers.length }})</h4>
              <div v-for="(p, i) in drawer.peers" :key="i" class="detail-card">
                <div class="detail-title">
                  <span class="proto-tag" :style="{ color: PROTO_COLORS[p.proto] || '#666' }">{{ (p.proto || 'unknown').toUpperCase() }}</span>
                  <span>{{ p.peerLabel }}</span>
                  <span v-if="p.admin_down" class="admin-down">admin down</span>
                </div>
                <div class="peer-meta">
                  <div><span class="peer-role">本端</span> {{ p.sysname || '-' }} <span class="detail-ip">{{ p.ip }}</span><span v-if="p.local_ip && p.local_ip !== p.ip"> / {{ p.local_ip }}</span><span v-if="p.local_if"> ({{ p.local_if }})</span></div>
                  <div><span class="peer-role">对端</span> {{ p.remoteName || '-' }} <span class="detail-ip">{{ p.remoteAddr || p.peerLabel }}</span><span v-if="p.remoteAsn != null" class="detail-muted"> AS{{ p.remoteAsn }}</span></div>
                </div>
                <table v-if="p.attrs && Object.keys(p.attrs).length" class="attr-table">
                  <tr v-for="(val, key) in p.attrs" :key="key">
                    <td class="attr-key">{{ key }}</td>
                    <td class="attr-val">{{ typeof val === 'boolean' ? (val ? 'true' : 'false') : (Array.isArray(val) ? val.join(', ') : val) }}</td>
                  </tr>
                </table>
                <div v-if="p.inPolicy" class="policy-block">
                  <div class="policy-title">策略 in: {{ p.inPolicy.name }}</div>
                  <div v-if="p.inPolicy.entries.length" class="policy-entries">
                    <div v-for="(e, j) in p.inPolicy.entries" :key="j" class="policy-entry">
                      <div class="policy-entry-head">
                        <span class="policy-seq">{{ e.seq }}</span>
                        <span class="policy-action" :class="e.action">{{ e.action || '-' }}</span>
                        <span v-if="e.unresolved" class="policy-warn">unresolved</span>
                      </div>
                      <div v-for="(val, key) in (e.attrs || {})" :key="key" class="policy-attr">
                        <span class="policy-attr-key">{{ key }}</span>
                        <template v-if="key === 'match_prefix_list'">
                          <span v-for="(pl, pi) in (Array.isArray(val) ? val : [val])" :key="pi">
                            <a class="pl-link" @click.stop="openPrefixList(e._deviceIp, pl)">{{ pl }}</a>
                          </span>
                        </template>
                        <span v-else class="policy-attr-val">{{ formatVal(val) }}</span>
                      </div>
                    </div>
                  </div>
                  <div v-else class="policy-empty">台账无该策略条目</div>
                </div>
              </div>
            </section>
          </template>

          <!-- 边详情 -->
          <template v-if="drawer.type === 'edge'">
            <section>
              <h4>会话信息</h4>
              <p><strong>ID:</strong> {{ drawer.session.id }}</p>
              <p><strong>a:</strong> {{ drawer.aName }} ({{ drawer.session.a }})</p>
              <p><strong>b:</strong> {{ drawer.bName }} ({{ drawer.session.b }})</p>
              <p><strong>proto:</strong> <span :style="{ color: PROTO_COLORS[drawer.session.proto] || '#666' }">{{ (drawer.session.proto || '').toUpperCase() }}</span></p>
              <p v-if="drawer.session.links"><strong>链路数:</strong> {{ drawer.session.links }}</p>
              <p v-if="drawer.session.admin_down" style="color: #d73a49;"><strong>状态:</strong> admin down</p>
            </section>
            <section v-if="drawer.session.attrs && Object.keys(drawer.session.attrs).length">
              <h4>Attributes</h4>
              <table class="attr-table">
                <tr v-for="(val, key) in drawer.session.attrs" :key="key">
                  <td class="attr-key">{{ key }}</td>
                  <td class="attr-val">{{ typeof val === 'boolean' ? (val ? 'true' : 'false') : (Array.isArray(val) ? val.join(', ') : val) }}</td>
                </tr>
              </table>
            </section>
            <section v-if="drawer.rows.length">
              <h4>会话明细 ({{ drawer.rows.length }})</h4>
              <div v-for="(r, i) in drawer.rows" :key="i" class="detail-card">
                <div class="detail-title">
                  <div class="peer-row">
                    <span class="peer-role">本端</span>
                    <span>{{ r.a_sysname || '-' }}</span>
                    <span class="detail-ip">{{ r.a_ip }}</span>
                    <span v-if="r.local_if" class="detail-muted">({{ r.local_if }})</span>
                    <span v-if="r.admin_down" class="admin-down">admin down</span>
                  </div>
                  <div class="peer-row">
                    <span class="peer-role">对端</span>
                    <span>{{ r.b_sysname || r.bName || '-' }}</span>
                    <span v-if="r.b_ip" class="detail-ip">{{ r.b_ip }}</span>
                    <span v-else-if="r.peer_addr" class="detail-ip">{{ r.peer_addr }}</span>
                  </div>
                </div>
                <table v-if="r.attrs && Object.keys(r.attrs).length" class="attr-table">
                  <tr v-for="(val, key) in r.attrs" :key="key">
                    <td class="attr-key">{{ key }}</td>
                    <td class="attr-val">{{ typeof val === 'boolean' ? (val ? 'true' : 'false') : (Array.isArray(val) ? val.join(', ') : val) }}</td>
                  </tr>
                </table>
                <div v-if="r.inPolicy" class="policy-block">
                  <div class="policy-title">策略 in: {{ r.inPolicy.name }}</div>
                  <div v-if="r.inPolicy.entries.length" class="policy-entries">
                    <div v-for="(e, j) in r.inPolicy.entries" :key="j" class="policy-entry">
                      <div class="policy-entry-head">
                        <span class="policy-seq">{{ e.seq }}</span>
                        <span class="policy-action" :class="e.action">{{ e.action || '-' }}</span>
                        <span v-if="e.unresolved" class="policy-warn">unresolved</span>
                      </div>
                      <div v-for="(val, key) in (e.attrs || {})" :key="key" class="policy-attr">
                        <span class="policy-attr-key">{{ key }}</span>
                        <template v-if="key === 'match_prefix_list'">
                          <span v-for="(pl, pi) in (Array.isArray(val) ? val : [val])" :key="pi">
                            <a class="pl-link" @click.stop="openPrefixList(e._deviceIp, pl)">{{ pl }}</a>
                          </span>
                        </template>
                        <span v-else class="policy-attr-val">{{ formatVal(val) }}</span>
                      </div>
                    </div>
                  </div>
                  <div v-else class="policy-empty">台账无该策略条目</div>
                </div>
                <div v-if="r.outPolicy" class="policy-block">
                  <div class="policy-title">策略 out: {{ r.outPolicy.name }}</div>
                  <div v-if="r.outPolicy.entries.length" class="policy-entries">
                    <div v-for="(e, j) in r.outPolicy.entries" :key="j" class="policy-entry">
                      <div class="policy-entry-head">
                        <span class="policy-seq">{{ e.seq }}</span>
                        <span class="policy-action" :class="e.action">{{ e.action || '-' }}</span>
                        <span v-if="e.unresolved" class="policy-warn">unresolved</span>
                      </div>
                      <div v-for="(val, key) in (e.attrs || {})" :key="key" class="policy-attr">
                        <span class="policy-attr-key">{{ key }}</span>
                        <template v-if="key === 'match_prefix_list'">
                          <span v-for="(pl, pi) in (Array.isArray(val) ? val : [val])" :key="pi">
                            <a class="pl-link" @click.stop="openPrefixList(e._deviceIp, pl)">{{ pl }}</a>
                          </span>
                        </template>
                        <span v-else class="policy-attr-val">{{ formatVal(val) }}</span>
                      </div>
                    </div>
                  </div>
                  <div v-else class="policy-empty">台账无该策略条目</div>
                </div>
              </div>
            </section>
          </template>
        </div>
      </div>
    </transition>

    <!-- 前缀列表弹窗 -->
    <transition name="modal">
      <div v-if="plPopup" class="pl-mask" @click.self="closePrefixList">
        <div class="pl-modal">
          <header class="pl-header">
            <span>{{ plPopup.name }}</span>
            <span v-if="plPopup.ip" class="detail-muted">{{ plPopup.ip }}</span>
            <button class="close-btn" @click="closePrefixList">×</button>
          </header>
          <div class="pl-body">
            <div v-if="plPopup.loading" class="pl-tip">加载中...</div>
            <div v-else-if="plPopup.error" class="pl-tip" style="color:#d73a49">{{ plPopup.error }}</div>
            <div v-else-if="!plPopup.entries.length" class="pl-tip">台账无该前缀列表条目</div>
            <table v-else class="attr-table pl-table">
              <thead>
                <tr>
                  <th class="pl-th pl-col-seq">seq</th>
                  <th class="pl-th pl-col-action">action</th>
                  <th class="pl-th">prefix</th>
                  <th class="pl-th pl-col-ge">ge</th>
                  <th class="pl-th pl-col-ge">le</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(e, i) in plPopup.entries" :key="i">
                  <td class="attr-val pl-col-seq">{{ e.seq }}</td>
                  <td class="attr-val pl-col-action" :style="{ color: e.action === 'deny' ? '#d73a49' : '#27ae60' }">{{ e.action }}</td>
                  <td class="attr-val" style="font-family:monospace">{{ e.prefix }}</td>
                  <td class="attr-val pl-col-ge">{{ e.ge != null ? e.ge : '-' }}</td>
                  <td class="attr-val pl-col-ge">{{ e.le != null ? e.le : '-' }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </transition>
  </div>
</template>

<script>
import collectorApi from '@/api/mapis/collector_interface'
import prefixListApi from '@/api/mapis/prefix_list_interface'

const NODE_W = 182
const NODE_H = 52
const EXT_W = 158
const EXT_H = 44
const LAYER_GAP = 10
const BLOCK_GAP = 64
const MARGIN_X = 60
const MARGIN_TOP = 30
const MARGIN_BOTTOM = 30

// ---------------------------------------------------------------------------
// 展示规则：与 central-server/config/topo_labels.yaml 保持一致
// 所有规则按 priority 从大到小匹配，第一条命中生效；pattern 为 re.search 语义
// ---------------------------------------------------------------------------

// 域规则（domain_rules）
const DOMAIN_RULES = [
  { priority: 100, pattern: '_(dc\\d+)_', domain_key: '$1' },
  { priority: 90, pattern: '(?:\\w+?\\d*)_corp_([a-z]+)_', domain_key: 'corp_$1' }
].sort((a, b) => b.priority - a.priority)

// 层规则（layer_rules）
const LAYER_RULES = [
  { priority: 100, pattern: 'csw\\d+_', layer_no: 4, name: '核心层' },
  { priority: 95, pattern: 'bb[sr]\\d+_', layer_no: 3, name: '骨干层' },
  { priority: 91, pattern: 'cbs\\d+_', layer_no: 1, name: '云出口' },
  { priority: 90, pattern: 'pcs\\d+_', layer_no: 1, name: '公网出口' },
  { priority: 89, pattern: 'edr\\d+_', layer_no: 1, name: '边界设备' },
  { priority: 85, pattern: 'bds\\d+_', layer_no: 4, name: '承载层' },
  { priority: 80, pattern: 'dsw\\d+_', layer_no: 5, name: '汇聚层' },
  { priority: 71, pattern: 'rsw\\d+_', layer_no: 6, name: '接入层' },
  { priority: 70, pattern: 'asw\\d+_', layer_no: 6, name: '楼间接入层' },
  { priority: 69, pattern: 'oob\\d+_', layer_no: 5, name: '带外核心' },
  { priority: 0, pattern: '.*', layer_no: 99, name: '未分层设备' }
].sort((a, b) => b.priority - a.priority)

// 未识别对端规则（peer_rules），enabled: false 的规则不纳入
const PEER_RULES = [
  {
    priority: 120, matchAsn: '^4200090150$', dedupe: 'asn', domain_key: 'dc09',
    layer_no: 2, layer_name: 'lvs层', sort: 10,
    name_tpl: 'lvs', sub_tpl: 'AS{key} · 外网 LB'
  },
  {
    priority: 119, matchAsn: '^4200090151$', dedupe: 'asn', domain_key: 'dc09',
    layer_no: 2, layer_name: 'lvs层', sort: 11,
    name_tpl: 'i-lvs', sub_tpl: 'AS{key} · 内网 LB'
  },
  {
    priority: 110, matchAsn: '^45090$', dedupe: 'asn', domain_key: 'inherit',
    layer_no: 0, sort: 10,
    name_tpl: '腾讯云', sub_tpl: 'AS{key} · 腾讯云'
  },
  {
    priority: 110, matchAsn: '^64516$', dedupe: 'asn', domain_key: 'inherit',
    layer_no: 0, sort: 10,
    name_tpl: '华为云', sub_tpl: 'AS{key} · 华为云'
  },
  {
    priority: 110, matchAsn: '^137718$', dedupe: 'asn', domain_key: 'inherit',
    layer_no: 0, sort: 10,
    name_tpl: '火山云', sub_tpl: 'AS{key} · 火山云'
  },
  {
    priority: 110, matchAsn: '^4200090102$', dedupe: 'asn', domain_key: 'dc09',
    layer_no: 2, sort: 10,
    name_tpl: 'FW', sub_tpl: 'AS{key} · 防火墙'
  },
  {
    priority: 110, matchAsn: '^4200090103$', dedupe: 'asn', domain_key: 'dc09',
    layer_no: 2, sort: 10,
    name_tpl: 'VPN', sub_tpl: 'AS{key} · VPN'
  },
  {
    priority: 110, matchAsn: '^4200070112$', dedupe: 'asn', domain_key: 'dc03',
    layer_no: 2, sort: 10,
    name_tpl: 'FW', sub_tpl: 'AS{key} · 防火墙'
  },
  {
    priority: 119, matchAsn: '^42000910', dedupe: 'asn', domain_key: 'dc09',
    layer_no: 6, layer_name: '接入层', sort: 11,
    name_tpl: 'access', sub_tpl: 'AS{key} · 待回收'
  },
 {
    priority: 110, matchAsn: '^4200070106$', dedupe: 'asn', domain_key: 'dc07',
    layer_no: 2, sort: 10,
    name_tpl: 'FW', sub_tpl: 'AS{key} · 防火墙'
  },
  {
    priority: 115,
    matchOspfNet: [
      "10.39.0.0/30", "10.39.0.8/30", "10.39.0.16/30", "10.39.0.24/30","10.39.0.4/30","10.39.0.12/30","10.39.0.20/30","10.39.0.28/30"
    ],
    dedupe: 'rule',
    domain_key: 'dc07',
    layer_no: 2, sort: 10,
    name_tpl: 'lvs', sub_tpl: 'OSPF · lvs'
  },


  {
    priority: 100, matchAsn: '.*', dedupe: 'asn', domain_key: 'inherit',
    layer_no: 0, sort: 10,
    name_tpl: 'AS{key}', sub_tpl: '外部 AS'
  },
  {
    priority: 10, matchIp: '.*', dedupe: 'ip', domain_key: 'inherit',
    layer_no: 0,
    name_tpl: '{key}'
  }
].sort((a, b) => b.priority - a.priority)

const LAYER_COLORS = ['#f4f6f8', '#eef3f7', '#f6f7f9', '#eef3f7', '#f6f7f9', '#f4f6f8', '#f7f8fa']
const LAYER_ROW_H = 84

// 层字典由 layer_rules 的 name_template 按 layer_no 汇总推导，peer_rules 补充外部层
function buildLayerDefs () {
  const labels = {}
  LAYER_RULES.forEach(r => {
    if (!labels[r.layer_no]) labels[r.layer_no] = []
    if (labels[r.layer_no].indexOf(r.name) < 0) labels[r.layer_no].push(r.name)
  })
  const labelMap = {}
  Object.keys(labels).forEach(no => { labelMap[no] = labels[no].join(' / ') })
  PEER_RULES.forEach(r => {
    const no = r.layer_no != null ? r.layer_no : 0
    if (!labelMap[no]) labelMap[no] = r.layer_name || '外部域'
  })
  return Object.keys(labelMap).map(Number).sort((a, b) => a - b).map((no, i) => ({
    no: no,
    label: labelMap[no],
    color: LAYER_COLORS[i % LAYER_COLORS.length],
    row_h: LAYER_ROW_H
  }))
}
const LAYER_DEFS = buildLayerDefs()

// 解析阶段推荐的域（derive_domain）
function deriveDomain (sysname) {
  const m = /(?:^|_)(dc\d+)(?:_|$)/i.exec(sysname || '')
  return m ? m[1].toLowerCase() : 'unknown'
}

function resolveDomain (sysname) {
  const s = String(sysname || '')
  for (const rule of DOMAIN_RULES) {
    const m = new RegExp(rule.pattern).exec(s)
    if (!m) continue
    if (rule.domain_key === '$inherit') return deriveDomain(s)
    return rule.domain_key.replace(/\$(\d+)/g, (_, n) => m[Number(n)] || '').toLowerCase()
  }
  return deriveDomain(s)
}

function resolveLayer (sysname) {
  const s = String(sysname || '')
  for (const rule of LAYER_RULES) {
    if (!new RegExp(rule.pattern).exec(s)) continue
    return {
      layer_no: rule.layer_no,
      name: rule.name,
      missing: rule.pattern === '.*',
      ruleKey: rule.name
    }
  }
  return { layer_no: 99, name: '未分层设备', missing: true, ruleKey: '未分层设备' }
}

function expandTpl (tpl, domain, key) {
  if (tpl == null) return null
  return String(tpl).replace(/\{domain\}/g, domain).replace(/\{key\}/g, key)
}

// 未识别对端 → 外部节点描述 { key, domain, layer_no, sort, name, sub, asn }
function resolvePeerSpec (domain, asn, addr) {
  for (const rule of PEER_RULES) {
    if (rule.matchOspfNet !== undefined) continue  // ospf 专用规则不走 bgp 路径
    if (rule.matchAsn !== undefined) {
      if (asn == null) continue
      if (!new RegExp(rule.matchAsn).test(String(asn))) continue
    }
    if (rule.matchIp !== undefined) {
      if (!addr) continue
      if (!new RegExp(rule.matchIp).test(addr)) continue
    }
    return buildPeerSpec(rule, domain, asn, addr, null)
  }
  return buildPeerSpec(null, domain, asn, addr, null)
}

// OSPF 对端虚拟节点：按 net_addr / area 匹配 PEER_RULES
// 一个 OSPF 节点会有多条 net_addr，每条都可能触发规则匹配
// 规则中 dedupe 控制一个对端用哪个字段作为节点 key：
//   'rule'   → 同一条规则共用一个节点（整个 area 段汇聚成一个对端）
//   'area'   → 按 area 各建一个节点
//   'net'    → 按 net_addr 各建一个节点（默认）
function resolveOspfPeerSpec (domain, netAddr, area) {
  for (const rule of PEER_RULES) {
    if (rule.matchOspfNet === undefined && rule.matchArea === undefined) continue
    if (rule.matchOspfNet !== undefined) {
      if (!netAddr) continue
      const nets = Array.isArray(rule.matchOspfNet) ? rule.matchOspfNet : [rule.matchOspfNet]
      if (!nets.includes(netAddr)) continue
    }
    if (rule.matchArea !== undefined) {
      if (area == null || !new RegExp(rule.matchArea).test(String(area))) continue
    }
    // dedupe 决定 key
    const dedupe = rule.dedupe || 'rule'
    let keyVal
    if (dedupe === 'rule') keyVal = rule.name_tpl || rule.matchOspfNet || rule.matchArea || 'ospf-peer'
    else if (dedupe === 'area') keyVal = `area-${area != null ? area : 'unknown'}`
    else keyVal = netAddr  // 'net'
    return buildPeerSpec(rule, domain, null, keyVal, 'net')
  }
  return null
}

function buildPeerSpec (rule, domain, asn, addr, dedupeHint) {
  if (!rule) {
    const key = asn != null ? String(asn) : (addr || 'unknown')
    return {
      key: `${domain}:peer:${key}`,
      domain: domain,
      layer_no: 0,
      sort: null,
      name: null,
      sub: asn != null ? `AS${asn}` : addr,
      asn: asn != null ? String(asn) : null
    }
  }
  const dedupe = dedupeHint || rule.dedupe || 'asn'
  let key
  if (dedupe === 'asn' && asn != null) key = String(asn)
  else if (dedupe === 'net' && addr) key = addr  // OSPF 用 net_addr 做 key
  else if (dedupe === 'ip_prefix' && addr) {
    const parts = String(addr).split('.')
    key = parts.length === 4 ? `${parts[0]}.${parts[1]}.${parts[2]}.0/24` : addr
  } else key = addr || String(asn)
  const targetDomain = (!rule.domain_key || rule.domain_key === 'inherit') ? domain : rule.domain_key
  return {
    key: expandTpl(rule.node_key_template || '{domain}:peer:{key}', targetDomain, key),
    domain: targetDomain,
    layer_no: rule.layer_no != null ? rule.layer_no : 0,
    sort: rule.sort != null ? rule.sort : null,
    name: expandTpl(rule.name_tpl, targetDomain, key),
    sub: expandTpl(rule.sub_tpl, targetDomain, key),
    asn: asn != null ? String(asn) : null
  }
}

// OSPF area 归一：0.0.0.1 → 1
function normalizeArea (area) {
  if (area == null) return null
  const t = String(area).trim()
  if (t.indexOf('.') >= 0) {
    const parts = t.split('.').map(Number)
    if (parts.length === 4 && parts.every(x => !isNaN(x))) {
      return String((((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3]))
    }
  }
  const n = Number(t)
  return isNaN(n) ? t : String(n)
}

const NODE_COLORS = ['#2f6bc4', '#7a4fb5', '#b5462f', '#3f8f5e', '#a9742c', '#3b7f8f']
function layerColor (layerNo) {
  const idx = Math.abs(Number(layerNo) || 0) % NODE_COLORS.length
  return NODE_COLORS[idx]
}

const PROTO_COLORS = {
  ebgp: '#27ae60',
  ibgp: '#3b7f8f',
  ospf: '#7a4fb5',
  static: '#8d949c'
}

export default {
  name: 'L3Topology',
  data () {
    return {
      loading: false,
      error: null,
      rawData: null,

      selectedDomains: {},
      expandedNodes: {},
      scale: 1,
      tx: 0,
      ty: 0,
      dragging: false,
      dragStart: null,

      hoverNodeKey: null,
      selectedNodeKey: null,
      drawer: null,
      plPopup: null,

      PROTO_COLORS: PROTO_COLORS
    }
  },

  computed: {
    domainList () {
      if (!this.rawData || !this.rawData.l3_router) return []
      const domains = {}
      this.rawData.l3_router.forEach(r => {
        const domain = resolveDomain(r.sysname)
        if (domain && !domains[domain]) {
          domains[domain] = { key: domain, label: domain }
        }
      })
      return Object.values(domains)
    },

    // 选中的每个域各自 build + 展开一次
    domainModels () {
      if (!this.rawData) return []
      const models = []
      this.domainList.forEach(d => {
        if (!this.selectedDomains[d.key]) return
        const base = this.buildDomain(d.key)
        if (!base) return
        models.push({ key: d.key, model: this.applyExpansion(base) })
      })
      return models
    },

    currentDomain () {
      if (!this.domainModels.length) return null
      const nodeMap = {}
      const own = {}
      this.domainModels.forEach(({ key, model }) => {
        model.nodes.forEach(n => {
          if (n.group_key.indexOf(key + ':') === 0) own[n.group_key] = n
        })
      })
      this.domainModels.forEach(({ model }) => {
        model.nodes.forEach(n => {
          if (!nodeMap[n.group_key]) nodeMap[n.group_key] = n
        })
      })
      Object.keys(own).forEach(k => { nodeMap[k] = own[k] })
      const sessions = []
      this.domainModels.forEach(({ model }) => {
        ;(model.sessions || []).forEach(s => sessions.push(s))
      })
      return {
        domain: { key: 'multi', label: 'multiple' },
        layers: LAYER_DEFS,
        nodes: Object.values(nodeMap),
        sessions: mergeSessions(sessions)
      }
    },

    layout () {
      if (!this.currentDomain) return { W: 800, H: 600, bands: [], geom: {}, headers: [] }
      // 每个选中的域单独排一份坐标，水平依次拼接，跨域边自然连上
      const GAP = 80
      const selectedKeys = {}
      this.domainModels.forEach(({ key }) => { selectedKeys[key] = true })
      let offsetX = 0
      let H = 0
      const bands = []
      const geom = {}
      const headers = []
      this.domainModels.forEach(({ key, model }) => {
        // 本域节点 + 指向未选中域时的跨域占位节点
        const ownNodes = model.nodes.filter(n => {
          const prefix = (n.group_key || '').split(':')[0]
          return prefix === key || !selectedKeys[prefix]
        })
        const lay = layoutDomain({
          nodes: ownNodes,
          layers: model.layers || LAYER_DEFS,
          domain: { key: key }
        })
        lay.bands.forEach(b => {
          bands.push(Object.assign({}, b, {
            key: `${key}:${b.no}`,
            x: offsetX + b.x,
            w: b.w
          }))
        })
        Object.keys(lay.geom).forEach(k => {
          geom[k] = { cx: lay.geom[k].cx + offsetX, cy: lay.geom[k].cy }
        })
        headers.push({ key: key, label: key, x: offsetX, y: 24 })
        offsetX += lay.W + GAP
        if (lay.H > H) H = lay.H
      })
      // 画布尺寸完全按所有域块的实际宽度/高度来，不再人为放大，保证左右 padding 一致
      const W = Math.max(0, offsetX - GAP)
      return { W: W, H: H, bands: bands, geom: geom, headers: headers }
    },

    W () { return this.layout.W },
    H () { return this.layout.H },
    layerBands () { return this.layout.bands },
    geom () { return this.layout.geom },
    domainHeaders () { return this.layout.headers || [] },

    nodeMap () {
      const map = {}
      if (this.currentDomain && this.currentDomain.nodes) {
        this.currentDomain.nodes.forEach(n => { map[n.group_key] = n })
      }
      return map
    },

    nameOf () {
      return key => {
        const n = this.nodeMap[key]
        return n ? (n.name || n.group_key) : key
      }
    },

    policyIndex () {
      const idx = {}
      if (!this.rawData || !this.rawData.l3_policy) return idx
      this.rawData.l3_policy.forEach(p => {
        const key = `${p.ip}|${p.policy_name}`
        if (!idx[key]) idx[key] = []
        idx[key].push(p)
      })
      Object.keys(idx).forEach(k => {
        idx[k].sort((a, b) => (Number(a.seq) || 0) - (Number(b.seq) || 0))
      })
      return idx
    },

    routerIndex () {
      const idx = {}
      if (this.rawData && this.rawData.l3_router) {
        this.rawData.l3_router.forEach(r => { idx[r.device_ip] = r })
      }
      return idx
    },

    // 地址 → 设备 { ip, sysname }：设备 IP、router-id、接口地址都能反查到设备
    // local_ip 在不同 MDU 会重复（如 Vlan10 都是 172.21.36.x），只在唯一时才映射
    addrIndex () {
      const idx = {}
      if (!this.rawData) return idx
      const routers = this.rawData.l3_router || []
      const peers = this.rawData.l3_router_peer || []
      const byIp = {}
      routers.forEach(r => {
        const dev = { ip: r.device_ip, sysname: r.sysname || '' }
        byIp[r.device_ip] = dev
        idx[r.device_ip] = dev
        ;(r.routers || []).forEach(proc => {
          if (proc.router_id && !idx[proc.router_id]) idx[proc.router_id] = dev
        })
      })
      const localOwners = {}
      peers.forEach(p => {
        if (!p.local_ip || !byIp[p.ip]) return
        if (!localOwners[p.local_ip]) localOwners[p.local_ip] = {}
        localOwners[p.local_ip][p.ip] = byIp[p.ip]
      })
      Object.keys(localOwners).forEach(addr => {
        const owners = Object.values(localOwners[addr])
        if (owners.length === 1 && !idx[addr]) idx[addr] = owners[0]
      })
      return idx
    },

    // OSPF 配对：(net_addr, area) → [{ ip, sysname }]
    ospfNetIndex () {
      const idx = {}
      if (!this.rawData || !this.rawData.l3_router_peer) return idx
      this.rawData.l3_router_peer.forEach(p => {
        if (p.proto !== 'ospf' || !p.net_addr) return
        const area = normalizeArea(p.attrs && p.attrs.area != null ? p.attrs.area : null)
        const key = `${p.net_addr}|${area}`
        if (!idx[key]) idx[key] = []
        if (!idx[key].some(d => d.ip === p.ip)) {
          idx[key].push({ ip: p.ip, sysname: p.sysname || '' })
        }
      })
      return idx
    },

    innerTransform () {
      return `translate(${this.tx},${this.ty}) scale(${this.scale})`
    },

    nodeViews () {
      if (!this.currentDomain) return []
      return this.currentDomain.nodes.map(n => {
        const g = this.geom[n.group_key]
        if (!g) return null
        const isExt = !!n.external
        const w = isExt ? EXT_W : NODE_W
        const h = isExt ? EXT_H : NODE_H
        const fill = n.external ? '#fff' : '#fafbfc'
        const stroke = n.alias_missing ? '#ff6b6b' : (n.layer_missing ? '#ffa500' : '#d1d5da')
        const strokeW = (n.alias_missing || n.layer_missing) ? 2 : 1
        const barColor = isExt ? '#8d949c' : layerColor(n.layer_no)
        return {
          key: n.group_key,
          name: n.name || (n.asn ? `AS${n.asn}` : ''),
          sub: n.sub || '',
          x: g.cx - w / 2,
          y: g.cy - h / 2,
          w: w,
          h: h,
          fill: fill,
          stroke: stroke,
          strokeW: strokeW,
          barColor: barColor,
          memberCount: n.members && n.members.length > 0 ? n.members.length : null,
          expandable: n.expandable,
          expanded: n.expanded,
          active: n.group_key === this.hoverNodeKey || n.group_key === this.selectedNodeKey,
          node: n
        }
      }).filter(Boolean)
    },

    edgeViews () {
      if (!this.currentDomain || !this.currentDomain.sessions) return []
      const activeKey = this.hoverNodeKey || this.selectedNodeKey
      return this.currentDomain.sessions.map(s => {
        const ga = this.geom[s.a]
        const gb = this.geom[s.b]
        if (!ga || !gb) return null
        const color = PROTO_COLORS[s.proto] || '#666'
        const dash = s.admin_down ? '5,5' : 'none'
        const width = (s.links && s.links > 1) ? 2 : 1
        const path = `M${ga.cx},${ga.cy} L${gb.cx},${gb.cy}`
        const labelX = (ga.cx + gb.cx) / 2
        const labelY = (ga.cy + gb.cy) / 2 - 5
        const connected = !!activeKey && (s.a === activeKey || s.b === activeKey)

        const labels = []
        if (s.links && s.links > 1) labels.push(`×${s.links}`)
        if (s.attrs && s.attrs.bfd) labels.push('BFD')
        if (s.attrs && s.attrs.policy_in) labels.push(`in:${s.attrs.policy_in}`)
        if (s.attrs && s.attrs.policy_out) labels.push(`out:${s.attrs.policy_out}`)
        const labelText = labels.join(' · ')

        return {
          id: s.id,
          path: path,
          color: color,
          width: width,
          dash: dash,
          labelText: labelText,
          labelX: labelX,
          labelY: labelY,
          active: connected,
          dim: !!activeKey && !connected,
          session: s
        }
      }).filter(Boolean)
    },
  },

  mounted () {
    this.fetchRouters()
  },

  methods: {
    fetchRouters () {
      this.loading = true
      this.error = null
      collectorApi.getL3Routers().then(res => {
        const body = res.data || {}
        if (body.code !== 0) throw new Error(body.message || '查询失败')
        this.rawData = body.data
      }).catch(err => {
        this.error = err.message
      }).finally(() => {
        this.loading = false
      })
    },

    buildDomain (domainKey) {
      if (!this.rawData) return null
      const { l3_router = [], l3_router_peer = [] } = this.rawData
      const nodeMap = {}
      const peerNodes = {}
      const edgeMap = {}
      const internalPeers = []

      // ---- 1. 设备事实：域 / 层 / 合并键 ----
      const factByIp = {}
      l3_router.forEach(r => {
        const routers = r.routers || []
        const bgp = routers.find(proc => proc.type === 'bgp' && !proc.vrf) ||
          routers.find(proc => proc.type === 'bgp') || null
        const ospf = routers.find(proc => proc.type === 'ospf' && !proc.vrf) ||
          routers.find(proc => proc.type === 'ospf') || null
        if (!bgp && !ospf) return
        const domain = resolveDomain(r.sysname)
        const layer = resolveLayer(r.sysname)
        const asn = bgp && bgp.asn != null ? bgp.asn : null
        // 聚合键：同域 + 同层 + 同一条 layer_rule + 同 ASN 合并成一个节点
        // ASN 不同的设备（如汇聚层不同 AS）单独成节点
        const groupKey = asn != null
          ? `${domain}:layer:${layer.layer_no}:${layer.ruleKey}:AS${asn}`
          : `${domain}:layer:${layer.layer_no}:${layer.ruleKey}`
        factByIp[r.device_ip] = {
          ip: r.device_ip,
          sysname: r.sysname,
          domain: domain,
          layer_no: layer.layer_no,
          layer_name: layer.name,
          layer_missing: layer.missing,
          asn: asn,
          router_id: (bgp && bgp.router_id) || (ospf && ospf.router_id) || null,
          groupKey: groupKey
        }
      })
      const facts = Object.values(factByIp)

      // 地址索引：设备管理 IP / router-id / 本地接口 IP → 设备事实候选列表
      // local_ip 可能在不同 MDU 重复（如 Vlan10 都是 172.21.36.x），所以按候选存，命中多个时再靠 ASN 消歧
      const addrCandidates = {}
      const addAddr = (addr, f) => {
        if (!addr || !f) return
        if (!addrCandidates[addr]) addrCandidates[addr] = []
        if (addrCandidates[addr].indexOf(f) < 0) addrCandidates[addr].push(f)
      }
      facts.forEach(f => {
        addAddr(f.ip, f)
        if (f.router_id) addAddr(f.router_id, f)
      })
      l3_router_peer.forEach(p => {
        if (p.local_ip && factByIp[p.ip]) addAddr(p.local_ip, factByIp[p.ip])
      })
      const resolveTarget = (peerAddr, attrs) => {
        const cands = addrCandidates[peerAddr]
        if (!cands || !cands.length) return null
        let list = cands
        if (list.length > 1 && attrs && attrs.remote_asn != null) {
          const filtered = list.filter(f => f.asn != null && String(f.asn) === String(attrs.remote_asn))
          if (filtered.length) list = filtered
        }
        return list.length === 1 ? list[0] : null
      }
      // 同域同 ASN → 聚合组；用于按 remote_asn 归并域内设备
      const asnGroup = {}
      facts.forEach(f => {
        if (f.asn != null) asnGroup[`${f.domain}|${f.asn}`] = f.groupKey
      })

      // ---- 2. 内部聚合节点 ----
      facts.forEach(f => {
        if (f.domain !== domainKey) return
        if (!nodeMap[f.groupKey]) {
          nodeMap[f.groupKey] = {
            group_key: f.groupKey,
            asn: null,
            name: f.layer_name,
            sub: null,
            layer_no: f.layer_no,
            sort: 0,
            external: false,
            alias_missing: !!f.layer_missing,
            layer_missing: !!f.layer_missing,
            members: [],
            _asns: {}
          }
        }
        nodeMap[f.groupKey].members.push({ ip: f.ip, sysname: f.sysname, rid: f.router_id || null })
        if (f.asn != null) nodeMap[f.groupKey]._asns[f.asn] = true
      })
      Object.values(nodeMap).forEach(n => {
        const asns = Object.keys(n._asns)
        if (asns.length === 1) {
          n.asn = asns[0]
          n.sub = `AS${asns[0]}`
        } else {
          n.sub = n.members.length > 1 ? `${n.members.length} 台设备` : (n.members[0] ? n.members[0].sysname : '')
        }
        delete n._asns
      })

      // ---- 3. 未识别对端节点（peer_rules） ----
      // 可传入预算好的 spec（OSPF 场景），也可只传 asn/addr 让函数自己算
      const registerPeer = (domain, asn, addr, childrenDomain, preSpec) => {
        const spec = preSpec || resolvePeerSpec(domain, asn, addr)
        const key = spec.key
        if (!peerNodes[key]) {
          peerNodes[key] = {
            group_key: key,
            asn: spec.asn,
            name: spec.name,
            sub: spec.sub,
            layer_no: spec.layer_no,
            sort: spec.sort != null ? spec.sort : 0,
            external: true,
            alias_missing: false,
            layer_missing: false,
            members: [],
            _domain: spec.domain,
            children_domain: childrenDomain || null
          }
        } else if (childrenDomain && !peerNodes[key].children_domain) {
          peerNodes[key].children_domain = childrenDomain
        }
        return key
      }

      // 跨域但对端设备在本系统数据里：直接用目标设备所属的聚合节点，不建外部 AS 节点
      const registerDomainNode = (target, domain) => {
        const key = target.groupKey
        if (!peerNodes[key]) {
          const members = []
          const asns = {}
          facts.forEach(f => {
            if (f.groupKey !== key) return
            members.push({ ip: f.ip, sysname: f.sysname, rid: f.router_id || null })
            if (f.asn != null) asns[f.asn] = true
          })
          const asnList = Object.keys(asns)
          peerNodes[key] = {
            group_key: key,
            asn: asnList.length === 1 ? asnList[0] : null,
            name: `${target.domain} · ${target.layer_name}`,
            sub: target.domain,
            layer_no: target.layer_no,
            sort: 0,
            external: false,
            alias_missing: false,
            layer_missing: !!target.layer_missing,
            members: members,
            _domain: domain,
            children_domain: target.domain
          }
        }
        return key
      }

      // ---- 4. 边合并 ----
      // 外部节点固定放 b 端；同侧按 key 字典序排，保证双向会话落到同一条边
      const addEdge = (domain, x, y, proto, row, unit) => {
        const xPeer = x.indexOf(':peer:') >= 0
        const yPeer = y.indexOf(':peer:') >= 0
        let swap = false
        if (xPeer !== yPeer) swap = xPeer
        else if (x > y) swap = true
        const a = swap ? y : x
        const b = swap ? x : y
        const r = swap
          ? Object.assign({}, row, { a_key: y, b_key: x, a_ip: row.b_ip, b_ip: row.a_ip })
          : Object.assign({}, row, { a_key: x, b_key: y })
        const id = `${domain}:${a}::${b}::${proto}`
        let e = edgeMap[id]
        if (!e) {
          e = edgeMap[id] = {
            id: id,
            a: a,
            b: b,
            proto: proto,
            links: 0,
            admin_down: true,
            attrs: r.attrs || {},
            rows: [],
            units: []
          }
        }
        if (unit && e.units.indexOf(unit) < 0) e.units.push(unit)
        if (unit) r._unit = unit
        if (!r.admin_down) e.admin_down = false
        e.rows.push(r)
        e.links = e.units.length || e.rows.length
        return e
      }

      const pushInternal = (groupKey, aIp, bIp, proto, adminDown, attrs, row) => {
        internalPeers.push({
          group_key: groupKey,
          a_ip: aIp,
          b_ip: bIp,
          proto: proto,
          admin_down: !!adminDown,
          attrs: attrs || {},
          row: row
        })
      }

      // ---- 5. BGP：按 peer_addr 反查设备，查不到再按 remote_asn 归并，最后落到 peer_rules ----
      l3_router_peer.forEach(p => {
        if (p.proto === 'ospf') return
        const fact = factByIp[p.ip]
        if (!fact) return
        const peerAddr = p.peer_addr
        if (!peerAddr) return
        const attrs = p.attrs || {}
        const remoteAsn = attrs.remote_asn != null ? attrs.remote_asn : null
        const domain = fact.domain
        const localKey = fact.groupKey
        const proto = p.proto || 'unknown'
        const target = resolveTarget(peerAddr, attrs)
        let bKey

        if (target) {
          if (target.domain === domain) {
            if (target.groupKey === localKey) {
              pushInternal(localKey, p.ip, target.ip, proto, p.admin_down, attrs, p)
              return
            }
            bKey = target.groupKey
          } else {
            bKey = registerDomainNode(target, domain)
          }
        } else if (remoteAsn != null) {
          if (fact.asn != null && remoteAsn === fact.asn) {
            pushInternal(localKey, p.ip, p.ip, proto, p.admin_down, attrs, p)
            return
          }
          const same = asnGroup[`${domain}|${remoteAsn}`]
          if (same) {
            if (same === localKey) {
              pushInternal(localKey, p.ip, null, proto, p.admin_down, attrs, p)
              return
            }
            bKey = same
          } else {
            bKey = registerPeer(domain, remoteAsn, peerAddr, null)
          }
        } else {
          bKey = registerPeer(domain, null, peerAddr, null)
        }

        // 会话去重键：有 local_ip 用两端接口地址，否则退回 session_id
        const unit = p.local_ip
          ? 'ip:' + [p.local_ip, peerAddr].sort().join('-')
          : 'sid:' + (p.session_id || `${fact.ip}-${peerAddr}`)
        addEdge(domain, localKey, bKey, proto, {
          a_ip: p.ip,
          a_sysname: fact.sysname,
          b_ip: target ? target.ip : null,
          peer_addr: peerAddr,
          local_if: p.local_if,
          proto: proto,
          admin_down: !!p.admin_down,
          attrs: attrs
        }, unit)
      })

      // ---- 6. OSPF：按 (net_addr, area) 配对，同网段的设备两两成边 ----
      const nets = {}
      l3_router_peer.forEach(p => {
        if (p.proto !== 'ospf') return
        const fact = factByIp[p.ip]
        const netAddr = p.net_addr
        if (!fact || !netAddr) return
        const area = normalizeArea(p.attrs && p.attrs.area != null ? p.attrs.area : null)
        const netKey = `${netAddr}|${area}`
        if (!nets[netKey]) nets[netKey] = { net_addr: netAddr, area: area, items: [], seen: {} }
        const dedupe = `${p.ip}|${p.local_if || ''}|${netKey}`
        if (nets[netKey].seen[dedupe]) return
        nets[netKey].seen[dedupe] = true
        nets[netKey].items.push({ fact: fact, row: p })
      })

      Object.values(nets).forEach(net => {
        const unit = `${net.net_addr}|${net.area}`
        const byGroup = {}
        net.items.forEach(it => {
          const g = it.fact.groupKey
          if (!byGroup[g]) byGroup[g] = []
          byGroup[g].push(it)
        })
        const groups = Object.keys(byGroup).sort()

        if (groups.length === 1) {
          // 同一聚合组内：先检查是否有 PEER_RULES 匹配，有则连虚拟节点
          const spec = resolveOspfPeerSpec(domainKey, net.net_addr, net.area)
          if (spec) {
            const bKey = registerPeer(domainKey, null, spec.key, null, spec)
            byGroup[groups[0]].forEach(it => {
              addEdge(domainKey, it.fact.groupKey, bKey, 'ospf', {
                a_ip: it.fact.ip,
                a_sysname: it.fact.sysname,
                b_ip: null,
                peer_addr: net.net_addr,
                local_if: it.row.local_if,
                proto: 'ospf',
                admin_down: !!it.row.admin_down,
                attrs: it.row.attrs || {}
              }, unit)
            })
            return
          }
          // 无规则：同组内两两记内部会话，展开后才画
          const g = groups[0]
          const devices = {}
          byGroup[g].forEach(it => { if (!devices[it.fact.ip]) devices[it.fact.ip] = it })
          const ips = Object.keys(devices)
          for (let i = 0; i < ips.length; i++) {
            for (let j = i + 1; j < ips.length; j++) {
              const it1 = devices[ips[i]]
              const it2 = devices[ips[j]]
              pushInternal(g, it1.fact.ip, it2.fact.ip, 'ospf', false, it1.row.attrs || {}, it1.row)
            }
          }
          return
        }

        for (let i = 0; i < groups.length; i++) {
          for (let j = i + 1; j < groups.length; j++) {
            const g1 = groups[i]
            const g2 = groups[j]
            const items1 = byGroup[g1]
            const items2 = byGroup[g2]
            const f1 = items1[0].fact
            const f2 = items2[0].fact
            if (f1.domain === f2.domain) {
              items1.forEach(it1 => items2.forEach(it2 => {
                addEdge(f1.domain, g1, g2, 'ospf', {
                  a_ip: it1.fact.ip,
                  a_sysname: it1.fact.sysname,
                  b_ip: it2.fact.ip,
                  peer_addr: null,
                  local_if: it1.row.local_if,
                  proto: 'ospf',
                  admin_down: !!it1.row.admin_down,
                  attrs: it1.row.attrs || {}
                }, unit)
              }))
            } else {
              // 跨域 OSPF：对端是已知设备，直接连到对方聚合节点
              const b1 = registerDomainNode(f2, f1.domain)
              items1.forEach(it1 => addEdge(f1.domain, g1, b1, 'ospf', {
                a_ip: it1.fact.ip,
                a_sysname: it1.fact.sysname,
                b_ip: f2.ip,
                peer_addr: null,
                local_if: it1.row.local_if,
                proto: 'ospf',
                admin_down: !!it1.row.admin_down,
                attrs: it1.row.attrs || {}
              }, unit))
              const b2 = registerDomainNode(f1, f2.domain)
              items2.forEach(it2 => addEdge(f2.domain, g2, b2, 'ospf', {
                a_ip: it2.fact.ip,
                a_sysname: it2.fact.sysname,
                b_ip: f1.ip,
                peer_addr: null,
                local_if: it2.row.local_if,
                proto: 'ospf',
                admin_down: !!it2.row.admin_down,
                attrs: it2.row.attrs || {}
              }, unit))
            }
          }
        }
      })

      // ---- 7. 本域节点 / 边 ----
      Object.values(peerNodes).forEach(pn => {
        if (pn._domain !== domainKey) return
        nodeMap[pn.group_key] = {
          group_key: pn.group_key,
          asn: pn.asn,
          name: pn.name,
          sub: pn.sub,
          layer_no: pn.layer_no,
          sort: pn.sort,
          external: !!pn.external,
          alias_missing: pn.alias_missing,
          layer_missing: !!pn.layer_missing,
          members: pn.members || [],
          children_domain: pn.children_domain
        }
      })

      const nodes = Object.values(nodeMap)
      nodes.forEach(n => {
        n.expandable = !n.external && n.members.length > 1
        n.expanded = false
      })
      const sessions = Object.values(edgeMap).filter(
        e => e.id.indexOf(domainKey + ':') === 0
      )
      return {
        domain: { key: domainKey, label: domainKey, metric: 'bgp', device_count: nodes.length },
        layers: LAYER_DEFS,
        nodes: nodes,
        sessions: sessions,
        internalPeers: internalPeers
      }
    },

    /**
     * 把展开的聚合节点还原成设备级节点
     *
     * 聚合节点按 members 拆成每设备一个节点（key = `${group_key}#${ip}`），
     * 再把边重挂到具体设备上：
     *   - 对端未展开时，边落到该设备 ↔ 对端聚合节点
     *   - 两端都展开时，边落到设备 ↔ 设备
     * 收起态被折掉的域内会话（internalPeers）在展开后补成成员间连线。
     */
    applyExpansion (base) {
      const expanded = this.expandedNodes
      const expandKeys = base.nodes
        .filter(n => !n.external && n.members.length > 1 && expanded[n.group_key])
        .map(n => n.group_key)
      if (!expandKeys.length) return base

      const expandSet = {}
      expandKeys.forEach(k => { expandSet[k] = true })

      const nodes = []
      base.nodes.forEach(n => {
        if (!expandSet[n.group_key]) {
          nodes.push(Object.assign({}, n, {
            expandable: !n.external && n.members.length > 1,
            expanded: false
          }))
          return
        }
        // 同组成员按 sysname 排序，保证左右顺序稳定
        const members = n.members.slice().sort(
          (a, b) => (a.sysname || '').localeCompare(b.sysname || '')
        )
        members.forEach((m, i) => {
          nodes.push(Object.assign({}, n, {
            group_key: `${n.group_key}#${m.ip}`,
            parent_key: n.group_key,
            sort_group: n.group_key,
            name: m.sysname,
            sub: n.asn ? `AS${n.asn} · ${m.ip}` : m.ip,
            sort: n.sort || 0,
            members: [m],
            expandable: true,
            expanded: true
          }))
        })
      })

      // 设备 ip → 展开后的节点 key
      const devKey = {}
      nodes.forEach(n => {
        if (n.parent_key) devKey[n.members[0].ip] = n.group_key
      })
      // 把一个端点解析到展开后的实际 key：展开了用设备 key，没展开还用组 key
      const resolve = (groupKey, ip) => {
        if (!expandSet[groupKey]) return groupKey
        return ip && devKey[ip] ? devKey[ip] : groupKey
      }

      const edgeMap = {}
      const pushEdge = (a, b, proto, row) => {
        const id = [a, b, proto].sort().join('||')
        let e = edgeMap[id]
        if (!e) {
          e = edgeMap[id] = {
            id: id,
            a: a,
            b: b,
            proto: proto,
            links: 0,
            admin_down: true,
            attrs: row.attrs || {},
            rows: [],
            _units: {}
          }
        }
        const u = row._unit || `${row.a_ip}|${row.b_ip}|${proto}`
        if (!e._units[u]) {
          e._units[u] = true
          e.links += 1
        }
        if (!row.admin_down) e.admin_down = false
        e.rows.push(row)
      }

      base.sessions.forEach(s => {
        // 两端都没展开，整条边原样保留
        if (!expandSet[s.a] && !expandSet[s.b]) {
          edgeMap[s.id] = s
          return
        }
        ;(s.rows || []).forEach(row => {
          pushEdge(
            resolve(row.a_key, row.a_ip),
            resolve(row.b_key, row.b_ip),
            row.proto,
            row
          )
        })
      })

      // 展开后补上组内会话（iBGP / 同组 OSPF）
      ;(base.internalPeers || []).forEach(p => {
        if (!expandSet[p.group_key]) return
        const a = devKey[p.a_ip]
        const b = devKey[p.b_ip]
        if (!a || !b || a === b) return
        pushEdge(a, b, p.proto, {
          a_key: a,
          a_ip: p.a_ip,
          b_key: b,
          b_ip: p.b_ip,
          peer_addr: p.row ? p.row.peer_addr : null,
          local_if: p.row ? p.row.local_if : null,
          proto: p.proto,
          admin_down: p.admin_down,
          attrs: p.attrs || {}
        })
      })

      return Object.assign({}, base, {
        nodes: nodes,
        sessions: Object.values(edgeMap)
      })
    },

    toggleExpand (groupKey) {
      if (!groupKey) return
      if (this.expandedNodes[groupKey]) {
        this.$delete(this.expandedNodes, groupKey)
      } else {
        this.$set(this.expandedNodes, groupKey, true)
      }
    },

    toggleDomain (key) {
      if (this.selectedDomains[key]) {
        this.$delete(this.selectedDomains, key)
      } else {
        this.$set(this.selectedDomains, key, true)
      }
    },

    openPrefixList (ip, plName) {
      this.plPopup = { ip: ip, name: plName, loading: true, entries: [], error: null }
      prefixListApi.getRecordsList({ device_ip: ip, pl_name: plName }).then(res => {
        const body = res.data || {}
        if (body.code !== 0) throw new Error(body.message || '查询失败')
        const records = body.data || []
        const all = []
        records.forEach(r => {
          const ents = Array.isArray(r.entries) ? r.entries
            : (r.entries && Array.isArray(r.entries.entries)) ? r.entries.entries
            : []
          ents.forEach(e => all.push(e))
        })
        all.sort((a, b) => (Number(a.seq) || 0) - (Number(b.seq) || 0))
        this.plPopup.entries = all
        this.plPopup.loading = false
      }).catch(err => {
        if (this.plPopup) {
          this.plPopup.error = err.message || '查询失败'
          this.plPopup.loading = false
        }
      })
    },

    closePrefixList () {
      this.plPopup = null
    },

    policyFor (ip, name) {
      if (!name || !ip) return null
      const entries = this.policyIndex[`${ip}|${name}`] || []
      return { name: name, entries: entries.map(e => Object.assign({ _deviceIp: ip }, e)) }
    },

    formatVal (val) {
      if (val == null) return ''
      if (typeof val === 'boolean') return val ? 'true' : 'false'
      if (Array.isArray(val)) {
        if (!val.length) return '[]'
        return val.map(v => this.formatVal(v)).join(', ')
      }
      if (typeof val === 'object') {
        const parts = []
        Object.keys(val).forEach(k => {
          if (val[k] != null && val[k] !== '') parts.push(`${k} ${val[k]}`)
        })
        return parts.join(' ')
      }
      return String(val)
    },

    areaText (r) {
      const list = (r && r.area) || []
      const N = 8
      if (list.length <= N) return 'area ' + list.join(',')
      return 'area ' + list.slice(0, N).join(',') + ` …共 ${list.length} 个`
    },

    networkText (n) {
      if (n == null) return ''
      if (typeof n === 'string') return n
      if (typeof n === 'object') {
        const parts = []
        if (n.network) parts.push(n.network)
        if (n.cidr) parts.push(n.cidr)
        if (n.mask) parts.push(n.mask)
        if (n.area != null) parts.push('area ' + n.area)
        if (n.wildcard) parts.push(n.wildcard)
        return parts.length ? parts.join(' ') : this.formatVal(n)
      }
      return String(n)
    },

    redistributeText (it) {
      if (it == null) return ''
      if (typeof it === 'string') return it
      if (typeof it !== 'object') return String(it)
      const parts = []
      if (it.proto) parts.push(it.proto)
      if (it.route_map) parts.push('route-map ' + it.route_map)
      if (it.subnets) parts.push('subnets')
      Object.keys(it).forEach(k => {
        if (k === 'proto' || k === 'route_map' || k === 'subnets') return
        parts.push(`${k} ${this.formatVal(it[k])}`)
      })
      return parts.join(' ')
    },

    onNodeClick (n) {
      const node = n.node
      this.selectedNodeKey = node.group_key
      const memberIps = {}
      let deviceList = (node.members || []).slice()
      // 外部节点（按 ASN 聚合）members 为空，用全量设备里同 ASN 的设备补上
      if (node.external && node.asn != null && !deviceList.length) {
        const targetAsn = String(node.asn)
        const routers = (this.rawData && this.rawData.l3_router) || []
        deviceList = routers
          .filter(r => (r.routers || []).some(proc =>
            proc.type === 'bgp' && proc.asn != null && String(proc.asn) === targetAsn
          ))
          .map(r => ({ ip: r.device_ip, sysname: r.sysname }))
      }
      const devices = deviceList.map(m => {
        memberIps[m.ip] = true
        const r = this.routerIndex[m.ip]
        return {
          ip: m.ip,
          sysname: m.sysname || (r && r.sysname) || '',
          vendor: r ? r.vendor : '',
          routers: (r && r.routers) || []
        }
      })
      const peers = []
      if (this.rawData && this.rawData.l3_router_peer) {
        this.rawData.l3_router_peer.forEach(p => {
          if (!memberIps[p.ip]) return
          const attrs = p.attrs || {}
          let peerLabel = ''
          let remoteName = ''
          let remoteAddr = ''
          if (p.proto === 'ospf') {
            const area = attrs.area != null ? ` (area ${attrs.area})` : ''
            peerLabel = p.net_addr ? `${p.net_addr}${area}` : 'unknown'
            const areaKey = normalizeArea(attrs.area != null ? attrs.area : null)
            const others = (p.net_addr && this.ospfNetIndex[`${p.net_addr}|${areaKey}`]) || []
            const remotes = others.filter(d => d.ip !== p.ip)
            remoteName = remotes.map(d => d.sysname || d.ip).join(', ')
            remoteAddr = remotes.length ? remotes.map(d => d.ip).join(', ') : (p.net_addr || '')
          } else {
            peerLabel = p.peer_addr || 'unknown'
            const hit = p.peer_addr ? this.addrIndex[p.peer_addr] : null
            remoteName = hit ? hit.sysname : ''
            remoteAddr = p.peer_addr || ''
          }
          const localDev = this.addrIndex[p.ip]
          peers.push({
            ip: p.ip,
            sysname: p.sysname || (localDev && localDev.sysname) || '',
            proto: p.proto || '',
            local_ip: p.local_ip,
            local_if: p.local_if,
            remoteName: remoteName,
            remoteAddr: remoteAddr,
            remoteAsn: attrs.remote_asn != null ? attrs.remote_asn : null,
            admin_down: !!p.admin_down,
            attrs: attrs,
            peerLabel: peerLabel,
            inPolicy: this.policyFor(p.ip, attrs.policy_in),
            outPolicy: this.policyFor(p.ip, attrs.policy_out)
          })
        })
      }
      this.drawer = {
        type: 'node',
        title: node.name || node.group_key,
        node: node,
        devices: devices,
        peers: peers
      }
    },

    // 点展开按钮：展开态的子节点用 parent_key 收起整组
    onToggleClick (n) {
      const node = n.node
      this.toggleExpand(node.parent_key || node.group_key)
    },

    closeDrawer () {
      this.drawer = null
      this.selectedNodeKey = null
    },

    openEdge (e) {
      const s = e.session
      this.selectedNodeKey = null
      const rows = (s.rows || []).map(r => {
        const attrs = r.attrs || {}
        const aDev = r.a_ip ? this.addrIndex[r.a_ip] : null
        const bDev = r.b_ip ? this.addrIndex[r.b_ip] : null
        const aSysname = r.a_sysname || (aDev && aDev.sysname) || ''
        const bSysname = r.b_sysname || (bDev && bDev.sysname) || (r.b_key ? this.nameOf(r.b_key) : '')
        return {
          aName: r.a_key ? this.nameOf(r.a_key) : (r.a_ip || ''),
          bName: r.b_key ? this.nameOf(r.b_key) : '',
          a_ip: r.a_ip,
          b_ip: r.b_ip,
          a_sysname: aSysname,
          b_sysname: bSysname,
          local_if: r.local_if,
          peer_addr: r.peer_addr,
          admin_down: !!r.admin_down,
          attrs: attrs,
          inPolicy: this.policyFor(r.a_ip, attrs.policy_in),
          outPolicy: this.policyFor(r.a_ip, attrs.policy_out)
        }
      })
      this.drawer = {
        type: 'edge',
        title: `${(s.proto || '').toUpperCase()} 会话`,
        session: s,
        aName: this.nameOf(s.a),
        bName: this.nameOf(s.b),
        rows: rows
      }
    },

    closeEdge () {
      this.closeDrawer()
    },

    onWheel (ev) {
      ev.preventDefault()
      this.scale = this.scale * (ev.deltaY < 0 ? 1.1 : 0.9)
      if (this.scale < 0.1) this.scale = 0.1
      if (this.scale > 3) this.scale = 3
    },

    onDown (ev) {
      this.dragging = true
      this.dragStart = { x: ev.clientX, y: ev.clientY, tx: this.tx, ty: this.ty }
    },

    onMove (ev) {
      if (!this.dragging || !this.dragStart) return
      this.tx = this.dragStart.tx + (ev.clientX - this.dragStart.x)
      this.ty = this.dragStart.ty + (ev.clientY - this.dragStart.y)
    },

    onUp () {
      this.dragging = false
      this.dragStart = null
    }
  }
}

function mergeSessions (list) {
  const map = {}
  list.forEach(s => {
    const key = [s.a, s.b].sort().join('||') + '||' + s.proto
    let e = map[key]
    if (!e) {
      e = map[key] = {
        id: key,
        a: s.a,
        b: s.b,
        proto: s.proto,
        links: 0,
        admin_down: s.admin_down,
        attrs: s.attrs || {},
        rows: [],
        _units: {}
      }
    }
    if (!s.admin_down) e.admin_down = false
    ;(s.rows || []).forEach(r => {
      const u = r._unit ||
        `${[r.a_ip || '', r.b_ip || ''].sort().join('|')}`
      if (!e._units[u]) {
        e._units[u] = true
        e.rows.push(r)
      }
    })
    e.links = Object.keys(e._units).length || e.rows.length
  })
  return Object.values(map).map(e => {
    e.links = e.links || e.rows.length
    delete e._units
    return e
  })
}

function sortRow (row) {
  return row.slice().sort((a, b) => {
    if (a.external !== b.external) return a.external ? -1 : 1
    if ((a.sort || 0) !== (b.sort || 0)) return (a.sort || 0) - (b.sort || 0)
    const ga = a.sort_group || a.group_key || ''
    const gb = b.sort_group || b.group_key || ''
    if (ga !== gb) return ga.localeCompare(gb)
    return (a.group_key || '').localeCompare(b.group_key || '')
  })
}

function boxOf (n) {
  const isExt = !!n.external
  const w = isExt ? EXT_W : NODE_W
  const h = isExt ? EXT_H : NODE_H
  return { w, h }
}

function layoutDomain (d) {
  const rows = {}
  d.nodes.forEach(n => {
    const no = n.layer_no != null ? n.layer_no : 1
    if (!rows[no]) rows[no] = []
    rows[no].push(n)
  })

  const layerMap = {}
  d.layers.forEach(L => { layerMap[L.no] = L })

  const bands = []
  const PAD = 20
  let offsetY = MARGIN_TOP + PAD
  let maxCells = 0

  Object.keys(rows).sort((a, b) => Number(a) - Number(b)).forEach(no => {
    const row = sortRow(rows[no])
    if (row.length > maxCells) maxCells = row.length
    const L = layerMap[no] || { no: Number(no), label: `Layer ${no}`, color: '#fafafa', row_h: 84 }
    bands.push({
      no: L.no,
      key: `${(d.domain && d.domain.key) || ''}:${L.no}`,
      label: L.label,
      color: L.color,
      x: PAD,
      y: offsetY,
      w: 0,
      h: L.row_h
    })
    offsetY += L.row_h + LAYER_GAP
  })

  // 左侧固定宽度留给层标签，节点只排在右侧内容区，避免标签和节点重叠
  const LABEL_W = 120
  const W = PAD * 2 + LABEL_W + MARGIN_X * 2 + maxCells * NODE_W + (maxCells - 1) * BLOCK_GAP
  const H = offsetY + MARGIN_BOTTOM
  bands.forEach(b => { b.w = W - PAD * 2 })

  const geom = {}
  bands.forEach((b, idx) => {
    const no = b.no
    const row = rows[no]
    if (!row || !row.length) return
    const sorted = sortRow(row)
    const totalW = sorted.reduce((sum, n) => sum + boxOf(n).w, 0) + (sorted.length - 1) * BLOCK_GAP
    const innerW = W - PAD * 2
    let x = PAD + LABEL_W + (innerW - LABEL_W - totalW) / 2
    const cy = b.y + b.h / 2
    sorted.forEach(n => {
      const box = boxOf(n)
      geom[n.group_key] = { cx: x + box.w / 2, cy: cy }
      x += box.w + BLOCK_GAP
    })
  })

  return { W, H, bands, geom }
}
</script>

<style scoped>
.l3-topo {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: #fff;
}

.toolbar {
  display: flex;
  align-items: center;
  gap: 20px;
  padding: 12px 16px;
  border-bottom: 1px solid #e1e4e8;
  background: #f6f8fa;
}

.tb-group {
  display: flex;
  align-items: center;
  gap: 10px;
}

.tb-label {
  font-size: 13px;
  color: #586069;
  font-weight: 500;
}

.tb-label.error {
  color: #d73a49;
}

.chips {
  display: flex;
  gap: 6px;
}

.chip {
  padding: 4px 10px;
  font-size: 12px;
  border: 1px solid #d1d5da;
  border-radius: 4px;
  background: #fff;
  color: #24292e;
  cursor: pointer;
  transition: all 0.15s;
}

.chip:hover {
  background: #f3f4f6;
  border-color: #959da5;
}

.chip.active {
  background: #0366d6;
  color: #fff;
  border-color: #0366d6;
}

.btn-refresh {
  padding: 5px 12px;
  font-size: 13px;
  border: 1px solid #d1d5da;
  border-radius: 4px;
  background: #fff;
  color: #24292e;
  cursor: pointer;
  transition: all 0.15s;
}

.btn-refresh:hover {
  background: #f3f4f6;
}

.canvas-wrap {
  flex: 1;
  min-height: 0;
  overflow: hidden;
  position: relative;
  padding: 16px;
  box-sizing: border-box;
}

svg {
  display: block;
  width: 100%;
  height: 100%;
  cursor: grab;
}

svg:active {
  cursor: grabbing;
}

.layer-band {
  opacity: 0.6;
}

.layer-label {
  font-size: 11px;
  fill: #8b949e;
  pointer-events: none;
}

.domain-title {
  font-size: 13px;
  font-weight: 600;
  fill: #24292e;
  pointer-events: none;
}

.node {
  cursor: pointer;
}

.node rect {
  transition: stroke 0.2s;
}

.node:hover rect,
.node.active rect {
  stroke: #0366d6;
  stroke-width: 2;
}

.node-name {
  font-size: 13px;
  font-weight: 600;
  fill: #24292e;
  pointer-events: none;
}

.node-sub {
  font-size: 11px;
  fill: #586069;
  pointer-events: none;
}

.node-badge {
  font-size: 11px;
  font-weight: 600;
  fill: #fff;
  pointer-events: none;
}

.edge {
  cursor: pointer;
}

.edge-hit {
  pointer-events: stroke;
  cursor: pointer;
}

.edge-line {
  pointer-events: none;
  opacity: 0.15;
  transition: opacity 0.2s, stroke-width 0.2s;
}

.edge.active .edge-line,
.edge:hover .edge-line {
  opacity: 1;
  stroke-width: 3 !important;
}

.edge.dim .edge-line {
  opacity: 0.05;
}

.edge-label {
  font-size: 10px;
  fill: #586069;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.2s;
}

.edge.active .edge-label,
.edge:hover .edge-label {
  opacity: 1;
}

.node-expand-btn {
  cursor: pointer;
}

.node-expand-btn:hover rect {
  opacity: 1;
}

.node-expand-btn text {
  pointer-events: none;
  user-select: none;
}

.drawer {
  position: fixed;
  top: 0;
  right: 0;
  width: 560px;
  max-width: 50vw;
  height: 100%;
  background: #fff;
  box-shadow: -2px 0 8px rgba(0, 0, 0, 0.1);
  z-index: 100;
}

.drawer-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px;
  border-bottom: 1px solid #e1e4e8;
}

.drawer-header h3 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: #24292e;
}

.close-btn {
  width: 28px;
  height: 28px;
  border: none;
  background: none;
  font-size: 24px;
  line-height: 24px;
  color: #586069;
  cursor: pointer;
  padding: 0;
}

.close-btn:hover {
  color: #24292e;
}

.drawer-body {
  padding: 16px;
  overflow-y: auto;
  height: calc(100% - 60px);
}

.drawer-body section {
  margin-bottom: 20px;
}

.drawer-body h4 {
  margin: 0 0 10px 0;
  font-size: 14px;
  font-weight: 600;
  color: #24292e;
}

.drawer-body p {
  margin: 6px 0;
  font-size: 13px;
  color: #586069;
}

.drawer-body ul {
  margin: 0;
  padding-left: 20px;
}

.drawer-body li {
  margin: 4px 0;
  font-size: 13px;
  color: #586069;
}

.drawer-enter-active, .drawer-leave-active {
  transition: transform 0.3s;
}

.drawer-enter, .drawer-leave-to {
  transform: translateX(100%);
}

.detail-card {
  border: 1px solid #e1e4e8;
  border-radius: 4px;
  padding: 8px 10px;
  margin-bottom: 8px;
  background: #fafbfc;
}

.detail-title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 13px;
  color: #24292e;
}

.detail-ip {
  font-size: 12px;
  color: #8b949e;
  font-family: monospace;
}

.detail-muted {
  font-size: 12px;
  color: #8b949e;
}

.proto-tag {
  font-size: 11px;
  font-weight: 600;
}

.admin-down {
  font-size: 11px;
  font-weight: 600;
  color: #d73a49;
}

.peer-meta {
  margin-top: 4px;
  font-size: 12px;
  color: #586069;
  line-height: 1.7;
}

.peer-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 12px;
  line-height: 1.7;
}

.peer-role {
  display: inline-block;
  min-width: 32px;
  font-weight: 600;
  color: #24292e;
}

.router-item {
  margin-top: 4px;
  font-size: 12px;
  color: #586069;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.router-sub-block {
  width: 100%;
  margin-top: 2px;
}

.router-sub-label {
  font-size: 11px;
  color: #8b949e;
}

.router-sub-list {
  margin: 0;
  padding-left: 16px;
  list-style: disc;
}

.router-sub-list li {
  font-size: 12px;
  color: #586069;
  line-height: 1.5;
  word-break: break-all;
}

.policy-block {
  margin-top: 6px;
  padding-top: 6px;
  border-top: 1px dashed #d1d5da;
}

.policy-title {
  font-size: 12px;
  font-weight: 600;
  color: #24292e;
}

.policy-empty {
  font-size: 12px;
  color: #8b949e;
  margin-top: 4px;
}

.policy-warn {
  color: #d73a49;
  font-size: 11px;
}

.policy-entries {
  margin-top: 4px;
}

.policy-entry {
  border: 1px solid #e1e4e8;
  border-radius: 3px;
  background: #fff;
  padding: 4px 8px;
  margin-bottom: 4px;
}

.policy-entry-head {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
}

.policy-seq {
  font-weight: 600;
  color: #24292e;
  min-width: 24px;
}

.policy-action {
  font-size: 11px;
  font-weight: 600;
  color: #27ae60;
}

.policy-action.deny {
  color: #d73a49;
}

.policy-attr {
  display: flex;
  gap: 6px;
  font-size: 11px;
  color: #586069;
  line-height: 1.6;
}

.policy-attr-key {
  color: #8b949e;
  flex-shrink: 0;
}

.policy-attr-val {
  word-break: break-all;
}

.attr-table {
  width: 100%;
  border-collapse: collapse;
  margin: 8px 0;
}

.attr-table tr {
  border-bottom: 1px solid #e1e4e8;
}

.attr-table td {
  padding: 6px 8px;
  font-size: 12px;
}

.attr-key {
  font-weight: 600;
  color: #24292e;
  width: 40%;
}

.attr-val {
  color: #586069;
  word-break: break-all;
}
.pl-link {
  color: #0366d6;
  cursor: pointer;
  text-decoration: underline;
  font-size: 12px;
  margin-right: 6px;
}

.pl-link:hover {
  color: #0243a4;
}

.pl-mask {
  position: fixed;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  background: rgba(0, 0, 0, 0.3);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 200;
}

.pl-modal {
  width: 720px;
  max-width: 90vw;
  max-height: 80vh;
  background: #fff;
  border-radius: 6px;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.2);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.pl-header {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 16px;
  border-bottom: 1px solid #e1e4e8;
  font-size: 14px;
  font-weight: 600;
  color: #24292e;
}

.pl-header .close-btn {
  margin-left: auto;
}

.pl-body {
  padding: 12px 16px;
  overflow-y: auto;
}

.pl-tip {
  font-size: 13px;
  color: #8b949e;
  padding: 8px 0;
}
.pl-table {
  table-layout: fixed;
  width: 100%;
}

.pl-col-seq {
  width: 70px;
  text-align: right;
}

.pl-col-action {
  width: 70px;
  text-align: left;
}

.pl-col-ge {
  width: 50px;
  text-align: center;
}

.pl-th {
  font-weight: 600;
  color: #24292e;
  padding: 6px 8px;
  font-size: 12px;
  border-bottom: 1px solid #e1e4e8;
  text-align: left;
}

.pl-th.pl-col-seq {
  text-align: right;
}

.pl-th.pl-col-ge {
  text-align: center;
}
</style>

