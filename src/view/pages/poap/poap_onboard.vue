<template>
  <div class="poap-onboard-page">

    <!-- 步骤条 -->
    <el-steps :active="activeStep" finish-status="success" align-center class="poap-steps">
      <el-step title="选择模板" description="定义需要哪些参数"></el-step>
      <el-step title="输入规划" description="填写模板参数"></el-step>
      <el-step title="查看意图" description="展开为设备意图 JSON"></el-step>
      <el-step title="配置下发" description="渲染并分批"></el-step>
    </el-steps>

    <!-- ========== 步骤 0：选择模板 ========== -->
    <div v-show="activeStep === 0" class="step-body">
      <el-alert type="info" :closable="false" show-icon style="margin-bottom:15px">
        <template slot="title">
          模板声明<b>渲染哪些配置片段</b>，片段决定了<b>需要哪些参数</b>。
          选定模板后，下一步的表单按参数清单动态生成。
          模板与片段在
          <el-link type="primary" :underline="false" @click="gotoTemplate">模板管理</el-link>
          中维护。模板的参数清单驱动本页表单动态生成。
        </template>
      </el-alert>

      <div class="tpl-grid" v-loading="listLoading">
        <div v-for="t in templates" :key="t.tid"
             :class="['tpl-card', selectedTid === t.tid ? 'selected' : '']"
             @click="selectTemplate(t.tid)">
          <div class="tpl-unit-badge">
            最小扩张单元 {{ t.min_expand_unit || 1 }} 台
          </div>
          <div class="tpl-card-head">
            <span class="tpl-name">{{ t.name }}</span>
            <i v-if="selectedTid === t.tid" class="el-icon-success tpl-check"></i>
          </div>
          <div class="tpl-descr">{{ t.description }}</div>
          <div class="tpl-meta">
            <el-tag v-if="t.arch_type" size="mini" type="warning">{{ t.arch_type }}</el-tag>
            <el-tag v-for="v in t.vendors" :key="v" size="mini" :type="vendorTagType(v)">{{ v }}</el-tag>
            <el-tag v-for="tag in (t.tags || [])" :key="tag" size="mini" type="info">{{ tag }}</el-tag>
          </div>
          <!-- 选定模板后，必须选一个厂商才能继续 -->
          <div v-if="selectedTid === t.tid" class="vendor-pick" @click.stop>
            <span class="vp-label">选择厂商：</span>
            <el-button v-for="v in t.vendors" :key="v" size="mini"
                       :type="selectedVendor === v ? 'primary' : ''"
                       @click="selectVendor(v)">{{ v }}</el-button>
            <span v-if="detailLoading" class="vp-loading">加载中…</span>
          </div>
        </div>
      </div>

      <div v-if="currentConfig" class="panel" style="margin-top:15px">
        <div class="panel-head">
          参数清单
          <span class="head-extra">{{ currentTemplate.name }} · {{ selectedVendor }}</span>
        </div>
        <div class="plist-head">
          需人工填写（{{ currentConfig.params.length }} 项）
          <span class="plist-note">
            由该厂商配置文本推导得出；所有值在规划时填入，系统不做任何推导
          </span>
        </div>
        <el-table :data="currentConfig.params" size="mini" border>
          <el-table-column prop="label" label="参数" width="150"></el-table-column>
          <el-table-column label="类型" width="100" align="center">
            <template slot-scope="s">
              <el-tag size="mini" type="info">{{ paramTypeLabel[s.row.type] || s.row.type }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="作用域" width="90" align="center">
            <template slot-scope="s">
              <el-tag size="mini">{{ scopeLabel[s.row.scope] }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="path" label="意图路径" width="200"></el-table-column>
          <el-table-column prop="help" label="说明" show-overflow-tooltip></el-table-column>
        </el-table>
      </div>

      <div class="step-footer">
        <el-button type="primary" size="small" icon="el-icon-right"
                   :disabled="!selectedVendor" @click="goToInput">填写规划参数</el-button>
      </div>
    </div>

    <!-- ========== 步骤 1：输入规划（按模板动态渲染）========== -->
    <div v-if="currentConfig" v-show="activeStep === 1" class="step-body">
      <el-alert type="success" :closable="false" show-icon style="margin-bottom:15px">
        <template slot="title">
          当前模板：<b>{{ currentTemplate.name }}</b>
          <el-tag size="mini" :type="vendorTagType(selectedVendor)" style="margin-left:8px">{{ selectedVendor }}</el-tag>
          <el-link type="primary" :underline="false" style="margin-left:15px" @click="activeStep=0">
            <i class="el-icon-back"></i> 切换模板
          </el-link>
        </template>
      </el-alert>

      <div class="dyn-form">
        <!-- 批次级参数（机房、结构等全局字段） -->
        <div class="dyn-section">
          <div class="dyn-section-head">批次级参数</div>
          <el-form :model="inputData" label-width="120px" size="small" class="dyn-form-inline">
            <el-row :gutter="10">
              <el-col v-for="p in batchParams" :key="p.key"
                      :span="['port-list','string-list'].includes(p.type) ? 24 : (p.width || 8)">
                <el-form-item :label="p.label" :required="p.required">
                        <template slot="label">
                          <span>{{ p.label }}</span>
                          <el-tooltip v-if="p.help" :content="p.help" placement="top">
                            <i class="el-icon-question param-help-icon"></i>
                          </el-tooltip>
                        </template>
                  <el-select v-if="p.type === 'select'" v-model="inputData[p.key]" style="width:100%">
                    <el-option v-for="opt in p.options" :key="opt" :label="opt" :value="opt"></el-option>
                  </el-select>
                  <el-input v-else-if="p.type === 'string'" v-model="inputData[p.key]"
                            :placeholder="p.placeholder" style="width:100%"></el-input>
                  <el-input-number v-else-if="p.type === 'int'" v-model="inputData[p.key]"
                                   :min="p.min" :max="p.max" controls-position="right" style="width:100%">
                  </el-input-number>
                  <div v-else-if="p.type === 'port-list' || p.type === 'string-list'" class="peer-ports-new">
                    <div v-for="(item, pi) in getNestedValue(inputData, p.path)" :key="pi" class="pp-item-new">
                      <span class="pp-idx-new">#{{ pi + 1 }}</span>
                      <el-input :value="item" size="mini" style="width:150px"
                                :placeholder="p.placeholder"
                                @input="v => setPortAt(inputData, p.path, pi, v)"></el-input>
                      <el-button type="text" size="mini" icon="el-icon-close" class="danger-btn"
                                 @click="removeListItem(inputData, p.path, pi)"></el-button>
                    </div>
                    <el-button size="mini" icon="el-icon-plus" @click="addListItem(inputData, p.path)">添加</el-button>
                  </div>
                </el-form-item>
              </el-col>
            </el-row>
          </el-form>
        </div>

        <!-- MDU 组列表 -->
        <div class="dyn-section">
          <div class="dyn-section-toolbar">
            <span class="dyn-section-head">
              {{ unitLabel }}（{{ inputData.groups.length }} 个 / {{ totalDeviceCount }} 台设备）
            </span>
            <div>
              <el-button size="mini" icon="el-icon-plus" type="primary" @click="addBlankGroup">
                添加{{ unitLabel }}
              </el-button>
            </div>
          </div>

          <el-collapse v-model="expandedGroups">
            <el-collapse-item v-for="(g, gi) in inputData.groups" :key="gi" :name="String(gi)">
              <template slot="title">
                <span class="group-title-new">
                  <el-tag size="mini" type="primary">{{ g._unit_name || `单元 ${gi + 1}` }}</el-tag>
                  <el-tag size="mini" type="info">{{ g.business_type || '-' }}</el-tag>
                  <el-tag size="mini">{{ g.devices ? g.devices.length : 0 }} 台</el-tag>
                  <el-button type="text" size="mini" icon="el-icon-delete" class="del-btn"
                             @click.stop="removeGroup(gi)" v-if="inputData.groups.length > 1">删除</el-button>
                </span>
              </template>

              <el-form label-width="140px" size="mini" class="dyn-group-form">
                <!-- 单元固定字段：单元名称，作为意图里的 _unit_name -->
                <el-form-item label="单元名称">
                  <el-input :value="g._unit_name" size="mini" style="width:220px"
                            placeholder="单元名称，如 mdu-01"
                            @input="v => $set(g, '_unit_name', v)"></el-input>
                </el-form-item>
                <template v-for="p in groupParams">
                  <!-- 普通字段 -->
                  <el-row v-if="!['port-list','string-list','json-text','table'].includes(p.type)"
                          :key="p.key + '_plain'" :gutter="10">
                    <el-col :span="p.width || 8">
                      <el-form-item :label="p.label" :required="p.required">
                        <template slot="label">
                          <span>{{ p.label }}</span>
                          <el-tooltip v-if="p.help" :content="p.help" placement="top">
                            <i class="el-icon-question param-help-icon"></i>
                          </el-tooltip>
                        </template>
                        <el-select v-if="p.type === 'select'" :value="getNestedValue(g, p.path)"
                                   style="width:100%" @input="v => setParamValue(g, p.path, v)">
                          <el-option v-for="opt in p.options" :key="opt" :label="opt" :value="opt"></el-option>
                        </el-select>
                        <el-input v-else-if="p.type === 'string'" :value="getNestedValue(g, p.path)"
                                  :placeholder="p.placeholder" style="width:100%"
                                  @input="v => setParamValue(g, p.path, v)"></el-input>
                        <el-input-number v-else-if="p.type === 'int'" :value="getNestedValue(g, p.path)"
                                         :min="p.min" :max="p.max" controls-position="right" style="width:100%"
                                         @change="v => setParamValue(g, p.path, v)">
                        </el-input-number>
                      </el-form-item>
                    </el-col>
                  </el-row>

                  <!-- 端口 / 文本列表：可增删 -->
                  <el-form-item v-else-if="p.type === 'port-list' || p.type === 'string-list'"
                                :key="p.key + '_list'" :label="p.label">
                    <template slot="label">
                      <span>{{ p.label }}</span>
                      <el-tooltip v-if="p.help" :content="p.help" placement="top">
                        <i class="el-icon-question param-help-icon"></i>
                      </el-tooltip>
                    </template>
                    <div class="peer-ports-new">
                      <div v-for="(port, pi) in getNestedValue(g, p.path)" :key="pi" class="pp-item-new">
                        <span class="pp-idx-new">#{{ pi + 1 }}</span>
                        <el-input :value="port" size="mini" style="width:150px"
                                  :placeholder="p.placeholder"
                                  @input="v => setPortAt(g, p.path, pi, v)"></el-input>
                        <el-button type="text" size="mini" icon="el-icon-close" class="danger-btn"
                                   @click="removeListItem(g, p.path, pi)"></el-button>
                      </div>
                      <el-button size="mini" icon="el-icon-plus" @click="addListItem(g, p.path)">添加</el-button>
                      <span class="batch-add">
                        批量
                        <el-input-number size="mini" :min="1" :max="500" :controls="false"
                                         :value="batchCounts[p.key] || 8" style="width:60px"
                                         @change="v => $set(batchCounts, p.key, v)"></el-input-number>
                        <el-button size="mini" @click="batchAdd(g, p)">生成</el-button>
                      </span>
                    </div>
                  </el-form-item>

                  <!-- 通用明细表（上行链路等多行结构化数据；max_rows=1 时就是单个对象，不能加删行）-->
                  <el-form-item v-else-if="p.type === 'table'" :key="p.key + '_table'" :label="p.label">
                    <template slot="label">
                      <span>{{ p.label }}</span>
                      <el-tooltip v-if="p.help" :content="p.help" placement="top">
                        <i class="el-icon-question param-help-icon"></i>
                      </el-tooltip>
                    </template>
                    <div class="tbl-toolbar" v-if="p.max_rows !== 1">
                      <el-button size="mini" icon="el-icon-plus" type="primary"
                                 :disabled="atMaxRows(g, p)"
                                 @click="addTableRow(g, p)">添加{{ p.row_unit || '行' }}</el-button>
                      <span class="tbl-count">
                        共 {{ (getNestedValue(g, p.path) || []).length }} {{ p.row_unit || '行' }}
                      </span>
                      <span class="batch-add">
                        批量
                        <el-input-number size="mini" :min="1" :max="500" :controls="false"
                                         :value="batchCounts[p.key] || 2" style="width:60px"
                                         @change="v => $set(batchCounts, p.key, v)"></el-input-number>
                        <el-button size="mini" @click="batchAdd(g, p)">生成</el-button>
                      </span>
                    </div>
                    <el-table :data="getNestedValue(g, p.path) || []" border size="mini">
                      <el-table-column v-if="p.max_rows !== 1" label="#" type="index" width="42" align="center"></el-table-column>
                      <el-table-column v-for="col in colsOf(p)" :key="col.key"
                                       :label="col.label" :width="col.width">
                        <template slot-scope="sc">
                          <!-- 下拉选项由列定义给出 -->
                          <el-select v-if="col.type === 'select'" v-model="sc.row[col.key]"
                                     size="mini" style="width:100%">
                            <el-option v-for="o in (col.options || [])" :key="o"
                                       :label="o" :value="o"></el-option>
                          </el-select>
                          <!-- 端口列表：逗号分隔 -->
                          <el-input v-else-if="col.type === 'port-list'"
                                    :value="(sc.row[col.key] || []).join(',')" size="mini"
                                    placeholder="Ethernet1/49,Ethernet1/50"
                                    @input="v => setPortsCell(sc.row, col.key, v)"></el-input>
                          <el-input-number v-else-if="col.type === 'int'" v-model="sc.row[col.key]"
                                           size="mini" :controls="false" style="width:100%">
                          </el-input-number>
                          <el-input v-else v-model="sc.row[col.key]" size="mini"></el-input>
                        </template>
                      </el-table-column>
                      <el-table-column v-if="p.max_rows !== 1" label="操作" width="60" align="center">
                        <template slot-scope="sc">
                          <el-button type="text" size="mini" icon="el-icon-delete" class="danger-btn"
                                     @click="removeTableRow(g, p, sc.$index)"></el-button>
                        </template>
                      </el-table-column>
                    </el-table>
                  </el-form-item>

                  <!-- JSON 文本（BGP 邻居等结构化数据）-->
                  <el-form-item v-else-if="p.type === 'json-text'" :key="p.key + '_json'" :label="p.label">
                    <template slot="label">
                      <span>{{ p.label }}</span>
                      <el-tooltip v-if="p.help" :content="p.help" placement="top">
                        <i class="el-icon-question param-help-icon"></i>
                      </el-tooltip>
                    </template>
                    <el-input type="textarea" :rows="4" :value="jsonText(g, p.path)"
                              :placeholder="p.placeholder" style="width:100%"
                              @input="v => setJsonText(g, p.path, v)"></el-input>
                  </el-form-item>
                </template>

                <!-- 设备级折叠卡片：按最小扩张单元固定生成，主机名/SN 必填，设备级参数在卡片内填 -->
                <el-form-item v-if="g.devices && g.devices.length" label="设备">
                  <el-collapse :value="deviceExpandKeys(gi)" @change="v => setDeviceExpandKeys(gi, v)">
                    <el-collapse-item v-for="(d, di) in g.devices" :key="di" :name="String(di)">
                      <template slot="title">
                        <el-tag size="mini" type="primary">设备 {{ d._member_id }}</el-tag>
                        <span class="dev-title-name">{{ d._hostname || '未命名' }}</span>
                      </template>

                      <!-- 设备固定字段：主机名 + SN，后续表单靠它们区分设备 -->
                      <el-row :gutter="10">
                        <el-col :span="8">
                          <el-form-item label="主机名">
                            <el-input :value="d._hostname" size="mini" placeholder="设备主机名"
                                      @input="v => $set(d, '_hostname', v)"></el-input>
                          </el-form-item>
                        </el-col>
                        <el-col :span="8">
                          <el-form-item label="序列号">
                            <el-input :value="d._sn" size="mini" placeholder="设备 SN"
                                      @input="v => $set(d, '_sn', v)"></el-input>
                          </el-form-item>
                        </el-col>
                      </el-row>

                      <template v-for="p in deviceParams">
                        <el-row v-if="!['port-list','string-list','json-text','table'].includes(p.type)"
                                :key="p.key + '_dplain'" :gutter="10">
                          <el-col :span="p.width || 8">
                            <el-form-item :label="p.label" :required="p.required">
                        <template slot="label">
                          <span>{{ p.label }}</span>
                          <el-tooltip v-if="p.help" :content="p.help" placement="top">
                            <i class="el-icon-question param-help-icon"></i>
                          </el-tooltip>
                        </template>
                              <el-select v-if="p.type === 'select'" :value="getNestedValue(d, p.path)"
                                         style="width:100%" @input="v => setParamValue(d, p.path, v)">
                                <el-option v-for="opt in p.options" :key="opt" :label="opt" :value="opt"></el-option>
                              </el-select>
                              <el-input v-else-if="p.type === 'string'" :value="getNestedValue(d, p.path)"
                                        :placeholder="p.placeholder" style="width:100%"
                                        @input="v => setParamValue(d, p.path, v)"></el-input>
                              <el-input-number v-else-if="p.type === 'int'" :value="getNestedValue(d, p.path)"
                                               :min="p.min" :max="p.max" controls-position="right" style="width:100%"
                                               @change="v => setParamValue(d, p.path, v)">
                              </el-input-number>
                            </el-form-item>
                          </el-col>
                        </el-row>

                        <!-- 端口 / 文本列表 -->
                        <el-form-item v-else-if="p.type === 'port-list' || p.type === 'string-list'"
                                      :key="p.key + '_dlist'" :label="p.label">
                          <template slot="label">
                            <span>{{ p.label }}</span>
                            <el-tooltip v-if="p.help" :content="p.help" placement="top">
                              <i class="el-icon-question param-help-icon"></i>
                            </el-tooltip>
                          </template>
                          <div class="peer-ports-new">
                            <div v-for="(port, pi) in getNestedValue(d, p.path)" :key="pi" class="pp-item-new">
                              <span class="pp-idx-new">#{{ pi + 1 }}</span>
                              <el-input :value="port" size="mini" style="width:150px"
                                        :placeholder="p.placeholder"
                                        @input="v => setPortAt(d, p.path, pi, v)"></el-input>
                              <el-button type="text" size="mini" icon="el-icon-close" class="danger-btn"
                                         @click="removeListItem(d, p.path, pi)"></el-button>
                            </div>
                            <el-button size="mini" icon="el-icon-plus" @click="addListItem(d, p.path)">添加</el-button>
                            <span class="batch-add">
                              批量
                              <el-input-number size="mini" :min="1" :max="500" :controls="false"
                                               :value="batchCounts[p.key] || 8" style="width:60px"
                                               @change="v => $set(batchCounts, p.key, v)"></el-input-number>
                              <el-button size="mini" @click="batchAdd(d, p)">生成</el-button>
                            </span>
                          </div>
                        </el-form-item>

                        <!-- 明细表 / 单个对象 -->
                        <el-form-item v-else-if="p.type === 'table'" :key="p.key + '_dtable'" :label="p.label">
                          <template slot="label">
                            <span>{{ p.label }}</span>
                            <el-tooltip v-if="p.help" :content="p.help" placement="top">
                              <i class="el-icon-question param-help-icon"></i>
                            </el-tooltip>
                          </template>
                          <div class="tbl-toolbar" v-if="p.max_rows !== 1">
                            <el-button size="mini" icon="el-icon-plus" type="primary"
                                       :disabled="atMaxRows(d, p)"
                                       @click="addTableRow(d, p)">添加{{ p.row_unit || '行' }}</el-button>
                            <span class="tbl-count">
                              共 {{ (getNestedValue(d, p.path) || []).length }} {{ p.row_unit || '行' }}
                            </span>
                            <span class="batch-add">
                              批量
                              <el-input-number size="mini" :min="1" :max="500" :controls="false"
                                               :value="batchCounts[p.key] || 2" style="width:60px"
                                               @change="v => $set(batchCounts, p.key, v)"></el-input-number>
                              <el-button size="mini" @click="batchAdd(d, p)">生成</el-button>
                            </span>
                          </div>
                          <el-table :data="getNestedValue(d, p.path) || []" border size="mini">
                            <el-table-column v-if="p.max_rows !== 1" label="#" type="index" width="42" align="center"></el-table-column>
                            <el-table-column v-for="col in colsOf(p)" :key="col.key"
                                             :label="col.label" :width="col.width">
                              <template slot-scope="sc">
                                <el-select v-if="col.type === 'select'" v-model="sc.row[col.key]"
                                           size="mini" style="width:100%">
                                  <el-option v-for="o in (col.options || [])" :key="o"
                                             :label="o" :value="o"></el-option>
                                </el-select>
                                <el-input v-else-if="col.type === 'port-list'"
                                          :value="(sc.row[col.key] || []).join(',')" size="mini"
                                          placeholder="Ethernet1/49,Ethernet1/50"
                                          @input="v => setPortsCell(sc.row, col.key, v)"></el-input>
                                <el-input-number v-else-if="col.type === 'int'" v-model="sc.row[col.key]"
                                                 size="mini" :controls="false" style="width:100%">
                                </el-input-number>
                                <el-input v-else v-model="sc.row[col.key]" size="mini"></el-input>
                              </template>
                            </el-table-column>
                            <el-table-column v-if="p.max_rows !== 1" label="操作" width="60" align="center">
                              <template slot-scope="sc">
                                <el-button type="text" size="mini" icon="el-icon-delete" class="danger-btn"
                                           @click="removeTableRow(d, p, sc.$index)"></el-button>
                              </template>
                            </el-table-column>
                          </el-table>
                        </el-form-item>

                        <!-- JSON -->
                        <el-form-item v-else-if="p.type === 'json-text'" :key="p.key + '_djson'" :label="p.label">
                          <template slot="label">
                            <span>{{ p.label }}</span>
                            <el-tooltip v-if="p.help" :content="p.help" placement="top">
                              <i class="el-icon-question param-help-icon"></i>
                            </el-tooltip>
                          </template>
                          <el-input type="textarea" :rows="4" :value="jsonText(d, p.path)"
                                    :placeholder="p.placeholder" style="width:100%"
                                    @input="v => setJsonText(d, p.path, v)"></el-input>
                        </el-form-item>
                      </template>
                    </el-collapse-item>
                  </el-collapse>
                </el-form-item>
              </el-form>
            </el-collapse-item>
          </el-collapse>
        </div>
      </div>

      <div class="step-footer">
        <el-button size="small" icon="el-icon-back" @click="activeStep = 0">返回模板选择</el-button>
        <el-button type="primary" size="small" icon="el-icon-right" @click="doDerive">推导意图</el-button>
      </div>
    </div>


    <!-- ========== 步骤 2：推导意图 ========== -->
    <div v-show="activeStep === 2" class="step-body">
      <el-row :gutter="12">
        <el-col :span="9">
          <div class="panel">
            <div class="panel-head">推导过程</div>
            <el-timeline class="derive-timeline">
              <el-timeline-item v-for="(l, i) in deriveLogs" :key="i" size="normal"
                                :type="l.step === '完成' ? 'success' : 'primary'">
                <div class="log-step">{{ l.step }}</div>
                <div class="log-detail">{{ l.detail }}</div>
              </el-timeline-item>
            </el-timeline>
          </div>
        </el-col>

        <el-col :span="15">
          <div class="panel">
            <div class="panel-head">
              设备意图（{{ intents.length }} 台）
              <el-button type="text" size="mini" @click="openImport" style="float:right;padding:0">
                导入全部意图 JSON
              </el-button>
            </div>
            <el-table :data="intents" border size="mini" height="300"
                      highlight-current-row @current-change="selectIntent">
              <el-table-column key="hostname" prop="_hostname" label="主机名"
                               min-width="170" show-overflow-tooltip>
                <template slot-scope="s">{{ s.row._hostname || '—' }}</template>
              </el-table-column>
              <el-table-column key="unit" prop="_unit_name" label="单元"
                               min-width="110" show-overflow-tooltip>
                <template slot-scope="s">{{ s.row._unit_name || '—' }}</template>
              </el-table-column>
              <el-table-column key="member" prop="_member_id" label="序号"
                               width="60" align="center">
                <template slot-scope="s">{{ s.row._member_id }}</template>
              </el-table-column>
              <el-table-column key="sn" prop="_sn" label="序列号"
                               min-width="130" show-overflow-tooltip>
                <template slot-scope="s">{{ s.row._sn || '—' }}</template>
              </el-table-column>
              <el-table-column key="vendor" label="厂商" width="90" align="center">
                <template slot-scope="s">
                  <el-tag size="mini" :type="vendorTagType(s.row.vendor)">{{ s.row.vendor }}</el-tag>
                </template>
              </el-table-column>
              <el-table-column key="mode" label="模式" width="75" align="center">
                <template slot-scope="s">
                  <el-tag size="mini" :type="s.row.mode === 'create' ? 'success' : 'warning'">
                    {{ s.row.mode === 'create' ? '新建' : '增量' }}
                  </el-tag>
                </template>
              </el-table-column>
            </el-table>
          </div>

          <div class="panel" style="margin-top:12px">
            <div class="panel-head">
              意图 JSON
              <span class="head-extra" v-if="currentIntent">{{ currentIntent._hostname }}</span>
              <el-button type="text" size="mini" @click="copyJson" style="float:right;padding:0">复制</el-button>
            </div>
            <pre class="json-view">{{ currentIntentJson }}</pre>
          </div>
        </el-col>
      </el-row>

      <div class="step-footer">
        <el-button size="small" icon="el-icon-back" @click="activeStep = 1">返回修改</el-button>
        <el-button type="primary" size="small" icon="el-icon-right" @click="doRender">渲染配置</el-button>
      </div>
    </div>

    <!-- ========== 步骤 3：配置下发 ========== -->
    <div v-show="activeStep === 3" class="step-body">
      <el-row :gutter="12">
        <el-col :span="7">
          <div class="panel">
            <div class="panel-head">下发批次</div>
            <div v-for="(b, bi) in batches" :key="bi" class="batch-card">
              <div class="batch-head">
                <el-tag size="mini" type="primary">批次 {{ bi + 1 }}</el-tag>
                <span class="batch-name">{{ b.name }}</span>
              </div>
              <div class="batch-note">{{ b.note }}</div>
              <div class="batch-devs">
                <div v-for="(d, di) in b.devices" :key="di"
                     :class="['batch-dev', currentRender && currentRender._hostname === d._hostname ? 'active' : '']"
                     @click="selectRender(d)">
                  <el-tag size="mini" :type="d.mode === 'create' ? 'success' : 'warning'">
                    {{ d.mode === 'create' ? '新建' : '增量' }}
                  </el-tag>
                  <span class="dev-name">{{ d._hostname }}</span>
                </div>
              </div>
            </div>
          </div>

          <el-alert type="info" :closable="false" style="margin-top:12px">
            <template slot="title">
              上游增量必须<b>先于</b>接入层下发，否则上行 Po 起不来（管理口已通，不影响纳管）。
              接入层按 MDU 组分批，单组失败不牵连其他组。
            </template>
          </el-alert>
        </el-col>

        <el-col :span="17">
          <div class="panel">
            <div class="panel-head">
              渲染配置
              <span class="head-extra" v-if="currentRender">
                {{ currentRender._hostname }}
                <el-tag size="mini" :type="vendorTagType(currentRender.vendor)">{{ currentRender.vendor }}</el-tag>
                <el-tag size="mini" type="info">{{ renderLineCount }} 行</el-tag>
              </span>
              <div style="float:right">
                <el-button type="text" size="mini" @click="copyConfig" style="padding:0">复制</el-button>
                <el-button type="text" size="mini" @click="pushOrder" style="padding:0;margin-left:10px">
                  推送变更工单
                </el-button>
              </div>
            </div>
            <div class="section-tags" v-if="renderSections.length">
              <span class="st-label">片段：</span>
              <el-tag v-for="(s, si) in renderSections" :key="si" size="mini" type="info" class="st-tag">
                {{ s.label }} <span class="st-lines">{{ s.lines }}行</span>
              </el-tag>
            </div>
            <pre class="config-view">{{ renderedConfig }}</pre>
          </div>
        </el-col>
      </el-row>

      <div class="step-footer">
        <el-button size="small" icon="el-icon-back" @click="activeStep = 2">返回意图</el-button>
        <el-button size="small" icon="el-icon-download" @click="downloadAll"
                   :loading="exporting">导出全部配置</el-button>
      </div>
    </div>

    <!-- 导入意图 JSON -->
    <el-dialog title="导入意图 JSON" :visible.sync="importVisible" width="760px" append-to-body>
      <el-alert type="warning" :closable="false" show-icon style="margin-bottom:10px">
        <template slot="title">
          导入会<b>整体替换</b>当前推导出的设备意图。内容已预填为当前结果，可直接改完再导回；
          返回上一步重新推导会覆盖导入的内容。
        </template>
      </el-alert>
      <el-input type="textarea" :rows="18" v-model="importText" class="import-ta"></el-input>
      <div slot="footer">
        <el-button size="small" @click="importVisible = false">取消</el-button>
        <el-button size="small" icon="el-icon-document-copy" @click="copyImportText">复制</el-button>
        <el-button size="small" type="primary" icon="el-icon-check" @click="applyImport">导入</el-button>
      </div>
    </el-dialog>
  </div>
</template>

<script>
import { vendorTagType } from '@/utils/vendor.js'
import poapApi from '@/api/mapis/poap_interface.js'
import archTemplateApi from '@/api/mapis/arch_template_interface.js'
import { visibleColumns, PARAM_TYPE_LABEL, SCOPE_LABEL } from './utils/params'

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

// 列表：只拿主表字段 + vendors 聚合，不含 configs 全文。
// 不传分页参数，一次性拉回全部（模板数量不大，卡片网格直接展示）。
function listTemplates() {
  return archTemplateApi.getTemplateList({ page_size: 9999 }).then(res => {
    const r = unwrap(res)
    if (!r.ok) return fail({ data: { message: r.message } })
    return (r.data && r.data.list) || []
  }, fail)
}

// 详情：主表字段 + configs:{厂商: {vendor, version, config_a, params, ...}}
function getTemplateDetail(tid) {
  return archTemplateApi.getTemplateDetail({ tid: tid }).then(res => {
    const r = unwrap(res)
    if (!r.ok) return fail({ data: { message: r.message } })
    return r.data
  }, fail)
}

// ---------- 意图 → 配置文本 ----------
// 配置模板是 Jinja，只允许三种语法：{{ 变量 }} / {% for %} / {% if %}。
// 渲染由后端 function_poap 承担，这里只做两件事：
//   1. 取模板里该厂商的整段配置（template.configs[vendor].config_a）
//   2. 把意图摊平成渲染上下文，连同模板一起交给后端
// 这样页面预览与正式下发用的是同一个渲染器，不会两套结果对不上。

// 把意图展开成渲染变量
// intent 上除 batch 外的所有字段都是按参数清单摊平出来的组级（单元级）/设备级参数，
// 原样铺进 ctx，不能只挑 hostname/mgmt_ip 几个固定名字，否则其余参数在渲染时会被判定为未填。
function buildContext(intent) {
  const ctx = Object.assign({}, intent.batch || {}, intent)
  delete ctx.batch
  delete ctx._template
  return ctx
}

// 取模板里某厂商的整段配置
function templateTextOf(intent, template) {
  if (intent.config_tpl !== undefined && intent.config_tpl !== null) {
    return intent.config_tpl
  }
  const c = (template && template.configs && template.configs[intent.vendor]) || {}
  return c.config_a || ''
}

// 配置头尾：进入配置模式与保存，按厂商区分
function wrapLines(intent, body, cmt, isCisco) {
  const lines = []
  lines.push(`${cmt} ${'='.repeat(60)}`)
  lines.push(`${cmt} ${intent._hostname}  (${intent.vendor} / ${intent.model || '-'})`)
  lines.push(`${cmt} 模式：${intent.mode === 'modify' ? '增量修改' : '全新完整配置'}`)
  lines.push(`${cmt} ${'='.repeat(60)}`)
  lines.push('')
  lines.push(isCisco ? 'configure terminal' : 'system-view')
  lines.push('')
  lines.push(body)
  lines.push('')
  lines.push(isCisco ? 'copy running-config startup-config' : 'return\nsave force')
  return lines.join('\n')
}

// 渲染一台设备的配置。渲染在后端做，返回 Promise。
// strict 为 false 时后端把缺失参数渲染成 <<未填:名字>>，便于页面预览时看出漏填。
function renderConfig(intent, template, strict) {
  const vendor = intent.vendor
  const isCisco = vendor === 'cisco_nx' || vendor === 'cisco_ios' || vendor === 'cisco_xr'
  const cmt = isCisco ? '!' : '#'
  const tplText = templateTextOf(intent, template)

  const pack = (body, extra) => {
    const text = wrapLines(intent, body, cmt, isCisco)
    return Object.assign({
      text: text,
      sections: [{ label: '整段配置', lines: text.split('\n').length }]
    }, extra || {})
  }

  if (!tplText) {
    return Promise.resolve(pack(`${cmt} 模板未提供 ${vendor} 的配置`))
  }

  return poapApi.renderTemplate({
    source: tplText,
    context: buildContext(intent),
    strict: strict === true
  }).then(res => {
    const r = (res && res.data && res.data.data) || {}
    if (!r.ok) {
      const msgs = (r.errors || []).map(e =>
        `${cmt} ${e.lineno ? `第 ${e.lineno} 行：` : ''}${e.message}`)
      return pack(
        [`${cmt} 渲染失败`].concat(msgs.length ? msgs : [`${cmt} 未知错误`]).join('\n'),
        { ok: false, errors: r.errors || [], missing: r.missing || [] })
    }
    return pack(String(r.text || '').trim(),
      { ok: true, errors: [], missing: r.missing || [] })
  }).catch(err => {
    const msg = (err && err.data && err.data.message) || '请求失败'
    return pack(`${cmt} 渲染接口异常：${msg}`, { ok: false, errors: [{ message: msg }], missing: [] })
  })
}

// ---------- 嵌套路径读写：参数的 path 决定它写入意图的位置 ----------
function getNested(obj, path) {
  return String(path).split('.').reduce((o, k) => (o === undefined || o === null) ? o : o[k], obj)
}

function setNested(obj, path, val) {
  const keys = String(path).split('.')
  const last = keys.pop()
  const target = keys.reduce((o, k) => {
    if (o[k] === undefined || o[k] === null || typeof o[k] !== 'object') o[k] = {}
    return o[k]
  }, obj)
  target[last] = val
}

// ---------- 结构展开器：把一个"单元"展开成一台或多台设备的意图 ----------
// 完全通用：不认识任何具体业务字段名（vpc_domain / server_ports 等），
// 按参数清单的三级 scope 处理：
//   - batch：整个批次共用一次（如服务器端口总数）
//   - group：一组设备共用（如 VLAN、AS 号），单元内所有设备共享同一份值
//   - device：每台设备各自独立（如 hostname、管理 IP），台数固定为模板的最小扩张单元
// 所有业务值（网段、AS、VLAN、IP、端口、邻居）均来自参数，不在此计算或校验。

// 取模板里某厂商的整段配置
// template.configs 来自详情接口：{厂商: {config_a, ...}}
function cfgOf(tpl, vendor) {
  const c = ((tpl && tpl.configs) || {})[vendor]
  return c ? (c.config_a || '') : ''
}

// 把 paramDefs 声明的参数，按 path 从 source 拷到 target 上
function applyParams(target, source, paramDefs) {
  ;(paramDefs || []).forEach(pd => {
    const raw = getNested(source, pd.path)
    if (raw === undefined) return
    let v = JSON.parse(JSON.stringify(raw))
    // 单行明细表在模板里按对象取值（a.b），表单里存的是只有一行的数组，这里还原成对象
    if (pd.type === 'table' && pd.max_rows === 1 && Array.isArray(v)) {
      v = v[0] || {}
    }
    setNested(target, pd.path, v)
  })
}

function buildIntents(input) {
  const logs = []
  const devices = []
  const tpl = input._template || null
  const tplParams = tpl ? (tpl.params || []) : []
  const vendor = (tpl && tpl.vendor) || ''
  const groups = input.groups || []

  const batchParams = tplParams.filter(p => p.scope === 'batch')
  const groupParams = tplParams.filter(p => p.scope === 'group')
  const deviceParams = tplParams.filter(p => p.scope === 'device')

  logs.push({ step: '开始', detail: `${groups.length} 个单元，模板参数 ${tplParams.length} 项` })

  // 批次级参数整批次只需取一次
  const batchCtx = {}
  applyParams(batchCtx, input, batchParams)

  groups.forEach((g, gi) => {
    const unitName = `单元 ${gi + 1}`
    const devRows = g.devices || []
    if (!devRows.length) throw new Error(`${unitName} 设备表为空`)

    logs.push({ step: `${unitName} 展开`, detail: `${devRows.length} 台设备` })

    devRows.forEach((d, di) => {
      const intent = {
        _hostname: d._hostname || '',
        _sn: d._sn || '',
        _unit_name: g._unit_name || unitName,
        _member_id: d._member_id !== undefined ? d._member_id : (di + 1),
        vendor: vendor,
        mode: 'create',
        config_tpl: tpl ? cfgOf(tpl, vendor) : '',
        batch: batchCtx
      }

      // 设备级参数：从设备对象 d 本身取值，每台各自独立
      applyParams(intent, d, deviceParams)
      // 单元级参数：从单元对象 g 取值，单元内所有设备共享同一份
      applyParams(intent, g, groupParams)

      devices.push(intent)
    })
  })

  logs.push({ step: '完成', detail: `共 ${devices.length} 台` })

  return { devices, logs }
}

// 按参数定义造一个空白单元
// params：当前厂商的参数清单；devCount：最小扩张单元台数（设备卡片数量固定为此值）
function makeUnit(params, devCount) {
  const unit = {}
  const list = params || []
  const cnt = devCount || 2
  const deviceParams = list.filter(p => p.scope === 'device')

  // 按最小扩张单元固定生成设备列表：每台设备的 device 级参数各自初始化为默认值
  unit.devices = []
  for (let i = 1; i <= cnt; i++) {
    const row = { _member_id: i, _hostname: '', _sn: '' }
    deviceParams.forEach(p => {
      if (p.type === 'port-list' || p.type === 'string-list') {
        setNested(row, p.path, ['', ''])
      } else if (p.type === 'table' && p.max_rows === 1) {
        setNested(row, p.path, [blankTableRow(p)])
      } else if (p.type === 'json-text' || p.type === 'table') {
        setNested(row, p.path, [])
      } else {
        setNested(row, p.path, p.default !== undefined ? p.default : '')
      }
    })
    unit.devices.push(row)
  }

  // 单元级参数：直接挂在单元对象上，单元内所有设备共享
  list.filter(p => p.scope === 'group').forEach(p => {
    if (p.type === 'port-list' || p.type === 'string-list') {
      setNested(unit, p.path, ['', ''])
    } else if (p.type === 'table' && p.max_rows === 1) {
      // 单个对象（非数组），直接预置一行，表单不提供加/删
      setNested(unit, p.path, [blankTableRow(p)])
    } else if (p.type === 'json-text' || p.type === 'table') {
      setNested(unit, p.path, [])
    } else {
      setNested(unit, p.path, p.default !== undefined ? p.default : '')
    }
  })
  return unit
}

// 明细表的一行空数据，按列定义初始化每个字段
function blankTableRow(p) {
  const row = {}
  ;(p.columns || []).forEach(c => {
    row[c.key] = (c.type === 'port-list') ? [] : (c.type === 'int' ? undefined : '')
  })
  return row
}

export default {
  name: 'PoapOnboard',

  data() {
    return {
      activeStep: 0,
      expandedGroups: ['0'],
      expandedDevices: {},   // 按单元序号(gi)分别记录其内部展开的设备卡片，{ gi: [名字,...] }
      batchCounts: {},       // 批量生成用的行数，按参数 key 记
      // 模板
      templates: [],
      selectedTid: '',
      selectedVendor: '',
      currentDetail: null,   // 当前选中模板的完整详情（含所有厂商 configs）
      listLoading: false,
      detailLoading: false,
      // 规划输入（结构由模板参数定义驱动）
      inputData: { groups: [] },
      intents: [],
      deriveLogs: [],
      currentIntent: null,
      importVisible: false,
      importText: '',
      currentRender: null,
      renderedConfig: '',
      renderSections: [],
      exporting: false
    }
  },

  computed: {
    currentTemplate() {
      return this.currentDetail
    },

    // 当前选定厂商的配置对象：params / config_a / version
    currentConfig() {
      const d = this.currentDetail
      if (!d || !this.selectedVendor) return null
      const c = (d.configs || {})[this.selectedVendor]
      if (!c) return null
      return Object.assign({ params: [] }, c)
    },

    batchParams() {
      return this.currentConfig ? this.currentConfig.params.filter(p => p.scope === 'batch') : []
    },

    groupParams() {
      // 单元级参数：整个单元共用一份，渲染在单元折叠面板的最外层
      return this.currentConfig
        ? this.currentConfig.params.filter(p => p.scope === 'group')
        : []
    },

    // 设备级参数：每台设备各自填写，渲染在单元内部的设备折叠卡片里
    deviceParams() {
      return this.currentConfig
        ? this.currentConfig.params.filter(p => p.scope === 'device')
        : []
    },

    unitLabel() {
      return '单元'
    },

    deviceCount() {
      return (this.currentTemplate && this.currentTemplate.min_expand_unit) || 1
    },

    paramTypeLabel() { return PARAM_TYPE_LABEL },
    scopeLabel() { return SCOPE_LABEL },

    totalDeviceCount() {
      return this.inputData.groups.reduce((n, g) => n + ((g.devices && g.devices.length) || 0), 0)
    },

    currentIntentJson() {
      if (!this.currentIntent) return '// 点击上方表格某一行查看该设备的意图 JSON'
      const copy = JSON.parse(JSON.stringify(this.currentIntent))
      // 去掉仅供渲染器内部使用的字段
      delete copy.main_hosts
      delete copy.config_tpl
      if (copy.server_ports && copy.server_ports.length > 2) {
        const n = copy.server_ports.length
        copy.server_ports = copy.server_ports.slice(0, 2)
        copy['_note'] = `server_ports 共 ${n} 个，此处仅显示前 2 个`
      }
      return JSON.stringify(copy, null, 2)
    },

    renderLineCount() {
      return this.renderedConfig ? this.renderedConfig.split('\n').length : 0
    },

    batches() {
      const out = []
      const byUnit = {}
      this.intents.forEach(d => {
        const u = d._unit_name || '未分组'
        byUnit[u] = byUnit[u] || []
        byUnit[u].push(d)
      })
      Object.keys(byUnit).sort().forEach(u => {
        out.push({
          name: u,
          note: '全新完整配置，设备未承载业务，可整段下发',
          devices: byUnit[u]
        })
      })
      return out
    }
  },

  methods: {
    vendorTagType,

    gotoTemplate() {
      this.$router.push('/pages/poap/poap_template')
    },


    reloadTemplates() {
      this.listLoading = true
      listTemplates().then(list => {
        this.templates = list || []
        if (this.selectedTid) {
          if (this.templates.some(t => t.tid === this.selectedTid)) {
            this.loadDetail(this.selectedTid)
          } else {
            this.selectedTid = ''
            this.selectedVendor = ''
            this.currentDetail = null
            this.inputData = { groups: [] }
          }
        }
      }).catch(err => {
        this.$message.error(`加载模板失败：${err.message}`)
      }).finally(() => {
        this.listLoading = false
      })
    },

    isL3(tpl) {
      return tpl && tpl.arch_type && /bgp/i.test(tpl.arch_type)
    },

    // ===== 最小单元扩张 =====
    // 新单元的默认名称：取已有单元名末尾数字的最大值 +1
    nextUnitName(groups) {
      const list = groups || this.inputData.groups || []
      let max = 0
      list.forEach(g => {
        const m = String(g._unit_name || '').match(/(\d+)\s*$/)
        if (m) max = Math.max(max, parseInt(m[1], 10))
      })
      return `单元 ${max + 1}`
    },

    addBlankGroup() {
      if (!this.currentConfig) return
      const unit = makeUnit(this.currentConfig.params, this.deviceCount)
      unit._unit_name = this.nextUnitName()
      this.inputData.groups.push(unit)
      this.expandedGroups = [String(this.inputData.groups.length - 1)]
      this.$message.info('已添加单元，请逐项填写')
    },

    removeGroup(i) {
      this.inputData.groups.splice(i, 1)
    },

    // ===== 模板管理 =====

    // 选模板：先记下 tid，再异步拉详情；输入结构要等选完厂商才初始化
    selectTemplate(tid) {
      this.selectedTid = tid
      this.selectedVendor = ''
      this.currentDetail = null
      this.inputData = { groups: [] }
      this.loadDetail(tid)
    },

    loadDetail(tid) {
      this.detailLoading = true
      getTemplateDetail(tid).then(detail => {
        if (!detail) return
        const cfg = detail.configs || {}
        Object.keys(cfg).forEach(v => {
          if (!Array.isArray(cfg[v].params)) cfg[v].params = []
        })
        detail.configs = cfg
        this.currentDetail = detail
        // 只有一个厂商时直接选中
        const vs = Object.keys(cfg)
        if (vs.length === 1) this.selectVendor(vs[0])
      }).catch(err => {
        this.$message.error(`加载模板详情失败：${err.message}`)
      }).finally(() => {
        this.detailLoading = false
      })
    },

    // 选厂商：用该厂商 params 初始化输入结构
    selectVendor(vendor) {
      if (!this.currentDetail || !this.currentDetail.configs[vendor]) return
      this.selectedVendor = vendor
      const params = this.currentDetail.configs[vendor].params || []
      const data = { groups: [] }
      params.filter(p => p.scope === 'batch').forEach(p => {
        if (p.type === 'port-list' || p.type === 'string-list') {
          setNested(data, p.path, Array.isArray(p.default) && p.default.length ? p.default.slice() : [''])
        } else {
          setNested(data, p.path, p.default !== undefined ? p.default : '')
        }
      })
      const unit = makeUnit(params, this.deviceCount)
      unit._unit_name = this.nextUnitName([])
      data.groups = [unit]
      this.inputData = data
      this.expandedGroups = ['0']
    },

    goToInput() {
      if (!this.selectedVendor) {
        this.$message.warning('请先选择厂商')
        return
      }
      if (!this.inputData.groups.length) this.selectVendor(this.selectedVendor)
      this.activeStep = 1
    },











    // ===== 动态表单辅助 =====
    // 表格列按当前厂商的参数过滤
    colsOf(p) {
      const cfg = this.currentConfig
      if (!cfg) return p.columns || []
      return visibleColumns(p, cfg.params.map(x => x.key))
    },

    // 单元内设备折叠卡片的展开状态，按单元序号分别记录；默认展开第一张
    deviceExpandKeys(gi) {
      return this.expandedDevices[gi] || ['0']
    },

    setDeviceExpandKeys(gi, keys) {
      this.$set(this.expandedDevices, gi, keys)
    },

    getNestedValue(obj, path) {
      return getNested(obj, path)
    },

    setParamValue(obj, path, val) {
      setNested(obj, path, val)
    },

    setPortAt(g, path, idx, val) {
      const arr = getNested(g, path)
      if (Array.isArray(arr)) this.$set(arr, idx, val)
    },

    addTableRow(g, p) {
      let arr = getNested(g, p.path)
      if (!Array.isArray(arr)) { arr = []; setNested(g, p.path, arr) }
      const row = {}
      ;this.colsOf(p).forEach(c => {
        row[c.key] = (c.type === 'port-list') ? [] : (c.type === 'int' ? undefined : '')
      })
      // 承载设备默认按已有行数轮转到各台设备
      if (row.member !== undefined) {
        const devCount = (g.devices || []).length || 1
        row.member = (arr.length % devCount) + 1
      }
      arr.push(row)
    },

    atMaxRows(g, p) {
      if (!p.max_rows) return false
      return (getNestedValue(g, p.path) || []).length >= p.max_rows
    },

    // 批量生成占位：按数字重建，先清空历史输入
    // 文本/端口列表补 N 个空串，明细表补 N 行空行
    batchAdd(target, p) {
      const n = parseInt(this.batchCounts[p.key], 10)
      if (!n || n <= 0) return
      const arr = []
      for (let i = 0; i < n; i++) {
        if (p.type === 'table') {
          const row = {}
          this.colsOf(p).forEach(c => {
            row[c.key] = (c.type === 'port-list') ? [] : (c.type === 'int' ? undefined : '')
          })
          arr.push(row)
        } else {
          arr.push('')
        }
      }
      setNested(target, p.path, arr)
    },

    removeTableRow(g, p, idx) {
      const arr = getNested(g, p.path)
      if (Array.isArray(arr)) arr.splice(idx, 1)
    },

    setPortsCell(row, key, val) {
      this.$set(row, key, String(val || '').split(',').map(x => x.trim()).filter(Boolean))
    },

    addListItem(g, path) {
      const arr = getNested(g, path)
      if (Array.isArray(arr)) arr.push('')
    },

    removeListItem(g, path, idx) {
      const arr = getNested(g, path)
      if (Array.isArray(arr)) arr.splice(idx, 1)
    },

    jsonText(g, path) {
      const v = getNested(g, path)
      if (v === undefined || v === null || v === '') return ''
      return typeof v === 'string' ? v : JSON.stringify(v, null, 2)
    },

    setJsonText(g, path, text) {
      try {
        setNested(g, path, text.trim() ? JSON.parse(text) : [])
      } catch (e) {
        // 解析失败时暂存原文，推导前由校验拦下
        setNested(g, path, text)
      }
    },

    doDerive() {
      try {
        const payload = JSON.parse(JSON.stringify(this.inputData))
        // 交给 derive 的模板视图：params 用当前选定厂商的清单，vendor 标记该厂商
        const tplView = {
          tid: this.currentTemplate.tid,
          vendor: this.selectedVendor,
          configs: this.currentTemplate.configs,
          params: this.currentConfig.params
        }
        payload._template = tplView
        const r = buildIntents(payload)
        this.intents = r.devices
        this.deriveLogs = r.logs
        this.currentIntent = r.devices[0] || null
        this.activeStep = 2
      } catch (e) {
        this.$notify.error({ title: '推导失败', message: e.message, duration: 6000 })
      }
    },

    selectIntent(row) {
      if (row) this.currentIntent = row
    },

    doRender() {
      const first = this.batches.length ? this.batches[0].devices[0] : null
      if (first) this.selectRender(first)
      this.activeStep = 3
    },

    selectRender(intent) {
      this.currentRender = intent
      this.renderedConfig = '渲染中…'
      this.renderSections = []
      // strict=false：缺失参数渲染成 <<未填:名字>>，便于在预览里看出漏填
      renderConfig(intent, this.currentTemplate, false).then(r => {
        // 期间可能切了别的设备，结果过期就丢掉
        if (this.currentRender !== intent) return
        this.renderedConfig = r.text
        this.renderSections = r.sections
        if (r.missing && r.missing.length) {
          this.$message.warning(`有 ${r.missing.length} 个参数未填：${r.missing.join('、')}`)
        }
      })
    },

    copyJson() {
      this.copyText(this.currentIntentJson, '意图 JSON 已复制')
    },

    // 全部意图的导出文本：去掉仅供渲染器内部使用的字段
    intentsExportText() {
      const list = this.intents.map(it => {
        const copy = JSON.parse(JSON.stringify(it))
        delete copy.config_tpl
        delete copy.main_hosts
        return copy
      })
      return JSON.stringify(list, null, 2)
    },

    openImport() {
      if (!this.intents.length) {
        this.$message.warning('还没有推导结果，先点「推导意图」')
        return
      }
      this.importText = this.intentsExportText()
      this.importVisible = true
    },

    copyImportText() {
      this.copyText(this.importText, '已复制到剪贴板')
    },

    // 导入的意图里没有 config_tpl，按 vendor 从当前模板补回来
    applyImport() {
      let arr
      try {
        arr = JSON.parse(this.importText)
      } catch (e) {
        this.$message.error(`JSON 解析失败：${e.message}`)
        return
      }
      if (!Array.isArray(arr) || !arr.length) {
        this.$message.error('需要一个非空数组，每项是一台设备的意图')
        return
      }

      const configs = (this.currentDetail && this.currentDetail.configs) || {}
      const errs = []
      const next = []
      arr.forEach((it, i) => {
        if (!it || typeof it !== 'object' || Array.isArray(it)) {
          errs.push(`第 ${i + 1} 项不是对象`)
          return
        }
        const hostname = String(it._hostname || it.hostname || '').trim()
        if (!hostname) {
          errs.push(`第 ${i + 1} 项缺少 _hostname`)
          return
        }
        const vendor = it.vendor || this.selectedVendor
        if (!configs[vendor]) {
          errs.push(`${hostname}：厂商 ${vendor} 不在当前模板里`)
          return
        }
        const row = Object.assign({}, it)
        delete row.hostname
        row._hostname = hostname
        row._sn = it._sn !== undefined ? it._sn : (it.sn || '')
        delete row.sn
        row.vendor = vendor
        row.mode = it.mode === 'modify' ? 'modify' : 'create'
        // 四个固定字段必须存在；兼容旧字段名 member_id / unit_name
        row._member_id = it._member_id !== undefined ? it._member_id
          : (it.member_id !== undefined ? it.member_id : (i + 1))
        row._unit_name = it._unit_name || it.unit_name || '未分组'
        delete row.member_id
        delete row.unit_name
        row.config_tpl = cfgOf({ configs: configs }, vendor)
        next.push(row)
      })

      if (errs.length) {
        this.$notify.error({
          title: `导入失败，${errs.length} 处问题`,
          message: errs.slice(0, 5).join('\n') + (errs.length > 5 ? `\n……共 ${errs.length} 处` : ''),
          duration: 8000
        })
        return
      }

      this.intents = next
      this.currentIntent = next[0]
      this.currentRender = null
      this.importVisible = false
      this.$message.success(`已导入 ${next.length} 台设备的意图`)
    },

    copyConfig() {
      this.copyText(this.renderedConfig, '配置已复制')
    },

    copyText(text, msg) {
      const ta = document.createElement('textarea')
      ta.value = text
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      document.body.removeChild(ta)
      this.$message.success(msg)
    },

    pushOrder() {
      this.$confirm(
        `将生成变更工单，共 ${this.batches.length} 个批次、${this.intents.length} 台设备。` +
        '基线涉及管理面，业务配置涉及 BGP/vPC，均需人工审批后执行。',
        '推送变更工单',
        { type: 'warning', confirmButtonText: '确认推送', cancelButtonText: '取消' }
      ).then(() => {
        this.$notify.success({
          title: 'Demo 模拟',
          message: '已生成工单 OP-20261125-001（mock），实际由 function_op/order_manage.py 承接',
          duration: 5000
        })
      }).catch(() => {})
    },

    downloadAll() {
      // 导出的是要下发的配置，用 strict 渲染：缺参数就报错，不生成半成品
      const jobs = []
      this.batches.forEach((b, bi) => {
        b.devices.forEach(d => {
          jobs.push(renderConfig(d, this.currentTemplate, true).then(r => ({
            bi: bi, batch: b, text: r.text, ok: r.ok !== false
          })))
        })
      })
      if (!jobs.length) { this.$message.warning('没有可导出的配置'); return }

      this.exporting = true
      Promise.all(jobs).then(results => {
        const failed = results.filter(r => !r.ok).length
        if (failed) {
          this.$message.error(`有 ${failed} 台设备渲染失败，请检查参数是否填全`)
          return
        }
        const parts = []
        this.batches.forEach((b, bi) => {
          parts.push(`${'='.repeat(70)}\n批次 ${bi + 1}：${b.name}\n${b.note}\n${'='.repeat(70)}\n`)
          results.filter(r => r.bi === bi).forEach(r => {
            parts.push(r.text)
            parts.push('\n\n')
          })
        })
        const blob = new Blob([parts.join('\n')], { type: 'text/plain;charset=utf-8' })
        const a = document.createElement('a')
        a.href = URL.createObjectURL(blob)
        const idc = this.inputData.idc || 'DC09'
        const cnt = this.inputData.groups.length
        a.download = `poap_${idc}_${cnt}组.txt`
        a.click()
        URL.revokeObjectURL(a.href)
        this.$message.success('已导出')
      }).catch(err => {
        const msg = (err && err.data && err.data.message) || '请求失败'
        this.$message.error(`导出失败：${msg}`)
      }).finally(() => {
        this.exporting = false
      })
    }
  },

  created() {
    const tid = this.$route && this.$route.query && this.$route.query.tid
    this.listLoading = true
    listTemplates().then(list => {
      this.templates = list || []
      if (tid && this.templates.some(t => t.tid === tid)) {
        this.selectTemplate(tid)
      }
    }).catch(err => {
      this.$message.error(`加载模板失败：${err.message}`)
    }).finally(() => {
      this.listLoading = false
    })
  },

  // 父组件切到本页时刷新模板列表（模板可能刚被编辑过）
  activated() {
    this.reloadTemplates()
  }
}
</script>

<style scoped>
.poap-onboard-page {
  padding: 15px;
  background: #f5f7fa;
  min-height: calc(100vh - 100px);
}

.poap-steps {
  background: #fff;
  padding: 20px 10px;
  border-radius: 4px;
  margin-bottom: 15px;
}

.step-body {
  background: #fff;
  padding: 18px;
  border-radius: 4px;
}

.global-form {
  padding-bottom: 5px;
}

.arch-hint {
  background: #f4f4f5;
  border-left: 3px solid #909399;
  padding: 8px 12px;
  font-size: 12px;
  color: #606266;
  margin-bottom: 15px;
  line-height: 1.6;
}

.arch-hint i {
  margin-right: 5px;
  color: #909399;
}

.group-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 10px;
}

.section-title {
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}

.group-title {
  display: flex;
  align-items: center;
  width: 100%;
}

.group-title .el-tag {
  margin-right: 6px;
}

.group-meta {
  color: #909399;
  font-size: 12px;
  margin-left: 10px;
}

.del-btn {
  margin-left: auto;
  margin-right: 15px;
  color: #f56c6c;
}

.group-form {
  padding: 10px 5px 0;
}

.dev-table {
  width: 100%;
}

.port-label {
  margin: 0 8px 0 15px;
  font-size: 12px;
  color: #606266;
}

.link-count {
  margin-left: 12px;
  font-size: 12px;
  color: #409eff;
  font-weight: 600;
}

.peer-ports {
  display: flex;
  flex-wrap: wrap;
}

.peer-port-item {
  display: flex;
  align-items: center;
  margin-right: 12px;
  margin-bottom: 6px;
}

.pp-idx {
  font-size: 11px;
  color: #909399;
  margin-right: 4px;
  min-width: 22px;
}

.pp-hint {
  font-size: 11px;
  color: #909399;
  line-height: 1.6;
}

.pp-hint i {
  margin-right: 3px;
}

.step-footer {
  margin-top: 18px;
  padding-top: 15px;
  border-top: 1px solid #ebeef5;
  text-align: right;
}

/* ===== 面板 ===== */
.panel {
  border: 1px solid #ebeef5;
  border-radius: 4px;
  overflow: hidden;
}

.panel-head {
  background: #fafafa;
  padding: 8px 12px;
  font-size: 13px;
  font-weight: 600;
  color: #303133;
  border-bottom: 1px solid #ebeef5;
  overflow: hidden;
}

.head-extra {
  font-weight: normal;
  color: #909399;
  font-size: 12px;
  margin-left: 8px;
}

.head-extra .el-tag {
  margin-left: 4px;
}

/* ===== 推导时间线 ===== */
.derive-timeline {
  padding: 15px 15px 0 15px;
  max-height: 320px;
  overflow-y: auto;
}

.log-step {
  font-size: 13px;
  font-weight: 600;
  color: #303133;
}

.log-detail {
  font-size: 12px;
  color: #606266;
  line-height: 1.6;
  margin-top: 2px;
}

/* ===== 互联卡片 ===== */
.ic-card {
  border-bottom: 1px solid #f0f0f0;
  padding: 10px 12px;
}

.ic-card:last-child {
  border-bottom: none;
}

.ic-head {
  margin-bottom: 6px;
}

.ic-mdu {
  font-size: 12px;
  font-weight: 600;
  margin-left: 6px;
  color: #303133;
}

.ic-vlan {
  font-size: 11px;
  color: #e6a23c;
  margin-left: 8px;
}

.ic-side {
  font-size: 12px;
  color: #409eff;
  font-family: Menlo, Consolas, monospace;
  line-height: 1.8;
}

.ic-hosts {
  color: #909399;
  font-size: 11px;
  margin-left: 6px;
}

.ic-links {
  margin-top: 5px;
  padding-left: 8px;
  border-left: 2px solid #ebeef5;
}

.ic-link {
  font-size: 11px;
  color: #606266;
  font-family: Menlo, Consolas, monospace;
  line-height: 1.7;
}

/* ===== JSON / 配置展示 ===== */
.json-view,
.config-view {
  margin: 0;
  padding: 12px;
  font-family: Menlo, Consolas, "Courier New", monospace;
  font-size: 12px;
  line-height: 1.6;
  background: #2b2b2b;
  color: #a9b7c6;
  overflow: auto;
  white-space: pre;
}

.json-view {
  max-height: 300px;
}

.config-view {
  height: 560px;
}

.chg-text {
  font-size: 12px;
  color: #606266;
}

/* ===== 批次 ===== */
.batch-card {
  border-bottom: 1px solid #f0f0f0;
  padding: 10px 12px;
}

.batch-card:last-child {
  border-bottom: none;
}

.batch-head {
  margin-bottom: 4px;
}

.batch-name {
  font-size: 13px;
  font-weight: 600;
  color: #303133;
  margin-left: 6px;
}

.batch-note {
  font-size: 11px;
  color: #909399;
  line-height: 1.5;
  margin-bottom: 6px;
}

.batch-devs {
  padding-left: 4px;
}

.batch-dev {
  padding: 4px 6px;
  cursor: pointer;
  border-radius: 3px;
  font-size: 12px;
  line-height: 1.8;
}

.batch-dev:hover {
  background: #f5f7fa;
}

.batch-dev.active {
  background: #ecf5ff;
}

.dev-name {
  margin-left: 5px;
  color: #606266;
  font-family: Menlo, Consolas, monospace;
  font-size: 11px;
}

.batch-dev.active .dev-name {
  color: #409eff;
  font-weight: 600;
}

/* ===== 片段标签 ===== */
.section-tags {
  padding: 8px 12px;
  background: #fafafa;
  border-bottom: 1px solid #ebeef5;
}

.st-label {
  font-size: 12px;
  color: #909399;
  margin-right: 5px;
}

.st-tag {
  margin-right: 5px;
}

.st-lines {
  color: #c0c4cc;
  margin-left: 2px;
}

/* ===== 模板管理 ===== */
.tpl-toolbar { display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; }
.tpl-row-name { font-weight:600; margin-right:6px; }
.tpl-editor { padding:15px 15px 70px; }
.drawer-footer { position:absolute; bottom:0; left:0; right:0; padding:12px 15px;
  border-top:1px solid #ebeef5; background:#fff; text-align:right; }
.frag-cls { margin-bottom:15px; }
.frag-cls-head { font-weight:600; color:#303133; padding:5px 0;
  border-bottom:1px solid #ebeef5; margin-bottom:8px; }
.frag-cb { display:block; margin:6px 0; }
.frag-key { font-family:Menlo,Consolas,monospace; font-size:11px; color:#409eff; margin-right:6px; }
.frag-label { color:#606266; }
.param-toolbar { margin-bottom:10px; display:flex; align-items:center; }
.param-toolbar .el-button { margin-left:8px; }
.param-tip { font-size:12px; color:#909399; margin-left:12px; }
.danger-btn { color:#f56c6c; }

/* ===== 模板卡片 ===== */
.tpl-grid { display:flex; flex-wrap:wrap; }
.tpl-card { position:relative; width:32%; margin:0 2% 12px 0; padding:12px;
  border:1px solid #ebeef5; border-radius:4px; cursor:pointer; transition:all .2s; }
.tpl-card:nth-child(3n) { margin-right:0; }
.tpl-card:hover { border-color:#c6e2ff; box-shadow:0 2px 8px rgba(0,0,0,.08); }
.tpl-card.selected { border-color:#409eff; background:#f0f9ff; }
.tpl-unit-badge { position:absolute; top:8px; right:8px; font-size:11px; color:#409eff;
  background:#ecf5ff; border:1px solid #c6e2ff; padding:1px 6px; border-radius:3px; }
.tpl-card-head { margin-bottom:6px; padding-right:110px; }
.tpl-name { font-size:14px; font-weight:600; color:#303133; margin-right:6px; }
.tpl-check { color:#67c23a; font-size:16px; margin-left:4px; }
.tpl-descr { font-size:12px; color:#606266; line-height:1.6; margin-bottom:8px; min-height:34px; }
.tpl-meta { margin-bottom:8px; }
.tpl-meta .el-tag { margin:0 4px 4px 0; }
.tpl-frag { font-size:11px; margin-bottom:8px; }
.tf-label { color:#909399; }
.tf-tag { margin:0 3px 3px 0; }
.tpl-param-sum { font-size:12px; color:#606266; padding-top:6px; border-top:1px dashed #ebeef5; }
.plist-head { background:#f4f4f5; padding:6px 10px; font-size:12px; font-weight:600;
  color:#303133; border-bottom:1px solid #ebeef5; }
.plist-note { font-weight:normal; color:#909399; margin-left:10px; font-size:11px; }
.frag-req { font-size:11px; color:#e6a23c; margin-left:8px; }
.src-tag { margin:0 3px 2px 0; }

/* ===== 动态表单 ===== */
.dyn-section { border:1px solid #ebeef5; border-radius:4px; padding:15px; margin-bottom:15px; }
.dyn-section-head { font-size:14px; font-weight:600; color:#303133; }
.dyn-section-toolbar { display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; }
.dyn-form-inline .el-form-item { margin-bottom:10px; }
.dyn-group-form { padding:10px 5px 0; }
.group-title-new { display:flex; align-items:center; width:100%; }
.group-title-new .el-tag { margin-right:6px; }
.dev-table-new { width:100%; }
.dev-title-name { margin-left:6px; font-size:12px; color:#606266; }
.param-help-icon { margin-left:4px; color:#909399; cursor:help; font-size:13px; vertical-align:middle; }
.tbl-toolbar { margin-bottom:6px; }
.tbl-count { margin-left:10px; font-size:12px; color:#909399; }
.peer-ports-new { display:flex; flex-wrap:wrap; align-items:center; }
.pp-item-new { display:flex; align-items:center; margin:0 10px 6px 0; }
.batch-add { display:inline-flex; align-items:center; margin:0 0 6px 12px; font-size:12px; color:#909399; }
.batch-add .el-input-number { margin:0 4px; }
.pp-idx-new { font-size:11px; color:#909399; margin-right:4px; min-width:22px; }
</style>
