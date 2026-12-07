<!--网工工具：网段子网划分-->
<template>
  <div class="ss-page">
    <!-- 标题栏 -->
    <div class="ss-header">
      <div class="ss-title">
        <i class="el-icon-s-operation"></i>网段子网划分
        <span class="ss-subtitle">输入一个父网段，按目标掩码长度拆分成等长子网，自动对齐子网边界</span>
      </div>
    </div>

    <!-- 参数区 -->
    <div class="ss-filter">
      <span class="filter-label">父网段</span>
      <el-input
        v-model="parent_input"
        class="mono-input parent-input"
        size="small"
        placeholder="10.0.0.0/16"
        clearable
        @input="onInput">
      </el-input>

      <span class="filter-label">子网掩码</span>
      <el-select
        v-model="target_mask"
        size="small"
        class="mask-select"
        placeholder="选择掩码长度"
        :disabled="!parent"
        @change="calculate">
        <el-option
          v-for="m in available_masks"
          :key="m"
          :label="'/' + m + ' （每段 ' + fmtNum(Math.pow(2, 32 - m)) + ' 个 IP）'"
          :value="m">
        </el-option>
      </el-select>

      <span class="filter-label">起始地址</span>
      <el-input
        v-model="start_position"
        class="mono-input start-input"
        size="small"
        placeholder="可选，默认从网段起始"
        clearable
        @input="onInput">
      </el-input>

      <span class="filter-label">拆分数量</span>
      <el-input-number
        v-model="count"
        size="small"
        class="count-input"
        :min="1"
        :max="1024"
        :controls="false"
        @change="calculate">
      </el-input-number>

      <el-button size="small" icon="el-icon-magic-stick" @click="fillExample">示例</el-button>
      <el-button size="small" icon="el-icon-delete" :disabled="!parent_input" @click="clearAll">清空</el-button>

      <span v-if="paramError" class="param-error"><i class="el-icon-warning-outline"></i>{{ paramError }}</span>
    </div>

    <div class="ss-body">
      <!-- 父网段概要 -->
      <div class="ss-panel ss-left">
        <div class="panel-head">
          <span class="panel-title"><i class="el-icon-share"></i>父网段信息</span>
          <span class="panel-actions">
            <el-button type="text" size="mini" icon="el-icon-document-copy" :disabled="!parent" @click="copyText(parentInfo.cidr)">复制</el-button>
          </span>
        </div>

        <div v-if="parent" class="info-wrap">
          <div class="info-row">
            <span class="info-label">网段</span>
            <span class="mono strong">{{ parentInfo.cidr }}</span>
          </div>
          <div class="info-row">
            <span class="info-label">掩码</span>
            <span class="mono">{{ parentInfo.mask }}</span>
          </div>
          <div class="info-row">
            <span class="info-label">反掩码</span>
            <span class="mono">{{ parentInfo.wildcard }}</span>
          </div>
          <div class="info-row">
            <span class="info-label">地址范围</span>
            <span class="mono">{{ parentInfo.range }}</span>
          </div>
          <div class="info-row">
            <span class="info-label">地址总数</span>
            <span class="mono">{{ parentInfo.sizeText }}</span>
          </div>

          <div class="info-split"></div>

          <div class="info-row">
            <span class="info-label">子网掩码</span>
            <span class="mono strong">/{{ target_mask }}</span>
          </div>
          <div class="info-row">
            <span class="info-label">每段地址</span>
            <span class="mono">{{ fmtNum(subnetSize) }}</span>
          </div>
          <div class="info-row">
            <span class="info-label">每段可用</span>
            <span class="mono">{{ fmtNum(usablePerSubnet) }}</span>
          </div>
          <div class="info-row">
            <span class="info-label">可拆分数</span>
            <span class="mono">{{ fmtNum(maxSubnetCount) }} 个</span>
          </div>
          <div class="info-row">
            <span class="info-label">本次生成</span>
            <span class="mono strong">{{ fmtNum(rows.length) }} 个</span>
          </div>

          <el-alert
            v-if="truncated"
            class="info-alert"
            type="warning"
            :closable="false"
            show-icon
            :title="'父网段可拆出 ' + fmtNum(maxSubnetCount) + ' 个，当前仅展示前 ' + fmtNum(rows.length) + ' 个，可调大拆分数量'">
          </el-alert>
        </div>
        <div v-else class="info-empty">
          <el-empty :image-size="80" description="请输入父网段，如 10.0.0.0/16"></el-empty>
        </div>
      </div>

      <!-- 拆分结果 -->
      <div class="ss-panel ss-right">
        <div class="panel-head">
          <span class="panel-title"><i class="el-icon-s-grid"></i>子网列表</span>
          <span class="panel-actions">
            <el-radio-group v-model="view" size="mini">
              <el-radio-button label="table"><i class="el-icon-s-grid"></i> 表格</el-radio-button>
              <el-radio-button label="text"><i class="el-icon-document"></i> 文本</el-radio-button>
            </el-radio-group>
            <span v-if="rows.length" class="meta-chip">{{ fmtNum(rows.length) }} 个</span>
            <el-button size="mini" type="primary" icon="el-icon-download" :disabled="!rows.length" @click="downloadTable">下载表格</el-button>
            <el-button size="mini" icon="el-icon-document-copy" :disabled="!ret_output" @click="copyText(ret_output)">复制</el-button>
          </span>
        </div>

        <div v-if="view === 'table'" key="table" class="table-wrap">
          <el-table
            :data="rows"
            size="small"
            stripe
            border
            height="100%"
            class="ss-table">
            <template slot="empty">
              <el-empty :image-size="80" description="输入父网段并选择子网掩码后自动拆分"></el-empty>
            </template>
            <el-table-column type="index" label="#" width="56" align="right" fixed></el-table-column>
            <el-table-column prop="cidr" label="子网段" min-width="150" fixed>
              <template slot-scope="scope">
                <span class="mono strong">{{ scope.row.cidr }}</span>
                <i class="el-icon-document-copy copy-btn" title="复制" @click="copyText(scope.row.cidr)"></i>
              </template>
            </el-table-column>
            <el-table-column prop="mask" label="掩码" min-width="130">
              <template slot-scope="scope"><span class="mono">{{ scope.row.mask }}</span></template>
            </el-table-column>
            <el-table-column prop="gateway" label="网关" min-width="120">
              <template slot-scope="scope">
                <span v-if="scope.row.gateway" class="mono">{{ scope.row.gateway }}</span>
                <span v-else class="empty-text">-</span>
              </template>
            </el-table-column>
            <el-table-column label="可用地址" min-width="220">
              <template slot-scope="scope"><span class="mono">{{ scope.row.usable }}</span></template>
            </el-table-column>
            <el-table-column prop="broadcast" label="广播地址" min-width="120">
              <template slot-scope="scope">
                <span v-if="scope.row.broadcast" class="mono">{{ scope.row.broadcast }}</span>
                <span v-else class="empty-text">-</span>
              </template>
            </el-table-column>
            <el-table-column prop="hostsText" label="可用数" width="100" align="right">
              <template slot-scope="scope"><span class="mono">{{ scope.row.hostsText }}</span></template>
            </el-table-column>
          </el-table>
        </div>
        <el-input
          v-else
          key="text"
          :value="ret_output"
          type="textarea"
          class="ss-textarea mono-input"
          resize="none"
          placeholder="输入父网段并选择子网掩码后自动拆分"
          readonly>
        </el-input>
      </div>
    </div>
  </div>
</template>

<script>
  import XLSX from 'xlsx'

  const IP_RE = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/
  const MAX_ROWS = 1024

  // 表格下载的列定义（按顺序输出到 Excel）
  const COLUMNS = [
    { key: 'cidr', label: '子网段' },
    { key: 'network', label: '网络地址' },
    { key: 'mask', label: '掩码' },
    { key: 'wildcard', label: '反掩码' },
    { key: 'gateway', label: '网关' },
    { key: 'usable', label: '可用地址' },
    { key: 'broadcast', label: '广播地址' },
    { key: 'hosts', label: '可用数' }
  ]

  function ipToInt (str) {
    const m = IP_RE.exec(String(str).trim())
    if (!m) return -1
    for (let i = 1; i <= 4; i++) {
      if (parseInt(m[i], 10) > 255) return -1
    }
    return ((parseInt(m[1], 10) << 24) | (parseInt(m[2], 10) << 16) | (parseInt(m[3], 10) << 8) | parseInt(m[4], 10)) >>> 0
  }

  function intToIp (n) {
    return (n >>> 24) + '.' + ((n >>> 16) & 0xFF) + '.' + ((n >>> 8) & 0xFF) + '.' + (n & 0xFF)
  }

  function lenToMask (len) {
    return len === 0 ? 0 : (0xFFFFFFFF << (32 - len)) >>> 0
  }

  // 低位连续全 1（如 0.0.0.255）
  function isLowOnes (n) {
    return ((n + 1) & n) === 0 || n === 0xFFFFFFFF
  }

  function bitCount (n) {
    let c = 0
    while (n) {
      c += n & 1
      n = n >>> 1
    }
    return c
  }

  // 解析父网段，支持 /24、空格 24、255.255.255.0、反掩码 0.0.0.255
  function parseNetwork (text) {
    const parts = String(text).trim().split(/[\s\/]+/)
    const ip = ipToInt(parts[0])
    if (ip < 0) return { error: 'IP 地址不合法' }

    const maskStr = parts[1]
    if (maskStr === undefined || maskStr === '') return { error: '请填写掩码长度，如 /16' }

    if (/^\d{1,2}$/.test(maskStr)) {
      const len = parseInt(maskStr, 10)
      if (len > 32) return { error: '前缀长度超出 0-32' }
      return { ip: ip, len: len }
    }

    const m = ipToInt(maskStr)
    if (m < 0) return { error: '掩码不合法' }
    if (isLowOnes((~m) >>> 0)) return { ip: ip, len: bitCount(m) }
    if (isLowOnes(m)) return { ip: ip, len: 32 - bitCount(m) }
    return { error: '掩码不连续' }
  }

  export default {
    data () {
      return {
        parent_input: '',
        target_mask: '',
        start_position: '',
        count: 16,
        view: 'table',
        parent: null,
        paramError: '',
        rows: [],
        timer: null
      }
    },
    computed: {
      // 可选的子网掩码长度：父掩码 +1 ~ 32
      available_masks () {
        if (!this.parent) return []
        const list = []
        for (let i = this.parent.len + 1; i <= 32; i++) list.push(i)
        return list
      },
      subnetSize () {
        if (!this.target_mask) return 0
        return Math.pow(2, 32 - this.target_mask)
      },
      usablePerSubnet () {
        const len = this.target_mask
        if (!len) return 0
        if (len === 32) return 1
        if (len === 31) return 2
        return this.subnetSize - 2
      },
      // 父网段按目标掩码最多能拆出多少个
      maxSubnetCount () {
        if (!this.parent || !this.target_mask) return 0
        return Math.pow(2, this.target_mask - this.parent.len)
      },
      truncated () {
        return this.rows.length > 0 && this.rows.length < this.maxSubnetCount
      },
      parentInfo () {
        if (!this.parent) return {}
        const mask = lenToMask(this.parent.len)
        const wildcard = (~mask) >>> 0
        const network = (this.parent.ip & mask) >>> 0
        const last = (network | wildcard) >>> 0
        const size = Math.pow(2, 32 - this.parent.len)
        return {
          cidr: intToIp(network) + '/' + this.parent.len,
          mask: intToIp(mask),
          wildcard: intToIp(wildcard),
          range: intToIp(network) + ' - ' + intToIp(last),
          sizeText: this.fmtNum(size)
        }
      },
      ret_output () {
        if (!this.rows.length) return ''
        const header = COLUMNS.map(c => c.label).join('\t')
        const body = this.rows.map(r => COLUMNS.map(c => r[c.key] || '-').join('\t'))
        return header + '\n' + body.join('\n')
      }
    },
    beforeDestroy () {
      clearTimeout(this.timer)
    },
    methods: {
      onInput () {
        clearTimeout(this.timer)
        this.timer = setTimeout(this.parseParent, 300)
      },

      // 解析父网段，掩码选项变化时自动修正目标掩码
      parseParent () {
        clearTimeout(this.timer)
        this.paramError = ''
        this.rows = []

        if (/^\s*$/.test(this.parent_input)) {
          this.parent = null
          this.target_mask = ''
          return
        }

        const p = parseNetwork(this.parent_input)
        if (p.error) {
          this.parent = null
          this.target_mask = ''
          this.paramError = p.error
          return
        }
        if (p.len >= 32) {
          this.parent = null
          this.target_mask = ''
          this.paramError = '/32 是单个主机地址，无法再拆分'
          return
        }

        this.parent = { ip: (p.ip & lenToMask(p.len)) >>> 0, len: p.len }
        // 目标掩码不在可选范围内时，默认取父掩码 +1
        if (this.available_masks.indexOf(this.target_mask) < 0) {
          this.target_mask = p.len + 1
        }
        this.calculate()
      },

      calculate () {
        this.paramError = ''
        this.rows = []
        if (!this.parent || !this.target_mask) return

        const targetMask = parseInt(this.target_mask, 10)
        const parentStartIp = this.parent.ip
        const parentEndIp = (this.parent.ip | ((~lenToMask(this.parent.len)) >>> 0)) >>> 0
        const subnetSize = Math.pow(2, 32 - targetMask)
        const limit = Math.min(parseInt(this.count, 10) || 1, MAX_ROWS)

        // 确定起始位置
        let currentIP = parentStartIp
        if (!/^\s*$/.test(this.start_position || '')) {
          const specified = ipToInt(this.start_position)
          if (specified < 0) {
            this.paramError = '起始地址格式不正确'
            return
          }
          if (specified < parentStartIp || specified > parentEndIp) {
            this.paramError = '起始地址需在父网段范围内（' + intToIp(parentStartIp) + ' - ' + intToIp(parentEndIp) + '）'
            return
          }
          currentIP = specified
        }

        // 对齐到子网边界
        const offset = (currentIP - parentStartIp) % subnetSize
        if (offset !== 0) currentIP += (subnetSize - offset)

        const rows = []
        while (currentIP + subnetSize - 1 <= parentEndIp && rows.length < limit) {
          const subnetEnd = currentIP + subnetSize - 1

          let usable, broadcast, gateway, hosts
          if (targetMask === 32) {
            usable = intToIp(currentIP)
            broadcast = ''
            gateway = ''
            hosts = 1
          } else if (targetMask === 31) {
            usable = intToIp(currentIP) + ' - ' + intToIp(subnetEnd)
            broadcast = ''
            gateway = ''
            hosts = 2
          } else {
            usable = intToIp(currentIP + 1) + ' - ' + intToIp(subnetEnd - 1)
            broadcast = intToIp(subnetEnd)
            gateway = intToIp(currentIP + 1)
            hosts = subnetSize - 2
          }

          rows.push({
            cidr: intToIp(currentIP) + '/' + targetMask,
            network: intToIp(currentIP),
            mask: intToIp(lenToMask(targetMask)),
            wildcard: intToIp((~lenToMask(targetMask)) >>> 0),
            gateway: gateway,
            usable: usable,
            broadcast: broadcast,
            hosts: hosts,
            hostsText: this.fmtNum(hosts)
          })

          currentIP += subnetSize
        }

        if (!rows.length) {
          this.paramError = '从该起始地址开始已无完整子网可拆分'
          return
        }
        this.rows = rows
      },

      fmtNum (n) {
        return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',')
      },

      // 下载为 Excel（.xlsx）
      downloadTable () {
        if (!this.rows.length) return
        const data = [COLUMNS.map(c => c.label)].concat(
          this.rows.map(r => COLUMNS.map(c => r[c.key] === undefined || r[c.key] === '' ? '-' : r[c.key]))
        )
        const ws = XLSX.utils.aoa_to_sheet(data)
        // 按内容自适应列宽（中文按 2 个字符宽度估算）
        ws['!cols'] = COLUMNS.map((c, idx) => {
          let width = c.label.replace(/[^\x00-\xff]/g, 'aa').length
          data.forEach(row => {
            const text = String(row[idx])
            width = Math.max(width, text.replace(/[^\x00-\xff]/g, 'aa').length)
          })
          return { wch: Math.min(width + 2, 40) }
        })
        const wb = XLSX.utils.book_new()
        XLSX.utils.book_append_sheet(wb, ws, '子网划分')
        const base = (this.parentInfo.cidr || 'subnet').replace(/[\/\s]+/g, '_')
        XLSX.writeFile(wb, base + '_' + this.target_mask + '.xlsx')
        this.$message.success('已下载')
      },

      fillExample () {
        this.parent_input = '10.0.0.0/16'
        this.start_position = ''
        this.target_mask = 24
        this.count = 16
        this.parseParent()
      },

      clearAll () {
        this.parent_input = ''
        this.start_position = ''
        this.target_mask = ''
        this.parent = null
        this.rows = []
        this.paramError = ''
      },

      copyText (text) {
        if (!text) return
        const ta = document.createElement('textarea')
        ta.value = text
        document.body.appendChild(ta)
        ta.select()
        try {
          document.execCommand('copy')
          this.$message.success('已复制')
        } catch (e) {
          this.$message.error('复制失败')
        }
        document.body.removeChild(ta)
      },
    },
  };
</script>

<style scoped>
.ss-page {
  color: #303133;
}
.mono {
  font-family: Menlo, Consolas, "Courier New", monospace;
}
.mono-input /deep/ input,
.mono-input /deep/ textarea {
  font-family: Menlo, Consolas, "Courier New", monospace;
  font-size: 12px;
  line-height: 1.6;
}
.strong {
  font-weight: 600;
}
.empty-text {
  color: #c0c4cc;
}

/* 标题栏 */
.ss-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
}
.ss-title {
  display: flex;
  align-items: center;
  font-size: 16px;
  font-weight: 600;
}
.ss-title > i {
  margin-right: 8px;
  font-size: 18px;
  color: #409eff;
}
.ss-subtitle {
  margin-left: 12px;
  font-size: 12px;
  font-weight: normal;
  color: #909399;
}

/* 参数区 */
.ss-filter {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  margin-bottom: 12px;
  padding: 12px 16px 4px;
  border: 1px solid #ebeef5;
  border-radius: 6px;
  background: #fafbfc;
}
.ss-filter > * {
  margin: 0 10px 8px 0;
}
.filter-label {
  font-size: 13px;
  color: #606266;
}
.parent-input {
  width: 180px;
}
.mask-select {
  width: 210px;
}
.start-input {
  width: 180px;
}
.count-input {
  width: 80px;
}
.count-input /deep/ input {
  text-align: left;
  font-family: Menlo, Consolas, "Courier New", monospace;
}
.param-error {
  font-size: 12px;
  color: #e6a23c;
}
.param-error i {
  margin-right: 4px;
}

/* 左右两栏 */
.ss-body {
  display: flex;
  height: calc(100vh - 290px);
  min-height: 420px;
}
.ss-panel {
  display: flex;
  flex-direction: column;
  min-width: 0;
  border: 1px solid #ebeef5;
  border-radius: 6px;
  background: #fff;
  overflow: hidden;
}
.ss-left {
  flex: 0 0 32%;
  max-width: 400px;
  margin-right: 12px;
}
.ss-right {
  flex: 1;
}
.panel-head {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: space-between;
  height: 42px;
  padding: 0 12px;
  border-bottom: 1px solid #ebeef5;
  background: #fafbfc;
}
.panel-title {
  font-size: 13px;
  font-weight: 600;
  color: #606266;
  white-space: nowrap;
}
.panel-title i {
  margin-right: 6px;
  color: #409eff;
}
.panel-actions {
  display: flex;
  align-items: center;
}
.panel-actions > * {
  margin-left: 10px;
}
.meta-chip {
  padding: 0 8px;
  height: 20px;
  line-height: 20px;
  font-size: 12px;
  border-radius: 10px;
  color: #409eff;
  background: #ecf5ff;
  white-space: nowrap;
}

/* 父网段信息 */
.info-wrap {
  flex: 1;
  min-height: 0;
  padding: 8px 14px;
  overflow: auto;
}
.info-row {
  display: flex;
  align-items: center;
  padding: 5px 0;
  font-size: 13px;
}
.info-label {
  flex-shrink: 0;
  width: 76px;
  color: #909399;
  font-size: 12px;
}
.info-row .mono {
  flex: 1;
  min-width: 0;
  word-break: break-all;
}
.info-split {
  margin: 8px 0;
  border-top: 1px dashed #ebeef5;
}
.info-alert {
  margin-top: 10px;
  padding: 6px 10px;
}
.info-alert /deep/ .el-alert__title {
  font-size: 12px;
  line-height: 1.5;
}
.info-empty {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
}

/* 结果区 */
.ss-textarea {
  flex: 1;
  min-height: 0;
}
.ss-textarea /deep/ textarea {
  height: 100%;
  padding: 10px 12px;
  border: none;
  border-radius: 0;
}
.table-wrap {
  position: relative;
  flex: 1;
  min-height: 0;
}
.ss-table {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
}
.ss-table /deep/ th {
  color: #606266;
  background-color: #f5f7fa !important;
}
.copy-btn {
  margin-left: 6px;
  color: #c0c4cc;
  cursor: pointer;
  visibility: hidden;
}
.ss-table /deep/ tr:hover .copy-btn {
  visibility: visible;
}
.copy-btn:hover {
  color: #409eff;
}

</style>
