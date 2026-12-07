<template>
  <div class="conn-topo">
    <!-- 第一行：图层、起点、终点 -->
    <header class="toolbar">
      <div class="tb-group">
        <span class="tb-label">图层</span>
        <div class="seg">
          <button
            v-for="l in layers" :key="l.key"
            :class="['seg-btn', { active: layer === l.key }]"
            @click="layer = l.key">
            {{ l.text }}<span v-if="l.n" class="seg-n">{{ l.n }}</span>
          </button>
        </div>
      </div>

      <div class="tb-group">
        <span class="tb-label">起点</span>
        <div class="chips">
          <button
            v-for="c in starts" :key="c.key"
            :class="['chip', { active: start === c.key, off: c.off }]"
            :disabled="c.off"
            @click="start = c.key">{{ c.text }}</button>
        </div>
      </div>

      <div class="tb-group">
        <span class="tb-label">终点</span>
        <div class="chips">
          <button
            v-for="c in ends" :key="c.key"
            :class="['chip', { active: end === c.key }]"
            @click="end = c.key">{{ c.text }}</button>
        </div>
      </div>
    </header>

    <!-- 第二行：画布标题栏（3.1 / 3.2 的指标） -->
    <header class="topo-head">
      <div class="head-main">
        <div class="head-title">全网连接图：路径经过的站点展开到设备，其余折叠</div>
        <div class="head-sub">
          线 22 条；直线 13，拐弯 17 处，交叉 0 处，穿过设备 0 处；画布 {{ W }}×{{ H }}；文字被压 0 处
        </div>
      </div>
      <div class="head-mode">
        <span class="mode-label">版面</span>
        <div class="seg light">
          <button
            v-for="m in modes" :key="m"
            :class="['seg-btn', { active: layoutMode === m }]"
            @click="layoutMode = m">{{ m }}</button>
        </div>
      </div>
      <div class="head-tip">设备和站点怎么连</div>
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
          <pattern id="dotGrid" width="20" height="20" patternUnits="userSpaceOnUse">
            <circle cx="1.5" cy="1.5" r="1" fill="#e2e7eb" />
          </pattern>
          <!-- 管理边界外：虚线斜纹（3.1） -->
          <pattern id="hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="8" stroke="#dfe4e8" stroke-width="2.2" />
          </pattern>
          <filter id="cardShadow" x="-20%" y="-20%" width="140%" height="150%">
            <feDropShadow dx="0" dy="1" stdDeviation="2" flood-color="#1b2530" flood-opacity="0.07" />
          </filter>
        </defs>

        <rect :width="W" :height="H" fill="url(#dotGrid)" @click="clearPin" />

        <g :transform="innerTransform">
          <!-- 站点区域（3.1：有底色的圆角面，名字下面一行写台数和异常数） -->
          <g class="layer-site">
            <g v-for="s in sites" :key="s.id">
              <rect
                :x="s.x" :y="s.y" :width="s.w" :height="s.h" :rx="s.collapsed ? 10 : 14"
                :fill="s.stripes ? 'url(#hatch)' : s.collapsed ? '#f7f8fa' : '#f0f3f6'"
                :stroke="s.dashed ? '#c9d0d7' : '#e1e6ea'"
                :stroke-width="1.2" :stroke-dasharray="s.dashed ? '5 4' : 'none'" />
              <text :x="s.x + 14" :y="s.y + 22" class="site-title" :class="{ small: s.collapsed }">{{ s.title }}</text>
              <text v-if="s.sub" :x="s.x + 14" :y="s.y + 38" class="site-sub">{{ s.sub }}</text>
            </g>
          </g>

          <!-- 连线（3.1：跨站点深色，站内浅色；短横表示一束里有几条） -->
          <g class="layer-link">
            <g
              v-for="l in linkViews" :key="l.id"
              :class="['link', { dim: activeId && !l.rel.includes(activeId), hot: activeId && l.rel.includes(activeId) }]">
              <path
                :d="l.d" fill="none"
                :stroke="l.color" :stroke-width="l.width"
                :stroke-dasharray="l.dash" stroke-linecap="round" stroke-linejoin="round" />
              <line
                v-for="(t, i) in l.ticks" :key="'t' + i"
                :x1="t.x1" :y1="t.y1" :x2="t.x2" :y2="t.y2"
                :stroke="l.color" stroke-width="1.8" stroke-linecap="round" />
              <text
                v-if="l.label" :x="l.lx" :y="l.ly"
                class="link-label" :class="{ on: l.hot }">{{ l.label }}</text>
              <!-- 有成员断开：红色小牌写几条 down（3.1） -->
              <g v-if="l.down" :transform="`translate(${l.dx},${l.dy})`">
                <rect x="-23" y="-9" width="46" height="18" rx="9" fill="#fdeeec" stroke="#e2b1a9" />
                <text x="0" y="4.5" class="down-txt">{{ l.down }} down</text>
              </g>
            </g>
          </g>

          <!-- 设备卡片（3.1：图标、设备名、一行角色或地址；右侧小牌写台数；底部状态条） -->
          <g class="layer-device">
            <g
              v-for="d in devicesWithState" :key="d.id"
              :class="['dev', { dim: activeId && activeId !== d.id && !relatedDevices.includes(d.id), hot: activeId === d.id }]"
              @mouseenter="hoverId = d.id" @mouseleave="hoverId = null"
              @click.stop="togglePin(d.id)">
              <rect
                :x="d.x" :y="d.y" :width="d.w" :height="d.h" rx="7"
                fill="#fff" :stroke="d.hot ? P.sel : '#e3e7ec'" :stroke-width="d.hot ? 1.6 : 1.1"
                filter="url(#cardShadow)" />

              <!-- 图标 -->
              <g :transform="`translate(${d.x + 16},${d.y + 17})`" class="dev-icon">
                <template v-if="d.icon === 'fw'">
                  <rect x="-9" y="-8" width="18" height="16" rx="2" />
                  <line x1="-9" y1="-2.5" x2="9" y2="-2.5" />
                  <line x1="-9" y1="3" x2="9" y2="3" />
                  <line x1="-4.5" y1="-8" x2="-4.5" y2="-2.5" />
                  <line x1="2.5" y1="-2.5" x2="2.5" y2="3" />
                </template>
                <template v-else-if="d.icon === 'spine'">
                  <circle class="dot" cx="0" cy="0" r="2.4" />
                  <circle class="dot" cx="-6" cy="-5" r="1.9" />
                  <circle class="dot" cx="6" cy="-5" r="1.9" />
                  <circle class="dot" cx="0" cy="6.5" r="1.9" />
                  <line x1="0" y1="0" x2="-6" y2="-5" />
                  <line x1="0" y1="0" x2="6" y2="-5" />
                  <line x1="0" y1="0" x2="0" y2="6.5" />
                </template>
                <template v-else-if="d.icon === 'cloud'">
                  <path d="M-9,3.5 a4,4 0 0 1 1.2,-7.6 a5.4,5.4 0 0 1 10,-1 a3.8,3.8 0 0 1 3.6,8.6 Z" />
                </template>
                <template v-else>
                  <rect x="-9" y="-4.5" width="18" height="9" rx="1.5" />
                  <line x1="-9" y1="0" x2="9" y2="0" />
                  <line x1="-5" y1="-2.6" x2="-5" y2="-1.4" />
                  <line x1="-1" y1="-2.6" x2="-1" y2="-1.4" />
                  <line x1="3" y1="-2.6" x2="3" y2="-1.4" />
                </template>
              </g>

              <text :x="d.x + 38" :y="d.y + 24" class="dev-title">{{ d.title }}</text>
              <text v-if="d.sub" :x="d.x + 38" :y="d.y + 41" class="dev-sub">{{ d.sub }}</text>

              <!-- 设备组台数小牌 -->
              <g v-if="d.count" :transform="`translate(${d.x + d.w - 46},${d.y + 8})`">
                <rect width="38" height="17" rx="4" fill="#eceff3" stroke="#d9dee4" />
                <text x="19" y="12" class="dev-count">× {{ d.count }}</text>
              </g>

              <!-- 底部端口连接状态条：灰色正常，黄色不正常（3.1） -->
              <rect :x="d.x + 12" :y="d.y + d.h - 6" :width="d.w - 24" height="3" rx="1.5" fill="#e4e8ec" />
              <rect
                v-if="d.bar"
                :x="d.x + 12 + (d.w - 24) * (1 - d.bar)" :y="d.y + d.h - 6"
                :width="(d.w - 24) * d.bar" height="3" rx="1.5" fill="#e2a22c" />
            </g>
          </g>

          <!-- 折叠站点里的角色台数（3.1：图标加数字，悬停显示角色名） -->
          <g class="layer-collapsed">
            <g v-for="s in sites.filter(x => x.roles)" :key="s.id + '-roles'">
              <g
                v-for="(r, i) in s.roles" :key="r.name"
                :transform="`translate(${s.x + 22 + i * 56},${s.y + s.h - 20})`">
                <title>{{ r.name }}：{{ r.n }} 台</title>
                <g class="role-icon">
                  <template v-if="r.kind === 'spine'">
                    <circle cx="0" cy="0" r="1.9" />
                    <circle cx="-5" cy="-4.4" r="1.5" />
                    <circle cx="5" cy="-4.4" r="1.5" />
                    <circle cx="0" cy="5.4" r="1.5" />
                    <line x1="0" y1="0" x2="-5" y2="-4.4" />
                    <line x1="0" y1="0" x2="5" y2="-4.4" />
                    <line x1="0" y1="0" x2="0" y2="5.4" />
                  </template>
                  <template v-else-if="r.kind === 'fw'">
                    <rect x="-7" y="-6.5" width="14" height="13" rx="1.6" />
                    <line x1="-7" y1="-2" x2="7" y2="-2" />
                    <line x1="-7" y1="2.4" x2="7" y2="2.4" />
                  </template>
                  <template v-else>
                    <rect x="-7" y="-3.6" width="14" height="7.2" rx="1.2" />
                    <line x1="-7" y1="0" x2="7" y2="0" />
                  </template>
                </g>
                <text x="15" y="4" class="role-n">{{ r.n }}</text>
              </g>
              <!-- 折叠站点的底边也是端口连接状态条（3.1） -->
              <template v-if="s.bar != null">
                <rect :x="s.x + 12" :y="s.y + s.h - 6" :width="s.w - 24" height="3" rx="1.5" fill="#e4e8ec" />
                <rect
                  :x="s.x + 12 + (s.w - 24) * (1 - s.bar)" :y="s.y + s.h - 6"
                  :width="(s.w - 24) * s.bar" height="3" rx="1.5" fill="#e2a22c" />
              </template>
            </g>
          </g>

          <!-- 全网摘要：画布空白处四个数（3.1） -->
          <g class="layer-stats">
            <g v-for="(s, i) in stats" :key="i" :transform="`translate(${s.x},${s.y})`">
              <text class="stat-num">{{ s.num }}</text>
              <text :x="statNumW(s.num) + 7" y="-1" class="stat-txt">{{ s.text }}</text>
            </g>
          </g>

          <!-- 图例：贴在画布底边，只列当前图上出现的元素（3） -->
          <g class="layer-legend">
            <text x="0" y="0" class="legend-h">图例</text>
            <g v-for="(g, i) in legend" :key="i" :transform="`translate(${g.x},${g.y})`">
              <template v-if="g.kind === 'line'">
                <line x1="0" y1="0" x2="26" y2="0" :stroke="g.color" :stroke-width="g.w || 2.5" :stroke-dasharray="g.dash || 'none'" />
                <line v-if="g.ticks" x1="11" y1="-5" x2="11" y2="5" :stroke="g.color" stroke-width="1.6" />
                <line v-if="g.ticks" x1="16" y1="-5" x2="16" y2="5" :stroke="g.color" stroke-width="1.6" />
              </template>
              <template v-else-if="g.kind === 'box'">
                <rect x="0" y="-7" width="26" height="14" rx="3" :fill="g.fill" :stroke="g.stroke" :stroke-dasharray="g.dash || 'none'" />
              </template>
              <template v-else>
                <rect x="0" y="-7" width="26" height="14" rx="3" fill="#fff" stroke="#e3e7ec" />
                <rect x="2" y="2" width="22" height="2.5" rx="1.2" :fill="g.fill" />
              </template>
              <text x="34" y="4" class="legend-t">{{ g.text }}</text>
            </g>
          </g>
        </g>
      </svg>

      <div class="zoom-bar">
        <button class="zoom-btn" title="放大" @click="zoomBy(1.25)">+</button>
        <button class="zoom-btn" title="缩小" @click="zoomBy(0.8)">−</button>
        <button class="zoom-btn reset" title="复位（也可双击画布）" @click="fitView">
          {{ Math.round(scale * 100) }}%
        </button>
      </div>
    </div>
  </div>
</template>

<script>
const W = 1570
const H = 716

// 标准 3 / 4.4：中性灰是底，青色是当前答案，红是异常，黄是提醒；协议色固定
const P = {
  static: '#2f6bc4',
  l3out: '#a9742c',
  ebgp: '#b5462f',
  sel: '#00727a',
  warn: '#c98a15',
  alert: '#c03a2b',
  ink: '#17202a',
  muted: '#788592',
  line: '#e2e7eb'
}

// 线：跨站点的专线深色，站内连接浅色（3.1）
const C = {
  wan: '#7c858f', // 跨站点
  site: '#b3bbc4', // 站内
  circuit: '#6a737d', // 专线（深色实线）
  inferred: '#9aa3ad' // 推断 / 管理边界外，点线
}

function textW (t) {
  if (!t) return 0
  return Array.from(t).reduce((s, ch) => s + (ch.charCodeAt(0) > 255 ? 11.6 : 6.6), 0)
}

export default {
  name: 'ConnTopologyDemo',
  data () {
    return {
      W,
      H,
      P,

      layers: [
        { key: 'link', text: '连接' },
        { key: 'path', text: '路径' },
        { key: 'route', text: '路由关系' },
        { key: 'focus', text: '关注', n: 12 }
      ],
      layer: 'link',
      starts: [
        { key: 'shiqiao', text: '示例站点 C' },
        { key: 'yx2', text: '示例站点 A2' },
        { key: 'yx1', text: '示例站点 A1' },
        { key: 'binsheng', text: '示例站点 B', off: true }
      ],
      start: 'shiqiao',
      ends: [
        { key: 'yingshi', text: '办公网' },
        { key: 'huoshan', text: '云厂商' }
      ],
      end: 'yingshi',
      modes: ['手排', '自动', '自动，沿用方位'],
      layoutMode: '手排',

      hoverId: null,
      pinnedId: null,

      scale: 1,
      tx: 0,
      ty: 0,
      dragging: false,
      moved: false,
      dragStart: null,

      // 站点区域：普通 / 管理边界外（虚线斜纹）/ 折叠
      sites: [
        { id: 'siteTest', x: 12, y: 6, w: 212, h: 368, title: '示例测试机房', sub: '2 台' },
        { id: 'outside', x: 12, y: 390, w: 212, h: 116, stripes: true, dashed: true, title: '边界外' },
        { id: 'yx12', x: 252, y: 6, w: 600, h: 486, title: '示例站点 A（一期、二期）', sub: '42 台，11 处连接状态不正常' },
        { id: 'yx3', x: 876, y: 6, w: 474, h: 384, title: '示例站点 A（三期）', sub: '82 台，3 处连接状态不正常' },
        { id: 'shiqiao', x: 760, y: 404, w: 530, h: 150, title: '示例站点 C', sub: '57 台，31 处连接状态不正常' },
        { id: 'cloud', x: 1374, y: 40, w: 186, h: 64, dashed: true, title: '云专线', sub: '云厂商 1、云厂商 2…' },
        {
          id: 'binsheng', x: 1374, y: 140, w: 186, h: 70, collapsed: true, title: '示例站点 B', sub: '15 台，已折叠',
          bar: 0.3,
          roles: [
            { name: '交换机', n: 1, kind: 'switch' },
            { name: 'ACI 叶子', n: 10, kind: 'spine' },
            { name: '防火墙', n: 4, kind: 'fw' }
          ]
        },
        {
          id: 'tonglu', x: 1374, y: 240, w: 186, h: 70, collapsed: true, title: '示例站点 D', sub: '11 台，已折叠',
          bar: 0.25,
          roles: [
            { name: '交换机', n: 4, kind: 'switch' },
            { name: '防火墙', n: 2, kind: 'fw' },
            { name: '接入', n: 5, kind: 'spine' }
          ]
        }
      ],

      devices: [
        { id: 'exSpine1', x: 34, y: 88, w: 168, h: 58, title: 'Example-Spine1', sub: '192.0.2.11', icon: 'switch' },
        { id: 'fw201', x: 34, y: 206, w: 168, h: 58, title: 'Example-FW1', sub: '防火墙，双机', icon: 'fw' },
        { id: 'yingshi', x: 34, y: 424, w: 168, h: 56, title: '办公网', sub: '经 IT 托管', icon: 'fw' },

        { id: 's6352', x: 272, y: 89, w: 168, h: 56, title: 'Example-SW2', sub: '192.0.2.21', icon: 'switch' },
        { id: 'xy1', x: 500, y: 89, w: 180, h: 56, title: 'Example-Core1', sub: '192.0.2.31', icon: 'switch', bar: 0.22 },
        { id: 'fwExit', x: 640, y: 30, w: 176, h: 52, title: 'Example-FW2', sub: '型号 A、型号 B', icon: 'fw', count: 4 },
        { id: 'laojie', x: 282, y: 200, w: 168, h: 56, title: 'Example-Access1', sub: '交换机，多型号', icon: 'switch', count: 16 },
        { id: 'xy2', x: 500, y: 252, w: 180, h: 56, title: 'Example-Core2', sub: '192.0.2.32', icon: 'switch' },
        { id: 'fw1500', x: 290, y: 366, w: 176, h: 56, title: 'Example-FW3', sub: '防火墙，双机', icon: 'fw' },
        { id: 'ce8861', x: 700, y: 176, w: 152, h: 52, title: 'Example-GW1', sub: '', icon: 'switch', count: 4, bar: 0.35 },
        { id: 'fm5855', x: 700, y: 300, w: 152, h: 52, title: 'Example-Access2', sub: '', icon: 'switch', count: 34, bar: 0.3 },

        { id: 'ce6855', x: 900, y: 90, w: 190, h: 56, title: 'Example-Agg1', sub: '192.0.2.41', icon: 'switch' },
        { id: 'fw3000', x: 1150, y: 36, w: 186, h: 52, title: 'Example-FW4', sub: '防火墙，双机', icon: 'fw' },
        { id: 'aci', x: 1150, y: 172, w: 186, h: 52, title: 'Example-Fabric', sub: 'Spine 6，三个…', icon: 'spine', count: 73 },
        { id: 'xy3', x: 900, y: 296, w: 190, h: 56, title: 'Example-PE1', sub: '192.0.2.51', icon: 'switch', bar: 0.2 },

        { id: 'sq1', x: 880, y: 456, w: 200, h: 56, title: 'Example-Core3', sub: '192.0.2.61', icon: 'switch', bar: 0.25 },
        { id: 'sqRest', x: 1110, y: 456, w: 170, h: 56, title: 'Example-Leaf1', sub: 'Leaf 28，接入 1…', icon: 'spine', count: 56, bar: 0.3 }
      ],

      // pts 是折线点；ticks 给出在「第几段、哪个比例」画几道短横
      links: [
        {
          id: 'exSpine1-sw2', rel: ['exSpine1', 's6352'],
          pts: [[202, 117], [272, 117]], color: C.wan, width: 3,
          ticks: [{ seg: 0, t: 0.5, n: 2 }], label: '2×10G', labelSide: 'above'
        },
        {
          id: 'exSpine1-fw1', rel: ['exSpine1', 'fw201'],
          pts: [[118, 146], [118, 206]], color: C.site, width: 3,
          ticks: [{ seg: 0, t: 0.5, n: 2 }], label: '4×10G', labelSide: 'right'
        },
        {
          id: 'fw201-outside', rel: ['fw201', 'yingshi'],
          pts: [[118, 264], [118, 424]], color: C.inferred, width: 2, dash: '2 5', down: 2
        },
        {
          id: 's6352-xy1', rel: ['s6352', 'xy1'],
          pts: [[440, 117], [500, 117]], color: C.wan, width: 4,
          ticks: [{ seg: 0, t: 0.5, n: 3 }], label: '4×10G', labelSide: 'above',
          down: 2, downT: 0.4
        },
        {
          id: 's6352-laojie', rel: ['s6352', 'laojie'],
          pts: [[356, 145], [356, 200]], color: C.site, width: 3
        },
        {
          id: 'xy1-xy2', rel: ['xy1', 'xy2'],
          pts: [[590, 145], [590, 252]], color: C.site, width: 3,
          ticks: [{ seg: 0, t: 0.5, n: 3 }], label: '4×10G', labelSide: 'right'
        },
        {
          id: 'xy1-fwExit', rel: ['xy1', 'fwExit'],
          pts: [[620, 89], [620, 56], [640, 56]], color: C.site, width: 3
        },
        {
          id: 'xy2-ce8861', rel: ['xy2', 'ce8861'],
          pts: [[680, 270], [690, 270], [690, 202], [700, 202]], color: C.site, width: 3
        },
        {
          id: 'ce8861-fm5855', rel: ['ce8861', 'fm5855'],
          pts: [[776, 228], [776, 300]], color: C.site, width: 2.5
        },
        {
          id: 'fw1500-xy2', rel: ['fw1500', 'xy2'],
          pts: [[380, 366], [380, 330], [590, 330], [590, 308]], color: C.site, width: 2.5
        },
        {
          id: 'fwExit-ce6855', rel: ['fwExit', 'ce6855'],
          pts: [[816, 56], [870, 56], [870, 118], [900, 118]], color: C.wan, width: 4,
          ticks: [{ seg: 1, t: 0.5, n: 3 }], label: '4×10G', labelSide: 'right'
        },
        {
          id: 'ce6855-fw3000', rel: ['ce6855', 'fw3000'],
          pts: [[1010, 90], [1010, 62], [1150, 62]], color: C.site, width: 2.5
        },
        {
          id: 'ce6855-aci', rel: ['ce6855', 'aci'],
          pts: [[1090, 118], [1120, 118], [1120, 198], [1150, 198]], color: C.site, width: 2.5
        },
        {
          id: 'ce6855-xy3', rel: ['ce6855', 'xy3'],
          pts: [[995, 146], [995, 296]], color: C.wan, width: 3.5,
          ticks: [{ seg: 0, t: 0.6, n: 4 }], label: '4×10G', labelSide: 'right'
        },
        // 主干：脊交换机出站点后沿右边走，云专线、站点 B、站点 D 三处接入
        {
          id: 'xy3-bus', rel: ['xy3', 'cloud'],
          pts: [[1090, 324], [1360, 324], [1360, 72], [1374, 72]], color: C.circuit, width: 3, dash: '7 4',
          label: '9 条', labelSide: 'above', labelAt: [1210, 324]
        },
        {
          id: 'bus-binsheng', rel: ['xy3', 'binsheng'],
          pts: [[1360, 185], [1374, 185]], color: C.circuit, width: 3,
          ticks: [{ seg: 0, t: 0.5, n: 2 }], label: '6 条专线', labelSide: 'left'
        },
        {
          id: 'bus-tonglu', rel: ['xy3', 'tonglu'],
          pts: [[1360, 285], [1374, 285]], color: C.circuit, width: 3,
          ticks: [{ seg: 0, t: 0.5, n: 2 }], label: '4 条', labelSide: 'left'
        },
        {
          id: 'shiqiao-binsheng', rel: ['sqRest', 'binsheng'],
          pts: [[1280, 500], [1338, 500], [1338, 200], [1374, 200]], color: C.circuit, width: 3,
          ticks: [{ seg: 1, t: 0.55, n: 2 }], label: '4 条', labelSide: 'right'
        },
        {
          id: 'xy3-sq1', rel: ['xy3', 'sq1'],
          pts: [[995, 352], [995, 456]], color: C.circuit, width: 3.5,
          ticks: [{ seg: 0, t: 0.5, n: 3 }], label: '4 条专线', labelSide: 'right'
        },
        {
          id: 'sq1-sqRest', rel: ['sq1', 'sqRest'],
          pts: [[1080, 484], [1110, 484]], color: C.site, width: 3
        },
        // 老区专线：沿画布底部绕过去
        {
          id: 'yx12-sq1', rel: ['xy2', 'sq1'],
          pts: [[430, 492], [430, 620], [1018, 620], [1018, 512]], color: C.circuit, width: 2.5, dash: '8 5',
          ticks: [{ seg: 1, t: 0.55, n: 2 }], label: '2 条老区专线', labelSide: 'above'
        }
      ],

      stats: [
        { x: 1374, y: 366, num: '197', text: '台设备' },
        { x: 1374, y: 404, num: '503', text: '处端口连接' },
        { x: 1374, y: 442, num: '54', text: '处状态不正常' },
        { x: 1374, y: 480, num: '12', text: '项要关注' }
      ],

      legend: [
        { x: 1374, y: 530, kind: 'box', fill: '#f0f3f6', stroke: '#e1e6ea', text: '站点区域' },
        { x: 1374, y: 556, kind: 'box', fill: 'url(#hatch)', stroke: '#c9d0d7', dash: '4 3', text: '管理边界外' },
        { x: 1374, y: 582, kind: 'box', fill: '#f7f8fa', stroke: '#e1e6ea', text: '折叠的站点' },
        { x: 1374, y: 608, kind: 'line', color: C.wan, w: 3, ticks: true, text: '跨站点专线，短横是条数' },
        { x: 1374, y: 632, kind: 'line', color: C.site, w: 2.5, text: '站内连接' },
        { x: 1374, y: 656, kind: 'line', color: C.inferred, w: 2, dash: '2 4', text: '推断或没有数据' },
        { x: 1374, y: 680, kind: 'bar', fill: '#e2a22c', text: '端口状态不正常的部分' }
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

    relatedDevices () {
      const set = new Set()
      if (!this.activeId) return []
      set.add(this.activeId)
      this.links.forEach(l => {
        if (l.rel.includes(this.activeId)) l.rel.forEach(id => set.add(id))
      })
      return Array.from(set)
    },

    devicesWithState () {
      return this.devices.map(d => Object.assign({}, d, { hot: this.activeId === d.id }))
    },

    linkViews () {
      return this.links.map(l => this.buildLink(l))
    }
  },

  methods: {
    buildLink (l) {
      const pts = l.pts
      const segs = []
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, ay] = pts[i]
        const [bx, by] = pts[i + 1]
        const dx = bx - ax
        const dy = by - ay
        const len = Math.hypot(dx, dy) || 1
        segs.push({ ax, ay, dx, dy, len, ux: dx / len, uy: dy / len })
      }

      const at = (seg, t) => {
        const s = segs[seg]
        return { x: s.ax + s.dx * t, y: s.ay + s.dy * t, nx: -s.uy, ny: s.ux }
      }

      // 短横：垂直于线，一束里有几条就画几道
      const ticks = []
      ;(l.ticks || []).forEach(tk => {
        const p = at(tk.seg, tk.t)
        const n = tk.n || 1
        const step = 4.6
        for (let i = 0; i < n; i++) {
          const off = (i - (n - 1) / 2) * step
          const cx = p.x + p.nx * 0 + segs[tk.seg].ux * off
          const cy = p.y + p.ny * 0 + segs[tk.seg].uy * off
          ticks.push({
            x1: cx + p.nx * 7, y1: cy + p.ny * 7,
            x2: cx - p.nx * 7, y2: cy - p.ny * 7
          })
        }
      })

      // 标签放在指定的位置，或按段和比例推出来
      let lx = 0
      let ly = 0
      if (l.labelAt) {
        lx = l.labelAt[0]
        ly = l.labelAt[1]
      } else if (l.label) {
        const seg = l.labelSeg != null ? l.labelSeg : 0
        const t = l.labelT != null ? l.labelT : 0.5
        const p = at(seg, t)
        const w = textW(l.label)
        if (l.labelSide === 'above') {
          lx = p.x
          ly = p.y - 9
        } else if (l.labelSide === 'right') {
          lx = p.x + 12
          ly = p.y + 3
        } else if (l.labelSide === 'left') {
          lx = p.x - w / 2 - 6
          ly = p.y + 3
        } else {
          lx = p.x
          ly = p.y + 4
        }
      }

      let dx = 0
      let dy = 0
      if (l.down) {
        const seg = l.downSeg != null ? l.downSeg : 0
        const p = at(seg, l.downT != null ? l.downT : 0.5)
        dx = p.x
        dy = p.y + (l.downBelow === false ? -16 : 16)
      }

      return {
        id: l.id,
        rel: l.rel || [],
        hot: !!this.activeId && (l.rel || []).includes(this.activeId),
        d: pts.map((p, i) => (i ? 'L' : 'M') + p[0] + ' ' + p[1]).join(' '),
        color: l.color,
        width: l.width || 2.5,
        dash: l.dash || 'none',
        ticks,
        label: l.label || '',
        lx,
        ly,
        down: l.down || 0,
        dx,
        dy
      }
    },

    clearPin () {
      this.pinnedId = null
    },

    togglePin (id) {
      if (this.moved) return
      this.pinnedId = this.pinnedId === id ? null : id
    },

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

    statNumW (t) {
      return Array.from(t).reduce((s, ch) => s + (ch === '/' ? 6 : 11), 0)
    }
  }
}
</script>

<style scoped>
.conn-topo {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: #fff;
  color: #2b3440;
  font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif;
}

/* ---------- 第一行工具栏 ---------- */
.toolbar {
  display: flex;
  align-items: center;
  gap: 22px;
  flex-wrap: wrap;
  padding: 10px 20px;
  border-bottom: 1px solid #eceff2;
}
.tb-group {
  display: flex;
  align-items: center;
  gap: 8px;
}
.tb-label {
  font-size: 12.5px;
  color: #9aa1a9;
}
.seg {
  display: flex;
  gap: 2px;
  padding: 2px;
  border-radius: 7px;
  background: #eef1f4;
}
.seg-btn {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 5px 13px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  font-size: 12.5px;
  color: #5b646d;
  cursor: pointer;
  transition: all 0.15s;
}
.seg-btn:hover {
  color: #232c36;
}
.seg-btn.active {
  background: #fff;
  color: #17202a;
  font-weight: 600;
  box-shadow: 0 1px 2px rgba(20, 30, 40, 0.08);
}
.seg-n {
  padding: 0 5px;
  border-radius: 8px;
  background: #fdeeec;
  color: #c03a2b;
  font-size: 10.5px;
  font-weight: 600;
}
.chips {
  display: flex;
  gap: 6px;
}
.chip {
  padding: 5px 14px;
  border: 1px solid #e4e8ec;
  border-radius: 7px;
  background: #fff;
  font-size: 12.5px;
  color: #4a525b;
  cursor: pointer;
  transition: all 0.15s;
}
.chip:hover {
  border-color: #c3cbd3;
}
.chip.active {
  border-color: #17202a;
  color: #17202a;
  font-weight: 600;
}
.chip.off {
  color: #c6ccd2;
  border-color: #eef1f4;
  cursor: not-allowed;
}

/* ---------- 第二行画布标题栏 ---------- */
.topo-head {
  display: flex;
  align-items: center;
  gap: 22px;
  padding: 12px 20px 11px;
  border-bottom: 1px solid #eceff2;
  background: #fbfcfd;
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
  margin-top: 4px;
  font-size: 11.5px;
  color: #9aa1a9;
  line-height: 1.6;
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
}
.seg.light {
  background: #aeb7c0;
}
.seg.light .seg-btn {
  color: #f4f6f8;
}
.seg.light .seg-btn.active {
  color: #17202a;
}
.head-tip {
  flex-shrink: 0;
  font-size: 12.5px;
  font-weight: 600;
  color: #303a45;
}

/* ---------- 画布 ---------- */
.topo-body {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  padding: 12px 16px 8px;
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

.zoom-bar {
  position: absolute;
  right: 16px;
  bottom: 12px;
  display: flex;
  align-items: center;
  gap: 3px;
  padding: 3px;
  border-radius: 8px;
  background: #fff;
  border: 1px solid #e4e8ec;
  box-shadow: 0 2px 8px rgba(20, 30, 40, 0.08);
}
.zoom-btn {
  min-width: 26px;
  height: 24px;
  padding: 0 6px;
  border: 0;
  border-radius: 5px;
  background: transparent;
  font-size: 13px;
  color: #4a525b;
  cursor: pointer;
}
.zoom-btn:hover {
  background: #f1f3f6;
}
.zoom-btn.reset {
  min-width: 44px;
  font-size: 11px;
  color: #8b939c;
  font-variant-numeric: tabular-nums;
}

/* ---------- 站点 ---------- */
.site-title {
  font-size: 13px;
  font-weight: 600;
  fill: #4a525b;
}
.site-title.small {
  font-size: 12.5px;
  fill: #232c36;
}
.site-sub {
  font-size: 10.5px;
  fill: #95a0aa;
}

/* ---------- 连线 ---------- */
.link {
  transition: opacity 0.18s;
}
.link.dim {
  opacity: 0.18;
}
.link-label {
  font-size: 10.5px;
  fill: #6d757e;
  text-anchor: middle;
  font-variant-numeric: tabular-nums;
}
.link-label.on {
  fill: #00727a;
  font-weight: 600;
}
.down-txt {
  font-size: 10px;
  font-weight: 600;
  fill: #c03a2b;
  text-anchor: middle;
}

/* ---------- 设备卡片 ---------- */
.dev {
  cursor: pointer;
  transition: opacity 0.18s;
}
.dev.dim {
  opacity: 0.25;
}
.dev-title {
  font-size: 12.5px;
  font-weight: 600;
  fill: #232c36;
}
.dev-sub {
  font-size: 10.5px;
  fill: #8b939c;
}
.dev-count {
  font-size: 10px;
  fill: #6d757e;
  text-anchor: middle;
}
.dev-icon rect,
.dev-icon circle,
.dev-icon path,
.dev-icon line {
  fill: none;
  stroke: #6d757e;
  stroke-width: 1.3;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.dev-icon .dot {
  fill: #6d757e;
  stroke: none;
}

/* 折叠站点的角色图标 */
.role-icon rect,
.role-icon circle,
.role-icon line {
  fill: none;
  stroke: #788592;
  stroke-width: 1.2;
  stroke-linecap: round;
}
.role-n {
  font-size: 12px;
  font-weight: 600;
  fill: #4a525b;
}

/* ---------- 摘要与图例 ---------- */
.stat-num {
  font-size: 19px;
  font-weight: 600;
  fill: #232c36;
  font-variant-numeric: tabular-nums;
}
.stat-txt {
  font-size: 12px;
  fill: #5b646d;
}
.legend-h {
  font-size: 11px;
  font-weight: 600;
  fill: #9aa1a9;
  letter-spacing: 1px;
}
.legend-t {
  font-size: 10.5px;
  fill: #788592;
}
</style>
