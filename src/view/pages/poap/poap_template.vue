<template>
  <div class="poap-tpl-page">
    <el-alert type="info" :closable="false" show-icon style="margin-bottom:15px">
      <template slot="title">
        模板按<b>厂商</b>分别维护配置文本与参数清单，各厂商独立版本号。
        参数清单由配置文本自动提取，不需人工维护。
      </template>
    </el-alert>

    <div class="tpl-toolbar">
      <span class="section-title">模板列表（{{ templates.length }}）</span>
      <div>
        <el-button size="mini" type="primary" icon="el-icon-plus" @click="newTpl">新建模板</el-button>
      </div>
    </div>

    <el-table :data="filteredTemplates" border size="mini" v-loading="loading">
      <el-table-column prop="name" label="模板名称" min-width="260" show-overflow-tooltip>
        <template slot-scope="s">
          <span class="tn">{{ s.row.name }}</span>
          <el-tag v-if="!s.row.is_active" size="mini" type="info">停用</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="架构类型" width="130" align="center">
        <template slot-scope="s">{{ s.row.arch_type || '—' }}</template>
      </el-table-column>
      <el-table-column label="厂商" min-width="170" align="center">
        <template slot-scope="s">
          <el-tag v-for="v in s.row.vendors" :key="v" size="mini" :type="vendorTagType(v)" class="st">{{ v }}</el-tag>
          <span v-if="!(s.row.vendors || []).length" class="muted">—</span>
        </template>
      </el-table-column>
      <el-table-column label="最小扩张单元" width="110" align="center">
        <template slot-scope="s">{{ s.row.min_expand_unit || 1 }} 台</template>
      </el-table-column>
      <el-table-column label="更新" width="160" align="center">
        <template slot-scope="s">{{ fmtTime(s.row.updated_at) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="170" align="center">
        <template slot-scope="s">
          <el-button type="text" size="mini" @click="editTpl(s.row)">编辑</el-button>
          <el-button type="text" size="mini" @click="useTpl(s.row)">使用</el-button>
          <el-button type="text" size="mini" @click="dupTpl(s.row)">复制</el-button>
          <el-button type="text" size="mini" class="danger" @click="delTpl(s.row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-pagination v-if="templates.length > pageSize"
                   @size-change="handleSizeChange" @current-change="handleCurrentChange"
                   :current-page="currentPage" :page-sizes="[10, 20, 50, 100]"
                   :page-size="pageSize" layout="total, sizes, prev, pager, next, jumper"
                   :total="templates.length" class="tpl-pager">
    </el-pagination>

    <!-- 编辑抽屉 -->
    <el-drawer :title="editing ? (isNew ? '新建模板' : `编辑模板：${editing.name || '未命名'}`) : ''"
               :visible.sync="drawerVisible" size="70%" :wrapper-closable="false">
      <div v-if="editing" class="tpl-editor">
        <el-tabs v-model="tab">
          <!-- 基本信息 -->
          <el-tab-pane label="基本信息" name="basic">
            <el-form :model="editing" label-width="120px" size="small">
              <el-row :gutter="12">
                <el-col :span="14">
                  <el-form-item label="模板名称" required>
                    <el-input v-model="editing.name" placeholder="接入层 · 全三层 BGP · vPC"></el-input>
                  </el-form-item>
                </el-col>
                <el-col :span="10">
                  <el-form-item label="架构类型">
                    <el-input v-model="editing.arch_type" placeholder="400g-bgp / 200g-ospf"></el-input>
                  </el-form-item>
                </el-col>
              </el-row>
              <el-form-item label="说明">
                <el-input v-model="editing.description" type="textarea" :rows="2"></el-input>
              </el-form-item>
              <el-row :gutter="12">
                <el-col :span="16">
                  <el-form-item label="标签">
                    <el-select v-model="editing.tags" multiple allow-create filterable
                               default-first-option style="width:100%" placeholder="rsw / cbs / ebgp">
                      <el-option v-for="t in (editing.tags || [])" :key="t" :label="t" :value="t"></el-option>
                    </el-select>
                  </el-form-item>
                </el-col>
                <el-col :span="8">
                  <el-form-item label="最小扩张单元">
                    <el-input-number v-model="editing.min_expand_unit" :min="1" :max="64"
                                     controls-position="right" style="width:100%"></el-input-number>
                  </el-form-item>
                </el-col>
              </el-row>

              <el-alert type="warning" :closable="false" style="margin-top:8px">
                <template slot="title">
                  <b>最小扩张单元</b>：规划时以此为粒度扩张，点一次「添加」增加
                  {{ editing.min_expand_unit || 1 }} 台设备。
                </template>
              </el-alert>
            </el-form>
          </el-tab-pane>

          <!-- 配置模板（按厂商）-->
          <el-tab-pane :label="`配置模板 (${cfgVendors.length})`" name="cfg">
            <el-alert type="info" :closable="false" style="margin-bottom:10px">
              <template slot="title">
                每个厂商一份独立配置，语法为 <b>Jinja</b>，只允许三种写法：
                <span v-pre><code>{{ 参数名 }}</code></span> 取值、
                <span v-pre><code>{% for x in 集合 %}…{% endfor %}</code></span> 展开多行、
                <span v-pre><code>{% if 参数名 %}…{% endif %}</code></span> 条件取舍。
                改完配置后点「重新扫描参数」同步该厂商的参数清单。
              </template>
            </el-alert>

            <!-- 可用的过滤器与测试：与后端 function_poap/jinja_filters.py 同步 -->
            <div class="filter-help">
              <div class="filter-help-head">
                <span class="fh-title"><i class="el-icon-collection-tag"></i> 可用过滤器与测试</span>
                <span class="fh-tip">
                  参数值只做格式转换，写法 <code v-pre>{{ 参数名 | 过滤器 }}</code>；
                  白名单之外的名字保存时会被后端拒绝
                </span>
              </div>

              <div class="fg">
                <span class="fg-label">地址换算</span>
                <span class="fg-chips">
                  <el-tooltip v-for="f in CUSTOM_FILTERS" :key="f.name"
                              :content="`${f.name}：${f.desc}`" placement="top">
                    <code class="fk fk-accent">{{ f.name }}</code>
                  </el-tooltip>
                </span>
              </div>
              <div class="fg-note">
                例：<code v-pre>{{ mgmt_ip | dotted }}</code> → 10.16.250.13 255.255.254.0；
                <code v-pre>{{ mgmt_net | wildcard }}</code> → 0.0.1.255
              </div>

              <div class="fg">
                <span class="fg-label">内置过滤器</span>
                <span class="fg-chips">
                  <el-tooltip v-for="f in BUILTIN_FILTERS" :key="f.name"
                              :content="`${f.name}：${f.desc}`" placement="top">
                    <code class="fk">{{ f.name }}</code>
                  </el-tooltip>
                </span>
              </div>

              <div class="fg">
                <span class="fg-label">测试</span>
                <span class="fg-chips">
                  <el-tooltip v-for="t in JINJA_TESTS" :key="t.name"
                              :content="`${t.name}：${t.desc}`" placement="top">
                    <code class="fk fk-test">{{ t.name }}</code>
                  </el-tooltip>
                </span>
              </div>
              <div class="fg-note">
                测试只用于条件判断，不写在取值里：<code v-pre>{% if tacacs_host is defined %}</code>、
                <code v-pre>{% if ports | length %}</code>
              </div>
            </div>

            <div class="cfg-toolbar">
              <span class="cfg-toolbar-tip">厂商配置</span>
              <el-button size="mini" type="primary" icon="el-icon-plus" @click="addVendor">新增厂商</el-button>
            </div>
            <el-tabs v-model="cfgTab" type="card">
              <el-tab-pane v-for="v in cfgVendors" :key="v" :label="v" :name="v">
                <div class="vendor-head">
                  <span class="vendor-ver">
                    <el-tag size="mini" type="info">v{{ cfgVersion(v) }}</el-tag>
                  </span>
                  <span>
                    <el-button size="mini" icon="el-icon-time" :disabled="isNew"
                               @click="openHistory(v)">历史版本</el-button>
                    <el-button size="mini" type="danger" plain icon="el-icon-delete"
                               @click="removeVendor(v)">删除该厂商</el-button>
                  </span>
                </div>
                <el-tabs v-model="cfgPaneTab" type="border-card">
                  <el-tab-pane label="配置" name="cfg">
                    <el-input type="textarea" :rows="18" :value="cfgOf(v)"
                              class="cfg-ta" placeholder="整段配置"
                              @input="val => setCfg(v, val)"></el-input>
                  </el-tab-pane>
                  <el-tab-pane :label="`参数清单 (${paramsOf(v).length})`" name="param">
                    <div class="param-toolbar">
                      <el-button size="mini" type="primary" icon="el-icon-refresh" @click="rescanParams(v)"
                                 :loading="scanning">
                        重新扫描参数
                      </el-button>
                      <span class="param-tip">
                        参数由后端从该厂商配置文本提取，这里只调整<b>显示名称 / 控件 / 作用域</b>
                      </span>
                    </div>
                    <el-table :data="paramsOf(v)" border size="mini">
                      <el-table-column type="expand" width="28">
                        <template slot-scope="s">
                          <div v-if="s.row.type === 'table'" class="col-editor">
                            <div class="col-editor-head">
                              <span>明细表的列定义</span>
                              <span class="col-editor-mode">
                                <el-checkbox :value="s.row.max_rows === 1"
                                             @input="v => (s.row.max_rows = v ? 1 : undefined)">
                                  只有一行（单个对象，不是列表）
                                </el-checkbox>
                              </span>
                              <el-button size="mini" icon="el-icon-plus" @click="addColumn(s.row)">加一列</el-button>
                            </div>
                            <el-table :data="s.row.columns || []" border size="mini">
                              <el-table-column label="字段key" width="160">
                                <template slot-scope="cs">
                                  <el-input v-model="cs.row.key" size="mini"></el-input>
                                </template>
                              </el-table-column>
                              <el-table-column label="显示名称" width="130">
                                <template slot-scope="cs">
                                  <el-input v-model="cs.row.label" size="mini"></el-input>
                                </template>
                              </el-table-column>
                              <el-table-column label="控件" width="115">
                                <template slot-scope="cs">
                                  <el-select v-model="cs.row.type" size="mini" style="width:100%">
                                    <el-option v-for="t in COLUMN_TYPES" :key="t.value"
                                               :label="t.label" :value="t.value"></el-option>
                                  </el-select>
                                </template>
                              </el-table-column>
                              <el-table-column label="可选项（单选用，逗号分隔）" min-width="160">
                                <template slot-scope="cs">
                                  <el-input v-if="cs.row.type === 'select'"
                                            :value="(cs.row.options || []).join(',')" size="mini"
                                            @input="v => setColumnOptions(cs.row, v)"></el-input>
                                  <span v-else class="muted">—</span>
                                </template>
                              </el-table-column>
                              <el-table-column label="操作" width="56" align="center">
                                <template slot-scope="cs">
                                  <el-button type="text" size="mini" icon="el-icon-delete" class="danger-btn"
                                             @click="removeColumn(s.row, cs.$index)"></el-button>
                                </template>
                              </el-table-column>
                            </el-table>
                            <div v-if="!(s.row.columns || []).length" class="muted" style="padding:6px 0">
                              还没有列，点「加一列」添加
                            </div>
                          </div>
                          <div v-else class="muted" style="padding:4px 0">该控件无需列定义</div>
                        </template>
                      </el-table-column>
                      <el-table-column label="序" width="46" align="center">
                        <template slot-scope="s">{{ (s.$index + 1) * 10 }}</template>
                      </el-table-column>
                      <el-table-column label="参数名" width="180">
                        <template slot-scope="s">
                          <span class="pkey">{{ s.row.key }}</span>
                        </template>
                      </el-table-column>
                      <el-table-column label="显示名称" width="130">
                        <template slot-scope="s">
                          <el-input v-model="s.row.label" size="mini"></el-input>
                        </template>
                      </el-table-column>
                      <el-table-column label="控件" width="150">
                        <template slot-scope="s">
                          <div class="col-type-cell">
                            <el-select v-model="s.row.type" size="mini" style="width:100%">
                              <el-option v-for="t in PARAM_TYPES" :key="t.value"
                                         :label="t.label" :value="t.value"></el-option>
                            </el-select>
                            <el-tag v-if="s.row.type === 'table'" size="mini" type="info" class="col-count">
                              {{ (s.row.columns || []).length }} 列
                            </el-tag>
                          </div>
                        </template>
                      </el-table-column>
                      <el-table-column label="作用域" width="100">
                        <template slot-scope="s">
                          <el-select v-model="s.row.scope" size="mini" style="width:100%">
                            <el-option v-for="sc in PARAM_SCOPES" :key="sc.value"
                                       :label="sc.label" :value="sc.value">
                              <span>{{ sc.label }}</span>
                              <span style="float:right;color:#8492a6;font-size:12px">{{ sc.help }}</span>
                            </el-option>
                          </el-select>
                        </template>
                      </el-table-column>
                      <el-table-column label="默认值" width="120">
                        <template slot-scope="s">
                          <el-input v-if="!['table','port-list','string-list'].includes(s.row.type)"
                                    v-model="s.row.default" size="mini"></el-input>
                          <span v-else class="muted">—</span>
                        </template>
                      </el-table-column>
                      <el-table-column label="必填" width="56" align="center">
                        <template slot-scope="s"><el-switch v-model="s.row.required"></el-switch></template>
                      </el-table-column>
                      <el-table-column label="说明" min-width="140">
                        <template slot-scope="s">
                          <el-input v-model="s.row.help" size="mini"></el-input>
                        </template>
                      </el-table-column>
                      <el-table-column label="顺序" width="70" align="center">
                        <template slot-scope="s">
                          <el-button type="text" size="mini" icon="el-icon-top"
                                     :disabled="s.$index === 0" @click="moveParam(v, s.$index, -1)"></el-button>
                          <el-button type="text" size="mini" icon="el-icon-bottom"
                                     :disabled="s.$index === paramsOf(v).length - 1"
                                     @click="moveParam(v, s.$index, 1)"></el-button>
                        </template>
                      </el-table-column>
                    </el-table>
                    <div class="ta-hint">
                      可用参数：<span class="ph">{{ paramPlaceholders(v) }}</span>
                    </div>
                  </el-tab-pane>
                </el-tabs>
              </el-tab-pane>
            </el-tabs>
            <div v-if="!cfgVendors.length" class="no-vendor">
              还没有任何厂商配置，点上方 <b>新增厂商</b> 按钮添加
            </div>
          </el-tab-pane>
        </el-tabs>

        <div class="drawer-footer">
          <el-button size="small" @click="drawerVisible = false">取消</el-button>
          <el-button size="small" type="primary" icon="el-icon-check" @click="save"
                     :loading="saving">
            保存模板
          </el-button>
        </div>
      </div>
    </el-drawer>

    <!-- 历史版本 -->
    <el-dialog :title="`历史版本 - ${historyVendor}`" :visible.sync="historyVisible" width="720px"
               append-to-body>
      <el-table :data="historyList" border size="mini" v-loading="historyLoading"
                highlight-current-row @row-click="openSnapshot" style="cursor:pointer">
        <el-table-column label="版本" width="80" align="center">
          <template slot-scope="s"><el-tag size="mini" type="info">v{{ s.row.version }}</el-tag></template>
        </el-table-column>
        <el-table-column prop="updated_by" label="修改人" width="120"></el-table-column>
        <el-table-column label="时间" width="160">
          <template slot-scope="s">{{ fmtTime(s.row.updated_at) }}</template>
        </el-table-column>
        <el-table-column prop="change_summary" label="变更摘要" show-overflow-tooltip></el-table-column>
      </el-table>
      <div v-if="!historyLoading && !historyList.length" class="muted" style="padding:12px;text-align:center">
        暂无历史版本（首次保存后产生快照）
      </div>

      <div v-if="snapshotDetail" class="snap-detail">
        <el-divider content-position="left">v{{ snapshotDetail.version }} 快照内容</el-divider>
        <div class="snap-label">配置</div>
        <el-input type="textarea" :rows="8" readonly :value="snapshotDetail.config_a" class="cfg-ta"></el-input>
        <div class="snap-label">参数清单 {{ (snapshotDetail.params || []).length }} 项</div>
      </div>
    </el-dialog>
  </div>
</template>

<script>
import { vendorTagType } from '@/utils/vendor.js'
import poapApi from '@/api/mapis/poap_interface.js'
import archTemplateApi from '@/api/mapis/arch_template_interface.js'
import { PARAM_TYPES, PARAM_SCOPES, COLUMN_TYPES } from './utils/params'

// ---------- 模板可用的过滤器与测试 ----------
// 与后端 function_poap/jinja_filters.py 一一对应：
//   自定义过滤器 CUSTOM_FILTERS、内置过滤器 ALLOWED_BUILTIN_FILTERS、测试 ALLOWED_TESTS
// 后端未登记的名字在保存校验阶段会被拒绝，新增过滤器需要两边同时改。
const CUSTOM_FILTERS = [
  { name: 'ip_only', desc: '10.0.0.1/30 → 10.0.0.1，无掩码时原样返回' },
  { name: 'prefix_len', desc: '10.0.0.1/30 → 30，掩码长度' },
  { name: 'netmask', desc: '10.0.0.1/30 → 255.255.255.252' },
  { name: 'wildcard', desc: '10.0.0.0/24 → 0.0.0.255，Cisco ACL 反掩码' },
  { name: 'network', desc: '10.0.0.1/30 → 10.0.0.0，网络地址' },
  { name: 'dotted', desc: '10.0.0.1/30 → 10.0.0.1 255.255.255.252，H3C/华为点分写法' }
]

const BUILTIN_FILTERS = [
  { name: 'default', desc: "值缺失时取默认值：{{ x | default('') }}" },
  { name: 'join', desc: "列表拼成字符串：{{ ports | join(',') }}" },
  { name: 'length', desc: '列表或字符串长度，常配合 if 判断' },
  { name: 'count', desc: '同 length' },
  { name: 'lower', desc: '转小写' },
  { name: 'upper', desc: '转大写' },
  { name: 'trim', desc: '去掉首尾空白' },
  { name: 'replace', desc: "字符串替换：{{ s | replace('-', '_') }}" },
  { name: 'int', desc: '转整数' },
  { name: 'string', desc: '转字符串' },
  { name: 'first', desc: '取列表第一个元素' },
  { name: 'last', desc: '取列表最后一个元素' }
]

const JINJA_TESTS = [
  { name: 'defined', desc: '变量已定义' },
  { name: 'undefined', desc: '变量未定义' },
  { name: 'none', desc: '值为 None' },
  { name: 'equalto / eq', desc: '等于某值' },
  { name: 'ne', desc: '不等于某值' },
  { name: 'in', desc: '属于集合或子串' },
  { name: 'number', desc: '是数字' },
  { name: 'string', desc: '是字符串' },
  { name: 'sameas', desc: '是同一个对象，常用于 True / False' },
  { name: 'even', desc: '偶数，循环序号判断用' },
  { name: 'odd', desc: '奇数，奇偶交替配置用' }
]

// ---------- 后端响应体解包 ----------
function unwrap(res) {
  const body = (res && res.data) || {}
  return { ok: body.code === 0, data: body.data, message: body.message || '' }
}

function fail(err) {
  const msg = (err && err.data && err.data.message) || (err && err.message) || '请求失败'
  const e = new Error(msg)
  e.data = { message: msg }
  throw e
}

function genTid() {
  return 'tpl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8)
}

// ---------- 模板 CRUD（本页专用，调 arch_template_interface）----------
function listTemplates() {
  return archTemplateApi.getTemplateList({ page_size: 9999 }).then(res => {
    const r = unwrap(res)
    if (!r.ok) return fail({ data: { message: r.message } })
    return (r.data && r.data.list) || []
  }, fail)
}

function getTemplateDetail(tid) {
  return archTemplateApi.getTemplateDetail({ tid: tid }).then(res => {
    const r = unwrap(res)
    if (!r.ok) return fail({ data: { message: r.message } })
    return r.data
  }, fail)
}

function createTemplate(payload) {
  return archTemplateApi.createTemplate(payload).then(res => {
    const r = unwrap(res)
    if (!r.ok) return fail({ data: { message: r.message } })
    return r.data
  }, fail)
}

function updateTemplate(payload) {
  return archTemplateApi.updateTemplate(payload).then(res => {
    const r = unwrap(res)
    if (!r.ok) return fail({ data: { message: r.message } })
    return r.data
  }, fail)
}

function deleteTemplate(tid) {
  return archTemplateApi.deleteTemplate({ tid: tid }).then(res => {
    const r = unwrap(res)
    if (!r.ok) return fail({ data: { message: r.message } })
    return true
  }, fail)
}

function duplicateTemplate(tid) {
  return archTemplateApi.duplicateTemplate({ tid: tid, new_tid: genTid() }).then(res => {
    const r = unwrap(res)
    if (!r.ok) return fail({ data: { message: r.message } })
    return r.data
  }, fail)
}

function getSnapshotList(tid, vendor) {
  return archTemplateApi.getSnapshotList({ tid: tid, vendor: vendor }).then(res => {
    const r = unwrap(res)
    if (!r.ok) return fail({ data: { message: r.message } })
    return r.data || []
  }, fail)
}

function getSnapshotDetail(tid, vendor, version) {
  return archTemplateApi.getSnapshotDetail({ tid: tid, vendor: vendor, version: version }).then(res => {
    const r = unwrap(res)
    if (!r.ok) return fail({ data: { message: r.message } })
    return r.data
  }, fail)
}

// 新建模板的空白骨架。configs 留空对象，进编辑器后由用户添加厂商。
function blankTemplate() {
  return {
    tid: genTid(),
    name: '',
    arch_type: '',
    description: '',
    tags: [],
    is_active: 1,
    min_expand_unit: 1,
    configs: {}
  }
}

// ---------- 参数提取（走后端 Jinja AST，本页专用）----------
// 配置模板是 Jinja，只允许 {{ 变量 }}、{% for %}、{% if %} 三种语法。
// 参数提取由后端 /poap/template/params 做，这里只负责把
// 提取结果映射成界面要的参数行：补 label / type / scope，按子key生成明细表列。

// 配置里 for 这些集合时，表单上填的其实是另外几个参数
const DERIVED_SETS = {
  server_ports: ['server_count', 'server_port_prefix', 'server_port_start']
}

// 列类型推断：按子key名猜一个合理默认值，人工可改
function guessColumnType(subKey) {
  if (/_ports$/.test(subKey) || subKey === 'ports') return 'port-list'
  if (/^(vlan_|.*_agg$|.*_domain$|.*_priority.*|.*_as$)/.test(subKey)) return 'int'
  return 'string'
}

// 类型推断：按参数名的后缀/前缀猜一个合理默认值，人工可改
// subKeys 为数组：有子key 的是明细表，空数组说明是被 for 遍历但没引用子字段的纯标量列表
function guessType(key, subKeys) {
  if (subKeys && subKeys.length) return 'table'
  if (subKeys) return 'string-list'
  if (/_ports$/.test(key)) return 'port-list'
  if (/_permit$|_list$/.test(key)) return 'string-list'
  if (/^(vlan_|stp_|server_count|hsrp_group|.*_agg$|.*_domain$|.*_start$|.*_revision$|.*_priority.*)/.test(key)) return 'int'
  if (key === 'idc') return 'select'
  return 'string'
}

function guessScope(key) {
  // 网管类参数整批次一致，业务类按单元填
  const batch = ['idc', 'room_tag', 'mgmt_vrf', 'mgmt_if', 'timezone', 'admin_password',
    'dns_server', 'mgmt_gw', 'tacacs_host', 'tacacs_key', 'ntp_server',
    'syslog_host1', 'syslog_host2', 'snmp_community', 'snmp_acl_v4', 'snmp_acl_v6',
    'snmp_acl_permit', 'boot_image']
  return batch.indexOf(key) >= 0 ? 'batch' : 'group'
}

// 扫描一份 configs（{ 厂商: 配置文本 }），返回参数清单；existing 用于保留已调整过的设置。
function scanTemplateParams(configs, existing) {
  return poapApi.extractTemplateParams({ configs: configs || {} }).then(res => {
    const payload = (res && res.data && res.data.data) || {}
    return buildParamsFromExtract(payload, existing)
  })
}

// 把后端提取结果合成参数清单
// payload 形如 { 厂商: {variables, objects, collections, errors…} }
function buildParamsFromExtract(payload, existing) {
  const prev = {}
  ;(existing || []).forEach(p => { prev[p.key || p.param_key] = p })

  const keys = {}
  const errors = []
  const subKeysOf = {}  // 集合/对象名 -> 子key清单（如 peerlink_ports -> [local, remote]）
  const singleOf = {}   // 没被 for 遍历、只是单个对象的根名（如 to_core1_ip），渲染成单行明细表

  Object.keys(payload || {}).forEach(vendor => {
    const info = payload[vendor] || {}

    ;(info.errors || []).forEach(e => {
      errors.push({ vendor: vendor, lineno: e.lineno, message: e.message })
    })

    ;(info.variables || []).forEach(k => { keys[k] = 1 })

    // 集合：按派生参数展开（server_ports 等），否则集合名本身作为参数；
    // 带子key（collections['coll.sub']）的记为明细表的列，没有子key 的是纯标量列表
    const collections = info.collections || {}
    Object.keys(collections).forEach(coll => {
      const root = coll.split('.')[0]
      if (DERIVED_SETS[root]) {
        DERIVED_SETS[root].forEach(x => { keys[x] = 1 })
        return
      }
      keys[root] = 1
      subKeysOf[root] = subKeysOf[root] || []
      ;(collections[coll] || []).forEach(sub => {
        if (subKeysOf[root].indexOf(sub) < 0) subKeysOf[root].push(sub)
      })
    })

    // 对象：没被 for 遍历，但按 a.b 取过字段的单个对象（如 to_core1_ip.local/.remote）
    const objects = info.objects || {}
    Object.keys(objects).forEach(root => {
      keys[root] = 1
      singleOf[root] = true
      ;(objects[root] || []).forEach(sub => {
        subKeysOf[root] = subKeysOf[root] || []
        if (subKeysOf[root].indexOf(sub) < 0) subKeysOf[root].push(sub)
      })
    })
  })

  const all = Object.keys(keys)
  const order = (existing || []).map(p => p.key || p.param_key)
  all.sort((x, y) => {
    const ix = order.indexOf(x), iy = order.indexOf(y)
    return (ix < 0 ? 999 : ix) - (iy < 0 ? 999 : iy)
  })

  const result = all.map(k => {
    const old = prev[k] || {}
    const subKeys = subKeysOf[k]
    let type = old.type || guessType(k, subKeys)
    // 结构变了就以结构为准：有子字段且旧类型是标量 -> 明细表；
    // 被 for 遍历但没子字段、旧类型还是文本 -> 文本列表。
    // json-text 是模板作者有意为之的，保留。
    const SCALAR_TYPES = ['string', 'int', 'select', 'port-list', 'string-list']
    if (subKeys && subKeys.length && SCALAR_TYPES.indexOf(type) >= 0) {
      type = 'table'
    } else if (subKeys && !subKeys.length && type === 'string') {
      type = 'string-list'
    }
    const p = {
      key: k,
      label: old.label || k,
      type: type,
      scope: old.scope || guessScope(k),
      path: old.path || k,
      sort_num: 0,
      required: !!old.required
    }
    ;['default', 'placeholder', 'help', 'options', 'columns', 'min', 'max', 'row_unit', 'max_rows']
      .forEach(f => { if (old[f] !== undefined) p[f] = old[f] })
    // 明细表但还没列定义：按扫描到的子key生成一份默认列，人工可在面板里精修
    if (p.type === 'table' && !(p.columns && p.columns.length) && subKeys && subKeys.length) {
      p.columns = subKeys.map(sub => ({ key: sub, label: sub, type: guessColumnType(sub) }))
    }
    // 单个对象（没被 for 遍历，只是按 a.b 取字段）：明细表只给一行，不能加删
    if (p.type === 'table' && singleOf[k] && p.max_rows === undefined) {
      p.max_rows = 1
    }
    return p
  })

  result.forEach((p, i) => { p.sort_num = (i + 1) * 10 })
  result.errors = errors
  return result
}

export default {
  name: 'PoapTemplate',

  data() {
    return {
      templates: [],
      loading: false,
      currentPage: 1,
      pageSize: 20,
      cfgTab: '',
      cfgPaneTab: 'cfg',
      drawerVisible: false,
      editing: null,
      isNew: false,
      scanning: false,
      saving: false,
      tab: 'basic',
      // 历史版本
      historyVisible: false,
      historyVendor: '',
      historyList: [],
      historyLoading: false,
      snapshotDetail: null
    }
  },

  computed: {
    PARAM_TYPES() { return PARAM_TYPES },
    PARAM_SCOPES() { return PARAM_SCOPES },
    COLUMN_TYPES() { return COLUMN_TYPES },
    CUSTOM_FILTERS() { return CUSTOM_FILTERS },
    BUILTIN_FILTERS() { return BUILTIN_FILTERS },
    JINJA_TESTS() { return JINJA_TESTS },

    filteredTemplates() {
      const start = (this.currentPage - 1) * this.pageSize
      return this.templates.slice(start, start + this.pageSize)
    },

    cfgVendors() {
      return this.editing ? Object.keys(this.editing.configs || {}) : []
    }
  },

  methods: {
    vendorTagType,

    fmtTime(ts) {
      if (!ts) return '—'
      const n = parseInt(ts, 10)
      if (isNaN(n)) return ts
      const d = new Date(n * 1000)
      const p = x => String(x).padStart(2, '0')
      return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
    },

    load() {
      this.loading = true
      listTemplates().then(list => {
        this.templates = list || []
      }).catch(err => {
        this.$message.error(`加载模板失败：${err.message}`)
      }).finally(() => {
        this.loading = false
      })
    },

    handleSizeChange(val) {
      this.pageSize = val
      this.currentPage = 1
    },

    handleCurrentChange(val) {
      this.currentPage = val
    },

    // 某厂商的配置对象（保证存在）
    cfgObj(vendor) {
      return (this.editing.configs || {})[vendor] || {}
    },

    cfgOf(vendor) {
      return this.cfgObj(vendor).config_a || ''
    },

    setCfg(vendor, val) {
      let c = this.editing.configs[vendor]
      if (!c) {
        c = { config_a: '', params: [] }
        this.$set(this.editing.configs, vendor, c)
      }
      this.$set(c, 'config_a', val)
    },

    cfgVersion(vendor) {
      return this.cfgObj(vendor).version || (this.isNew ? 1 : 0)
    },

    paramsOf(vendor) {
      const c = this.cfgObj(vendor)
      return c.params || []
    },

    paramPlaceholders(vendor) {
      return this.paramsOf(vendor).map(p => `{{ ${p.key} }}`).join('  ')
    },

    // 扫描单个厂商：把该厂商的 config_a 送后端提取，结果写回该厂商 params
    rescanParams(vendor) {
      if (!vendor) return
      const cfg = this.cfgObj(vendor)
      const before = (cfg.params || []).length
      this.scanning = true
      scanTemplateParams(
        { [vendor]: cfg.config_a || '' },
        cfg.params || []
      ).then(next => {
        if (!this.editing.configs[vendor]) {
          this.$set(this.editing.configs, vendor, { config_a: '', params: [] })
        }
        this.$set(this.editing.configs[vendor], 'params', next)
        const errs = next.errors || []
        if (errs.length) {
          this.$notify.error({
            title: '模板语法有问题',
            message: errs.map(e => `[${e.vendor}]${e.lineno ? ` 第 ${e.lineno} 行：` : ' '}${e.message}`).join('\n'),
            duration: 0
          })
          return
        }
        const added = next.length - before
        this.$message.success(
          `扫描完成：共 ${next.length} 个参数` +
          (added > 0 ? `，新增 ${added} 个` : (added < 0 ? `，移除 ${-added} 个` : '，无变化')))
      }).catch(err => {
        this.$message.error(`提取参数失败：${err.message}`)
      }).finally(() => {
        this.scanning = false
      })
    },

    moveParam(vendor, i, delta) {
      const arr = this.paramsOf(vendor)
      const j = i + delta
      if (j < 0 || j >= arr.length) return
      const tmp = arr[i]
      arr.splice(i, 1)
      arr.splice(j, 0, tmp)
    },

    // 明细表(table)参数的列定义，供模板作者自己增删/改列
    addColumn(param) {
      if (!param.columns) this.$set(param, 'columns', [])
      param.columns.push({ key: '', label: '', type: 'string' })
    },

    removeColumn(param, idx) {
      (param.columns || []).splice(idx, 1)
    },

    setColumnOptions(col, val) {
      this.$set(col, 'options', val.split(',').map(x => x.trim()).filter(Boolean))
    },

    addVendor() {
      this.$prompt('厂商代号（与 lib_ssh 一致）', '新增厂商配置', {
        inputPlaceholder: 'cisco_nx / h3c / huawei',
        inputValidator: v => {
          if (!v) return '不能为空'
          if (this.editing.configs[v] !== undefined) return '该厂商已存在'
          return true
        }
      }).then(({ value }) => {
        this.$set(this.editing.configs, value, { config_a: '', params: [] })
        this.cfgTab = value
      }).catch(() => {})
    },

    removeVendor(v) {
      this.$confirm(`删除厂商 ${v} 的整份配置？`, '删除厂商配置', {
        type: 'warning',
        confirmButtonText: '删除',
        cancelButtonText: '取消'
      }).then(() => {
        this.$delete(this.editing.configs, v)
        const ks = Object.keys(this.editing.configs)
        this.cfgTab = ks.length ? ks[0] : ''
      }).catch(() => {})
    },

    newTpl() {
      this.editing = blankTemplate()
      this.cfgTab = ''
      this.cfgPaneTab = 'cfg'
      this.isNew = true
      this.tab = 'basic'
      this.drawerVisible = true
    },

    editTpl(row) {
      getTemplateDetail(row.tid).then(detail => {
        if (!detail) return
        const d = Object.assign({}, detail)
        d.configs = d.configs || {}
        // 保证每个厂商都有 params 数组
        Object.keys(d.configs).forEach(v => {
          if (!Array.isArray(d.configs[v].params)) d.configs[v].params = []
        })
        this.editing = d
        this.isNew = false
        this.tab = 'basic'
        this.cfgTab = Object.keys(d.configs)[0] || ''
        this.cfgPaneTab = 'cfg'
        this.drawerVisible = true
      }).catch(err => {
        this.$message.error(`加载模板详情失败：${err.message}`)
      })
    },

    save() {
      if (!this.editing.name) { this.$message.error('模板名称不能为空'); return }
      if (!this.cfgVendors.length) { this.$message.error('至少添加一个厂商的配置'); return }

      const vendors = this.cfgVendors
      this.saving = true
      // 逐厂商重新扫描，保证参数清单与该厂商最新配置同步
      const jobs = vendors.map(v => {
        const cfg = this.cfgObj(v)
        return scanTemplateParams(
          { [v]: cfg.config_a || '' },
          cfg.params || []
        ).then(params => ({ vendor: v, params }))
      })

      Promise.all(jobs).then(results => {
        // 有语法错误则阻断
        const errMsgs = []
        results.forEach(r => {
          (r.params.errors || []).forEach(e => {
            errMsgs.push(`[${e.vendor}]${e.lineno ? ` 第 ${e.lineno} 行：` : ' '}${e.message}`)
          })
        })
        if (errMsgs.length) {
          this.$notify.error({
            title: '模板语法有问题，未保存',
            message: errMsgs.join('\n'),
            duration: 0
          })
          return
        }

        // 组装 payload
        const configs = {}
        results.forEach(r => {
          const cfg = this.cfgObj(r.vendor)
          configs[r.vendor] = {
            config_a: cfg.config_a || '',
            params: r.params
          }
          if (!this.isNew) configs[r.vendor].increment_version = true
        })
        const payload = {
          tid: this.editing.tid,
          name: this.editing.name,
          arch_type: this.editing.arch_type || '',
          description: this.editing.description || '',
          tags: this.editing.tags || [],
          is_active: this.editing.is_active !== undefined ? this.editing.is_active : 1,
          min_expand_unit: this.editing.min_expand_unit || 1,
          configs: configs
        }

        const call = this.isNew ? createTemplate(payload) : updateTemplate(payload)
        return call.then(() => {
          this.drawerVisible = false
          this.load()
          this.$message.success(this.isNew ? '模板已创建' : '模板已保存（已改动厂商版本 +1）')
        })
      }).catch(err => {
        this.$message.error(`保存失败：${err.message}`)
      }).finally(() => {
        this.saving = false
      })
    },

    dupTpl(row) {
      duplicateTemplate(row.tid).then(() => {
        this.load()
        this.$message.success('已复制')
      }).catch(err => {
        this.$message.error(`复制失败：${err.message}`)
      })
    },

    delTpl(row) {
      this.$confirm(`删除模板「${row.name}」？`, '确认删除', { type: 'warning' }).then(() => {
        return deleteTemplate(row.tid).then(() => {
          this.load()
          this.$message.success('已删除')
        })
      }).catch(() => {})
    },

    openHistory(vendor) {
      this.historyVendor = vendor
      this.snapshotDetail = null
      this.historyVisible = true
      this.historyLoading = true
      getSnapshotList(this.editing.tid, vendor).then(list => {
        this.historyList = list || []
      }).catch(err => {
        this.$message.error(`加载历史版本失败：${err.message}`)
      }).finally(() => {
        this.historyLoading = false
      })
    },

    openSnapshot(row) {
      getSnapshotDetail(this.editing.tid, this.historyVendor, row.version).then(d => {
        this.snapshotDetail = d
      }).catch(err => {
        this.$message.error(`加载快照失败：${err.message}`)
      })
    },

    useTpl(row) {
      this.$router.push({ path: '/pages/poap/poap_onboard', query: { tid: row.tid } })
    }
  },

  created() {
    this.load()
  }
}
</script>

<style scoped>
.poap-tpl-page { padding: 15px; background: #fff; }

.tpl-toolbar {
  display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px;
}

.section-title { font-size: 14px; font-weight: 600; color: #303133; }

.tn { font-weight: 600; margin-right: 6px; }

.danger { color: #f56c6c; }

.tpl-pager { margin-top: 12px; text-align: right; }

.tpl-editor { padding: 15px 20px 70px; }

.st { margin: 0 3px 2px 0; }

.vendor-head {
  display: flex; justify-content: space-between; align-items: center;
  padding: 6px 0 10px; font-size: 12px;
}

.vendor-ver { color: #909399; }
.vendor-ver .el-tag { margin-right: 6px; }

.cfg-ta >>> textarea {
  font-family: Menlo, Consolas, monospace; font-size: 12px; line-height: 1.6;
}

.ta-hint { font-size: 11px; color: #909399; margin-top: 8px; line-height: 1.7; }

.ph { font-family: Menlo, Consolas, monospace; word-break: break-all; }

.no-vendor {
  text-align: center; color: #909399; font-size: 13px; padding: 30px;
  border: 1px dashed #dcdfe6; border-radius: 4px;
}

.cfg-toolbar {
  display: flex; justify-content: space-between; align-items: center;
  padding: 0 0 10px;
}
.cfg-toolbar-tip { font-size: 13px; color: #606266; font-weight: 600; }

.muted { color: #c0c4cc; }

/* 可用过滤器与测试 */
.filter-help {
  border: 1px solid #ebeef5; border-radius: 4px; background: #fafbfc;
  padding: 10px 12px 6px; margin-bottom: 12px;
}
.filter-help-head {
  display: flex; align-items: baseline; flex-wrap: wrap; gap: 10px; margin-bottom: 8px;
}
.fh-title { font-size: 12px; font-weight: 600; color: #606266; }
.fh-tip { font-size: 12px; color: #909399; }
.fg { display: flex; align-items: baseline; gap: 10px; margin: 4px 0; }
.fg-label { flex: none; width: 84px; font-size: 12px; color: #909399; }
.fg-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.fk {
  font-family: Menlo, Consolas, monospace; font-size: 12px; cursor: default;
  line-height: 20px; padding: 0 6px; border-radius: 3px;
  background: #f0f2f5; color: #606266; border: 1px solid #e4e7ed;
}
.fk-accent { color: #409eff; }
.fk-test { color: #67c23a; }
.fg-note { font-size: 11px; color: #909399; margin: 4px 0 6px 94px; line-height: 1.7; }
.fg-note code { font-family: Menlo, Consolas, monospace; color: #606266; }

.pkey { font-family: Menlo, Consolas, monospace; font-size: 12px; color: #409eff; }

.param-toolbar { margin-bottom: 10px; display: flex; align-items: center; }
.param-tip { font-size: 12px; color: #909399; margin-left: 12px; }

.col-editor { padding: 6px 10px 10px 30px; background: #fafafa; }
.col-editor-head {
  display: flex; align-items: center; justify-content: space-between;
  font-size: 12px; color: #606266; margin-bottom: 6px;
}
.col-editor-mode { font-size: 12px; }
.col-type-cell { display: flex; align-items: center; gap: 6px; }
.col-count { flex: none; }

.snap-detail { margin-top: 10px; }
.snap-label { font-size: 12px; color: #606266; margin: 10px 0 4px; }

.drawer-footer {
  position: absolute; bottom: 0; left: 0; right: 0; padding: 12px 20px;
  border-top: 1px solid #ebeef5; background: #fff; text-align: right;
}
</style>
