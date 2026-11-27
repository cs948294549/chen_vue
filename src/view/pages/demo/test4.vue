<template>
  <div class="ip-trans">
    <el-card shadow="never" class="ip-trans-card">
      <div slot="header" class="ip-trans-header">
        <span class="ip-trans-title">
          <i class="el-icon-place"></i> IP 翻译
        </span>
        <span class="ip-trans-tip">每行只翻译第一个 IP，交换机查不到会再查服务器，都查不到则原样保留</span>
      </div>

      <div class="ip-trans-body">
        <!-- 输入 -->
        <div class="ip-trans-col">
          <div class="ip-trans-label">
            原始文本
            <span class="ip-trans-meta">{{ inputLines }} 行</span>
          </div>
          <el-input
            v-model="inputText"
            type="textarea"
            :rows="18"
            resize="none"
            spellcheck="false"
            class="ip-trans-textarea"
            placeholder="粘贴 BGP / traceroute / mtr 的回显，例如：&#10;*via 172.21.48.149, [20/0], 3y33w, bgp-4200091010, external"></el-input>
        </div>

        <!-- 输出 -->
        <div class="ip-trans-col">
          <div class="ip-trans-label">
            翻译结果
            <span class="ip-trans-meta">{{ outputLines }} 行</span>
          </div>
          <el-input
            v-model="outputText"
            type="textarea"
            :rows="18"
            resize="none"
            readonly
            spellcheck="false"
            class="ip-trans-textarea result"
            placeholder="点击「开始翻译」后在这里显示结果"></el-input>
        </div>
      </div>

      <div class="ip-trans-actions">
        <el-button size="small" type="primary" icon="el-icon-s-promotion" :loading="loading" @click="translate">开始翻译</el-button>
        <el-button size="small" icon="el-icon-document-copy" :disabled="!outputText" @click="copyResult">复制结果</el-button>
        <el-button size="small" icon="el-icon-delete" :disabled="!inputText && !outputText" @click="clearAll">清空</el-button>
        <span class="ip-trans-stats" v-if="stats.total">
          共 {{ stats.total }} 个 IP，翻译成功
          <em class="ok">{{ stats.hit }}</em> 个，未查到
          <em class="miss">{{ stats.miss }}</em> 个（{{ stats.costMs }} ms）
        </span>
      </div>

      <div v-if="missIps.length" class="ip-trans-miss">
        <i class="el-icon-warning-outline"></i>
        未查到归属的 IP：
        <el-tag
          v-for="ip in missIps"
          :key="ip"
          size="mini"
          type="info"
          disable-transitions>{{ ip }}</el-tag>
      </div>
    </el-card>
  </div>
</template>

<script>
  import collector_api from "@/api/mapis/collector_interface.js"

  // 和后端 transIP 保持一致：逐行取第一个 IPv4
  const IP_RE = /\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/

  export default {
    name: "test4",
    data() {
      return {
        inputText: "",
        outputText: "",
        loading: false,
        missIps: [],
        stats: { total: 0, hit: 0, miss: 0, costMs: 0 },
      }
    },
    computed: {
      inputLines() {
        return this.inputText ? this.inputText.split("\n").length : 0
      },
      outputLines() {
        return this.outputText ? this.outputText.split("\n").length : 0
      },
    },
    methods: {
      translate() {
        const text = this.inputText
        if (!text.trim()) {
          this.$message.warning("请先粘贴待翻译的文本")
          return
        }

        const lines = text.split("\n")
        const matchOfLine = lines.map(line => IP_RE.exec(line))
        const ips = []
        matchOfLine.forEach(m => {
          if (m && ips.indexOf(m[0]) === -1) ips.push(m[0])
        })
        if (!ips.length) {
          this.$message.warning("文本里没有识别到 IPv4 地址")
          return
        }

        this.loading = true
        const start = Date.now()

        collector_api.transIP({ ip_text: text, search_type: "all" }, {})
          .then(response => {
            const body = (response && response.data) || {}
            if (body.code !== 0 || typeof body.data !== "string") {
              this.$message.error(body.message || "翻译失败")
              return
            }

            const outLines = body.data.split("\n")
            // 接口返回的是整段文本，用“该行有没有被改写”来判断命中
            // 末尾空行会被后端 splitlines 丢掉，缺失的行按未改动处理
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
            this.$message.error("翻译失败，请稍后重试")
          })
          .then(() => {
            this.loading = false
          })
      },

      copyResult() {
        const text = this.outputText
        if (!text) return
        const done = () => this.$message.success("已复制到剪贴板")
        if (navigator.clipboard && window.isSecureContext) {
          navigator.clipboard.writeText(text).then(done).catch(() => this.copyFallback(text, done))
        } else {
          this.copyFallback(text, done)
        }
      },

      copyFallback(text, done) {
        const ta = document.createElement("textarea")
        ta.value = text
        ta.style.position = "fixed"
        ta.style.top = "-9999px"
        document.body.appendChild(ta)
        ta.select()
        try {
          document.execCommand("copy")
          done()
        } catch (e) {
          this.$message.error("复制失败，请手动选择文本复制")
        }
        document.body.removeChild(ta)
      },

      clearAll() {
        this.inputText = ""
        this.outputText = ""
        this.missIps = []
        this.stats = { total: 0, hit: 0, miss: 0, costMs: 0 }
      },
    },
  }
</script>

<style scoped>
  .ip-trans-card >>> .el-card__header {
    padding: 12px 16px;
  }

  .ip-trans-header {
    display: flex;
    align-items: baseline;
  }

  .ip-trans-title {
    font-size: 15px;
    font-weight: 600;
    color: #303133;
  }

  .ip-trans-title i {
    color: #409eff;
    margin-right: 4px;
  }

  .ip-trans-tip {
    margin-left: 12px;
    font-size: 12px;
    color: #909399;
  }

  .ip-trans-body {
    display: flex;
    gap: 16px;
  }

  .ip-trans-col {
    flex: 1;
    min-width: 0;
  }

  .ip-trans-label {
    display: flex;
    justify-content: space-between;
    font-size: 13px;
    color: #606266;
    margin-bottom: 6px;
  }

  .ip-trans-meta {
    color: #909399;
    font-size: 12px;
  }

  .ip-trans-textarea >>> textarea {
    font-family: Menlo, Consolas, Monaco, monospace;
    font-size: 12px;
    line-height: 1.6;
    white-space: pre;
    overflow: auto;
  }

  .ip-trans-textarea.result >>> textarea {
    background: #fafafa;
    color: #303133;
  }

  .ip-trans-actions {
    display: flex;
    align-items: center;
    margin-top: 14px;
  }

  .ip-trans-stats {
    margin-left: 4px;
    font-size: 12px;
    color: #909399;
  }

  .ip-trans-stats em {
    font-style: normal;
    font-weight: 600;
  }

  .ip-trans-stats em.ok {
    color: #67c23a;
  }

  .ip-trans-stats em.miss {
    color: #f56c6c;
  }

  .ip-trans-miss {
    margin-top: 10px;
    font-size: 12px;
    color: #909399;
    line-height: 2;
  }

  .ip-trans-miss .el-tag {
    margin-right: 6px;
  }
</style>
