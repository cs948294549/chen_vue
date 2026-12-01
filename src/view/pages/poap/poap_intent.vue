<template>
  <div class="poap-intent-page">
    <el-alert type="info" :closable="false" show-icon style="margin-bottom:12px">
      <template slot="title">
        意图在配置模板之上再封装一层：用户只填统一入参，由绑定在<b>模板 × 厂商</b>上的转换脚本
        展开成各模板所需的参数。脚本在服务端独立子进程中执行，带超时与内存上限。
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
      <el-table-column label="单元" width="90" align="center">
        <template slot-scope="s">{{ s.row.unit_size || 1 }} 台</template>
      </el-table-column>
      <el-table-column label="更新" width="140" align="center">
        <template slot-scope="s">{{ fmtTime(s.row.updated_at) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="200" align="center">
        <template slot-scope="s">
          <el-button type="text" size="mini" @click="editIntent(s.row)">编辑</el-button>
          <el-button type="text" size="mini" @click="openRun(s.row)">试运行</el-button>
          <el-button type="text" size="mini" @click="dupIntent(s.row)">复制</el-button>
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
              <el-row :gutter="12">
                <el-col :span="14">
                  <el-form-item label="标签">
                    <el-select v-model="editing.tags" multiple allow-create filterable default-first-option
                               style="width:100%" placeholder="rsw / mdu">
                      <el-option v-for="t in (editing.tags || [])" :key="t" :label="t" :value="t"></el-option>
                    </el-select>
                  </el-form-item>
                </el-col>
                <el-col :span="10">
                  <el-form-item label="单元设备数">
                    <el-input-number v-model="editing.unit_size" :min="1" :max="16"
                                     controls-position="right" style="width:100%"></el-input-number>
                  </el-form-item>
                </el-col>
              </el-row>
              <el-alert type="info" :closable="false" style="margin-top:6px">
                <template slot="title">
                  <b>单元设备数</b>：使用意图时每个单元固定生成这么多台设备行，如 rsw 成对上线为 2。
                </template>
              </el-alert>
            </el-form>
          </el-tab-pane>

          <!-- 入参 -->
          <el-tab-pane :label="`入参 (${(editing.input_schema || []).length})`" name="input">
            <el-alert type="info" :closable="false" style="margin-bottom:10px">
              <template slot="title">
                入参 key 与模板参数名无关，转换代码负责把入参映射到各模板的参数。
                作用域只有两种：<b>批次级</b>整批填一次，<b>单元级</b>每个单元填一次。
                设备的主机名、SN 由页面固定生成，不需要在这里声明。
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
              <el-table-column label="作用域" width="100">
                <template slot-scope="s">
                  <el-select v-model="s.row.scope" size="mini" style="width:100%">
                    <el-option v-for="sc in INTENT_SCOPES" :key="sc.value" :label="sc.label" :value="sc.value"></el-option>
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

          <!-- 模板绑定：一条 = 一个模板 × 一个厂商 × 一段脚本 -->
          <el-tab-pane :label="`模板绑定 (${(editing.bindings || []).length})`" name="binding">
            <el-alert type="info" :closable="false" style="margin-bottom:10px">
              <template slot="title">
                一条绑定是<b>一个模板 × 一个厂商</b>，对应一段转换脚本，手动逐条添加，<b>不按模板的厂商列表自动生成</b>：
                新增厂商需要完整适配，没写好脚本就不该让它产出配置。
                使用时按设备行的<b>模板 + 厂商</b>精确匹配绑定，匹配不到直接报错。
              </template>
            </el-alert>
            <div class="param-toolbar">
              <el-button size="mini" type="primary" icon="el-icon-plus" @click="addBinding">新增绑定</el-button>
            </div>
            <el-table :data="editing.bindings" border size="mini">
              <el-table-column label="模板" min-width="240">
                <template slot-scope="s">
                  <el-select v-model="s.row.tid" size="mini" style="width:100%" placeholder="选择模板" filterable>
                    <el-option v-for="t in templates" :key="t.tid" :label="t.name" :value="t.tid"></el-option>
                  </el-select>
                </template>
              </el-table-column>
              <el-table-column label="厂商" width="140">
                <template slot-scope="s">
                  <el-select v-model="s.row.vendor" size="mini" style="width:100%" placeholder="选择厂商">
                    <el-option v-for="v in vendorsOf(s.row.tid)" :key="v" :label="v" :value="v"></el-option>
                  </el-select>
                </template>
              </el-table-column>
              <el-table-column width="115">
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
              <el-table-column width="92">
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
              <el-table-column label="版本" width="62" align="center">
                <template slot-scope="s">v{{ s.row.version || 1 }}</template>
              </el-table-column>
              <el-table-column label="操作" width="160" align="center">
                <template slot-scope="s">
                  <el-button type="text" size="mini" @click="editBindingCode(s.$index)">写脚本</el-button>
                  <el-button type="text" size="mini" :disabled="isNew || !s.row.tid || !s.row.vendor"
                             @click="openHistory(s.row)">历史</el-button>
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
              以下厂商在模板里有配置，但本意图还没绑定脚本，运行时不会为它们生成配置：
              <el-tag v-for="u in unboundVendors" :key="u.key" size="mini" type="info" class="st">{{ u.name }}</el-tag>
            </div>
          </el-tab-pane>

          <!-- 转换脚本：每个绑定一段 -->
          <el-tab-pane :label="`转换脚本 (${(editing.bindings || []).length})`" name="code">
            <el-alert type="warning" :closable="false" style="margin-bottom:10px">
              <template slot="title">
                每个"模板 × 厂商"绑定各有一段脚本，入参在所有脚本间统一。
                脚本在服务端独立子进程中执行，带超时与内存上限；只能 import
                <b>ipaddress / re / math / itertools / collections / json</b> 等纯计算模块，
                不能读写文件、联网或起子进程。业务校验错误用
                <span v-pre><code>raise IntentBusinessError("...")</code></span> 抛出，信息会原样展示给使用者。
              </template>
            </el-alert>
            <el-tabs v-if="(editing.bindings || []).length" v-model="bindCodeTab" type="card">
              <el-tab-pane v-for="(b, i) in editing.bindings" :key="i" :name="String(i)"
                           :label="`${tplName(b.tid)} · ${b.vendor || '未选厂商'}`">
                <div class="script-head">
                  <el-tag size="mini" type="info">v{{ b.version || 1 }}</el-tag>
                  <span>
                    <el-button size="mini" type="primary" plain icon="el-icon-video-play"
                               @click="openTest(b)">测试</el-button>
                    <el-button size="mini" icon="el-icon-time" :disabled="isNew || !b.tid || !b.vendor"
                               @click="openHistory(b)">历史版本</el-button>
                  </span>
                </div>
                <el-input type="textarea" :rows="18" v-model="b.code" class="code-ta"
                          placeholder="def params(inputs): ..."></el-input>
                <div class="ta-hint">
                  入口约定：<span v-pre><code>def params(inputs)</code></span> 只收一个参数，返回该设备的模板参数。
                  inputs 就是整个意图的入参（批次级 + 单元级），外加当前设备的
                  <span v-pre><code>_hostname</code>、<code>_member_id</code></span> 等标识和同单元设备列表
                  <span v-pre><code>_devices</code></span>。返回值的 key 必须与该模板该厂商的参数清单一致。
                </div>
              </el-tab-pane>
            </el-tabs>
            <div v-else class="muted" style="padding:10px 0">
              先在上面「模板绑定」里添加绑定，再为每个绑定写脚本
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
        <el-table-column label="模式" width="70" align="center">
          <template slot-scope="s">{{ s.row.mode === 'create' ? '新建' : '增量' }}</template>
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
                      class="code-ta" placeholder='{"_hostname": "rsw-01", "_member_id": 1, ...}'></el-input>
            <div class="ta-hint">
              当前编辑框里的脚本会被发送到后端执行，不需要先保存。
              inputs 就是一个平铺字典，脚本里用 inputs["字段名"] 取值。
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
              <div class="snap-label">返回的参数 params</div>
              <pre class="json-view">{{ testParamsJson }}</pre>
              <template v-if="testResult.align">
                <div class="snap-label">参数对齐</div>
                <el-alert :type="testResult.align.ok ? 'success' : 'error'" :closable="false">
                  <template slot="title">
                    <span v-if="testResult.align.ok">模板引用的参数都填上了</span>
                    <span v-else>{{ testResult.align.message }}</span>
                  </template>
                </el-alert>
                <div v-if="(testResult.align.extra || []).length" class="ta-hint">
                  脚本多给了模板没用到的参数：{{ testResult.align.extra.join('、') }}
                </div>
              </template>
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
               width="1120px" append-to-body :close-on-click-modal="false">
      <el-row :gutter="12">
        <el-col :span="10">
          <div class="panel">
            <div class="panel-head">入参</div>
            <div class="run-form">
              <div v-if="batchInputs.length" class="run-sub">批次级</div>
              <el-form label-width="110px" size="mini">
                <el-form-item v-for="p in batchInputs" :key="p.key" :label="p.label" :required="p.required">
                  <template slot="label">
                    <span>{{ p.label }}</span>
                    <el-tooltip v-if="p.help" :content="p.help" placement="top">
                      <i class="el-icon-question param-help-icon"></i>
                    </el-tooltip>
                  </template>
                  <el-select v-if="p.type === 'select'" v-model="runInputs[p.key]" style="width:100%">
                    <el-option v-for="o in p.options || []" :key="o" :label="o" :value="o"></el-option>
                  </el-select>
                  <el-input-number v-else-if="p.type === 'int'" v-model="runInputs[p.key]"
                                   :controls="false" style="width:100%"></el-input-number>
                  <el-input v-else v-model="runInputs[p.key]" :placeholder="p.placeholder" style="width:100%"></el-input>
                </el-form-item>
              </el-form>

              <div class="run-sub">
                单元（{{ (runInputs.units || []).length }}）
                <el-button type="text" size="mini" icon="el-icon-plus" style="float:right;padding:0"
                           @click="addRunUnit">添加单元</el-button>
              </div>
              <el-collapse v-model="runExpanded">
                <el-collapse-item v-for="(u, gi) in runInputs.units" :key="gi" :name="String(gi)">
                  <template slot="title">
                    <span class="group-title-new">
                      <el-tag size="mini" type="primary">{{ u._unit_name || `单元 ${gi + 1}` }}</el-tag>
                      <el-tag size="mini" type="info">{{ (u.devices || []).length }} 台</el-tag>
                    </span>
                  </template>
                  <el-form label-width="110px" size="mini">
                    <el-form-item label="单元名称">
                      <el-input v-model="u._unit_name" size="mini" style="width:220px"></el-input>
                    </el-form-item>
                    <el-form-item v-for="p in unitInputs" :key="p.key" :label="p.label" :required="p.required">
                      <template slot="label">
                        <span>{{ p.label }}</span>
                        <el-tooltip v-if="p.help" :content="p.help" placement="top">
                          <i class="el-icon-question param-help-icon"></i>
                        </el-tooltip>
                      </template>
                      <el-input v-if="p.type === 'string' || p.type === 'json-text'" v-model="u[p.key]"
                                :placeholder="p.placeholder" style="width:100%"></el-input>
                      <el-input-number v-else-if="p.type === 'int'" v-model="u[p.key]"
                                       :controls="false" style="width:100%"></el-input-number>
                      <el-select v-else-if="p.type === 'select'" v-model="u[p.key]" style="width:100%">
                        <el-option v-for="o in p.options || []" :key="o" :label="o" :value="o"></el-option>
                      </el-select>
                      <el-input v-else-if="p.type === 'string-list' || p.type === 'port-list'"
                                :value="listToText(u[p.key])" placeholder="逗号分隔"
                                style="width:100%" @input="v => u[p.key] = textToList(v)"></el-input>
                      <div v-else-if="p.type === 'table'">
                        <div class="tbl-toolbar">
                          <el-button size="mini" icon="el-icon-plus" @click="addTableRow(u, p)">添加行</el-button>
                        </div>
                        <el-table :data="u[p.key] || []" border size="mini">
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
                                         @click="(u[p.key] || []).splice(sc.$index, 1)"></el-button>
                            </template>
                          </el-table-column>
                        </el-table>
                      </div>
                    </el-form-item>

                    <el-form-item label="设备">
                      <div class="tbl-toolbar">
                        <el-button size="mini" icon="el-icon-plus" @click="addRunDevice(u)">添加设备</el-button>
                        <span class="tbl-count">模板 + 厂商精确匹配一条绑定；只列已绑定脚本的组合</span>
                      </div>
                      <el-table :data="u.devices || []" border size="mini">
                        <el-table-column label="#" width="42" align="center">
                          <template slot-scope="sc">{{ sc.row._member_id }}</template>
                        </el-table-column>
                        <el-table-column label="主机名" min-width="130">
                          <template slot-scope="sc">
                            <el-input v-model="sc.row._hostname" size="mini" placeholder="主机名"></el-input>
                          </template>
                        </el-table-column>
                        <el-table-column label="序列号" min-width="120">
                          <template slot-scope="sc">
                            <el-input v-model="sc.row._sn" size="mini" placeholder="SN"></el-input>
                          </template>
                        </el-table-column>
                        <el-table-column label="模板" width="180">
                          <template slot-scope="sc">
                            <el-select v-model="sc.row.tid" size="mini" style="width:100%"
                                       @change="v => onDeviceTidChange(sc.row)">
                              <el-option v-for="t in tidOptions" :key="t.tid" :label="t.name" :value="t.tid"></el-option>
                            </el-select>
                          </template>
                        </el-table-column>
                        <el-table-column label="厂商" width="130">
                          <template slot-scope="sc">
                            <el-select v-model="sc.row.vendor" size="mini" style="width:100%">
                              <el-option v-for="v in boundVendors(sc.row.tid)" :key="v" :label="v" :value="v"></el-option>
                            </el-select>
                          </template>
                        </el-table-column>
                        <el-table-column label="操作" width="50" align="center">
                          <template slot-scope="sc">
                            <el-button type="text" size="mini" icon="el-icon-delete" class="danger-btn"
                                       @click="(u.devices || []).splice(sc.$index, 1)"></el-button>
                          </template>
                        </el-table-column>
                      </el-table>
                    </el-form-item>
                  </el-form>
                </el-collapse-item>
              </el-collapse>
            </div>
          </div>
        </el-col>
        <el-col :span="14">
          <div class="panel">
            <div class="panel-head">
              结果
              <el-button type="text" size="mini" style="float:right;padding:0"
                         :loading="running" @click="doRun">运行转换</el-button>
            </div>
            <el-tabs v-model="runTab" class="run-tabs">
              <el-tab-pane label="设备意图" name="intent">
                <div class="run-log">
                  <div v-for="(l, i) in runLogs" :key="i" class="log-line">{{ l }}</div>
                  <div v-if="!runLogs.length" class="muted">点「运行转换」查看结果</div>
                </div>
                <el-table :data="runDevices" border size="mini" highlight-current-row
                          @current-change="selectRunDevice">
                  <el-table-column prop="_hostname" label="主机名" min-width="130" show-overflow-tooltip></el-table-column>
                  <el-table-column prop="_unit_name" label="单元" width="100" show-overflow-tooltip></el-table-column>
                  <el-table-column prop="_member_id" label="序号" width="55" align="center"></el-table-column>
                  <el-table-column label="模板" width="150" show-overflow-tooltip>
                    <template slot-scope="sg">{{ tplName(sg.row.tid) }}</template>
                  </el-table-column>
                  <el-table-column prop="vendor" label="厂商" width="100"></el-table-column>
                  <el-table-column label="模式" width="70" align="center">
                    <template slot-scope="sg">
                      <el-tag size="mini" :type="sg.row.mode === 'create' ? 'success' : 'warning'">
                        {{ sg.row.mode === 'create' ? '新建' : '增量' }}
                      </el-tag>
                    </template>
                  </el-table-column>
                  <el-table-column label="对齐" width="70" align="center">
                    <template slot-scope="sg">
                      <el-tag size="mini" :type="alignOf(sg.row._hostname).ok ? 'success' : 'danger'">
                        {{ alignOf(sg.row._hostname).ok ? '通过' : '缺参' }}
                      </el-tag>
                    </template>
                  </el-table-column>
                </el-table>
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
        <el-button size="small" type="primary" :loading="running" @click="doRun">运行转换</el-button>
      </div>
    </el-dialog>
  </div>
</template>

<script>
import { vendorTagType } from '@/utils/vendor.js'
import poapApi from '@/api/mapis/poap_interface.js'
import intentApi from '@/api/mapis/poap_intent_interface.js'
import { PARAM_TYPES, COLUMN_TYPES } from './utils/params'

// 意图入参只分两级：整批填一次 / 每个单元填一次
const INTENT_SCOPES = [
  { value: 'batch', label: '批次级' },
  { value: 'unit', label: '单元级' }
]

const LIST_TYPES = ['string-list', 'port-list']

// 下发顺序默认值：增量在前（上游互联口先起来），新建在后
const DEFAULT_ORDER = { modify: 10, create: 20 }

function genIid() {
  return 'intent_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7)
}

function blankIntent() {
  return {
    iid: genIid(),
    name: '',
    arch_type: '',
    description: '',
    tags: [],
    is_active: 1,
    unit_size: 2,
    version: 1,
    input_schema: [],
    bindings: [],
    test_inputs: []
  }
}

function blankInputParam() {
  return { key: '', label: '', type: 'string', scope: 'unit', required: false, help: '' }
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
      loading: false,
      saving: false,
      drawerVisible: false,
      editing: null,
      isNew: false,
      tab: 'basic',
      bindCodeTab: '0',
      // 脚本历史版本（只查看）
      // 单脚本测试
      testVisible: false,
      testBinding: null,
      testInputsText: '',
      testing: false,
      testResult: null,
      testError: '',
      historyVisible: false,
      historyBinding: null,
      historyList: [],
      historyLoading: false,
      snapshotDetail: null,
      // 试运行
      runVisible: false,
      runIntentDef: null,
      runInputs: { units: [] },
      runExpanded: ['0'],
      running: false,
      runLogs: [],
      runDevices: [],
      runAlign: [],
      currentRunDevice: null,
      runTab: 'intent',
      renderText: '',
      renderMsg: ''
    }
  },

  computed: {
    PARAM_TYPES() { return PARAM_TYPES },
    COLUMN_TYPES() { return COLUMN_TYPES },
    INTENT_SCOPES() { return INTENT_SCOPES },

    batchInputs() {
      return this.inputsOf('batch')
    },

    unitInputs() {
      return this.inputsOf('unit')
    },

    // 已引用模板里存在、但本意图没有绑定脚本的厂商（只提示，不自动建行）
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

    // 试运行里可选的模板：绑定里出现过的模板去重
    tidOptions() {
      const list = this.runIntentDef ? (this.runIntentDef.bindings || []) : []
      const seen = {}
      const out = []
      list.forEach(b => {
        if (b.tid && !seen[b.tid]) {
          seen[b.tid] = true
          out.push({ tid: b.tid, name: this.tplName(b.tid) })
        }
      })
      return out
    },

    testLabel() {
      const b = this.testBinding
      return b ? `${this.tplName(b.tid)} · ${b.vendor || '未选厂商'}` : ''
    },

    testParamsJson() {
      if (!this.testResult || !this.testResult.ok) return ''
      return JSON.stringify(this.testResult.params || {}, null, 2)
    },

    historyLabel() {
      const b = this.historyBinding
      return b ? `${this.tplName(b.tid)} · ${b.vendor}` : ''
    },

    runJson() {
      if (!this.currentRunDevice) return '// 选择上方一台设备查看意图 JSON'
      return JSON.stringify(this.currentRunDevice, null, 2)
    }
  },

  methods: {
    vendorTagType,

    inputsOf(scope) {
      const def = this.runIntentDef
      const list = (def && def.input_schema) || []
      return list.filter(p => (p.scope || 'unit') === scope)
    },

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
        d.bindings = (d.bindings || []).map(b => Object.assign({ tid: '', vendor: '', code: '', version: 1 }, b))
        d.tags = d.tags || []
        d.code = d.code || ''
        this.editing = d
        this.isNew = false
        this.tab = 'basic'
        this.drawerVisible = true
      }).catch(err => this.$message.error(`加载意图失败：${err.message}`))
    },

    dupIntent(row) {
      intentApi.duplicateIntent({ iid: row.iid }).then(() => {
        this.load()
        this.$message.success('已复制')
      }).catch(err => this.$message.error(`复制失败：${err.message}`))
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
      const scopes = {}
      ;(def.input_schema || []).forEach((p, i) => {
        if (!p.key) errs.push(`第 ${i + 1} 个入参缺少参数名`)
        if (keys[p.key]) errs.push(`入参 key 重复：${p.key}`)
        keys[p.key] = true
        if (!p.label) errs.push(`入参 ${p.key} 缺少显示名称`)
        scopes[p.key] = p.scope || 'unit'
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
        if (!b.code || !String(b.code).trim()) errs.push(`绑定 ${label} 缺少转换脚本`)
      })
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
        order: DEFAULT_ORDER.create,
        code: ''
      })
      this.bindCodeTab = String(this.editing.bindings.length - 1)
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

    // 该模板下已写好脚本的厂商，供试运行选择；未绑定的组合不给选
    boundVendors(tid) {
      const list = this.runIntentDef ? (this.runIntentDef.bindings || []) : []
      return list.filter(b => b.tid === tid).map(b => b.vendor)
    },

    onDeviceTidChange(row) {
      const vs = this.boundVendors(row.tid)
      if (vs.indexOf(row.vendor) < 0) row.vendor = vs[0] || ''
    },

    addRunDevice(u) {
      const bindings = (this.runIntentDef && this.runIntentDef.bindings) || []
      const first = bindings[0] || {}
      u.devices.push({
        _member_id: (u.devices.length || 0) + 1,
        _hostname: '',
        _sn: '',
        tid: first.tid || '',
        vendor: first.vendor || ''
      })
    },

    openTest(b) {
      this.testBinding = b
      this.testResult = null
      this.testError = ''
      // 没填过就按入参清单和朴素的值造一份示例
      if (!this.testInputsText) this.testInputsText = JSON.stringify(this.sampleInputs(b), null, 2)
      this.testVisible = true
    },

    // 按意图的入参清单造示例：批次级/单元级字段取默认值，设备标识给占位
    sampleInputs(b) {
      const out = {}
      ;(this.editing.input_schema || []).forEach(p => {
        if (!p.key) return
        if (p.default !== undefined && p.default !== '') { out[p.key] = p.default; return }
        if (p.type === 'int') out[p.key] = 1
        else if (p.type === 'table') out[p.key] = []
        else if (p.type === 'port-list' || p.type === 'string-list') out[p.key] = []
        else out[p.key] = ''
      })
      out._hostname = 'rsw-01'
      out._sn = ''
      out._unit_name = '单元 1'
      out._member_id = 1
      if (b && b.tid) out.tid = b.tid
      if (b && b.vendor) out.vendor = b.vendor
      out._devices = [{ _hostname: 'rsw-01', _member_id: 1, _unit_name: '单元 1', _sn: '' }]
      return out
    },

    fillSampleInputs() {
      this.testInputsText = JSON.stringify(this.sampleInputs(this.testBinding), null, 2)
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

      const b = this.testBinding || {}
      this.testing = true
      this.testError = ''
      this.testResult = null
      intentApi.testScript({
        code: b.code || '',
        inputs: inputs,
        tid: b.tid || '',
        vendor: b.vendor || ''
      }).then(r => {
        this.testResult = r || {}
      }).catch(err => {
        // 后端把脚本失败放在 data 里返回；网络/参数错误走这里
        const d = (err && err.data) || {}
        this.testError = (err && err.message) || '测试失败'
        if (d && d.kind !== undefined) this.testResult = d
      }).finally(() => { this.testing = false })
    },

    openHistory(b) {
      this.historyBinding = b
      this.snapshotDetail = null
      this.historyList = []
      this.historyVisible = true
      this.historyLoading = true
      intentApi.listSnapshots({ iid: this.editing.iid, tid: b.tid, vendor: b.vendor })
        .then(list => { this.historyList = list || [] })
        .catch(err => this.$message.error(`加载历史版本失败：${err.message}`))
        .finally(() => { this.historyLoading = false })
    },

    openSnapshot(row) {
      const b = this.historyBinding
      intentApi.getSnapshot({ iid: this.editing.iid, tid: b.tid, vendor: b.vendor, version: row.version })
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

    editBindingCode(idx) {
      this.tab = 'code'
      this.bindCodeTab = String(idx)
    },

    // ==================== 试运行 ====================

    openRun(row) {
      intentApi.getIntent({ iid: row.iid }).then(def => {
        this.runIntentDef = def
        this.runInputs = this.buildRunInputs(def)
        this.runExpanded = ['0']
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

    // 按入参清单造一份空白输入：批次级放根上，单元级放 units[i]
    buildRunInputs(def) {
      const inputs = { units: [] }
      const list = (def && def.input_schema) || []
      list.filter(p => (p.scope || 'unit') === 'batch').forEach(p => {
        this.$set(inputs, p.key, p.default !== undefined ? p.default : '')
      })
      const unit = this.blankRunUnit(def)
      inputs.units.push(unit)
      return inputs
    },

    blankRunUnit(def) {
      const u = { _unit_name: `单元 ${(this.runInputs && this.runInputs.units ? this.runInputs.units.length : 0) + 1}`, devices: [] }
      const list = (def && def.input_schema) || []
      list.filter(p => (p.scope || 'unit') === 'unit').forEach(p => {
        if (LIST_TYPES.indexOf(p.type) >= 0) u[p.key] = []
        else if (p.type === 'table') u[p.key] = []
        else u[p.key] = p.default !== undefined ? p.default : ''
      })
      // 设备行默认取第一条绑定的模板和厂商，台数取意图的单元设备数
      const first = ((def && def.bindings) || [])[0] || {}
      const n = def && def.unit_size ? def.unit_size : 1
      for (let i = 1; i <= n; i++) {
        u.devices.push({
          _member_id: i,
          _hostname: '',
          _sn: '',
          tid: first.tid || '',
          vendor: first.vendor || ''
        })
      }
      return u
    },

    addRunUnit() {
      this.runInputs.units.push(this.blankRunUnit(this.runIntentDef))
      this.runExpanded = [String(this.runInputs.units.length - 1)]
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

    // 提交前的必填校验，错误按单元归并
    validateRunInputs() {
      const errs = []
      const def = this.runIntentDef
      const list = (def && def.input_schema) || []
      list.filter(p => (p.scope || 'unit') === 'batch' && p.required).forEach(p => {
        const v = this.runInputs[p.key]
        if (v === '' || v === undefined || v === null) errs.push(`批次级参数「${p.label || p.key}」未填`)
      })
      ;(this.runInputs.units || []).forEach((u, gi) => {
        const name = u._unit_name || `单元 ${gi + 1}`
        list.filter(p => (p.scope || 'unit') === 'unit' && p.required).forEach(p => {
          const v = u[p.key]
          if (v === '' || v === undefined || v === null || (Array.isArray(v) && !v.length)) {
            errs.push(`${name}：「${p.label || p.key}」未填`)
          }
        })
        const bindings = def.bindings || []
        ;(u.devices || []).forEach((d, di) => {
          const who = `${name} 第 ${di + 1} 台`
          if (!String(d._hostname || '').trim()) errs.push(`${who}设备缺少主机名`)
          if (!d.tid) errs.push(`${who}设备未选模板`)
          if (!d.vendor) errs.push(`${who}设备未选厂商`)
          if (d.tid && d.vendor && !bindings.some(b => b.tid === d.tid && b.vendor === d.vendor)) {
            errs.push(`${who}设备：模板 ${d.tid} 没有 ${d.vendor} 的绑定脚本`)
          }
        })
        if (!(u.devices || []).length) errs.push(`${name} 没有设备行`)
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
            this.$message.success(`生成 ${this.runDevices.length} 台设备意图`)
          }
        })
        .catch(err => {
          this.runDevices = []
          this.runLogs = [`转换失败：${err.message}`]
          this.$notify.error({ title: '转换失败', message: err.message, duration: 0 })
        })
        .finally(() => { this.running = false })
    },

    alignOf(hostname) {
      const a = (this.runAlign || []).find(x => x.hostname === hostname)
      return a || { ok: false, missing: [], extra: [], message: '' }
    },

    selectRunDevice(row) {
      if (!row) return
      this.currentRunDevice = row
      this.renderOf(row)
    },

    // 用真实后端渲染：取该角色绑定模板的配置文本 + 该设备的参数
    renderOf(device) {
      this.renderText = ''
      this.renderMsg = ''
      if (!device) return
      const b = (this.runIntentDef.bindings || []).find(x => x.tid === device.tid && x.vendor === device.vendor)
      const tpl = this.templates.find(t => t.tid === (b && b.tid))
      const cfg = tpl && tpl.configs ? (tpl.configs[device.vendor] || tpl.configs[Object.keys(tpl.configs)[0]]) : null
      if (!cfg || !cfg.config_a) {
        this.renderMsg = `未找到 ${this.tplName(device.tid)} / ${device.vendor} 的模板配置`
        return
      }
      this.renderMsg = '渲染中…'
      poapApi.renderTemplate({ source: cfg.config_a, context: device.params || {}, strict: false })
        .then(res => {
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
.panel-head {
  background: #fafafa; padding: 8px 12px; font-size: 13px; font-weight: 600;
  color: #303133; border-bottom: 1px solid #ebeef5; overflow: hidden;
}

.run-form { padding: 10px 12px; max-height: 580px; overflow-y: auto; }
.run-sub { font-size: 13px; font-weight: 600; color: #303133; margin: 12px 0 8px; }
.group-title-new { display: flex; align-items: center; width: 100%; }
.group-title-new .el-tag { margin-right: 6px; }
.tbl-toolbar { margin-bottom: 6px; }
.param-help-icon { margin-left: 4px; color: #909399; cursor: help; font-size: 13px; vertical-align: middle; }

.run-tabs { padding: 0 12px 12px; }
.run-log { max-height: 110px; overflow-y: auto; background: #f8f8f8; border-radius: 3px;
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
.json-view { max-height: 220px; }
.config-view { height: 460px; }
.render-msg { font-size: 12px; color: #e6a23c; padding: 8px 0; }
</style>
