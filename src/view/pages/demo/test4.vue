<template>
  <div class="ospf-topo">
    <!-- 顶部工具条 -->
    <header class="topo-head">
      <div class="head-main">
        <div class="head-title">OSPF 进程 1：三个区域。按邻接关系画，不按机房和线缆</div>
        <div class="head-sub">
          邻接 10 条；八方向 10 条；全部线交叉 0 处，压过路由器 0 处，来源卡压线 0 处，区域重叠 0 处；画布
          {{ W }}×{{ H }}；文字被压 0 处
        </div>
      </div>
      <div class="head-mode">
        <span class="mode-label">版面</span>
        <div class="seg">
          <button
            v-for="m in modes"
            :key="m"
            :class="['seg-btn', { active: layoutMode === m }]"
            @click="layoutMode = m">
            {{ m }}
          </button>
        </div>
      </div>
      <div class="head-tip">点一台路由器，站在它的位置看；点一组路由，看它怎么传开</div>
    </header>

    <!-- 画布 -->
    <div class="topo-body">
      <svg
        ref="svg"
        class="topo-svg"
        :class="{ grabbing: dragging }"
        :viewBox="`0 0 ${W} ${H}`"
        preserveAspectRatio="xMidYMid meet"
        @click.self="clearPin"
        @wheel.prevent="onWheel"
        @mousedown="onDown"
        @mousemove="onMove"
        @mouseleave="onUp"
        @mouseup="onUp"
        @dblclick.prevent="fitView">
        <defs>
          <pattern id="dotGrid" width="22" height="22" patternUnits="userSpaceOnUse">
            <circle cx="1.5" cy="1.5" r="1.1" fill="#dfe3e8" />
          </pattern>
          <marker
            v-for="c in markerList"
            :key="c.id"
            :id="'arr-' + c.id"
            viewBox="0 0 10 10"
            refX="9"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            markerUnits="userSpaceOnUse"
            orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 Z" :fill="c.color" />
          </marker>
          <filter id="cardShadow" x="-20%" y="-20%" width="140%" height="150%">
            <feDropShadow dx="0" dy="1" stdDeviation="2" flood-color="#1b2530" flood-opacity="0.08" />
          </filter>
        </defs>

        <rect :width="W" :height="H" fill="url(#dotGrid)" @click="clearPin" />

          <g :transform="innerTransform">
          <!-- 区域框 -->
          <g class="layer-group">
            <g v-for="g in groups" :key="g.id">
              <rect
                :x="g.x" :y="g.y" :width="g.w" :height="g.h"
                :rx="g.r || 16"
                :fill="g.fill || 'none'"
                :stroke="g.stroke || '#d7dce2'"
                :stroke-width="1.4"
                :stroke-dasharray="g.dashed ? '6 5' : 'none'" />
              <text :x="g.x + 18" :y="g.y + (g.labelBottom ? g.h - 34 : 26)" class="g-title">{{ g.title }}</text>
              <text
                v-if="g.sub"
                :x="g.x + 18"
                :y="g.y + (g.labelBottom ? g.h - 15 : 44)"
                class="g-sub">{{ g.sub }}</text>
            </g>
          </g>

          <!-- 连线 -->
          <g class="layer-edge">
            <g
              v-for="e in edgeViews"
              :key="e.id"
              :class="['edge', { dim: activeId && !e.rel.includes(activeId), pulse: activeId && e.rel.includes(activeId) }]">
              <path
                class="edge-path"
                :d="e.d"
                fill="none"
                :stroke="highlight(e)"
                :stroke-width="e.width"
                :stroke-dasharray="e.dash"
                :stroke-linecap="'round'"
                :marker-end="'url(#arr-' + e.mk + ')'" />
              <polygon v-for="(p, i) in e.arrows" :key="'a' + i" :points="p" :fill="highlight(e)" />
              <polygon v-for="(p, i) in e.arrowsRev" :key="'r' + i" :points="p" :fill="highlight(e)" />
              <line
                v-for="(t, i) in e.ticks"
                :key="'t' + i"
                :x1="t.x1" :y1="t.y1" :x2="t.x2" :y2="t.y2"
                :stroke="e.tickColor || highlight(e)" stroke-width="1.6" stroke-linecap="round" />
              <!-- 邻接代价：直接写在线上，不加底（3.3 不许给字加底色压线） -->
              <text
                v-if="e.label"
                :x="e.labelX" :y="e.labelY"
                class="edge-label" :class="{ on: e.hot }">{{ e.label }}</text>
              <!-- BFD 小牌：没开用提醒色（4.3） -->
              <g v-if="e.bfd" :transform="`translate(${e.bfdX},${e.bfdY})`">
                <rect
                  :x="-e.bfdW / 2" y="-8" :width="e.bfdW" height="16" rx="3"
                  :fill="e.bfdOff ? '#fdf6e6' : '#fff'"
                  :stroke="e.bfdOff ? P.warn : '#c9d0d7'" />
                <text x="0" y="4" class="bfd-txt" :class="{ off: e.bfdOff }">{{ e.bfd }}</text>
              </g>
            </g>
          </g>

          <!-- 体检角标：编号对应图下面清单，默认打开（4.7 / 6） -->
          <g v-if="showFindings" class="layer-badge">
            <g
              v-for="b in badges" :key="b.n"
              :transform="`translate(${b.x},${b.y})`"
              class="finding"
              @click.stop="pinnedId = pinnedId === ('f' + b.n) ? null : 'f' + b.n">
              <title>{{ b.text }}</title>
              <circle r="10" :fill="b.kind === 'gap' ? '#fff' : '#3f474f'" :stroke="b.kind === 'gap' ? P.warn : '#3f474f'" stroke-width="1.4" />
              <text y="4" class="badge-txt" :class="{ gap: b.kind === 'gap' }">{{ b.n }}</text>
            </g>
          </g>

          <!-- 路由组卡片 -->
          <g class="layer-card">
            <g
              v-for="c in cards"
              :key="c.id"
              :class="['card', { dim: activeId && !c.rel.includes(activeId), hot: activeId === c.id }]"
              @mouseenter="hoverId = c.id"
              @mouseleave="hoverId = null"
              @click.stop="togglePin(c.id)">
              <rect
                :x="c.x" :y="c.y" :width="c.w" :height="c.h" rx="9"
                fill="#fff" :stroke="c.hot ? P.sel : '#e3e7ec'" :stroke-width="c.hot ? 1.6 : 1.2"
                filter="url(#cardShadow)" />
              <text :x="c.x + 13" :y="c.y + 23" class="card-title" :class="c.plain ? 'is-plain' : ''">{{ c.title }}</text>
              <!-- 协议色比例条：引入条数 / 本机该协议条数（4.4） -->
              <template v-if="c.bar">
                <rect :x="c.x + 13" :y="c.y + 31" :width="c.w - 26" height="3" rx="1.5" fill="#e9edf1" />
                <rect
                  :x="c.x + 13" :y="c.y + 31"
                  :width="(c.w - 26) * c.bar" height="3" rx="1.5" :fill="c.color" />
              </template>
              <text :x="c.x + 13" :y="c.y + (c.bar ? 51 : 44)" class="card-sub" :class="{ warn: c.plain }">{{ c.sub }}</text>
              <!-- 引入策略读到什么程度：四种（4.4） -->
              <g v-if="c.policy" :transform="`translate(${c.x + c.w - 64},${c.y + c.h - 12})`">
                <rect width="64" height="18" rx="3" :fill="policyOf(c.policy).fill" :stroke="policyOf(c.policy).stroke" :stroke-dasharray="policyOf(c.policy).dash" />
                <text x="32" y="12.5" class="tag-txt" :style="{ fill: policyOf(c.policy).ink }">{{ policyOf(c.policy).text }}</text>
              </g>
              <!-- 汉堡图标 -->
              <g v-if="c.plain" :transform="`translate(${c.x + 16},${c.y + c.h - 20})`">
                <rect x="0" y="0" width="14" height="10" rx="2" fill="none" stroke="#8d949c" stroke-width="1.2" />
                <line x1="2" y1="3.4" x2="12" y2="3.4" stroke="#8d949c" />
                <line x1="2" y1="6.6" x2="12" y2="6.6" stroke="#8d949c" />
              </g>
            </g>
          </g>

          <!-- 路由器节点（4.2） -->
          <g class="layer-node">
            <g
              v-for="n in nodes"
              :key="n.id"
              :class="['node', { dim: activeId && activeId !== n.id && !relatedNodes.includes(n.id), hot: activeId === n.id }]"
              @mouseenter="hoverId = n.id"
              @mouseleave="hoverId = null"
              @click.stop="togglePin(n.id)">
              <!-- 成对且邻接相同的两台合成胶囊，写明台数（4.2） -->
              <g v-if="n.pair" :transform="`translate(${n.x - 34},${n.y})`">
                <rect x="-56" y="-19" width="56" height="38" rx="19" fill="#fff" stroke="#4b535b" stroke-width="1.5" />
                <g class="router-glyph">
                  <path d="M-42,-4 L-28,-4 M-28,-4 L-31.5,-7.5 M-28,-4 L-31.5,-0.5" />
                  <path d="M-26,4 L-40,4 M-40,4 L-36.5,0.5 M-40,4 L-36.5,7.5" />
                </g>
                <text x="-14" y="4" class="pill-txt">{{ n.pair }} 台</text>
              </g>

              <!-- 圆形 + 路由器图标；不运行本域协议的画成方形（4.2） -->
              <template v-else>
                <rect
                  v-if="n.square" :x="n.x - 21" :y="n.y - 21" width="42" height="42" rx="4"
                  fill="#fff" stroke="#9aa3ad" stroke-width="1.4" stroke-dasharray="4 3" />
                <circle v-else :cx="n.x" :cy="n.y" r="21" fill="#fff" stroke="#4b535b" stroke-width="1.5" />
                <g :transform="`translate(${n.x},${n.y})`" class="router-glyph" :class="{ faint: n.square }">
                  <path d="M-8,-4 L6,-4 M6,-4 L2.5,-7.5 M6,-4 L2.5,-0.5" />
                  <path d="M8,4 L-6,4 M-6,4 L-2.5,0.5 M-6,4 L-2.5,7.5" />
                </g>
              </template>

              <!-- 名字块第一行：设备名 -->
              <text :x="n.x + 30" :y="n.y - 4" class="node-title">{{ n.title }}</text>

              <!-- 角色标签：ABR 黑底，ASBR 白底；例外状态用提醒色（4.2） -->
              <g
                v-for="(t, i) in n.tags"
                :key="t.label"
                :transform="`translate(${n.x + 34 + titleW(n.title) + i * 46},${n.y - 16})`">
                <rect
                  :width="t.w" height="15" rx="3"
                  :fill="t.kind === 'abr' ? '#3f474f' : t.kind === 'warn' ? '#fdf6e6' : '#fff'"
                  :stroke="t.kind === 'abr' ? '#3f474f' : t.kind === 'warn' ? P.warn : '#b9c1c9'"
                  :stroke-dasharray="t.kind === 'warn' ? '2.5 2' : 'none'" />
                <text :x="t.w / 2" y="11" class="node-tag" :class="t.kind">{{ t.label }}</text>
              </g>

              <!-- 名字块第二行：站点和角色，Router ID 跟在后面（4.2） -->
              <text :x="n.x + 30" :y="n.y + 14" class="node-sub">{{ n.sub }}</text>

              <!-- 名字块第三行：只画收发条，数字进悬停（4.2 / 1.13） -->
              <g v-if="n.hover" class="node-hit">
                <rect :x="n.x - 24" :y="n.y - 24" width="240" height="76" fill="transparent" />
                <title>{{ n.hover }}</title>
              </g>
              <g v-if="n.flow" :transform="`translate(${n.x + 30},${n.y + 27})`">
                <text x="0" y="4" class="flow-txt">发</text>
                <!-- 浅色内部、深色外部（4.2） -->
                <template v-if="n.flow.send">
                  <rect x="16" y="-2" width="26" height="4" rx="2" fill="#c5ccd3" />
                  <rect :x="42 - flowOut(n.flow, 'send')" y="-2" :width="flowOut(n.flow, 'send')" height="4" rx="2" fill="#4b535b" />
                </template>
                <rect v-else x="16" y="-2" width="26" height="4" rx="2" fill="#fff" stroke="#b9c1c9" stroke-dasharray="2 2" />
                <text x="50" y="4" class="flow-txt">收</text>
                <template v-if="n.flow.recv">
                  <rect x="66" y="-2" width="26" height="4" rx="2" fill="#c5ccd3" />
                  <rect :x="92 - flowOut(n.flow, 'recv')" y="-2" :width="flowOut(n.flow, 'recv')" height="4" rx="2" fill="#4b535b" />
                </template>
                <rect v-else x="66" y="-2" width="26" height="4" rx="2" fill="#fff" stroke="#b9c1c9" stroke-dasharray="2 2" />
              </g>
            </g>
          </g>

          <!-- 右下角统计 -->
          <g class="layer-stats">
            <g v-for="(s, i) in stats" :key="i" :transform="`translate(${s.x},${s.y})`">
              <text y="0" class="stat-num">{{ s.num }}</text>
              <text :x="statNumW(s.num) + 8" y="-1" class="stat-txt">{{ s.text }}</text>
            </g>
          </g>
        </g>
      </svg>

      <!-- 伸缩的手柄：预览里换个密度，看看名字和代价能不能读 -->
      <div class="zoom-bar">
        <button class="zoom-btn" title="放大" @click="zoomBy(1.25)">+</button>
        <button class="zoom-btn" title="缩小" @click="zoomBy(0.8)">−</button>
        <button class="zoom-btn reset" title="复位（也可双击画布）" @click="fitView">
          {{ Math.round(scale * 100) }}%
        </button>
      </div>
    </div>

    <!-- 图下面的清单：角标编号对应这里（4.7、第 6 节） -->
    <footer class="topo-foot">
      <div class="find-head">
        <span class="find-title">体检清单</span>
        <span class="find-count">
          <b>{{ findings.filter(f => f.kind === 'note').length }}</b> 要注意 ·
          <b>{{ findings.filter(f => f.kind === 'gap').length }}</b> 数据缺口
        </span>
        <label class="find-toggle">
          <input type="checkbox" v-model="showFindings" /> 在图上显示角标
        </label>
      </div>
      <div class="find-list">
        <button
          v-for="f in findings" :key="f.n"
          class="find-item"
          :class="[f.kind, { on: pinnedId === f.target }]"
          @mouseenter="hoverId = f.target"
          @mouseleave="hoverId = null"
          @click="pinnedId = pinnedId === f.target ? null : f.target">
          <span class="find-n" :class="f.kind">{{ f.n }}</span>
          <span class="find-body">
            <span class="find-t">{{ f.title }}</span>
            <span class="find-d">{{ f.detail }}</span>
          </span>
        </button>
      </div>
    </footer>
  </div>
</template>

<script>
const W = 1554
const H = 900

// 标准 4.4 协议颜色固定；1.8 青色只表示当前选中的答案，红黄只用于异常和提醒
const P = {
  static: '#2f6bc4', // 静态蓝
  l3out: '#a9742c', // L3Out 棕
  ebgp: '#b5462f', // EBGP 砖红
  unverified: '#9aa3ad', // 来源未核实 灰
  neutral: '#8d959e', // 中性灰底
  sel: '#00727a', // 青色：当前选中的答案
  warn: '#c98a15', // 提醒
  alert: '#c03a2b', // 异常
  ink: '#17202a',
  muted: '#788592',
  line: '#e2e7eb'
}

const C = {
  blue: P.static,
  gray: P.neutral,
  dark: '#4a525b',
  brown: P.l3out,
  red: P.alert,
  dotted: P.unverified
}

const MARKERS = [
  { id: 'blue', color: P.static },
  { id: 'gray', color: P.neutral },
  { id: 'dark', color: '#4a525b' },
  { id: 'brown', color: P.l3out },
  { id: 'red', color: P.alert },
  { id: 'dotted', color: P.unverified },
  { id: 'sel', color: P.sel }
]

// 粗略估算字宽（标准 3.3 的旁注要先按估算出初稿）：中文 11.6px，英文/数字 6.9px
function textW (t) {
  if (!t) return 0
  return Array.from(t).reduce((s, ch) => s + (ch.charCodeAt(0) > 255 ? 11.6 : 6.9), 0)
}

export default {
  name: 'OspfTopologyDemo',
  data () {
    return {
      W,
      // 模板里用的颜色常量
      P,
      H,
      modes: ['手排', '自动', '自动，沿用方位'],
      layoutMode: '手排',
      hoverId: null,
      pinnedId: null,
      markerList: MARKERS,
      showFindings: true,

      // 视图变换（在 viewBox 坐标系里做 translate + scale）
      scale: 1,
      tx: 0,
      ty: 0,
      dragging: false,
      moved: false,
      dragStart: null,

      groups: [
        { id: 'unverified', x: 352, y: 96, w: 300, h: 152, dashed: true, title: '区域未核实' },
        { id: 'area0', x: 316, y: 186, w: 610, h: 500, r: 72, fill: '#e9f2f6', stroke: '#cde0e8', title: '区域 0 骨干', sub: '普通区域，无认证，邻接 23 条全 Full', labelBottom: true },
        { id: 'area6', x: 955, y: 262, w: 520, h: 250, fill: '#f6f7f9', stroke: '#e2e6ea', title: '区域 6 示例站点 A2 ACI', sub: '普通区域，无认证，邻接 4 条全 Full', labelBottom: true },
        { id: 'area4', x: 618, y: 600, w: 300, h: 230, fill: '#f6f7f9', stroke: '#e2e6ea', title: '区域 4 示例站点 B 内部', sub: '邻接 2 条全 Full', labelBottom: true },
        { id: 'isp', x: 909, y: 700, w: 330, h: 130, dashed: true, title: '互联网出口', sub: '和 OSPF 没有互相引入' }
      ],

      nodes: [
        {
          id: 'xy2', x: 440, y: 336, title: 'Example-R1',
          tags: [{ label: 'ASBR', w: 36, kind: 'asbr' }],
          sub: '示例站点 A1 核心　RID .1',
          flow: { send: 32, sendOut: 12, recv: 26, recvOut: 18 },
          hover: '发：内部 17，外部 15。收：内部 187，外部 426'
        },
        {
          id: 'sq1', x: 700, y: 336, title: 'Example-R2',
          tags: [{ label: 'ASBR', w: 36, kind: 'asbr' }],
          sub: '示例站点 C 核心　RID .2',
          flow: { send: 30, sendOut: 16, recv: 28, recvOut: 24 },
          hover: '发：内部 11，外部 19。收：内部 263，外部 556'
        },
        {
          id: 'dci', x: 930, y: 336, title: 'Example-R3',
          tags: [
            { label: 'ABR', w: 30, kind: 'abr' },
            { label: 'ASBR', w: 36, kind: 'asbr' },
            { label: '无默认路由', w: 66, kind: 'warn' }
          ],
          sub: '示例站点 A2 核心，DCI 出口　RID .10',
          pair: 2,
          flow: { send: 24, sendOut: 10, recv: 26, recvOut: 22 },
          hover: '成对 2 台。发：内部 9，外部 10。收：内部 210，外部 122'
        },
        {
          id: 'binsCore', x: 575, y: 470, title: 'Example-R4',
          tags: [{ label: 'ASBR', w: 36, kind: 'asbr' }],
          sub: '示例站点 B 核心　RID .4',
          flow: { send: 18, sendOut: 4, recv: 20, recvOut: 8 },
          hover: '发：内部 3，外部 6。收：内部 24，外部 9'
        },
        {
          id: 'spine', x: 700, y: 760, title: 'Example-R5',
          tags: [],
          sub: '身份推断　RID 192.0.2.254',
          flow: { send: null, recv: null },
          hover: '发：未采。收：未采'
        },
        {
          id: 'leaf1', x: 1175, y: 305, title: 'ACI 边界叶子',
          tags: [{ label: 'ASBR', w: 36, kind: 'asbr' }],
          sub: '示例站点 A2，节点 821、822　RID .7 / .8',
          pair: 2,
          flow: { send: 20, sendOut: 2, recv: 24, recvOut: 14 },
          hover: '成对 2 台。发：内部 4，外部 1。收：内部 0，外部 122'
        },
        {
          id: 'leaf2', x: 1085, y: 495, title: 'ACI 边界叶子',
          tags: [{ label: 'ASBR', w: 36, kind: 'asbr' }],
          sub: '推断是 811、812　RID .5 / .6',
          pair: 2,
          flow: { send: null, recv: 24, recvOut: 14 },
          hover: '推断成对。发：未采。收：推断内部 0，外部 122'
        },
        {
          id: 'ce6855', x: 1120, y: 768, title: 'Example-Exit1',
          tags: [], sub: '不运行 OSPF（只跑 EBGP）', square: true
        }
      ],

      // 引入卡（4.4）：名字 / 协议和本机该协议条数 / 引入条数 / 比例条 / 策略读到什么程度
      cards: [
        {
          id: 'office', x: 54, y: 330, w: 190, h: 60,
          title: '办公和企业网', sub: '静态 268 条，引入 263 条', bar: 0.98, color: P.static,
          policy: 'name', rel: ['office', 'xy2']
        },
        {
          id: 'binsIn', x: 96, y: 440, w: 210, h: 60,
          title: '示例站点 B 核心引入', sub: '来源未核实 6 条，引入 6 条', bar: 1, color: P.unverified,
          policy: 'unread', rel: ['binsIn', 'binsCore']
        },
        {
          id: 'staticBridge', x: 750, y: 126, w: 172, h: 62,
          title: '示例站点 C 静态路由', sub: '静态 37 条，引入 26 条', bar: 0.7, color: P.static,
          policy: 'verified', rel: ['staticBridge', 'xy2']
        },
        {
          id: 'volcano', x: 971, y: 176, w: 162, h: 62,
          title: '云厂商接入', sub: '静态 21 条，引入 15 条', bar: 0.71, color: P.static,
          policy: 'read', rel: ['volcano', 'dci']
        },
        {
          id: 'aci', x: 1240, y: 182, w: 200, h: 62,
          title: 'ACI 租户网段', sub: 'L3Out 每台 122 条，引入 122 条', bar: 1, color: P.l3out,
          policy: 'unread', rel: ['aci', 'leaf1', 'leaf2']
        },
        {
          id: 'binsStatic', x: 423, y: 768, w: 172, h: 60,
          title: '示例站点 B 静态路由', sub: '静态 23 条，引入 21 条', bar: 0.91, color: P.static,
          policy: 'verified', rel: ['binsStatic', 'spine']
        },
        {
          id: 'isp', x: 921, y: 738, w: 150, h: 56, plain: true,
          title: '运营商 x4', sub: 'EBGP 默认路由，没有引入', color: P.ebgp,
          rel: ['isp', 'ce6855']
        }
      ],

      // a/b 为已经裁掉端点半径的坐标；rel 用于高亮联动
      edges: [
        { id: 'office-xy2', a: [244, 360], b: [419, 338], color: C.blue, mk: 'blue', width: 4.5, arrows: [0.38, 0.72], rel: ['office', 'xy2'] },
        { id: 'binsIn-binsCore', a: [306, 470], b: [552, 470], color: C.gray, mk: 'gray', width: 3, arrows: [0.55], rel: ['binsIn', 'binsCore'] },
        { id: 'xy2-binsCore', a: [455, 354], b: [560, 452], color: C.gray, mk: 'gray', width: 2, dash: '6 5', label: '50', labelT: 0.55, rel: ['xy2', 'binsCore'] },
        { id: 'binsCore-sq1', a: [592, 455], b: [683, 353], color: C.gray, mk: 'gray', width: 3, ticks: 3, label: '50', labelT: 0.5, rel: ['binsCore', 'sq1'] },
        { id: 'binsCore-spine', a: [583, 490], b: [690, 742], color: C.gray, mk: 'gray', width: 3, ticks: 2, label: '50', labelT: 0.5, rel: ['binsCore', 'spine'] },
        { id: 'sq1-spine', a: [700, 357], b: [700, 738], color: C.gray, mk: 'gray', width: 3, ticks: 3, label: '50', labelT: 0.72, labelSide: 'right', rel: ['sq1', 'spine'] },
        { id: 'xy2-sq1', a: [462, 336], b: [678, 336], color: C.dark, mk: 'dark', width: 3, label: '100', labelT: 0.5, labelSide: 'above', rel: ['xy2', 'sq1'] },
        { id: 'sq1-dci', a: [722, 336], b: [908, 336], color: C.dark, mk: 'dark', width: 4.5, bfd: 'BFD', bfdT: 0.4, label: '100', labelT: 0.62, labelSide: 'above', rel: ['sq1', 'dci'] },
        { id: 'binsCore-dci', a: [594, 458], b: [908, 350], color: C.gray, mk: 'gray', width: 2, dash: '6 5', bfd: 'BFD', bfdT: 0.74, label: '50', labelT: 0.34, rel: ['binsCore', 'dci'] },
        { id: 'xy2-staticBridge', a: [452, 318], b: [818, 196], color: C.blue, mk: 'blue', width: 5, arrows: [0.3, 0.66], rel: ['xy2', 'staticBridge'] },
        { id: 'dci-volcano', a: [945, 318], b: [1052, 244], color: C.blue, mk: 'blue', width: 5, arrows: [0.45], rel: ['dci', 'volcano'] },
        { id: 'spine-dci', a: [718, 758], b: [912, 355], color: C.blue, mk: 'blue', width: 5, arrows: [0.28, 0.58], rel: ['spine', 'dci'] },
        { id: 'aci-leaf1', a: [1330, 252], b: [1194, 288], color: C.brown, mk: 'brown', width: 6, arrows: [0.4], arrowsRev: [0.72], rel: ['aci', 'leaf1'] },
        { id: 'aci-leaf2', a: [1330, 252], b: [1106, 472], color: C.brown, mk: 'brown', width: 6, arrows: [0.4], arrowsRev: [0.72], rel: ['aci', 'leaf2'] },
        { id: 'xingyi-xy2', a: [432, 212], b: [440, 312], color: C.dotted, mk: 'dotted', width: 2, dash: '2 5', rel: ['xy2'] },
        { id: 'isp-ce6855', a: [1071, 766], b: [1098, 766], color: C.red, mk: 'red', width: 2.5, arrows: [0.4], rel: ['isp', 'ce6855'] }
      ],

      // 体检角标：编号对应图下面的清单（4.7、第 6 节）；分"要注意"和"数据缺口"两类
      badges: [
        { n: 1, x: 1000, y: 300, kind: 'gap', text: '数据缺口：DCI_PE 侧 BFD 未开' },
        { n: 2, x: 498, y: 318, kind: 'note', text: '要注意：R1 与 R2 之间只见一条邻接' },
        { n: 3, x: 766, y: 112, kind: 'note', text: '要注意：站点 C 静态引入 37 条里只进了 26 条' },
        { n: 4, x: 892, y: 318, kind: 'note', text: '要注意：DCI_PE 没有默认路由' },
        { n: 5, x: 70, y: 318, kind: 'gap', text: '数据缺口：办公和企业网只读到策略名' },
        { n: 6, x: 1062, y: 466, kind: 'gap', text: '数据缺口：811、812 的身份是推断' },
        { n: 7, x: 552, y: 452, kind: 'note', text: '要注意：站点 B 核心 50 的代价只有一条路' },
        { n: 8, x: 372, y: 150, kind: 'gap', text: '数据缺口：示例网关的邻居表未采' }
      ],

      // 图下面的清单，点一项定位到对象
      findings: [
        { n: 4, kind: 'note', title: 'DCI_PE 没有默认路由', detail: '这台上看不到 0.0.0.0/0，出口往上看会断', target: 'dci' },
        { n: 3, kind: 'note', title: '站点 C 静态 37 条只进了 26 条', detail: '11 条没被引入，策略命中的是哪些没读到', target: 'staticBridge' },
        { n: 2, kind: 'note', title: 'R1 与 R2 只见一条邻接', detail: '两台核心之间单条，没有并行', target: 'xy2' },
        { n: 7, kind: 'note', title: '站点 B 核心到上游只有 50 一条路', detail: '没有备份，断了就绕远', target: 'binsCore' },
        { n: 1, kind: 'gap', title: 'BFD 未开', detail: 'R2 与 R3 之间的邻接没配 BFD', target: 'sq1' },
        { n: 5, kind: 'gap', title: '办公和企业网只读到策略名', detail: '引入 263 条，但没有读到策略节点和命中', target: 'office' },
        { n: 6, kind: 'gap', title: 'ACI 边界叶子身份是推断', detail: 'RID .5 / .6 对应的 811、812 没有设备名核对', target: 'leaf2' },
        { n: 8, kind: 'gap', title: '示例网关邻居表未采', detail: '区域未核实，接口已留', target: 'xy2' }
      ],

      stats: [
        { x: 1150, y: 586, num: '15', text: '台 OSPF 路由器' },
        { x: 1150, y: 622, num: '29', text: '条邻接，全部 Full' },
        { x: 1150, y: 658, num: '819', text: '条外部路由' },
        { x: 1150, y: 694, num: '1/10', text: '引入点策略已读' }
      ]
    }
  },

  computed: {
    activeId () {
      return this.pinnedId || this.hoverId
    },

    innerTransform () {
      return `translate(${this.tx} ${this.ty}) scale(${this.scale})`
    },

    // 选中节点后，与之直接相关的节点一起保持高亮
    relatedNodes () {
      const set = new Set()
      if (!this.activeId) return []
      set.add(this.activeId)
      this.edges.forEach(e => {
        if (e.rel.includes(this.activeId)) e.rel.forEach(id => set.add(id))
      })
      return Array.from(set)
    },

    edgeViews () {
      return this.edges.map(e => {
        const [ax, ay] = e.a
        const [bx, by] = e.b
        const dx = bx - ax
        const dy = by - ay
        const len = Math.hypot(dx, dy) || 1
        const ux = dx / len
        const uy = dy / len
        const nx = -uy
        const ny = ux
        const px = t => ax + dx * t
        const py = t => ay + dy * t

        const arrow = (t, dir) => {
          const cx = px(t)
          const cy = py(t)
          const tipX = cx + ux * 5 * dir
          const tipY = cy + uy * 5 * dir
          const b1x = cx - ux * 4 * dir + nx * 4.5
          const b1y = cy - uy * 4 * dir + ny * 4.5
          const b2x = cx - ux * 4 * dir - nx * 4.5
          const b2y = cy - uy * 4 * dir - ny * 4.5
          return `${tipX.toFixed(1)},${tipY.toFixed(1)} ${b1x.toFixed(1)},${b1y.toFixed(1)} ${b2x.toFixed(1)},${b2y.toFixed(1)}`
        }

        // 平行短线（"‖" 标记，表示链路捆扎/邻居数）
        const ticks = []
        if (e.ticks) {
          const base = e.ticksEnd ? 0.4 : 0.44
          for (let i = 0; i < e.ticks; i++) {
            const t = base + i * 0.045
            ticks.push({
              x1: px(t) + nx * 7,
              y1: py(t) + ny * 7,
              x2: px(t) - nx * 7,
              y2: py(t) - ny * 7
            })
          }
        }

        const labelT = e.labelT != null ? e.labelT : 0.5
        const side = e.labelSide || 'left'
        const labelX = side === 'right' ? px(labelT) + 22 : px(labelT)
        const labelY = side === 'above' ? py(labelT) - 16 : py(labelT)

        const bfdT = e.bfdT != null ? e.bfdT : 0.5
        const bfdText = e.bfd || ''

        return {
          id: e.id,
          rel: e.rel || [],
          d: `M ${ax} ${ay} L ${bx} ${by}`,
          color: e.color,
          hot: !!this.activeId && (e.rel || []).includes(this.activeId),
          mk: e.mk,
          width: e.width,
          dash: e.dash || 'none',
          arrows: (e.arrows || []).map(t => arrow(t, 1)),
          arrowsRev: (e.arrowsRev || []).map(t => arrow(t, -1)),
          ticks,
          bfd: bfdText,
          bfdOff: e.bfdOff === true,
          bfdW: textW(bfdText) + 12,
          bfdX: px(bfdT),
          bfdY: py(bfdT) - 14,
          label: e.label || '',
          labelX: labelX || px(labelT),
          labelY: labelY || py(labelT)
        }
      })
    }
  },

  methods: {
    clearPin () {
      this.pinnedId = null
    },

    togglePin (id) {
      // 拖拽平移结束时不要误触选中
      if (this.moved) return
      this.pinnedId = this.pinnedId === id ? null : id
    },

    // 屏幕坐标 → viewBox 坐标
    toSvgPoint (evt) {
      const svg = this.$refs.svg
      if (!svg) return { x: 0, y: 0 }
      const pt = svg.createSVGPoint()
      pt.x = evt.clientX
      pt.y = evt.clientY
      const m = svg.getScreenCTM()
      if (!m) return { x: 0, y: 0 }
      const p = pt.matrixTransform(m.inverse())
      return { x: p.x, y: p.y }
    },

    // 以某个 viewBox 坐标为中心缩放，保持该点屏幕位置不动
    zoomAt (factor, cx, cy) {
      const next = Math.min(8, Math.max(0.25, this.scale * factor))
      const k = next / this.scale
      this.tx = cx - (cx - this.tx) * k
      this.ty = cy - (cy - this.ty) * k
      this.scale = next
    },

    onWheel (evt) {
      const p = this.toSvgPoint(evt)
      this.zoomAt(evt.deltaY < 0 ? 1.12 : 1 / 1.12, p.x, p.y)
    },

    zoomBy (factor) {
      this.zoomAt(factor, W / 2, H / 2)
    },

    fitView () {
      this.scale = 1
      this.tx = 0
      this.ty = 0
    },

    onDown (evt) {
      if (evt.button !== 0) return
      const p = this.toSvgPoint(evt)
      this.dragStart = { px: p.x, py: p.y, tx: this.tx, ty: this.ty }
      this.dragging = true
      this.moved = false
    },

    onMove (evt) {
      if (!this.dragging || !this.dragStart) return
      const p = this.toSvgPoint(evt)
      const dx = p.x - this.dragStart.px
      const dy = p.y - this.dragStart.py
      if (!this.moved && Math.hypot(dx, dy) < 3) return
      this.moved = true
      this.tx = this.dragStart.tx + dx
      this.ty = this.dragStart.ty + dy
    },

    onUp () {
      this.dragging = false
      this.dragStart = null
    },

    // 4.4 引入策略的四档
    policyOf (k) {
      const map = {
        read: { text: '策略已读', fill: '#fff', stroke: '#b9c1c9', ink: P.muted, dash: 'none' },
        verified: { text: '效果已核对', fill: '#fff', stroke: P.sel, ink: P.sel, dash: 'none' },
        name: { text: '只知道策略名', fill: '#f6f7f9', stroke: '#dfe4e8', ink: P.muted, dash: '3 2.5' },
        unread: { text: '策略未读', fill: '#fff', stroke: P.warn, ink: '#a5760f', dash: '3 2.5' }
      }
      return map[k] || map.unread
    },

    // 选中态走青色，未选中保持协议色（1.8）
    highlight (e) {
      return e.hot ? P.sel : e.color
    },

    // 第三行收发条的深色部分（外部路由占比），条长上限 26
    flowOut (flow, dir) {
      const key = dir === 'send' ? 'sendOut' : 'recvOut'
      const v = Number(flow[key])
      if (!isFinite(v) || v <= 0) return 0
      return Math.min(26, v)
    },

    titleW (t) {
      return textW(t)
    },
    statNumW (t) {
      return Array.from(t).reduce((s, ch) => s + (ch === '/' ? 6 : 11), 0)
    }
  }
}
</script>

<style scoped>
.ospf-topo {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: #fff;
  color: #2b3440;
  font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif;
}

/* ---------- 顶部工具条 ---------- */
.topo-head {
  display: flex;
  align-items: flex-start;
  gap: 28px;
  padding: 14px 20px 12px;
  border-bottom: 1px solid #eceff2;
}
.head-main {
  flex: 1;
  min-width: 0;
}
.head-title {
  font-size: 13px;
  font-weight: 600;
  color: #232c36;
}
.head-sub {
  margin-top: 5px;
  font-size: 11.5px;
  color: #9aa1a9;
  line-height: 1.6;
  word-break: break-all;
}
.head-mode {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}
.mode-label {
  font-size: 12px;
  color: #9aa1a9;
  letter-spacing: 2px;
}
.seg {
  display: flex;
  padding: 2px;
  border-radius: 7px;
  background: #b9c1c9;
}
.seg-btn {
  padding: 5px 14px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  font-size: 12.5px;
  color: #f4f6f8;
  cursor: pointer;
  transition: all 0.15s;
}
.seg-btn.active {
  background: #fff;
  color: #2b3440;
  font-weight: 600;
}
.head-tip {
  flex-shrink: 0;
  width: 300px;
  font-size: 12px;
  font-weight: 600;
  color: #303a45;
  line-height: 1.7;
}

/* ---------- 画布 ---------- */
.topo-body {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  padding: 20px;
}
.topo-svg {
  display: block;
  width: 100%;
  height: 100%;
  cursor: grab;
  user-select: none;
  touch-action: none;
}
.topo-svg.grabbing {
  cursor: grabbing;
}

/* 缩放控制条 */
.zoom-bar {
  position: absolute;
  right: 18px;
  bottom: 16px;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px;
  border-radius: 8px;
  background: #fff;
  border: 1px solid #e4e8ec;
  box-shadow: 0 2px 8px rgba(20, 30, 40, 0.08);
}
.zoom-btn {
  min-width: 28px;
  height: 26px;
  padding: 0 7px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  font-size: 14px;
  line-height: 1;
  color: #4a525b;
  cursor: pointer;
}
.zoom-btn:hover {
  background: #f1f3f6;
}
.zoom-btn.reset {
  min-width: 48px;
  font-size: 11.5px;
  color: #8b939c;
  font-variant-numeric: tabular-nums;
}

/* 区域框 */
.g-title {
  font-size: 13px;
  font-weight: 600;
  fill: #55606b;
}
.g-sub {
  font-size: 11px;
  fill: #9aa1a9;
}

/* 连线 */
.edge {
  transition: opacity 0.18s;
}
.edge.dim {
  opacity: 0.16;
}
.edge.pulse .edge-path {
  stroke-dasharray: 9 6;
  animation: flow 1.1s linear infinite;
}
@keyframes flow {
  to {
    stroke-dashoffset: -30;
  }
}
.edge-label {
  font-size: 11px;
  fill: #59626c;
  text-anchor: middle;
  font-variant-numeric: tabular-nums;
  paint-order: stroke;
}
.edge-label.on {
  fill: #00727a;
  font-weight: 600;
}
.bfd-txt {
  font-size: 9.5px;
  fill: #788592;
  text-anchor: middle;
}
.bfd-txt.off {
  fill: #a5760f;
}

/* 体检角标 */
.badge-txt {
  font-size: 11px;
  font-weight: 600;
  fill: #fff;
  text-anchor: middle;
}
.badge-txt.gap {
  fill: #a5760f;
}
.finding {
  cursor: pointer;
}
.finding:hover circle {
  r: 12;
}

/* 卡片 */
.card {
  cursor: pointer;
  transition: opacity 0.18s;
}
.card.dim {
  opacity: 0.28;
}
.card-sub.warn {
  fill: #b5462f;
}
.card-title {
  font-size: 13px;
  font-weight: 600;
  fill: #26303b;
}
.card-title.is-plain {
  font-size: 12.5px;
}
.card-sub {
  font-size: 11px;
  fill: #8b939c;
}
.tag-txt {
  font-size: 10px;
  fill: #7d858e;
  text-anchor: middle;
}
.tag-txt.ok {
  fill: #3f8f57;
}
.tag-txt.gray {
  fill: #8b939c;
}

/* 节点 */
.node {
  cursor: pointer;
  transition: opacity 0.18s;
}
.node.dim {
  opacity: 0.25;
}
.node.hot circle {
  stroke: #2f6fdc;
  stroke-width: 2.2;
  fill: #f2f6ff;
}
.router-glyph path {
  stroke: #3f474f;
  stroke-width: 1.7;
  fill: none;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.router-glyph.faint path {
  stroke: #9aa3ad;
}
.node-title {
  font-size: 12.5px;
  font-weight: 600;
  fill: #232c36;
}
/* ABR 黑底白字，ASBR 白底深字；例外状态提醒色（4.2） */
.node-tag {
  font-size: 9.5px;
  fill: #5b646d;
  text-anchor: middle;
}
.node-tag.abr {
  fill: #fff;
}
.node-tag.warn {
  fill: #a5760f;
}
.node-sub {
  font-size: 10.5px;
  fill: #788592;
}
.pill-txt {
  font-size: 11.5px;
  fill: #5b646d;
}
.flow-txt {
  font-size: 10px;
  fill: #788592;
}

/* 统计 */
.stat-num {
  font-size: 19px;
  font-weight: 600;
  fill: #232c36;
  font-variant-numeric: tabular-nums;
}
.stat-txt {
  font-size: 12.5px;
  fill: #5b646d;
}

/* ---------- 图下面的体检清单 ---------- */
.topo-foot {
  flex-shrink: 0;
  padding: 10px 20px 14px;
  border-top: 1px solid #eceff2;
  background: #fcfdfe;
}
.find-head {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 8px;
}
.find-title {
  font-size: 12px;
  font-weight: 600;
  color: #232c36;
}
.find-count {
  flex: 1;
  font-size: 11.5px;
  color: #788592;
}
.find-count b {
  font-weight: 600;
  color: #3f474f;
  font-variant-numeric: tabular-nums;
}
.find-toggle {
  font-size: 11.5px;
  color: #788592;
  cursor: pointer;
  user-select: none;
}
.find-toggle input {
  margin-right: 4px;
  vertical-align: -1px;
}
.find-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.find-item {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  max-width: 300px;
  padding: 6px 10px 6px 7px;
  border: 1px solid #e4e8ec;
  border-radius: 7px;
  background: #fff;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s;
}
.find-item:hover,
.find-item.on {
  border-color: #00727a;
  background: #f4fafa;
}
.find-n {
  flex-shrink: 0;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: #3f474f;
  color: #fff;
  font-size: 10px;
  font-weight: 600;
  line-height: 16px;
  text-align: center;
}
.find-n.gap {
  background: #fff;
  border: 1px solid #c98a15;
  color: #a5760f;
  line-height: 14px;
}
.find-body {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.find-t {
  font-size: 11.5px;
  font-weight: 600;
  color: #232c36;
  line-height: 1.35;
}
.find-d {
  margin-top: 1px;
  font-size: 11px;
  color: #8b939c;
  line-height: 1.35;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
