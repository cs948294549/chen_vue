<template>
  <div class="poap-intent-page">
    <el-alert type="info" :closable="false" show-icon style="margin-bottom:12px">
      <template slot="title">
        意图在配置模板之上再封装一层：用户只填统一入参，由<b>意图级转换脚本</b>一次推导出全部
        「设备IP × 模板 × 厂商」的参数，一个索引产出一份配置。脚本在服务端独立子进程中执行，带超时与内存上限。
      </template>
    </el-alert>

    <div class="tpl-toolbar">
      <span class="section-title">意图列表（{{ intents.length }}）</span>
      <div>
        <el-button size="mini" type="primary" icon="el-icon-plus" @click="newIntent">新建意图</el-button>
      </div>
    </div>

    <el-table :data="intents" border size="mini" v-loading="loading">
      <el-table-column prop="name" label="意图名称" min-width="170">
        <template slot-scope="s">
          <span class="tn">{{ s.row.name }}</span>
          <el-tag v-if="!s.row.is_active" size="mini" type="info">停用</el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="description" label="说明" min-width="240" show-overflow-tooltip></el-table-column>
      <el-table-column label="引用模板" min-width="200">
        <template slot-scope="s">
          <el-tag v-for="(b, bi) in s.row.bindings || []" :key="bi" size="mini" class="st">
            {{ tplName(b.tid) }}<span v-if="b.vendor" class="st-v">{{ b.vendor }}</span>
          </el-tag>
          <span v-if="!(s.row.bindings || []).length" class="muted">—</span>
        </template>
      </el-table-column>
      <el-table-column label="入参" width="70" align="center">
        <template slot-scope="s">{{ s.row.input_count || 0 }}</template>
      </el-table-column>
      <el-table-column label="更新" width="140" align="center">
        <template slot-scope="s">{{ fmtTime(s.row.updated_at) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="200" align="center">
        <template slot-scope="s">
          <el-button type="text" size="mini" @click="editIntent(s.row)">编辑</el-button>
          <el-button type="text" size="mini" @click="openRun(s.row)">试运行</el-button>
          <el-button type="text" size="mini" class="danger" @click="delIntent(s.row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <!-- ========== 编辑抽屉 ========== -->
    <el-drawer :title="editing ? (isNew ? '新建意图' : `编辑意图：${editing.name || '未命名'}`) : ''"
               :visible.sync="drawerVisible" size="72%" :wrapper-closable="false">
      <div v-if="editing" class="intent-editor">
        <el-tabs v-model="tab">
          <el-tab-pane label="基本信息" name="basic">
            <el-form :model="editing" label-width="120px" size="small">
              <el-row :gutter="12">
                <el-col :span="14">
                  <el-form-item label="意图名称" required>
                    <el-input v-model="editing.name" placeholder="rsw 上线 / csw 扩容"></el-input>
                  </el-form-item>
                </el-col>
                <el-col :span="10">
                  <el-form-item label="架构类型">
                    <el-input v-model="editing.arch_type" placeholder="mdu-rsw"></el-input>
                  </el-form-item>
                </el-col>
              </el-row>
              <el-form-item label="说明">
                <el-input v-model="editing.description" type="textarea" :rows="2"></el-input>
              </el-form-item>
              <el-form-item label="标签">
                <el-select v-model="editing.tags" multiple allow-create filterable default-first-option
                           style="width:100%" placeholder="rsw / mdu">
                  <el-option v-for="t in (editing.tags || [])" :key="t" :label="t" :value="t"></el-option>
                </el-select>
              </el-form-item>
            </el-form>
          </el-tab-pane>

          <!-- 入参 -->
          <el-tab-pane :label="`入参 (${(editing.input_schema || []).length})`" name="input">
            <el-alert type="info" :closable="false" style="margin-bottom:10px">
              <template slot="title">
                入参 key 与模板参数名无关，转换代码负责把入参映射成各设备的模板参数。
                设备数量、IP、模板归属都由转换脚本推导，不需要在这里声明。
              </template>
            </el-alert>
            <div class="param-toolbar">
              <el-button size="mini" type="primary" icon="el-icon-plus" @click="addInputParam">新增入参</el-button>
            </div>
            <el-table :data="editing.input_schema" border size="mini">
              <el-table-column type="expand" width="28">
                <template slot-scope="s">
                  <div v-if="s.row.type === 'table'" class="col-editor">
                    <div class="col-editor-head">
                      <span>表格列定义</span>
                      <el-button size="mini" icon="el-icon-plus" @click="addColumn(s.row)">加一列</el-button>
                    </div>
                    <el-table :data="s.row.columns || []" border size="mini">
                      <el-table-column label="列 key" width="150">
                        <template slot-scope="cs"><el-input v-model="cs.row.key" size="mini"></el-input></template>
                      </el-table-column>
                      <el-table-column label="显示名称" width="140">
                        <template slot-scope="cs"><el-input v-model="cs.row.label" size="mini"></el-input></template>
                      </el-table-column>
                      <el-table-column label="控件" width="120">
                        <template slot-scope="cs">
                          <el-select v-model="cs.row.type" size="mini" style="width:100%">
                            <el-option v-for="t in COLUMN_TYPES" :key="t.value" :label="t.label" :value="t.value"></el-option>
                          </el-select>
                        </template>
                      </el-table-column>
                      <el-table-column label="操作" width="60" align="center">
                        <template slot-scope="cs">
                          <el-button type="text" size="mini" icon="el-icon-delete" class="danger-btn"
                                     @click="removeColumn(s.row, cs.$index)"></el-button>
                        </template>
                      </el-table-column>
                    </el-table>
                  </div>
                  <div v-else class="muted" style="padding:4px 0">该控件无需列定义</div>
                </template>
              </el-table-column>
              <el-table-column label="参数名" width="150">
                <template slot-scope="s"><el-input v-model="s.row.key" size="mini"></el-input></template>
              </el-table-column>
              <el-table-column label="显示名称" width="130">
                <template slot-scope="s"><el-input v-model="s.row.label" size="mini"></el-input></template>
              </el-table-column>
              <el-table-column label="控件" width="120">
                <template slot-scope="s">
                  <el-select v-model="s.row.type" size="mini" style="width:100%">
                    <el-option v-for="t in PARAM_TYPES" :key="t.value" :label="t.label" :value="t.value"></el-option>
                  </el-select>
                </template>
              </el-table-column>
              <el-table-column label="默认值" width="110">
                <template slot-scope="s">
                  <el-input v-if="!['table','port-list','string-list'].includes(s.row.type)"
                            v-model="s.row.default" size="mini"></el-input>
                  <span v-else class="muted">—</span>
                </template>
              </el-table-column>
              <el-table-column label="必填" width="56" align="center">
                <template slot-scope="s"><el-switch v-model="s.row.required"></el-switch></template>
              </el-table-column>
              <el-table-column label="说明" min-width="150">
                <template slot-scope="s"><el-input v-model="s.row.help" size="mini"></el-input></template>
              </el-table-column>
              <el-table-column label="顺序" width="70" align="center">
                <template slot-scope="s">
                  <el-button type="text" size="mini" icon="el-icon-top" :disabled="s.$index === 0"
                             @click="moveItem(editing.input_schema, s.$index, -1)"></el-button>
                  <el-button type="text" size="mini" icon="el-icon-bottom"
                             :disabled="s.$index === editing.input_schema.length - 1"
                             @click="moveItem(editing.input_schema, s.$index, 1)"></el-button>
                </template>
              </el-table-column>
              <el-table-column label="操作" width="60" align="center">
                <template slot-scope="s">
                  <el-button type="text" size="mini" icon="el-icon-delete" class="danger-btn"
                             @click="editing.input_schema.splice(s.$index, 1)"></el-button>
                </template>
              </el-table-column>
            </el-table>
          </el-tab-pane>

          <!-- 模板绑定：声明这个意图产出配置时可用的 模板 × 厂商 -->
          <el-tab-pane :label="`模板绑定 (${(editing.bindings || []).length})`" name="binding">
            <el-alert type="info" :closable="false" style="margin-bottom:10px">
              <template slot="title">
                绑定声明转换脚本可能产出的<b>模板 × 厂商</b>组合，并给出下发顺序和模式。
                脚本返回的每个索引（设备IP|模板|厂商）都必须落在某条绑定里，没绑定直接报错。
                绑定手动逐条添加，<b>不按模板的厂商列表自动生成</b>：新增厂商需要完整适配。
              </template>
            </el-alert>
            <div class="param-toolbar">
              <el-button size="mini" type="primary" icon="el-icon-plus" @click="addBinding">新增绑定</el-button>
            </div>
            <el-table :data="editing.bindings" border size="mini">
              <el-table-column label="模板" min-width="200">
                <template slot-scope="s">
                  <el-select v-model="s.row.tid" size="mini" style="width:100%" placeholder="选择模板" filterable>
                    <el-option v-for="t in templates" :key="t.tid" :label="t.name" :value="t.tid"></el-option>
                  </el-select>
                </template>
              </el-table-column>
              <el-table-column label="模板ID" min-width="190">
                <template slot-scope="s">
                  <span v-if="s.row.tid" class="mono tid-cell">{{ s.row.tid }}</span>
                  <span v-else class="muted">—</span>
                  <el-button v-if="s.row.tid" type="text" size="mini" icon="el-icon-document-copy"
                             @click="copyText(s.row.tid, 'tid 已复制')"></el-button>
                </template>
              </el-table-column>
              <el-table-column label="厂商" width="150">
                <template slot-scope="s">
                  <el-select v-model="s.row.vendor" size="mini" style="width:100%" placeholder="选择厂商">
                    <el-option v-for="v in vendorsOf(s.row.tid)" :key="v" :label="v" :value="v"></el-option>
                  </el-select>
                </template>
              </el-table-column>
              <el-table-column width="130">
                <template slot="header">
                  <span>模式</span>
                  <el-tooltip placement="top">
                    <div slot="content" style="line-height:1.7">
                      新建：空设备，模板写的是整份配置<br>
                      增量：现网设备，模板只写新增的几行<br>
                      只标注风险与下发顺序，<b>不会裁剪渲染结果</b>
                    </div>
                    <i class="el-icon-question param-help-icon"></i>
                  </el-tooltip>
                </template>
                <template slot-scope="s">
                  <el-select v-model="s.row.mode" size="mini" style="width:100%"
                             @change="v => onModeChange(s.row)">
                    <el-option label="新建" value="create"></el-option>
                    <el-option label="增量" value="modify"></el-option>
                  </el-select>
                </template>
              </el-table-column>
              <el-table-column width="100">
                <template slot="header">
                  <span>顺序</span>
                  <el-tooltip content="数字小的先下发。增量默认 10，新建默认 20" placement="top">
                    <i class="el-icon-question param-help-icon"></i>
                  </el-tooltip>
                </template>
                <template slot-scope="s">
                  <el-input-number v-model="s.row.order" size="mini" :min="1" :max="99"
                                   :controls="false" style="width:100%"></el-input-number>
                </template>
              </el-table-column>
              <el-table-column label="操作" width="60" align="center">
                <template slot-scope="s">
                  <el-button type="text" size="mini" icon="el-icon-delete" class="danger-btn"
                             @click="editing.bindings.splice(s.$index, 1)"></el-button>
                </template>
              </el-table-column>
            </el-table>
            <div v-if="!(editing.bindings || []).length" class="muted" style="padding:10px 0">
              还没有绑定模板
            </div>
            <!-- 只提示，不自动补行：厂商适配必须人工完成 -->
            <div v-if="unboundVendors.length" class="unbound-tip">
              以下厂商在模板里有配置，但本意图还没绑定，运行时不会为它们生成配置：
              <el-tag v-for="u in unboundVendors" :key="u.key" size="mini" type="info" class="st">{{ u.name }}</el-tag>
            </div>
          </el-tab-pane>

          <!-- 转换脚本：整意图一段，一次推导全部设备 -->
          <el-tab-pane :label="`转换脚本 v${editing.code_version || 1}`" name="code">
            <el-alert type="warning" :closable="false" style="margin-bottom:10px">
              <template slot="title">
                入参就是「入参」页里的平铺参数表。入口约定
                <span v-pre><code>def params(inputs)</code></span> 只收一个参数，返回
                <span v-pre><code>{"设备IP|模板tid|厂商": {模板参数...}}</code></span>：
                设备数量、每台设备用哪个模板全部由脚本推导，一个索引产出一份配置。
                脚本在服务端独立子进程中执行，带超时与内存上限；只能 import
                <b>ipaddress / re / math / itertools / collections / json</b> 等纯计算模块，
                不能读写文件、联网或起子进程。业务校验错误用
                <span v-pre><code>raise IntentBusinessError("...")</code></span> 抛出，信息会原样展示给使用者。
              </template>
            </el-alert>
            <div class="script-head">
              <el-tag size="mini" type="info">v{{ editing.code_version || 1 }}</el-tag>
              <span>
                <el-button size="mini" icon="el-icon-magic-stick"
                           @click="insertScriptSkeleton">插入模板</el-button>
                <el-button size="mini" type="primary" plain icon="el-icon-video-play"
                           @click="openTest">测试</el-button>
                <el-button size="mini" icon="el-icon-time" :disabled="isNew"
                           @click="openHistory">历史版本</el-button>
              </span>
            </div>
            <el-input type="textarea" :rows="20" v-model="editing.code" class="code-ta"
                      placeholder="def params(inputs): ..."></el-input>
            <div class="ta-hint">
              返回示例：<span v-pre><code>{"10.0.0.1|rsw_tpl|h3c": {"hostname": "rsw-01", ...},
              "10.0.0.3|csw_tpl|h3c": {"hostname": "csw-01", ...}}</code></span>
            </div>
          </el-tab-pane>
        </el-tabs>

        <div class="drawer-footer">
          <el-button size="small" @click="drawerVisible = false">取消</el-button>
          <el-button size="small" type="primary" icon="el-icon-check"
                     :loading="saving" @click="saveIntent">保存意图</el-button>
        </div>
      </div>
    </el-drawer>

    <!-- ========== 脚本历史版本（只查看） ========== -->
    <el-dialog :title="`历史版本 - ${historyLabel}`" :visible.sync="historyVisible"
               width="800px" append-to-body>
      <el-alert type="info" :closable="false" style="margin-bottom:10px">
        <template slot="title">
          只提供查看。要回退就把旧版脚本复制回编辑框再保存，这样改动仍走一次正常升版。
        </template>
      </el-alert>
      <el-table :data="historyList" border size="mini" v-loading="historyLoading"
                highlight-current-row @row-click="openSnapshot" style="cursor:pointer">
        <el-table-column label="版本" width="70" align="center">
          <template slot-scope="s"><el-tag size="mini" type="info">v{{ s.row.version }}</el-tag></template>
        </el-table-column>
        <el-table-column prop="updated_by" label="修改人" width="110"></el-table-column>
        <el-table-column label="时间" width="150">
          <template slot-scope="s">{{ fmtTime(s.row.updated_at) }}</template>
        </el-table-column>
        <el-table-column prop="change_summary" label="变更摘要" show-overflow-tooltip></el-table-column>
      </el-table>
      <div v-if="!historyLoading && !historyList.length" class="muted"
           style="padding:12px;text-align:center">
        暂无历史版本（保存后产生）
      </div>
      <div v-if="snapshotDetail" class="snap-detail">
        <el-divider content-position="left">v{{ snapshotDetail.version }} 脚本内容</el-divider>
        <el-input type="textarea" :rows="14" readonly :value="snapshotDetail.code" class="code-ta"></el-input>
        <div class="snap-ops">
          <el-button size="mini" icon="el-icon-document-copy"
                     @click="copyText(snapshotDetail.code, '脚本已复制')">复制脚本</el-button>
        </div>
      </div>
      <div slot="footer">
        <el-button size="small" @click="historyVisible = false">关闭</el-button>
      </div>
    </el-dialog>

    <!-- ========== 单脚本测试 ========== -->
    <el-dialog :title="`测试脚本 - ${testLabel}`" :visible.sync="testVisible"
               width="1000px" append-to-body :close-on-click-modal="false">
      <el-row :gutter="12">
        <el-col :span="10">
          <div class="panel">
            <div class="panel-head">
              入参 inputs（JSON）
              <el-button type="text" size="mini" style="float:right;padding:0" @click="fillSampleInputs">
                填入示例
              </el-button>
            </div>
            <el-input type="textarea" :rows="20" v-model="testInputsText"
                      class="code-ta" placeholder='{"idc": "dc19", "hosts": [...]}'></el-input>
            <div class="ta-hint">
              当前编辑框里的脚本会被发送到后端执行，不需要先保存。
              inputs 就是「入参」页的平铺参数表，脚本里用 inputs["字段名"] 取值。
            </div>
          </div>
        </el-col>
        <el-col :span="14">
          <div class="panel">
            <div class="panel-head">
              执行结果
              <span v-if="testResult" class="head-extra">
                <el-tag size="mini" :type="testResult.ok ? 'success' : 'danger'">
                  {{ testResult.ok ? '成功' : '失败' }}
                </el-tag>
                <span v-if="testResult.elapsed_ms !== undefined" class="elapsed">{{ testResult.elapsed_ms }} ms</span>
              </span>
              <el-button type="text" size="mini" style="float:right;padding:0"
                         :loading="testing" @click="runTest">执行</el-button>
            </div>
            <div v-if="testError" class="test-error">{{ testError }}</div>

            <template v-if="testResult && testResult.ok">
              <div class="snap-label">返回的索引与对齐</div>
              <el-table :data="testResult.entries || []" border size="mini">
                <el-table-column label="索引" min-width="220" show-overflow-tooltip>
                  <template slot-scope="s"><span class="mono">{{ s.row.key }}</span></template>
                </el-table-column>
                <el-table-column label="对齐" width="70" align="center">
                  <template slot-scope="s">
                    <el-tag size="mini" :type="s.row.ok ? 'success' : 'danger'">
                      {{ s.row.ok ? '通过' : '有问题' }}
                    </el-tag>
                  </template>
                </el-table-column>
                <el-table-column label="说明" min-width="180" show-overflow-tooltip>
                  <template slot-scope="s">{{ s.row.message || '—' }}</template>
                </el-table-column>
              </el-table>
              <div v-if="(testResult.entries || []).length === 0" class="muted" style="padding:6px 0">
                脚本返回了空字典
              </div>
              <div class="snap-label">返回的原始字典</div>
              <pre class="json-view">{{ testParamsJson }}</pre>
            </template>
            <div v-else-if="!testError" class="muted" style="padding:10px 0">
              填好 inputs 后点「执行」
            </div>
          </div>
        </el-col>
      </el-row>
      <div slot="footer">
        <el-button size="small" @click="testVisible = false">关闭</el-button>
        <el-button size="small" type="primary" :loading="testing" @click="runTest">执行</el-button>
      </div>
    </el-dialog>

    <!-- ========== 试运行 ========== -->
    <el-dialog :title="`试运行：${runIntentDef ? runIntentDef.name : ''}`" :visible.sync="runVisible"
               width="80%" top="5vh" append-to-body :close-on-click-modal="false" class="run-dialog">
      <el-row :gutter="16">
        <el-col :span="11">
          <div class="panel run-panel">
            <div class="panel-head">
              入参
              <el-button type="text" size="mini" @click="openImport" style="float:right;padding:0">
                编辑入参 JSON
              </el-button>
            </div>
            <div class="run-form">
              <el-form label-width="140px" size="small" label-position="left">
                <el-form-item v-for="p in runParams" :key="p.key" :label="p.label" :required="p.required">
                  <template slot="label">
                    <span>{{ p.label }}</span>
                    <el-tooltip v-if="p.help" :content="p.help" placement="top">
                      <i class="el-icon-question param-help-icon"></i>
                    </el-tooltip>
                  </template>
                  <el-input v-if="p.type === 'string' || p.type === 'json-text'" v-model="runInputs[p.key]"
                            :placeholder="p.placeholder" style="width:100%"></el-input>
                  <el-input-number v-else-if="p.type === 'int'" v-model="runInputs[p.key]"
                                   :controls="false" style="width:100%"></el-input-number>
                  <el-select v-else-if="p.type === 'select'" v-model="runInputs[p.key]" style="width:100%">
                    <el-option v-for="o in p.options || []" :key="o" :label="o" :value="o"></el-option>
                  </el-select>
                  <el-input v-else-if="p.type === 'string-list' || p.type === 'port-list'"
                            :value="listToText(runInputs[p.key])" placeholder="逗号分隔"
                            style="width:100%" @input="v => runInputs[p.key] = textToList(v)"></el-input>
                  <div v-else-if="p.type === 'table'">
                    <div class="tbl-toolbar">
                      <el-button size="mini" icon="el-icon-plus" @click="addTableRow(runInputs, p)">添加行</el-button>
                    </div>
                    <el-table :data="runInputs[p.key] || []" border size="mini">
                      <el-table-column v-for="col in p.columns || []" :key="col.key" :label="col.label" min-width="110">
                        <template slot-scope="sc">
                          <el-input-number v-if="col.type === 'int'" v-model="sc.row[col.key]"
                                           size="mini" :controls="false" style="width:100%"></el-input-number>
                          <el-input v-else v-model="sc.row[col.key]" size="mini"></el-input>
                        </template>
                      </el-table-column>
                      <el-table-column label="操作" width="55" align="center">
                        <template slot-scope="sc">
                          <el-button type="text" size="mini" icon="el-icon-delete" class="danger-btn"
                                     @click="(runInputs[p.key] || []).splice(sc.$index, 1)"></el-button>
                        </template>
                      </el-table-column>
                    </el-table>
                  </div>
                  <el-input v-else v-model="runInputs[p.key]" :placeholder="p.placeholder" style="width:100%"></el-input>
                </el-form-item>
              </el-form>
              <div class="ta-hint">
                设备数量、每台设备用哪个模板由转换脚本推导，这里只填参数。
              </div>
            </div>
          </div>
        </el-col>
        <el-col :span="13">
          <div class="panel run-panel">
            <div class="panel-head">结果</div>
            <div class="run-log">
              <div v-for="(l, i) in runLogs" :key="i" class="log-line">{{ l }}</div>
              <div v-if="!runLogs.length" class="muted">点「运行转换」查看结果</div>
            </div>
            <el-table :data="runDevices" border size="mini" highlight-current-row
                      @current-change="selectRunDevice">
              <el-table-column prop="_ip" label="设备IP" min-width="130" show-overflow-tooltip></el-table-column>
              <el-table-column label="模板" width="170" show-overflow-tooltip>
                <template slot-scope="sg">{{ tplName(sg.row.tid) }}</template>
              </el-table-column>
              <el-table-column prop="vendor" label="厂商" width="100"></el-table-column>
              <el-table-column label="顺序" width="60" align="center">
                <template slot-scope="sg">{{ sg.row.order }}</template>
              </el-table-column>
              <el-table-column label="模式" width="70" align="center">
                <template slot-scope="sg">
                  <el-tag size="mini" :type="sg.row.mode === 'create' ? 'success' : 'warning'">
                    {{ sg.row.mode === 'create' ? '新建' : '增量' }}
                  </el-tag>
                </template>
              </el-table-column>
              <el-table-column label="对齐" width="70" align="center">
                <template slot-scope="sg">
                  <el-tag size="mini" :type="alignOf(sg.row._ip).ok ? 'success' : 'danger'">
                    {{ alignOf(sg.row._ip).ok ? '通过' : '缺参' }}
                  </el-tag>
                </template>
              </el-table-column>
            </el-table>
            <el-tabs v-model="runTab" class="run-tabs">
              <el-tab-pane label="设备意图" name="intent">
                <pre class="json-view">{{ runJson }}</pre>
              </el-tab-pane>
              <el-tab-pane label="渲染预览" name="render">
                <div v-if="renderMsg" class="render-msg">{{ renderMsg }}</div>
                <pre class="config-view">{{ renderText }}</pre>
              </el-tab-pane>
            </el-tabs>
          </div>
        </el-col>
      </el-row>
      <div slot="footer">
        <el-button size="small" @click="runVisible = false">关闭</el-button>
        <el-button size="small" :disabled="!runDevices.length" @click="submitToOrder">提交工单</el-button>
        <el-button size="small" type="primary" :loading="running" @click="doRun">运行转换</el-button>
      </div>
    </el-dialog>

    <!-- ========== 编辑入参 JSON ========== -->
    <el-dialog title="编辑入参 JSON" :visible.sync="importVisible" width="760px" append-to-body
               :close-on-click-modal="false">
      <el-alert type="warning" :closable="false" show-icon style="margin-bottom:10px">
        <template slot="title">
          导入会<b>整体替换</b>当前入参。内容已预填为当前入参，可直接改完再导入，也可以整段粘贴新的 JSON；
          表格行里的端口列是逗号分隔字符串，也兼容带 iid / inputs 外层的格式。
        </template>
      </el-alert>
      <el-input type="textarea" :rows="18" v-model="importText" class="import-ta"></el-input>
      <div v-if="importError" class="render-msg">{{ importError }}</div>
      <div slot="footer">
        <el-button size="small" @click="importVisible = false">取消</el-button>
        <el-button size="small" icon="el-icon-document-copy" @click="copyImportText">复制</el-button>
        <el-button size="small" type="primary" icon="el-icon-check" @click="doImport">导入</el-button>
      </div>
    </el-dialog>
  </div>
</template>

<script>
import { vendorTagType } from '@/utils/vendor.js'
import poapApi from '@/api/mapis/poap_interface.js'
import intentApi from '@/api/mapis/poap_intent_interface.js'
import archTemplateApi from '@/api/mapis/arch_template_interface.js'
import { PARAM_TYPES, COLUMN_TYPES } from './utils/params'

const LIST_TYPES = ['string-list', 'port-list']

// 下发顺序默认值：增量在前（上游互联口先起来），新建在后
const DEFAULT_ORDER = { modify: 10, create: 20 }

function genIid() {
  return 'intent_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7)
}

// 转换脚本骨架：输入输出结构固定（params(inputs) -> {ip|tid|vendor: 参数}），
// 新写一个意图只需要改 TEMPLATES 和 build_device，其余部分照抄。
// 不同角色的设备（如 rsw / csw）走不同模板、参数形状也完全不同，
// 所以按「角色 -> 模板」分支处理，而不是把同一份参数塞给所有绑定。
const SCRIPT_SKELETON = `# 改这里 1：这个意图涉及哪些角色，每个角色对应哪个模板。
# dev_list 的每一行需要带一个能区分角色的字段（比如 role，取值 "rsw"/"csw"），
# 具体字段名由你自己在「入参」页的表格列里定义。
TEMPLATES = {
    "rsw": {"tid": "tpl_xxxxxxxxxxxxx_xxxxxx", "vendor": "cisco_nx"},
    "csw": {"tid": "tpl_yyyyyyyyyyyyy_yyyyyy", "vendor": "cisco_nx"},
}

# 批量级默认值，所有角色共用
DEFAULTS = {
}


# 改这里 2：一行设备要产出哪个/哪些模板的参数，每个模板的参数形状不同就分支写。
# row 是设备列表里的一行，inputs 是整张平铺入参表（含批量字段）。
# 返回一个列表：[(设备IP, 角色, 该模板的参数字典), ...]——
# 一行只用一个模板就返回一个元素；一台设备要同时下发多个模板（比如基础配置
# + 互联配置）就在这一行里返回多个元素。
def build_device(row, inputs):
    role = (row.get("role") or "").strip()
    ip = (row.get("mgmt_net") or "").split("/")[0]

    if role == "rsw":
        p = dict(DEFAULTS)
        p.update({
        })
        return [(ip, "rsw", p)]

    if role == "csw":
        p = dict(DEFAULTS)
        p.update({
        })
        return [(ip, "csw", p)]

    raise IntentBusinessError("未知角色 role：{}".format(role))


# ==================================================================
# 下面是固定部分，照抄即可，不用每次都改
# ==================================================================

def params(inputs):
    devices = inputs.get("dev_list") or []
    if not devices:
        raise IntentBusinessError("设备列表不能为空")

    out = {}
    for row in devices:
        for ip, role, p in build_device(row, inputs):
            if not ip:
                raise IntentBusinessError("设备行缺少管理地址：{}".format(row))
            tpl = TEMPLATES.get(role)
            if not tpl:
                raise IntentBusinessError("角色 {} 没有对应的模板".format(role))
            key = "{}|{}|{}".format(ip, tpl["tid"], tpl["vendor"])
            out[key] = p
    return out
`

function blankIntent() {
  return {
    iid: genIid(),
    name: '',
    arch_type: '',
    description: '',
    tags: [],
    is_active: 1,
    code: SCRIPT_SKELETON,
    code_version: 1,
    input_schema: [],
    bindings: [],
    test_inputs: []
  }
}

function blankInputParam() {
  return { key: '', label: '', type: 'string', required: false, help: '' }
}

function clone(o) {
  return JSON.parse(JSON.stringify(o))
}

export default {
  name: 'PoapIntent',

  data() {
    return {
      intents: [],
      templates: [],
      // 模板列表接口不带配置全文（只有 vendors），渲染预览要按需取详情，取过的缓存住
      templateDetailCache: {},
      loading: false,
      saving: false,
      drawerVisible: false,
      editing: null,
      isNew: false,
      tab: 'basic',
      // 脚本历史版本（只查看）
      // 转换脚本测试
      testVisible: false,
      testInputsText: '',
      testing: false,
      testResult: null,
      testError: '',
      historyVisible: false,
      historyList: [],
      historyLoading: false,
      snapshotDetail: null,
      // 试运行
      runVisible: false,
      runIntentDef: null,
      runInputs: {},
      running: false,
      runLogs: [],
      runDevices: [],
      runAlign: [],
      currentRunDevice: null,
      runTab: 'intent',
      renderText: '',
      renderMsg: '',
      // 入参 JSON 编辑
      importVisible: false,
      importText: '',
      importError: ''
    }
  },

  computed: {
    PARAM_TYPES() { return PARAM_TYPES },
    COLUMN_TYPES() { return COLUMN_TYPES },

    // 试运行的参数表：意图定义里的一整张入参清单，不区分级别
    runParams() {
      const def = this.runIntentDef
      return (def && def.input_schema) || []
    },

    // 已引用模板里存在、但本意图没有绑定的厂商（只提示，不自动建行）
    unboundVendors() {
      const list = (this.editing && this.editing.bindings) || []
      const tids = []
      list.forEach(b => { if (b.tid && tids.indexOf(b.tid) < 0) tids.push(b.tid) })
      const out = []
      tids.forEach(tid => {
        const tpl = this.templates.find(t => t.tid === tid)
        if (!tpl) return
        ;(tpl.vendors || []).forEach(v => {
          if (!list.some(b => b.tid === tid && b.vendor === v)) {
            out.push({ key: tid + '-' + v, name: this.tplName(tid) + ' · ' + v })
          }
        })
      })
      return out
    },

    testLabel() {
      return (this.editing && this.editing.name) || '未命名意图'
    },

    testParamsJson() {
      if (!this.testResult || !this.testResult.ok) return ''
      return JSON.stringify(this.testResult.params || {}, null, 2)
    },

    historyLabel() {
      return (this.editing && this.editing.name) || '未命名意图'
    },

    runJson() {
      if (!this.currentRunDevice) return '// 选择上方一台设备查看意图 JSON'
      return JSON.stringify(this.currentRunDevice, null, 2)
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
      Promise.all([intentApi.listIntents(), intentApi.listBindableTemplates()])
        .then(([list, tpls]) => {
          this.intents = list || []
          this.templates = tpls || []
        })
        .catch(err => this.$message.error(`加载失败：${err.message}`))
        .finally(() => { this.loading = false })
    },

    newIntent() {
      this.editing = blankIntent()
      this.isNew = true
      this.tab = 'basic'
      this.drawerVisible = true
    },

    editIntent(row) {
      intentApi.getIntent({ iid: row.iid }).then(def => {
        const d = clone(def)
        d.input_schema = d.input_schema || []
        d.bindings = (d.bindings || []).map(b => Object.assign({
          tid: '', vendor: '', mode: 'create', order: DEFAULT_ORDER.create
        }, b))
        d.tags = d.tags || []
        d.code = d.code || ''
        d.code_version = d.code_version || 1
        this.editing = d
        this.isNew = false
        this.tab = 'basic'
        this.drawerVisible = true
      }).catch(err => this.$message.error(`加载意图失败：${err.message}`))
    },

    delIntent(row) {
      this.$confirm(`删除意图「${row.name}」？`, '确认删除', { type: 'warning' }).then(() => {
        return intentApi.deleteIntent({ iid: row.iid }).then(() => {
          this.load()
          this.$message.success('已删除')
        })
      }).catch(() => {})
    },

    // 保存前校验：入参 key 唯一、绑定角色唯一、每个角色都能找到模板
    validateIntent(def) {
      const errs = []
      if (!def.name) errs.push('意图名称不能为空')
      const keys = {}
      ;(def.input_schema || []).forEach((p, i) => {
        if (!p.key) errs.push(`第 ${i + 1} 个入参缺少参数名`)
        if (keys[p.key]) errs.push(`入参 key 重复：${p.key}`)
        keys[p.key] = true
        if (!p.label) errs.push(`入参 ${p.key} 缺少显示名称`)
      })
      if (!(def.bindings || []).length) errs.push('至少绑定一个模板')
      // 一条绑定 = 模板 × 厂商，同一组合只能出现一次
      const combos = {}
      ;(def.bindings || []).forEach((b, i) => {
        const tpl = this.templates.find(t => t.tid === b.tid)
        const label = `${tpl ? tpl.name : '(未选模板)'} / ${b.vendor || '(未选厂商)'}`
        if (!tpl) {
          errs.push(`第 ${i + 1} 条绑定未选择模板`)
        } else if (!b.vendor) {
          errs.push(`绑定 ${label} 未选择厂商`)
        } else if ((tpl.vendors || []).indexOf(b.vendor) < 0) {
          errs.push(`绑定 ${label}：模板 ${tpl.name} 没有 ${b.vendor} 的配置`)
        }
        const combo = `${b.tid}||${b.vendor}`
        if (combos[combo]) errs.push(`绑定重复：${label}`)
        combos[combo] = true
      })
      if (!def.code || !String(def.code).trim()) errs.push('转换脚本不能为空')
      return errs
    },

    saveIntent() {
      const errs = this.validateIntent(this.editing)
      if (errs.length) {
        this.$notify.error({ title: '请先修正以下问题', message: errs.join('\n'), duration: 6000 })
        return
      }
      // 顺序号按清单顺序重排，保持与界面一致
      ;(this.editing.input_schema || []).forEach((p, i) => { p.sort_num = (i + 1) * 10 })

      // 摘要写进脚本快照，便于日后查历史时知道当次改了什么
      this.$prompt('变更摘要（写入脚本版本快照）', '保存意图', {
        inputPlaceholder: '如：rsw 地址偏移改为 +2/+3',
        inputValidator: v => (v && v.trim() ? true : '请填写变更摘要'),
        confirmButtonText: '保存',
        cancelButtonText: '取消'
      }).then(({ value }) => {
        const payload = clone(this.editing)
        payload.change_summary = String(value).trim()
        this.saving = true
        return intentApi.saveIntent(payload).then(() => {
          this.drawerVisible = false
          this.load()
          this.$message.success('已保存')
        })
      }).catch(err => {
        // 取消弹窗不算错误
        if (err === 'cancel' || err === 'close') return
        this.$message.error(`保存失败：${(err && err.message) || '请求失败'}`)
      }).finally(() => { this.saving = false })
    },

    // ==================== 编辑器内的表格操作 ====================

    addInputParam() {
      this.editing.input_schema.push(blankInputParam())
    },

    insertScriptSkeleton() {
      const doInsert = () => { this.editing.code = SCRIPT_SKELETON }
      if ((this.editing.code || '').trim()) {
        this.$confirm('会覆盖当前编辑框里的脚本内容，确定插入模板吗？', '插入脚本模板', {
          confirmButtonText: '插入', cancelButtonText: '取消', type: 'warning'
        }).then(doInsert).catch(() => {})
      } else {
        doInsert()
      }
    },

    addColumn(p) {
      if (!p.columns) this.$set(p, 'columns', [])
      p.columns.push({ key: '', label: '', type: 'string' })
    },

    removeColumn(p, idx) {
      (p.columns || []).splice(idx, 1)
    },

    moveItem(arr, i, delta) {
      const j = i + delta
      if (j < 0 || j >= arr.length) return
      const tmp = arr[i]
      arr.splice(i, 1)
      arr.splice(j, 0, tmp)
    },

    addBinding() {
      // 手动逐条添加，不按模板厂商列表批量生成
      const tpl = this.templates[0] || {}
      const vendors = tpl.vendors || []
      this.editing.bindings.push({
        tid: tpl.tid || '',
        vendor: vendors[0] || '',
        mode: 'create',
        order: DEFAULT_ORDER.create
      })
    },

    // 模式只决定默认下发顺序（增量先于新建），不影响渲染内容；
    // 手动调过顺序的不覆盖
    onModeChange(row) {
      const other = row.mode === 'create' ? 'modify' : 'create'
      if (row.order === undefined || row.order === DEFAULT_ORDER[other]) {
        row.order = DEFAULT_ORDER[row.mode]
      }
    },

    // 已引用模板里存在、但本意图没有绑定脚本的厂商（只做提示）
    tplName(tid) {
      const tpl = this.templates.find(t => t.tid === tid)
      return tpl ? tpl.name : (tid || '未选模板')
    },

    // 某一模板支持的厂商（模板详情里有 vendors）
    vendorsOf(tid) {
      const tpl = this.templates.find(t => t.tid === tid)
      return (tpl && tpl.vendors) || []
    },

    openTest() {
      this.testResult = null
      this.testError = ''
      // 没填过就按入参清单和朴素的值造一份示例
      if (!this.testInputsText) this.testInputsText = JSON.stringify(this.sampleInputs(), null, 2)
      this.testVisible = true
    },

    // 按意图的入参清单造示例：只包含参数表本身的字段
    sampleInputs() {
      const out = {}
      ;(this.editing.input_schema || []).forEach(p => {
        if (!p.key) return
        if (p.default !== undefined && p.default !== '') { out[p.key] = p.default; return }
        if (p.type === 'int') out[p.key] = 1
        else if (p.type === 'table') out[p.key] = []
        else if (p.type === 'port-list' || p.type === 'string-list') out[p.key] = []
        else out[p.key] = ''
      })
      return out
    },

    fillSampleInputs() {
      this.testInputsText = JSON.stringify(this.sampleInputs(), null, 2)
    },

    runTest() {
      let inputs
      try {
        inputs = JSON.parse(this.testInputsText || '{}')
      } catch (e) {
        this.testError = `inputs 不是合法 JSON：${e.message}`
        return
      }
      if (!inputs || typeof inputs !== 'object' || Array.isArray(inputs)) {
        this.testError = 'inputs 必须是一个 JSON 对象'
        return
      }

      this.testing = true
      this.testError = ''
      this.testResult = null
      intentApi.testScript({
        code: (this.editing && this.editing.code) || '',
        inputs: inputs,
        bindings: ((this.editing && this.editing.bindings) || [])
          .filter(b => b.tid && b.vendor)
          .map(b => ({ tid: b.tid, vendor: b.vendor }))
      }).then(r => {
        this.testResult = r || {}
      }).catch(err => {
        // 后端把脚本失败放在 data 里返回；网络/参数错误走这里
        const d = (err && err.data) || {}
        this.testError = (err && err.message) || '测试失败'
        if (d && d.kind !== undefined) this.testResult = d
      }).finally(() => { this.testing = false })
    },

    openHistory() {
      this.snapshotDetail = null
      this.historyList = []
      this.historyVisible = true
      this.historyLoading = true
      intentApi.listSnapshots({ iid: this.editing.iid })
        .then(list => { this.historyList = list || [] })
        .catch(err => this.$message.error(`加载历史版本失败：${err.message}`))
        .finally(() => { this.historyLoading = false })
    },

    openSnapshot(row) {
      intentApi.getSnapshot({ iid: this.editing.iid, version: row.version })
        .then(d => { this.snapshotDetail = d })
        .catch(err => this.$message.error(`加载快照失败：${err.message}`))
    },

    copyText(text, msg) {
      const ta = document.createElement('textarea')
      ta.value = text || ''
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      document.body.removeChild(ta)
      this.$message.success(msg)
    },

    // ==================== 试运行 ====================

    openRun(row) {
      intentApi.getIntent({ iid: row.iid }).then(def => {
        this.runIntentDef = def
        this.runInputs = this.buildRunInputs(def)
        this.runLogs = []
        this.runDevices = []
        this.runAlign = []
        this.currentRunDevice = null
        this.runTab = 'intent'
        this.renderText = ''
        this.renderMsg = '按入参填写后点「运行转换」'
        this.runVisible = true
      }).catch(err => this.$message.error(`加载意图失败：${err.message}`))
    },

    // 入参就是一张平铺的参数表，按默认值初始化；设备由脚本推导
    buildRunInputs(def) {
      const inputs = {}
      ;((def && def.input_schema) || []).forEach(p => {
        if (!p.key) return
        if (LIST_TYPES.indexOf(p.type) >= 0) this.$set(inputs, p.key, [])
        else if (p.type === 'table') this.$set(inputs, p.key, [])
        else this.$set(inputs, p.key, p.default !== undefined ? p.default : '')
      })
      return inputs
    },

    listToText(v) {
      return Array.isArray(v) ? v.join(',') : (v || '')
    },

    textToList(text) {
      return String(text || '').split(',').map(x => x.trim()).filter(Boolean)
    },

    addTableRow(u, p) {
      if (!Array.isArray(u[p.key])) this.$set(u, p.key, [])
      const row = {}
      ;(p.columns || []).forEach(c => { row[c.key] = c.type === 'int' ? undefined : '' })
      u[p.key].push(row)
    },

    // 提交前的必填校验：只校验参数表本身，设备由脚本推导
    validateRunInputs() {
      const errs = []
      const def = this.runIntentDef
      const list = (def && def.input_schema) || []
      list.filter(p => p.required).forEach(p => {
        const v = this.runInputs[p.key]
        if (v === '' || v === undefined || v === null || (Array.isArray(v) && !v.length)) {
          errs.push(`参数「${p.label || p.key}」未填`)
        }
      })
      return errs
    },

    doRun() {
      const errs = this.validateRunInputs()
      if (errs.length) {
        this.$notify.error({ title: '入参不完整', message: errs.slice(0, 8).join('\n'), duration: 6000 })
        return
      }
      this.running = true
      // 已保存的意图用 iid；未保存的草稿才传 def（编辑页试运行场景）
      intentApi.runIntent({ iid: this.runIntentDef.iid, inputs: clone(this.runInputs) })
        .then(r => {
          this.runDevices = r.devices || []
          this.runLogs = r.logs || []
          this.runAlign = r.align || []
          this.currentRunDevice = this.runDevices[0] || null
          this.renderOf(this.currentRunDevice)
          if (this.runDevices.length) {
            this.$message.success(`生成 ${this.runDevices.length} 份配置`)
          }
        })
        .catch(err => {
          this.runDevices = []
          this.runLogs = [`转换失败：${err.message}`]
          this.$notify.error({ title: '转换失败', message: err.message, duration: 0 })
        })
        .finally(() => { this.running = false })
    },

    // ==================== 入参 JSON 编辑 ====================

    // 弹窗内容预填为当前入参，结构和 /poap/intent/run、/poap/intent/test 的 inputs 一致，改完再导入
    openImport() {
      this.importText = JSON.stringify(this.runInputs, null, 2)
      this.importError = ''
      this.importVisible = true
    },

    copyImportText() {
      this.copyText(this.importText, '入参 JSON 已复制')
    },

    // 按入参清单里的类型把导入值规整成表单能直接用的形状：
    // 顶层列表是数组；表格行里的 port-list 列是逗号分隔字符串（和转换脚本的约定一致）
    normalizeImportValue(p, v) {
      if (LIST_TYPES.indexOf(p.type) >= 0) {
        if (Array.isArray(v)) return v.map(x => String(x).trim()).filter(Boolean)
        return this.textToList(v)
      }
      if (p.type === 'int') {
        if (v === '' || v === null || v === undefined) return undefined
        const n = Number(v)
        return isNaN(n) ? undefined : n
      }
      if (p.type === 'table') {
        if (!Array.isArray(v)) throw new Error(`「${p.label || p.key}」应是数组（每行一个对象）`)
        return v.map((row, i) => {
          if (!row || typeof row !== 'object' || Array.isArray(row)) {
            throw new Error(`「${p.label || p.key}」第 ${i + 1} 行应是对象`)
          }
          const out = {}
          ;(p.columns || []).forEach(c => {
            const cv = row[c.key]
            if (c.type === 'int') {
              const n = Number(cv)
              out[c.key] = (cv === '' || cv === null || cv === undefined || isNaN(n)) ? undefined : n
            } else if (c.type === 'port-list') {
              out[c.key] = Array.isArray(cv) ? cv.join(',') : (cv == null ? '' : String(cv))
            } else {
              out[c.key] = cv == null ? '' : String(cv)
            }
          })
          return out
        })
      }
      if (v === null || v === undefined) return ''
      if (typeof v === 'object') return JSON.stringify(v)
      return String(v)
    },

    doImport() {
      let obj
      try {
        obj = JSON.parse(this.importText || '')
      } catch (e) {
        this.importError = `不是合法 JSON：${e.message}`
        return
      }
      if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
        this.importError = '顶层必须是 JSON 对象'
        return
      }
      const schema = this.runParams.filter(p => p.key)
      const keys = schema.map(p => p.key)
      // 兼容 {iid, inputs: {...}} 外层格式（inputs 不是入参清单里的字段时才拆）
      if (keys.indexOf('inputs') < 0 && obj.inputs && typeof obj.inputs === 'object' && !Array.isArray(obj.inputs)) {
        obj = obj.inputs
      }

      const next = {}
      const unknown = Object.keys(obj).filter(k => keys.indexOf(k) < 0)
      try {
        schema.forEach(p => {
          if (Object.prototype.hasOwnProperty.call(obj, p.key)) {
            next[p.key] = this.normalizeImportValue(p, obj[p.key])
          }
        })
      } catch (e) {
        this.importError = e.message
        return
      }
      const hit = Object.keys(next)
      if (!hit.length) {
        this.importError = '没有匹配到任何入参字段，请检查 key 是否和入参清单一致'
        return
      }

      // 整体替换：先按入参清单造一份默认值，再放入导入的字段
      const base = this.buildRunInputs(this.runIntentDef)
      hit.forEach(k => this.$set(base, k, next[k]))
      this.runInputs = base

      this.importVisible = false
      this.$message.success(`已导入 ${hit.length} 个字段` + (unknown.length ? `，忽略未知字段：${unknown.join('、')}` : ''))
    },

    // 占位：后续对接工单系统，把 runDevices 提交成一批变更工单
    submitToOrder() {
      this.$message.info('提交工单功能暂未对接，先占位')
    },

    alignOf(ip) {
      const a = (this.runAlign || []).find(x => x.ip === ip)
      return a || { ok: false, missing: [], extra: [], message: '' }
    },

    selectRunDevice(row) {
      if (!row) return
      this.currentRunDevice = row
      this.renderOf(row)
    },

    // 模板列表接口只带 vendors，不带配置全文，渲染预览要单独取详情（取过的缓存住）
    fetchTemplateDetail(tid) {
      if (this.templateDetailCache[tid]) return Promise.resolve(this.templateDetailCache[tid])
      return archTemplateApi.getTemplateDetail({ tid }).then(res => {
        const body = (res && res.data) || {}
        if (body.code !== 0) throw new Error(body.message || '模板详情查询失败')
        const detail = body.data || {}
        this.$set(this.templateDetailCache, tid, detail)
        return detail
      })
    },

    // 用真实后端渲染：取该设备绑定模板的配置文本 + 该设备的参数
    renderOf(device) {
      this.renderText = ''
      this.renderMsg = ''
      if (!device) return
      this.renderMsg = '渲染中…'
      this.fetchTemplateDetail(device.tid)
        .then(tpl => {
          const cfg = (tpl.configs || {})[device.vendor]
          if (!cfg || !cfg.config_a) {
            this.renderMsg = `未找到 ${this.tplName(device.tid)} / ${device.vendor} 的模板配置`
            return null
          }
          return poapApi.renderTemplate({ source: cfg.config_a, context: device.params || {}, strict: false })
        })
        .then(res => {
          if (!res) return
          const r = (res && res.data && res.data.data) || {}
          if (!r.ok) {
            this.renderMsg = (r.errors || []).map(e => (e.lineno ? `第 ${e.lineno} 行：` : '') + e.message).join('；')
            this.renderText = ''
            return
          }
          this.renderMsg = (r.missing && r.missing.length)
            ? `渲染完成，但有 ${r.missing.length} 个参数未填：${r.missing.join('、')}`
            : '渲染完成'
          this.renderText = r.text || ''
        })
        .catch(err => {
          this.renderMsg = `渲染接口异常：${(err && err.data && err.data.message) || err.message}`
        })
    }
  },

  created() {
    this.load()
  }
}
</script>

<style scoped>
.poap-intent-page { padding: 15px; background: #fff; }

.tpl-toolbar { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
.section-title { font-size: 14px; font-weight: 600; color: #303133; }
.tn { font-weight: 600; margin-right: 6px; }
.danger { color: #f56c6c; }
.danger-btn { color: #f56c6c; }
.st { margin: 0 3px 2px 0; }
.st-v { color: #c0c4cc; margin-left: 3px; }
.unbound-tip { margin-top: 10px; font-size: 12px; color: #e6a23c; line-height: 1.8; }
.script-head { display: flex; align-items: center; justify-content: space-between; padding: 0 0 8px; }
.snap-detail { margin-top: 10px; }
.snap-ops { margin-top: 8px; text-align: right; }
.head-extra { font-weight: normal; color: #909399; font-size: 12px; margin-left: 8px; }
.snap-label { font-size: 12px; color: #606266; margin: 10px 0 4px; }
.mono { font-family: Menlo, Consolas, monospace; font-size: 12px; }
.tid-cell { word-break: break-all; margin-right: 4px; }
.elapsed { font-size: 11px; color: #909399; margin-left: 8px; }
.test-error {
  margin: 0 12px 8px; padding: 8px 10px; border-radius: 3px;
  background: #fef0f0; color: #f56c6c; font-size: 12px; line-height: 1.7;
  font-family: Menlo, Consolas, monospace; white-space: pre-wrap;
}
.muted { color: #c0c4cc; }

.intent-editor { padding: 15px 20px 70px; }
.drawer-footer {
  position: absolute; bottom: 0; left: 0; right: 0; padding: 12px 20px;
  border-top: 1px solid #ebeef5; background: #fff; text-align: right;
}

.param-toolbar { margin-bottom: 10px; }
.col-editor { padding: 6px 10px 10px 30px; background: #fafafa; }
.col-editor-head {
  display: flex; align-items: center; justify-content: space-between;
  font-size: 12px; color: #606266; margin-bottom: 6px;
}

.code-ta >>> textarea {
  font-family: Menlo, Consolas, monospace; font-size: 12px; line-height: 1.6;
}
.ta-hint { font-size: 11px; color: #909399; margin-top: 8px; line-height: 1.7; }

.panel { border: 1px solid #ebeef5; border-radius: 4px; overflow: hidden; }
.run-panel { min-height: 76vh; display: flex; flex-direction: column; }
.run-panel .run-form,
.run-panel .run-tabs { flex: 1; }
.panel-head {
  background: #fafafa; padding: 8px 12px; font-size: 13px; font-weight: 600;
  color: #303133; border-bottom: 1px solid #ebeef5; overflow: hidden;
}

.run-form { padding: 12px 16px; max-height: 72vh; overflow-y: auto; }
.run-dialog >>> .el-dialog__body { padding-top: 10px; }

.tbl-toolbar { margin-bottom: 6px; }
.import-ta >>> textarea { font-family: Menlo, Consolas, monospace; font-size: 12px; line-height: 1.5; }
.param-help-icon { margin-left: 4px; color: #909399; cursor: help; font-size: 13px; vertical-align: middle; }

.run-tabs { padding: 0 12px 12px; }
.run-log { max-height: 140px; overflow-y: auto; background: #f8f8f8; border-radius: 3px;
  padding: 6px 10px; margin-bottom: 8px; }
.log-line { font-size: 12px; color: #606266; line-height: 1.8;
  font-family: Menlo, Consolas, monospace; }

.json-view, .config-view {
  margin: 8px 0 0; padding: 12px;
  font-family: Menlo, Consolas, "Courier New", monospace;
  font-size: 12px; line-height: 1.6;
  background: #2b2b2b; color: #a9b7c6;
  overflow: auto; white-space: pre;
}
.json-view { max-height: 38vh; }
.config-view { height: 58vh; }
.render-msg { font-size: 12px; color: #e6a23c; padding: 8px 0; }
</style>
