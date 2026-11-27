<!--网工工具：IP 归属翻译-->
<template>
  <div class="ipt-page">
    <!-- 标题栏 -->
    <div class="ipt-header">
      <div class="ipt-title">
        <i class="el-icon-place"></i>IP 归属翻译
        <span class="ipt-subtitle">给 BGP / traceroute / mtr 回显里的 IP 补上交换机或服务器归属，每行只翻译第一个 IP，查不到的原样保留</span>
      </div>
    </div>

    <div class="ipt-body">
      <!-- 输入 -->
      <div class="ipt-panel ipt-left">
        <div class="panel-head">
          <span class="panel-title"><i class="el-icon-edit-outline"></i>原始回显</span>
          <span class="panel-actions">
            <el-button type="text" size="mini" icon="el-icon-magic-stick" @click="fillExample">示例</el-button>
            <el-button type="text" size="mini" icon="el-icon-delete" :disabled="!inputText && !outputText" @click="clearAll">清空</el-button>
            <el-button size="mini" type="primary" icon="el-icon-s-promotion" :loading="loading" @click="translate">翻译</el-button>
          </span>
        </div>
        <el-input
          v-model="inputText"
          type="textarea"
          class="ipt-textarea mono-input"
          resize="none"
          spellcheck="false"
          placeholder="粘贴回显，例如：&#10;&#10;*via 172.21.48.149, [20/0], 3y33w, bgp-4200091010, external&#10;
10.1.1.9/32, ubest/mbest: 2/0"
          @keydown.native.ctrl.enter="translate">
        </el-input>
        <div class="panel-foot">
          <span>{{ inputLines }} 行，识别 {{ stats.total }} 个 IP</span>
          <span v-if="stats.total">耗时 {{ stats.costMs }} ms</span>
        </div>
      </div>

      <!-- 结果 -->
      <div class="ipt-panel ipt-right">
        <div class="panel-head">
          <span class="panel-title"><i class="el-icon-finished"></i>翻译结果</span>
          <span class="panel-actions">
            <span v-if="stats.total" class="meta-chip">命中 {{ stats.hit }} / {{ stats.total }}</span>
            <el-button size="mini" icon="el-icon-document-copy" :disabled="!outputText" @click="copyText(outputText)">复制</el-button>
          </span>
        </div>
        <el-input
          :value="outputText"
          type="textarea"
          class="ipt-textarea result mono-input"
          resize="none"
          readonly
          placeholder="点击「翻译」后在这里显示结果（Ctrl + Enter 也可触发）">
        </el-input>
        <div class="panel-foot">
          <span>{{ outputLines }} 行</span>
          <el-popover v-if="missIps.length" placement="top-end" width="360" trigger="hover">
            <div class="miss-list">
              <el-tag
                v-for="ip in missIps"
                :key="ip"
                size="mini"
                type="info"
                disable-transitions>{{ ip }}</el-tag>
            </div>
            <span slot="reference" class="foot-error"><i class="el-icon-warning-outline"></i>{{ missIps.length }} 个 IP 未查到归属</span>
          </el-popover>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
  import collector_api from "@/api/mapis/collector_interface.js"

  // 和后端 transIP 保持一致：逐行取第一个 IPv4
  const IP_RE = /\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/

  const EXAMPLE = [
    'Start: 2026-11-27T11:18:12+0800',
    'HOST: attend-ms-1                 Loss%   Snt   Last   Avg  Best  Wrst StDev',
    '  1.|-- 10.16.6.2                  0.0%    10    0.4   0.3   0.3   0.4   0.0',
    '  2.|-- 172.20.144.101             0.0%    10    0.4   0.5   0.3   1.2   0.2',
    '  3.|-- 172.20.136.41              0.0%    10    0.5   0.5   0.4   0.6   0.1',
    '  4.|-- 172.28.1.193               0.0%    10    1.1   1.2   1.0   1.7   0.2',
    '  5.|-- 172.20.200.129             0.0%    10    1.1   1.2   1.1   1.9   0.2',
    '  6.|-- 172.20.209.46              0.0%    10    1.1   1.1   1.0   1.2   0.0',
    '  7.|-- 10.33.2.148                0.0%    10    0.8   0.8   0.7   1.1   0.1',
  ].join('\n')

  export default {
    data () {
      return {
        inputText: '',
        outputText: '',
        loading: false,
        missIps: [],
        stats: { total: 0, hit: 0, miss: 0, costMs: 0 },
      }
    },
    computed: {
      inputLines () {
        return this.inputText ? this.inputText.split('\n').length : 0
      },
      outputLines () {
        return this.outputText ? this.outputText.split('\n').length : 0
      },
    },
    methods: {
      translate () {
        if (this.loading) return
        const text = this.inputText
        if (!text.trim()) {
          this.$message.warning('请先粘贴待翻译的文本')
          return
        }

        const lines = text.split('\n')
        const matchOfLine = lines.map(line => IP_RE.exec(line))
        const ips = []
        matchOfLine.forEach(m => {
          if (m && ips.indexOf(m[0]) === -1) ips.push(m[0])
        })
        if (!ips.length) {
          this.$message.warning('文本里没有识别到 IPv4 地址')
          return
        }

        this.loading = true
        const start = Date.now()

        collector_api.transIP({ ip_text: text, search_type: 'all' }, {})
          .then(response => {
            const body = (response && response.data) || {}
            if (body.code !== 0 || typeof body.data !== 'string') {
              this.$message.error(body.message || '翻译失败')
              return
            }

            const outLines = body.data.split('\n')
            // 接口返回整段文本，用「该行有没有被改写」判断是否命中；末尾空行会被后端丢掉
            const miss = []
            matchOfLine.forEach((m, i) => {
              const outLine = outLines[i] === undefined ? lines[i] : outLines[i]
              if (m && outLine === lines[i] && miss.indexOf(m[0]) === -1) {
                miss.push(m[0])
              }
            })

            this.outputText = body.data
            this.missIps = miss
            this.stats = {
              total: ips.length,
              hit: ips.length - miss.length,
              miss: miss.length,
              costMs: Date.now() - start,
            }
          })
          .catch(() => {
            this.$message.error('翻译失败，请稍后重试')
          })
          .then(() => {
            this.loading = false
          })
      },
      fillExample () {
        this.inputText = EXAMPLE
        this.translate()
      },
      clearAll () {
        this.inputText = ''
        this.outputText = ''
        this.missIps = []
        this.stats = { total: 0, hit: 0, miss: 0, costMs: 0 }
      },
      copyText (text) {
        if (!text) return
        const done = () => this.$message.success('已复制')
        if (navigator.clipboard && window.isSecureContext) {
          navigator.clipboard.writeText(text).then(done).catch(() => this.copyFallback(text, done))
        } else {
          this.copyFallback(text, done)
        }
      },
      copyFallback (text, done) {
        const ta = document.createElement('textarea')
        ta.value = text
        ta.style.position = 'fixed'
        ta.style.top = '-9999px'
        document.body.appendChild(ta)
        ta.select()
        try {
          document.execCommand('copy')
          done()
        } catch (e) {
          this.$message.error('复制失败，请手动选择文本复制')
        }
        document.body.removeChild(ta)
      },
    },
  };
</script>

<style scoped>
.ipt-page {
  color: #303133;
}
.mono-input /deep/ textarea {
  font-family: Menlo, Consolas, "Courier New", monospace;
  font-size: 12px;
  line-height: 1.6;
}

/* 标题栏 */
.ipt-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
}
.ipt-title {
  display: flex;
  align-items: center;
  font-size: 16px;
  font-weight: 600;
}
.ipt-title > i {
  margin-right: 8px;
  font-size: 18px;
  color: #409eff;
}
.ipt-subtitle {
  margin-left: 12px;
  font-size: 12px;
  font-weight: normal;
  color: #909399;
}

/* 左右两栏 */
.ipt-body {
  display: flex;
  height: calc(100vh - 220px);
  min-height: 420px;
}
.ipt-panel {
  display: flex;
  flex-direction: column;
  min-width: 0;
  border: 1px solid #ebeef5;
  border-radius: 6px;
  background: #fff;
  overflow: hidden;
}
.ipt-left {
  flex: 0 0 46%;
  margin-right: 12px;
}
.ipt-right {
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
.panel-actions .el-button {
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
.ipt-textarea {
  flex: 1;
  min-height: 0;
}
.ipt-textarea /deep/ textarea {
  height: 100%;
  padding: 10px 12px;
  border: none;
  border-radius: 0;
  white-space: pre;
  overflow: auto;
}
.ipt-textarea.result /deep/ textarea {
  background: #fafafa;
}
.panel-foot {
  display: flex;
  flex-shrink: 0;
  justify-content: space-between;
  padding: 4px 12px;
  font-size: 12px;
  color: #909399;
  border-top: 1px solid #ebeef5;
  background: #fafbfc;
}
.foot-error {
  color: #e6a23c;
  cursor: default;
}
.foot-error i {
  margin-right: 4px;
}
.miss-list {
  max-height: 240px;
  overflow: auto;
}
.miss-list .el-tag {
  margin: 0 6px 6px 0;
}
</style>
