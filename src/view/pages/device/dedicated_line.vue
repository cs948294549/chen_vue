<template>
  <div class="dedicated-line">
    <!-- 搜索筛选 -->
    <div class="search-panel">
      <el-form class="filter-grid" size="small" label-width="70px" @submit.native.prevent>
        <el-form-item label="专线名称">
          <el-input placeholder="专线名称" v-model="filter_name" @keyup.enter.native="getViews" clearable></el-input>
        </el-form-item>
        <el-form-item label="专线类型">
          <el-select placeholder="不限" v-model="filter_type" clearable>
            <el-option v-for="t in line_types" :key="t.value" :label="t.label" :value="t.value"></el-option>
          </el-select>
        </el-form-item>
        <el-form-item label="供应商">
          <el-autocomplete
            v-model="filter_provider"
            :fetch-suggestions="queryProviders"
            placeholder="不限，可直接输入"
            clearable
            @keyup.enter.native="getViews"></el-autocomplete>
        </el-form-item>
        <el-form-item label="线路编码">
          <el-input placeholder="线路编码" v-model="filter_code" @keyup.enter.native="getViews" clearable></el-input>
        </el-form-item>
        <el-form-item label="设备/IP">
          <el-input placeholder="设备 IP 或名称" v-model="filter_device" @keyup.enter.native="getViews" clearable></el-input>
        </el-form-item>
        <el-form-item label="端口">
          <el-input placeholder="端口名或描述" v-model="filter_port" @keyup.enter.native="getViews" clearable></el-input>
        </el-form-item>
        <el-form-item label="状态">
          <el-select placeholder="使用中" v-model="filter_is_use" clearable>
            <el-option label="使用中" :value="0"></el-option>
            <el-option label="废弃" :value="1"></el-option>
            <el-option label="全部" value="all"></el-option>
          </el-select>
        </el-form-item>
      </el-form>
      <div class="search-actions">
        <el-button size="small" icon="el-icon-refresh-left" @click="resetFilter">重置</el-button>
        <el-button size="small" type="primary" icon="el-icon-search" :loading="isload" @click="getViews">查询</el-button>
      </div>
    </div>

    <!-- 工具栏 -->
    <div class="list-toolbar">
      <div class="list-title">
        <i class="el-icon-connection"></i>专线列表
        <span v-if="searched" class="list-count">{{ table_total }}</span>
      </div>
      <div>
        <el-button size="small" icon="el-icon-download" :disabled="table_total === 0" @click="download_table">导出</el-button>
        <el-button size="small" type="primary" icon="el-icon-plus" @click="handleCreate">新增专线</el-button>
      </div>
    </div>

    <!-- 专线列表 -->
    <el-table :data="table_info_show" v-loading="isload" size="small" stripe class="line-table">
      <template slot="empty">
        <el-empty :image-size="80" :description="searched ? '未查询到专线' : '请输入筛选条件后点击查询'"></el-empty>
      </template>
      <el-table-column prop="line_name" label="专线名称" min-width="220" show-overflow-tooltip>
        <template slot-scope="scope">
          <a class="line-link" @click="openDetail(scope.row)">{{ scope.row.line_name }}</a>
          <el-tag v-if="scope.row.is_use === 1" size="mini" type="info" class="line-tip">废弃</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="类型" width="130" align="center">
        <template slot-scope="scope">
          <el-tag v-if="lineType(scope.row)" size="mini" :type="lineType(scope.row).tag">{{ lineType(scope.row).short }}</el-tag>
          <span v-else class="empty-text">-</span>
        </template>
      </el-table-column>
      <el-table-column prop="provider" label="供应商" width="110" show-overflow-tooltip></el-table-column>
      <el-table-column prop="circuit_code" label="线路编码" min-width="150" show-overflow-tooltip>
        <template slot-scope="scope">
          <span class="mono">{{ scope.row.circuit_code }}</span>
          <i class="el-icon-document-copy copy-btn" title="复制" @click="copyText(scope.row.circuit_code)"></i>
        </template>
      </el-table-column>
      <el-table-column label="带宽" width="100" align="right">
        <template slot-scope="scope">{{ formatBandwidth(scope.row.bandwidth_mbps) }}</template>
      </el-table-column>
      <el-table-column label="互联组" width="90" align="center">
        <template slot-scope="scope">
          <span>{{ (scope.row.links || []).length }}</span>
          <el-tag v-if="unpairedCount(scope.row) > 0" size="mini" type="info" class="link-tip">{{ unpairedCount(scope.row) }} 单端</el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="a_end" label="A 端" min-width="200" show-overflow-tooltip></el-table-column>
      <el-table-column label="Z 端" min-width="200" show-overflow-tooltip>
        <template slot-scope="scope">
          <span v-if="scope.row.z_end">{{ scope.row.z_end }}</span>
          <span v-else class="empty-text">仅本端</span>
        </template>
      </el-table-column>
      <el-table-column prop="distance" label="距离" width="120" show-overflow-tooltip>
        <template slot-scope="scope">
          <span v-if="scope.row.distance">{{ scope.row.distance }}</span>
          <span v-else class="empty-text">-</span>
        </template>
      </el-table-column>
      <el-table-column label="成本(元/月)" width="120" align="right">
        <template slot-scope="scope">
          <span v-if="scope.row.cost !== null && scope.row.cost !== ''">{{ formatCost(scope.row.cost) }}</span>
          <span v-else class="empty-text">-</span>
        </template>
      </el-table-column>
      <el-table-column label="描述" min-width="180" show-overflow-tooltip>
        <template slot-scope="scope">
          <span v-if="scope.row.remark">{{ scope.row.remark }}</span>
          <span v-else class="empty-text">-</span>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="120" fixed="right">
        <template slot-scope="scope">
          <el-button size="mini" type="text" icon="el-icon-view" @click="openDetail(scope.row)">详情</el-button>
          <el-button size="mini" type="text" icon="el-icon-edit" @click="handleEdit(scope.row)">编辑</el-button>
        </template>
      </el-table-column>
    </el-table>

    <div class="pager">
      <el-pagination
        @current-change="handleCurrentChange"
        @size-change="handleSizeChange"
        :current-page="table_currentPage"
        :page-sizes="[20, 50, 100]"
        :page-size="table_size"
        layout="total, sizes, prev, pager, next"
        :total="table_total"></el-pagination>
    </div>

    <!-- 详情抽屉 -->
    <el-drawer
      :visible.sync="detail_visible"
      direction="rtl"
      size="62%"
      :before-close="handleDetailClose">
      <div slot="title" class="drawer-title">
        <i class="el-icon-connection"></i>
        <span class="drawer-title-main">{{ detail_row.line_name }}</span>
        <el-tag v-if="lineType(detail_row)" size="mini" :type="lineType(detail_row).tag">{{ lineType(detail_row).short }}</el-tag>
      </div>
      <div v-if="detail_row.id" class="drawer-content">
        <!-- 基本信息 -->
        <div class="section">
          <div class="section-header">
            <div class="section-title"><i class="el-icon-info"></i>基本信息</div>
            <el-button size="mini" type="text" icon="el-icon-edit" @click="handleEdit(detail_row)">编辑</el-button>
          </div>
          <el-descriptions :column="3" size="small" border>
            <el-descriptions-item label="供应商">{{ detail_row.provider || "-" }}</el-descriptions-item>
            <el-descriptions-item label="状态">
              <el-tag size="mini" :type="detail_row.is_use === 1 ? 'info' : 'success'">{{ detail_row.is_use === 1 ? "废弃" : "使用中" }}</el-tag>
            </el-descriptions-item>
            <el-descriptions-item label="线路编码">
              <span class="mono">{{ detail_row.circuit_code || "-" }}</span>
            </el-descriptions-item>
            <el-descriptions-item label="带宽">{{ formatBandwidth(detail_row.bandwidth_mbps) }}</el-descriptions-item>
            <el-descriptions-item label="距离">{{ detail_row.distance || "-" }}</el-descriptions-item>
            <el-descriptions-item label="成本">{{ detail_row.cost !== null && detail_row.cost !== "" ? formatCost(detail_row.cost) + " 元/月" : "-" }}</el-descriptions-item>
            <el-descriptions-item label="更新时间">{{ detail_row.updated_at || "-" }}</el-descriptions-item>
            <el-descriptions-item label="描述" :span="3">
              <span v-if="detail_row.remark" class="remark-text">{{ detail_row.remark }}</span>
              <span v-else class="empty-text">-</span>
            </el-descriptions-item>
          </el-descriptions>
        </div>

        <!-- A 端 / Z 端 -->
        <div class="section">
          <div class="section-header">
            <div class="section-title"><i class="el-icon-place"></i>两端信息</div>
          </div>
          <div class="end-grid">
            <div class="end-card end-a">
              <div class="end-card-title"><span class="end-badge">A</span>本端</div>
              <el-descriptions :column="1" size="small">
                <el-descriptions-item label="位置">{{ detail_row.a_end || "-" }}</el-descriptions-item>
                <el-descriptions-item label="接入光交/外缆">{{ detail_row.a_odf || "-" }}</el-descriptions-item>
                <el-descriptions-item label="引接缆">{{ detail_row.a_patch_cable || "-" }}</el-descriptions-item>
              </el-descriptions>
              <ImageGallery :images="detail_row.a_images" title="A 端图片"></ImageGallery>
            </div>
            <div class="end-card end-z">
              <div class="end-card-title"><span class="end-badge">Z</span>对端</div>
              <template v-if="detail_row.z_end || detail_row.z_odf || detail_row.z_patch_cable || (detail_row.z_images || []).length">
                <el-descriptions :column="1" size="small">
                  <el-descriptions-item label="位置">{{ detail_row.z_end || "-" }}</el-descriptions-item>
                  <el-descriptions-item label="接入光交/外缆">{{ detail_row.z_odf || "-" }}</el-descriptions-item>
                  <el-descriptions-item label="引接缆">{{ detail_row.z_patch_cable || "-" }}</el-descriptions-item>
                </el-descriptions>
                <ImageGallery :images="detail_row.z_images" title="Z 端图片"></ImageGallery>
              </template>
              <div v-else class="end-empty">运营商专线，仅记录本端</div>
            </div>
          </div>
        </div>

        <!-- 互联组与接口 -->
        <div class="section">
          <div class="section-header">
            <div class="section-title">
              <i class="el-icon-s-operation"></i>互联组与接口
              <span class="section-sub">共 {{ (detail_row.links || []).length }} 组</span>
            </div>
          </div>
          <el-table :data="detail_row.links || []" size="small" border class="link-table">
            <template slot="empty">
              <el-empty :image-size="60" description="暂无互联组"></el-empty>
            </template>
            <el-table-column prop="link_name" label="互联组" width="90" align="center"></el-table-column>
            <el-table-column label="A 端接口" min-width="260">
              <template slot-scope="scope">
                <div class="port-cell">
                  <div class="port-device">{{ scope.row.a_device_name || "-" }} <span class="mono port-ip">{{ scope.row.a_device_ip }}</span></div>
                  <div class="mono port-name">{{ scope.row.a_port_name || "-" }}</div>
                  <div v-if="scope.row.a_port_desc" class="port-desc">{{ scope.row.a_port_desc }}</div>
                </div>
              </template>
            </el-table-column>
            <el-table-column label="Z 端接口" min-width="260">
              <template slot-scope="scope">
                <div v-if="scope.row.has_z_end === 1" class="port-cell">
                  <div class="port-device">{{ scope.row.z_device_name || "-" }} <span class="mono port-ip">{{ scope.row.z_device_ip }}</span></div>
                  <div class="mono port-name">{{ scope.row.z_port_name || "-" }}</div>
                  <div v-if="scope.row.z_port_desc" class="port-desc">{{ scope.row.z_port_desc }}</div>
                </div>
                <span v-else class="empty-text">单向，仅本端</span>
              </template>
            </el-table-column>
            <el-table-column label="描述" min-width="120" show-overflow-tooltip>
              <template slot-scope="scope">
                <span v-if="scope.row.remark">{{ scope.row.remark }}</span>
                <span v-else class="empty-text">-</span>
              </template>
            </el-table-column>
            <el-table-column label="实时 / 历史" width="120" align="center">
              <template slot-scope="scope">
                <div class="op-row">
                  <span class="op-side op-a">A</span>
                  <el-button
                    class="op-btn"
                    type="text"
                    size="mini"
                    :disabled="!scope.row.a_device_ip || !scope.row.a_port_name"
                    @click="showEchartFlow(scope.row, 'a')">实时</el-button>
                  <el-button
                    class="op-btn"
                    type="text"
                    size="mini"
                    :disabled="!scope.row.a_device_ip || !scope.row.a_port_name || scope.row.a_port_id === '' || scope.row.a_port_id === null"
                    @click="showHistoryFlow(scope.row, 'a')">历史</el-button>
                </div>
                <div v-if="scope.row.has_z_end === 1" class="op-row">
                  <span class="op-side op-z">Z</span>
                  <el-button
                    class="op-btn"
                    type="text"
                    size="mini"
                    :disabled="!scope.row.z_device_ip || !scope.row.z_port_name"
                    @click="showEchartFlow(scope.row, 'z')">实时</el-button>
                  <el-button
                    class="op-btn"
                    type="text"
                    size="mini"
                    :disabled="!scope.row.z_device_ip || !scope.row.z_port_name || scope.row.z_port_id === '' || scope.row.z_port_id === null"
                    @click="showHistoryFlow(scope.row, 'z')">历史</el-button>
                </div>
              </template>
            </el-table-column>
            <el-table-column label="端口状态" width="150" align="center">
              <template slot-scope="scope">
                <div class="state-cell">
                  <div class="state-lines">
                    <span v-if="!port_state[scope.row.id]" class="empty-text">未查询</span>
                    <span v-else-if="port_state[scope.row.id].loading" class="state-loading">查询中...</span>
                    <template v-else>
                      <div class="state-line">
                        <span class="op-side op-a">A</span>
                        <el-tag size="mini" :type="port_state[scope.row.id].a_up ? 'success' : 'danger'" :title="port_state[scope.row.id].a_err">{{ port_state[scope.row.id].a_text }}</el-tag>
                      </div>
                      <div v-if="scope.row.has_z_end === 1" class="state-line">
                        <span class="op-side op-z">Z</span>
                        <el-tag size="mini" :type="port_state[scope.row.id].z_up ? 'success' : 'danger'" :title="port_state[scope.row.id].z_err">{{ port_state[scope.row.id].z_text }}</el-tag>
                      </div>
                    </template>
                  </div>
                  <el-button
                    class="state-refresh"
                    type="text"
                    size="mini"
                    icon="el-icon-refresh"
                    title="刷新端口状态"
                    :loading="port_state[scope.row.id] && port_state[scope.row.id].loading"
                    @click="queryPortState(scope.row)"></el-button>
                </div>
              </template>
            </el-table-column>
            <el-table-column label="端口操作" width="120" align="center">
              <template slot-scope="scope">
                <div class="op-row">
                  <span class="op-side op-a">A</span>
                  <el-button
                    class="op-btn"
                    type="text"
                    size="mini"
                    :disabled="!scope.row.a_device_ip || !scope.row.a_port_name"
                    :loading="port_query_key === scope.row.id + '|a|cfg'"
                    @click="showPortConfig(scope.row, 'a')">配置</el-button>
                  <el-button
                    class="op-btn"
                    type="text"
                    size="mini"
                    :disabled="!scope.row.a_device_ip || !scope.row.a_port_name"
                    :loading="port_query_key === scope.row.id + '|a|int'"
                    @click="showPortStatus(scope.row, 'a')">状态</el-button>
                </div>
                <div v-if="scope.row.has_z_end === 1" class="op-row">
                  <span class="op-side op-z">Z</span>
                  <el-button
                    class="op-btn"
                    type="text"
                    size="mini"
                    :disabled="!scope.row.z_device_ip || !scope.row.z_port_name"
                    :loading="port_query_key === scope.row.id + '|z|cfg'"
                    @click="showPortConfig(scope.row, 'z')">配置</el-button>
                  <el-button
                    class="op-btn"
                    type="text"
                    size="mini"
                    :disabled="!scope.row.z_device_ip || !scope.row.z_port_name"
                    :loading="port_query_key === scope.row.id + '|z|int'"
                    @click="showPortStatus(scope.row, 'z')">状态</el-button>
                </div>
              </template>
            </el-table-column>
          </el-table>
          <div class="table-hint">
            <i class="el-icon-info"></i>端口状态进入详情时现查，按 ifIndex 通过 SNMP 读取 ifOperStatus；历史流量按 ifIndex 从 Zabbix 读取；配置/状态为登录设备实时回显
          </div>
        </div>

        <!-- 路径与路由图（物理专线） -->
        <div v-if="detail_row.line_path || detail_row.route_map" class="section">
          <div class="section-header">
            <div class="section-title"><i class="el-icon-map-location"></i>路径与路由图</div>
          </div>
          <div class="path-text">{{ detail_row.line_path || "未填写路径" }}</div>
          <ImageGallery :images="routeMapImages" title="路由图"></ImageGallery>
        </div>
      </div>
    </el-drawer>

    <!-- 编辑/新增对话框 -->
    <el-dialog
      :title="form_title"
      :visible.sync="form_visible"
      width="900px"
      top="5vh"
      :close-on-click-modal="false"
      :before-close="handleFormClose">
      <el-form ref="lineForm" :model="form" :rules="form_rules" size="small" label-width="110px">
        <div class="form-section-title">基本信息</div>
        <div class="form-grid">
          <el-form-item label="专线名称" prop="line_name">
            <el-input v-model="form.line_name" placeholder="专线名称"></el-input>
          </el-form-item>
          <el-form-item label="专线类型" prop="line_type">
            <el-select v-model="form.line_type" placeholder="请选择">
              <el-option v-for="t in line_types" :key="t.value" :label="t.label" :value="t.value"></el-option>
            </el-select>
          </el-form-item>
          <el-form-item label="状态">
            <el-select v-model="form.is_use" placeholder="请选择">
              <el-option label="使用中" :value="0"></el-option>
              <el-option label="废弃" :value="1"></el-option>
            </el-select>
          </el-form-item>
          <el-form-item label="供应商">
            <el-autocomplete
              v-model="form.provider"
              :fetch-suggestions="queryProviders"
              placeholder="选择或直接输入"
              style="width: 100%"></el-autocomplete>
          </el-form-item>
          <el-form-item label="线路编码">
            <el-input v-model="form.circuit_code" placeholder="运营商电路号/订单号"></el-input>
          </el-form-item>
          <el-form-item label="带宽(Mbps)">
            <el-input-number v-model="form.bandwidth_mbps" :min="0" :step="100" :controls="false" style="width: 100%"></el-input-number>
          </el-form-item>
          <el-form-item label="成本(元/月)">
            <el-input-number v-model="form.cost" :min="0" :precision="2" :controls="false" style="width: 100%"></el-input-number>
          </el-form-item>
          <el-form-item label="距离">
            <el-input v-model="form.distance" placeholder="如 3.5km / 约 800 米" maxlength="64"></el-input>
          </el-form-item>
        </div>
        <el-form-item label="描述">
          <el-input v-model="form.remark" type="textarea" :rows="2" placeholder="补充说明，如用途、合同信息、注意事项等"></el-input>
        </el-form-item>

        <div class="form-section-title">A 端</div>
        <div class="form-grid">
          <el-form-item label="位置">
            <el-input v-model="form.a_end" placeholder="机房-机柜-设备-端口"></el-input>
          </el-form-item>
          <el-form-item label="接入光交/外缆">
            <el-input v-model="form.a_odf" placeholder="光交/外缆"></el-input>
          </el-form-item>
          <el-form-item label="引接缆">
            <el-input v-model="form.a_patch_cable" placeholder="引接缆"></el-input>
          </el-form-item>
        </div>
        <el-form-item label="A 端图片">
          <ImageUploader v-model="form.a_images"></ImageUploader>
        </el-form-item>

        <div class="form-section-title with-toggle">
          <span>Z 端</span>
          <el-checkbox :value="form.has_z_end === 1" @change="toggleFormZEnd">含 Z 端</el-checkbox>
        </div>
        <template v-if="form.has_z_end === 1">
          <div class="form-grid">
            <el-form-item label="位置">
              <el-input v-model="form.z_end" placeholder="机房-机柜-设备-端口"></el-input>
            </el-form-item>
            <el-form-item label="接入光交/外缆">
              <el-input v-model="form.z_odf" placeholder="光交/外缆"></el-input>
            </el-form-item>
            <el-form-item label="引接缆">
              <el-input v-model="form.z_patch_cable" placeholder="引接缆"></el-input>
            </el-form-item>
          </div>
          <el-form-item label="Z 端图片">
            <ImageUploader v-model="form.z_images"></ImageUploader>
          </el-form-item>
        </template>

        <div class="form-section-title with-toggle">
          <span>路径与路由图</span>
          <el-checkbox :value="form.has_path === 1" @change="toggleFormPath">含路径信息</el-checkbox>
        </div>
        <template v-if="form.has_path === 1">
          <el-form-item label="路径">
            <el-input v-model="form.line_path" type="textarea" :rows="3" placeholder="途经光交、管道、机房等"></el-input>
          </el-form-item>
          <el-form-item label="路由图">
            <SingleImage v-model="form.route_map"></SingleImage>
          </el-form-item>
        </template>

        <div class="form-section-title">互联组与接口</div>
        <div class="link-editor" v-for="(link, idx) in form.links" :key="link.__key">
          <div class="link-editor-header">
            <el-input class="link-name-input" size="small" v-model="link.link_name" placeholder="互联组名称，如 芯1 / 主用"></el-input>
            <el-checkbox :value="link.has_z_end === 1" @change="val => toggleZEnd(link, val)">含 Z 端</el-checkbox>
            <el-button size="mini" type="text" icon="el-icon-delete" class="danger-text" @click="removeLink(idx)">删除</el-button>
          </div>
          <div class="link-editor-grid" :class="{'single': link.has_z_end !== 1}">
            <div class="link-end">
              <div class="link-end-title end-a-title">A 端</div>
              <div class="port-picked" :class="{'is-empty': !link.a_port_name && !link.a_device_ip}">
                <div class="picked-main">
                  <template v-if="link.a_port_name || link.a_device_ip">
                    <div class="picked-line1">
                      <span class="picked-name">{{ link.a_device_name || "-" }}</span>
                      <span class="picked-ip">{{ link.a_device_ip }}</span>
                    </div>
                    <div class="picked-line2">
                      <span class="picked-port">{{ link.a_port_name || "-" }}</span>
                      <span v-if="link.a_port_id !== '' && link.a_port_id !== null && link.a_port_id !== undefined" class="picked-idx">ifIndex {{ link.a_port_id }}</span>
                    </div>
                    <div v-if="link.a_port_desc" class="picked-desc" :title="link.a_port_desc">{{ link.a_port_desc }}</div>
                  </template>
                  <span v-else class="picked-empty">未选择端口</span>
                </div>
                <el-button size="mini" type="text" icon="el-icon-search" class="picked-btn" @click="openPortPicker(idx, 'a')">
                  {{ link.a_port_name ? "重新选择" : "检索端口" }}
                </el-button>
              </div>
            </div>
            <div v-if="link.has_z_end === 1" class="link-end">
              <div class="link-end-title end-z-title">Z 端</div>
              <div class="port-picked" :class="{'is-empty': !link.z_port_name && !link.z_device_ip}">
                <div class="picked-main">
                  <template v-if="link.z_port_name || link.z_device_ip">
                    <div class="picked-line1">
                      <span class="picked-name">{{ link.z_device_name || "-" }}</span>
                      <span class="picked-ip">{{ link.z_device_ip }}</span>
                    </div>
                    <div class="picked-line2">
                      <span class="picked-port">{{ link.z_port_name || "-" }}</span>
                      <span v-if="link.z_port_id !== '' && link.z_port_id !== null && link.z_port_id !== undefined" class="picked-idx">ifIndex {{ link.z_port_id }}</span>
                    </div>
                    <div v-if="link.z_port_desc" class="picked-desc" :title="link.z_port_desc">{{ link.z_port_desc }}</div>
                  </template>
                  <span v-else class="picked-empty">未选择端口</span>
                </div>
                <el-button size="mini" type="text" icon="el-icon-search" class="picked-btn" @click="openPortPicker(idx, 'z')">
                  {{ link.z_port_name ? "重新选择" : "检索端口" }}
                </el-button>
              </div>
            </div>
          </div>
          <el-input size="small" class="link-remark-input" v-model="link.remark" placeholder="互联组描述（可选）"></el-input>
        </div>
        <el-button size="small" icon="el-icon-plus" class="add-link-btn" @click="addLink">添加互联组</el-button>
      </el-form>
      <span slot="footer">
        <el-button size="small" @click="handleFormClose">取消</el-button>
        <el-button size="small" type="primary" :loading="saving" @click="submitForm">保存</el-button>
      </span>
    </el-dialog>

    <!-- 端口检索：基于 collector/getportinfo 快速选择互联组两端接口 -->
    <el-dialog
      :title="'检索端口 - ' + (port_target.end === 'a' ? 'A 端' : 'Z 端')"
      :visible.sync="port_picker_visible"
      width="1180px"
      top="8vh"
      append-to-body>
      <el-form class="port-filter" size="small" inline @submit.native.prevent>
        <el-form-item label="设备名">
          <el-input v-model="port_filter.sysname" placeholder="如 dc19-csw-01" clearable @keyup.enter.native="searchPorts"></el-input>
        </el-form-item>
        <el-form-item label="设备IP">
          <el-input v-model="port_filter.ip" placeholder="如 10.20.1.1" clearable @keyup.enter.native="searchPorts"></el-input>
        </el-form-item>
        <el-form-item label="端口名">
          <el-input v-model="port_filter.if_name" placeholder="如 Ten-GigabitEthernet1/0/49" clearable @keyup.enter.native="searchPorts"></el-input>
        </el-form-item>
        <el-form-item label="描述">
          <el-input v-model="port_filter.alias" placeholder="端口描述" clearable @keyup.enter.native="searchPorts"></el-input>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="port_filter.status" placeholder="不限" clearable style="width: 110px">
            <el-option label="UP" value="UP"></el-option>
            <el-option label="Down" value="Down"></el-option>
            <el-option label="AdminDown" value="AdminDown"></el-option>
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button size="small" type="primary" icon="el-icon-search" :loading="port_picker_loading" @click="searchPorts">检索</el-button>
        </el-form-item>
      </el-form>
      <el-table
        :data="port_results"
        v-loading="port_picker_loading"
        size="small"
        border
        highlight-current-row
        height="420"
        @row-dblclick="choosePort">
        <template slot="empty">
          <el-empty :image-size="60" description="请至少填写一项条件后检索"></el-empty>
        </template>
        <el-table-column prop="sysname" label="设备名" min-width="200" show-overflow-tooltip></el-table-column>
        <el-table-column prop="ip" label="设备IP" width="130">
          <template slot-scope="scope"><span class="mono">{{ scope.row.ip }}</span></template>
        </el-table-column>
        <el-table-column prop="if_name" label="端口名" min-width="190">
          <template slot-scope="scope"><span class="mono">{{ scope.row.if_name }}</span></template>
        </el-table-column>
        <el-table-column prop="port_id" label="ifIndex" width="90" align="center"></el-table-column>
        <el-table-column label="带宽" width="80" align="center">
          <template slot-scope="scope">{{ formatBandwidth(scope.row.speed) }}</template>
        </el-table-column>
        <el-table-column label="状态" width="120" align="center">
          <template slot-scope="scope">
            <el-tag size="mini" :type="String(scope.row.oper_statu) === '1' ? 'success' : 'danger'">
              {{ String(scope.row.oper_statu) === "1" ? "UP" : "DOWN" }}
            </el-tag>
            <el-tag v-if="String(scope.row.admin_statu) !== '1'" size="mini" type="info" class="state-tag">ADM</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="alias" label="描述" min-width="220" show-overflow-tooltip></el-table-column>
        <el-table-column label="操作" width="70" align="center">
          <template slot-scope="scope">
            <el-button size="mini" type="text" @click="choosePort(scope.row)">选择</el-button>
          </template>
        </el-table-column>
      </el-table>
      <div class="table-hint"><i class="el-icon-info"></i>双击行或点「选择」填入当前互联组，数据来自采集库 ports 表，状态为最近一次采集结果</div>
    </el-dialog>

    <!-- 互联组实时流量 -->
    <el-dialog :visible.sync="flow_visible" width="1280px" top="8vh" append-to-body>
      <div slot="title" class="dialog-title">
        <i class="el-icon-data-line"></i>实时流量
        <span class="flow-target">
          {{ flow_port_info.sysname }}
          <span class="mono">{{ flow_port_info.if_name }}</span>
        </span>
        <span class="interval-tag">采集间隔 {{ flow_interval }}s</span>
      </div>
      <div v-if="flow_port_info.alias" class="flow-alias"><i class="el-icon-price-tag"></i>{{ flow_port_info.alias }}</div>
      <div v-if="flow_visible" class="flow-charts">
        <div class="flow-chart">
          <echart_flow
            :chartsname="'dl_flow_band'"
            :port_info="flow_port_info"
            chartstype="line"
            chartswidth="600px"
            chartsheight="300px"
            :interval="flow_interval">
          </echart_flow>
        </div>
        <div class="flow-chart">
          <echart_error
            :chartsname="'dl_flow_error'"
            :port_info="flow_port_info"
            chartstype="line"
            chartswidth="600px"
            chartsheight="300px"
            :interval="flow_interval">
          </echart_error>
        </div>
      </div>
    </el-dialog>

    <!-- 互联组历史流量 -->
    <el-dialog :visible.sync="history_flow_visible" width="1100px" top="8vh" append-to-body>
      <div slot="title" class="dialog-title">
        <i class="el-icon-time"></i>历史流量
        <span class="flow-target">
          {{ history_port_info.sysname }}
          <span class="mono">{{ history_port_info.if_name }}</span>
        </span>
      </div>
      <div v-if="history_port_info.alias" class="flow-alias"><i class="el-icon-price-tag"></i>{{ history_port_info.alias }}</div>
      <port_traffic v-if="history_flow_visible" :port_info="history_port_info"></port_traffic>
    </el-dialog>

    <!-- 端口配置 / 状态回显 -->
    <el-dialog :visible.sync="port_dialog_visible" :width="port_dialog_width" top="8vh" append-to-body>
      <div slot="title" class="dialog-title">
        <i :class="port_dialog_icon"></i>{{ port_dialog_title }}
        <span class="flow-target">
          {{ port_dialog_dev }}
          <span class="mono">{{ port_dialog_if_name }}</span>
        </span>
      </div>
      <div v-if="port_dialog_alias" class="flow-alias"><i class="el-icon-price-tag"></i>{{ port_dialog_alias }}</div>
      <div v-loading="port_dialog_loading" class="port-output-wrap">
        <el-input
          class="port-output"
          type="textarea"
          resize="none"
          readonly
          :rows="port_dialog_rows"
          v-model="port_dialog_text"></el-input>
      </div>
      <span slot="footer">
        <el-button size="small" icon="el-icon-document-copy" :disabled="!port_dialog_text" @click="copyPortOutput">复制结果</el-button>
        <el-button size="small" type="primary" @click="port_dialog_visible = false">关闭</el-button>
      </span>
    </el-dialog>
  </div>
</template>

<script>
  import XLSX from "xlsx"
  import line_api from "@/api/mapis/dedicated_line_interface.js"
  import collector_api from "@/api/mapis/collector_interface.js"
  import ImageGallery from "@/components/device/ImageGallery.vue"
  import ImageUploader from "@/components/device/ImageUploader.vue"
  import SingleImage from "@/components/device/SingleImage.vue"
  import echart_flow from "@/components/echarts/echart_single_flow.vue"
  import echart_error from "@/components/echarts/echart_single_error.vue"
  import port_traffic from "@/components/echarts/echart_port_traffic.vue"

  // ifOperStatus（1.3.6.1.2.1.2.2.1.8）：1 up / 2 down / 3 testing / 4 unknown / 5 dormant / 6 notPresent / 7 lowerLayerDown
  const IF_OPER_STATUS_OID = "1.3.6.1.2.1.2.2.1.8"
  const IF_OPER_TEXT = {1: "UP", 2: "DOWN", 3: "TESTING", 4: "UNKNOWN", 5: "DORMANT", 6: "NOTPRESENT", 7: "LOWERLAYERDOWN"}

  // line_type: 1=IDC自有物理专线 2=云专线 3=企业带宽专线 4=IDC专线 5=家庭宽带
  const LINE_TYPES = [
    {value: 1, label: "IDC自有物理专线", short: "物理专线", tag: "primary"},
    {value: 2, label: "云专线", short: "云专线", tag: "success"},
    {value: 3, label: "企业带宽专线", short: "带宽专线", tag: "warning"},
    {value: 4, label: "IDC专线", short: "IDC专线", tag: "danger"},
    {value: 5, label: "家庭宽带", short: "家庭宽带", tag: "info"}
  ]

  function lineTypeOf(value) {
    for (let i = 0; i < LINE_TYPES.length; i++) {
      if (LINE_TYPES[i].value === value) {
        return LINE_TYPES[i]
      }
    }
    return null
  }

  export default {
    components: {ImageGallery, ImageUploader, SingleImage, echart_flow, echart_error, port_traffic},
    data() {
      return {
        line_types: LINE_TYPES,
        // 供应商候选仅用于输入提示，可直接输入其他值，后端不维护该字典
        providers: ["电信", "联通", "移动", "阿里云", "腾讯云", "华为云", "火山云", "其他"],

        table_currentPage: 1,
        table_info: [],
        table_info_show: [],
        table_total: 0,
        table_size: 20,
        searched: true,

        filter_name: "",
        filter_type: "",
        filter_provider: "",
        filter_code: "",
        filter_device: "",
        filter_port: "",
        filter_is_use: "",

        isload: false,

        detail_visible: false,
        detail_row: {},
        // 互联组 id -> 状态
        port_state: {},

        // 互联组实时流量
        flow_visible: false,
        flow_port_info: {},
        flow_interval: 15,
        // 互联组历史流量
        history_flow_visible: false,
        history_port_info: {},
        // 端口配置 / 状态回显
        port_query_key: "",
        port_dialog_visible: false,
        port_dialog_loading: false,
        port_dialog_title: "",
        port_dialog_icon: "el-icon-document",
        port_dialog_width: "960px",
        port_dialog_dev: "",
        port_dialog_if_name: "",
        port_dialog_alias: "",
        port_dialog_text: "",
        port_dialog_rows: 24,

        form_visible: false,
        form_title: "新增专线",
        form: this.emptyForm(),
        form_rules: {
          line_name: [{required: true, message: "请输入专线名称", trigger: "blur"}],
          line_type: [{required: true, message: "请选择专线类型", trigger: "change"}]
        },
        saving: false,

        // 端口检索
        port_picker_visible: false,
        port_picker_loading: false,
        port_target: {link_index: -1, end: "a"},
        port_filter: {sysname: "", ip: "", if_name: "", alias: "", status: ""},
        port_results: []
      }
    },

    computed: {
      routeMapImages() {
        return this.detail_row.route_map ? [this.detail_row.route_map] : []
      }
    },

    mounted() {
      this.getViews()
    },

    methods: {
      lineType(row) {
        return lineTypeOf(row && row.line_type)
      },

      emptyForm() {
        return {
          id: null,
          line_name: "",
          line_type: 1,
          is_use: 0,
          provider: "",
          circuit_code: "",
          bandwidth_mbps: null,
          cost: null,
          a_end: "",
          a_odf: "",
          a_patch_cable: "",
          a_images: [],
          has_z_end: 0,
          z_end: "",
          z_odf: "",
          z_patch_cable: "",
          z_images: [],
          has_path: 0,
          line_path: "",
          distance: "",
          route_map: "",
          remark: "",
          links: []
        }
      },

      // ==================== 列表 ====================
      updatePage() {
        this.table_total = this.table_info.length
        this.table_info_show = this.table_info.slice((this.table_currentPage - 1) * this.table_size, this.table_currentPage * this.table_size)
      },

      handleCurrentChange(val) {
        this.table_currentPage = val
        this.updatePage()
      },

      handleSizeChange(val) {
        this.table_size = val
        this.table_currentPage = 1
        this.updatePage()
      },

      resetFilter() {
        this.filter_name = ""
        this.filter_type = ""
        this.filter_provider = ""
        this.filter_code = ""
        this.filter_device = ""
        this.filter_port = ""
        this.filter_is_use = ""
      },

      // 供应商候选，支持自由输入
      queryProviders(query, cb) {
        const kw = String(query || "").toLowerCase()
        const list = this.providers.filter(function (p) {
          return !kw || p.toLowerCase().indexOf(kw) >= 0
        }).map(function (p) {
          return {value: p}
        })
        cb(list)
      },

      // 查询列表：后端不分页，返回全部（不含图片内容）
      getViews() {
        const that = this
        this.isload = true
        this.table_currentPage = 1
        const data = {}
        if (this.filter_name.trim()) {
          data.line_name = this.filter_name.trim()
        }
        if (this.filter_type !== "" && this.filter_type !== null && this.filter_type !== undefined) {
          data.line_type = this.filter_type
        }
        if (this.filter_provider.trim()) {
          data.provider = this.filter_provider.trim()
        }
        if (this.filter_code.trim()) {
          data.circuit_code = this.filter_code.trim()
        }
        if (this.filter_device.trim()) {
          data.device = this.filter_device.trim()
        }
        if (this.filter_port.trim()) {
          data.port = this.filter_port.trim()
        }
        // 不选状态时后端只返回使用中的专线，选「全部」才带出废弃记录
        if (this.filter_is_use !== "" && this.filter_is_use !== null && this.filter_is_use !== undefined) {
          data.is_use = this.filter_is_use
        }
        line_api.getDedicatedLineList(data, {}).then(function (res) {
          that.isload = false
          if (res.data && res.data.code === 0) {
            that.table_info = res.data.data || []
            that.searched = true
            that.updatePage()
          } else {
            that.$message({type: "error", message: (res.data && res.data.message) || "查询失败"})
          }
        }).catch(function () {
          that.isload = false
          that.$message({type: "error", message: "查询失败，请检查网络"})
        })
      },

      unpairedCount(row) {
        return (row.links || []).filter(function (l) {
          return l.has_z_end !== 1
        }).length
      },

      formatBandwidth(mbps) {
        if (mbps === null || mbps === undefined || mbps === "") {
          return "-"
        }
        if (mbps >= 1000) {
          return (mbps / 1000) + "G"
        }
        return mbps + "M"
      },

      formatCost(cost) {
        const num = Number(cost)
        if (isNaN(num)) {
          return "-"
        }
        return num.toLocaleString("zh-CN", {minimumFractionDigits: 2, maximumFractionDigits: 2})
      },

      copyText(text) {
        if (!text) {
          return
        }
        const done = () => this.$message({type: "success", message: "已复制：" + text, duration: 1500})
        if (navigator.clipboard && window.isSecureContext) {
          navigator.clipboard.writeText(text).then(done)
          return
        }
        const ta = document.createElement("textarea")
        ta.value = text
        ta.style.position = "fixed"
        ta.style.opacity = "0"
        document.body.appendChild(ta)
        ta.select()
        document.execCommand("copy")
        document.body.removeChild(ta)
        done()
      },

      // ==================== 详情 ====================
      // 列表不含图片，打开详情时再拉一次完整数据
      openDetail(row) {
        const that = this
        this.detail_row = JSON.parse(JSON.stringify(row))
        this.port_state = {}
        this.detail_visible = true
        line_api.getDedicatedLineDetail({id: row.id}, {}).then(function (res) {
          if (res.data && res.data.code === 0 && res.data.data) {
            that.detail_row = res.data.data
            that.queryAllPortState()
          }
        }).catch(function () {
          that.$message({type: "error", message: "详情加载失败"})
        })
      },

      handleDetailClose() {
        this.detail_visible = false
        this.history_flow_visible = false
        this.flow_visible = false
        this.port_dialog_visible = false
      },

      // 进入详情时批量查询所有互联组两端状态：
      // 每个端口只发一次 snmp_get，直接读该 ifIndex 的 ifOperStatus（1.3.6.1.2.1.2.2.1.8.<ifIndex>）
      queryAllPortState() {
        const links = this.detail_row.links || []
        if (!links.length) {
          return
        }
        links.forEach(link => {
          if (!link.id) return
          this.loadLinkState(link)
        })
      },

      // 两端标识：单向专线只有 A
      linkEnds(link) {
        return link.has_z_end === 1 ? ["a", "z"] : ["a"]
      },

      // 读单个端口状态：snmp_get 带完整 ifIndex OID，拿不到就是 null
      getIfOperStatus(ip, portId) {
        return collector_api.getSNMPGET({
          ip: ip,
          oid: IF_OPER_STATUS_OID + "." + portId
        }, {}).then(function (res) {
          const body = res.data || {}
          if (body.code !== 0) {
            return undefined
          }
          return body.data
        }).catch(function () {
          return undefined
        })
      },

      // 并发查询互联组两端，结束统一落 port_state
      loadLinkState(link) {
        const that = this
        const ends = this.linkEnds(link)
        this.$set(this.port_state, link.id, {loading: true})
        Promise.all(ends.map(function (end) {
          const ip = link[end + "_device_ip"]
          const portId = link[end + "_port_id"]
          if (!ip || portId === "" || portId === null || portId === undefined) {
            return Promise.resolve({end: end, result: that.readOperStatus(undefined, portId)})
          }
          return that.getIfOperStatus(ip, portId).then(function (value) {
            return {end: end, result: that.readOperStatus(value, portId)}
          })
        })).then(function (items) {
          const state = {loading: false}
          items.forEach(function (item) {
            state[item.end + "_up"] = item.result.up
            state[item.end + "_text"] = item.result.text
            state[item.end + "_err"] = item.result.err
          })
          that.$set(that.port_state, link.id, state)
        })
      },

      // 把 snmp_get 返回的单个值映射成展示用的状态
      readOperStatus(value, portId) {
        if (portId === "" || portId === null || portId === undefined) {
          return {up: false, text: "-", err: "缺少 ifIndex，无法查询端口状态"}
        }
        const code = value === null || value === undefined ? NaN : Number(value)
        if (isNaN(code) || !IF_OPER_TEXT[code]) {
          return {up: false, text: "?", err: "SNMP 未返回该接口状态，检查设备可达性、community 与 ifIndex"}
        }
        return {up: code === 1, text: IF_OPER_TEXT[code], err: ""}
      },

      // 单条互联组刷新（行内「刷新」按钮）
      queryPortState(link) {
        this.loadLinkState(link)
      },

      // 互联组某一端拼成图表组件需要的 port_info
      linkPortInfo(link, end) {
        return {
          ip: link[end + "_device_ip"] || "",
          if_name: link[end + "_port_name"] || "",
          port_id: link[end + "_port_id"],
          sysname: link[end + "_device_name"] || link[end + "_device_ip"] || "",
          alias: link[end + "_port_desc"] || ""
        }
      },

      showEchartFlow(link, end) {
        this.flow_visible = false
        this.flow_port_info = this.linkPortInfo(link, end)
        this.flow_interval = 15
        this.flow_visible = true
      },

      // 历史流量：数据来自 Zabbix，按 sysname + port_id 查询
      showHistoryFlow(link, end) {
        const info = this.linkPortInfo(link, end)
        if (info.port_id === undefined || info.port_id === null || info.port_id === "") {
          this.$message({type: "warning", message: "该端口缺少端口索引（ifIndex），无法查询历史流量"})
          return
        }
        this.history_flow_visible = false
        this.history_port_info = info
        this.history_flow_visible = true
      },

      // 查看端口配置
      showPortConfig(link, end) {
        const info = this.linkPortInfo(link, end)
        if (!info.ip || !info.if_name) return
        this.queryPort("cfg", link, end, () => collector_api.getCurrentInterface({ip: info.ip, if_name: info.if_name}, {}))
      },

      // 查看端口状态
      showPortStatus(link, end) {
        const info = this.linkPortInfo(link, end)
        if (!info.ip || !info.if_name) return
        this.queryPort("int", link, end, () => collector_api.getInterface({ip: info.ip, if_name: info.if_name}, {}))
      },

      queryPort(type, link, end, request) {
        const isCfg = type === "cfg"
        const info = this.linkPortInfo(link, end)
        this.port_query_key = link.id + "|" + end + "|" + type
        this.port_dialog_visible = false
        this.port_dialog_title = (isCfg ? "接口配置 - " : "接口状态 - ") + info.if_name
        this.port_dialog_icon = isCfg ? "el-icon-document" : "el-icon-monitor"
        this.port_dialog_width = isCfg ? "960px" : "860px"
        this.port_dialog_dev = info.sysname
        this.port_dialog_if_name = info.if_name
        this.port_dialog_alias = info.alias
        this.port_dialog_text = ""
        this.port_dialog_rows = 24
        this.port_dialog_visible = true
        this.port_dialog_loading = true
        const that = this

        request().then(function (response) {
          const res = response.data || {}
          const text = res.data === undefined || res.data === null ? "" : String(res.data)
          that.port_dialog_text = text
          that.port_dialog_rows = Math.max(Math.min(text.split("\n").length, 30), 8)
          if (res.code !== 0 && !text) {
            that.$message({type: "error", message: res.message || "查询失败"})
          }
        }).catch(function () {
          that.$message({type: "error", message: "查询失败，请重试"})
          that.port_dialog_visible = false
        }).finally(function () {
          that.port_dialog_loading = false
          that.port_query_key = ""
        })
      },

      copyPortOutput() {
        const text = this.port_dialog_text
        if (!text) return
        const done = () => this.$message({type: "success", message: "已复制", duration: 1500})
        if (navigator.clipboard && window.isSecureContext) {
          navigator.clipboard.writeText(text).then(done)
          return
        }
        const ta = document.createElement("textarea")
        ta.value = text
        ta.style.position = "fixed"
        ta.style.opacity = "0"
        document.body.appendChild(ta)
        ta.select()
        document.execCommand("copy")
        document.body.removeChild(ta)
        done()
      },

      // ==================== 新增/编辑 ====================
      handleCreate() {
        this.form_title = "新增专线"
        this.form = this.emptyForm()
        this.form_visible = true
      },

      handleEdit(row) {
        const that = this
        // 列表不含图片，编辑前按 id 拉完整数据，避免保存时把图片清空
        line_api.getDedicatedLineDetail({id: row.id}, {}).then(function (res) {
          const form = res.data && res.data.code === 0 && res.data.data
            ? JSON.parse(JSON.stringify(res.data.data))
            : JSON.parse(JSON.stringify(row))
          form.links = (form.links || []).map(function (link, idx) {
            link.__key = "k" + idx
            return link
          })
          if (!form.links.length) {
            form.links = [that.makeEmptyLink()]
          }
          // 按已有数据推导 Z 端/路径勾选状态
          form.has_z_end = (form.z_end || form.z_odf || form.z_patch_cable || (form.z_images || []).length) ? 1 : 0
          form.has_path = (form.line_path || form.route_map) ? 1 : 0
          that.form = form
          that.form_title = "编辑专线"
          that.form_visible = true
          that.detail_visible = false
        }).catch(function () {
          that.$message({type: "error", message: "加载专线详情失败"})
        })
      },

      makeEmptyLink() {
        return {
          __key: "k" + Date.now() + Math.floor(Math.random() * 1000),
          link_name: "",
          has_z_end: 1,
          remark: "",
          a_device_ip: "",
          a_device_name: "",
          a_port_name: "",
          a_port_id: "",
          a_port_desc: "",
          z_device_ip: "",
          z_device_name: "",
          z_port_name: "",
          z_port_id: "",
          z_port_desc: ""
        }
      },

      addLink() {
        this.form.links.push(this.makeEmptyLink())
      },

      // ==================== 端口检索 ====================
      openPortPicker(link_index, end) {
        this.port_target = {link_index: link_index, end: end}
        // 已填过设备 IP 时直接带出，方便按设备过滤
        const link = this.form.links[link_index]
        if (link) {
          const ip = end === "a" ? link.a_device_ip : link.z_device_ip
          const name = end === "a" ? link.a_device_name : link.z_device_name
          this.port_filter = {sysname: name || "", ip: ip || "", if_name: "", alias: "", status: ""}
        } else {
          this.port_filter = {sysname: "", ip: "", if_name: "", alias: "", status: ""}
        }
        this.port_results = []
        this.port_picker_visible = true
        if (this.port_filter.sysname || this.port_filter.ip) {
          this.searchPorts()
        }
      },

      searchPorts() {
        const v = this.port_filter
        const post_data = {}
        if (v.status === "UP") {
          post_data.admin_statu = "1"
          post_data.oper_statu = "1"
        } else if (v.status === "Down") {
          post_data.oper_statu_ex = "1"
        } else if (v.status === "AdminDown") {
          post_data.admin_statu_ex = "1"
        }
        ;["sysname", "ip", "if_name", "alias"].forEach(function (k) {
          if (String(v[k] || "").trim() !== "") {
            post_data[k] = v[k].trim()
          }
        })
        if (!Object.keys(post_data).length) {
          this.$message({type: "warning", message: "请至少填写一项检索条件"})
          return
        }
        const that = this
        this.port_picker_loading = true
        collector_api.getPortInfo(post_data, {}).then(function (res) {
          that.port_picker_loading = false
          if (res.data && res.data.code === 0) {
            that.port_results = res.data.data || []
            if (!that.port_results.length) {
              that.$message({type: "info", message: "未检索到端口"})
            }
          } else {
            that.$message({type: "error", message: (res.data && res.data.message) || "检索失败"})
          }
        }).catch(function () {
          that.port_picker_loading = false
          that.$message({type: "error", message: "检索失败，请检查网络"})
        })
      },

      choosePort(row) {
        if (!row) {
          return
        }
        const link = this.form.links[this.port_target.link_index]
        if (!link) {
          return
        }
        const is_a = this.port_target.end === "a"
        if (is_a) {
          link.a_device_ip = row.ip || ""
          link.a_device_name = row.sysname || ""
          link.a_port_name = row.if_name || ""
          link.a_port_id = row.port_id === undefined || row.port_id === "" ? "" : row.port_id
          link.a_port_desc = row.alias || ""
        } else {
          link.z_device_ip = row.ip || ""
          link.z_device_name = row.sysname || ""
          link.z_port_name = row.if_name || ""
          link.z_port_id = row.port_id === undefined || row.port_id === "" ? "" : row.port_id
          link.z_port_desc = row.alias || ""
        }
        this.port_picker_visible = false
      },

      removeLink(idx) {
        this.form.links.splice(idx, 1)
      },

      toggleZEnd(link, checked) {
        link.has_z_end = checked ? 1 : 0
        if (!checked) {
          link.z_device_ip = ""
          link.z_device_name = ""
          link.z_port_name = ""
          link.z_port_id = ""
          link.z_port_desc = ""
        }
      },

      toggleFormZEnd(checked) {
        this.form.has_z_end = checked ? 1 : 0
        if (!checked) {
          this.form.z_end = ""
          this.form.z_odf = ""
          this.form.z_patch_cable = ""
          this.form.z_images = []
        }
      },

      toggleFormPath(checked) {
        this.form.has_path = checked ? 1 : 0
        if (!checked) {
          this.form.line_path = ""
          this.form.route_map = ""
        }
      },

      handleFormClose() {
        this.form_visible = false
      },

      validateLinks() {
        for (let i = 0; i < this.form.links.length; i++) {
          const link = this.form.links[i]
          if (!link.link_name || !String(link.link_name).trim()) {
            return "第 " + (i + 1) + " 个互联组缺少名称"
          }
          if (!link.a_device_ip || !link.a_port_name) {
            return "第 " + (i + 1) + " 个互联组的 A 端设备 IP 和端口名必填"
          }
          if (link.has_z_end === 1 && (!link.z_device_ip || !link.z_port_name)) {
            return "第 " + (i + 1) + " 个互联组选择了含 Z 端，Z 端设备 IP 和端口名必填"
          }
        }
        return ""
      },

      submitForm() {
        const that = this
        this.$refs.lineForm.validate(function (valid) {
          if (!valid) {
            return
          }
          if (that.form.has_z_end !== 1) {
            that.form.z_end = ""
            that.form.z_odf = ""
            that.form.z_patch_cable = ""
            that.form.z_images = []
          }
          if (that.form.has_path !== 1) {
            that.form.line_path = ""
            that.form.route_map = ""
          }
          const err = that.validateLinks()
          if (err) {
            that.$message({type: "warning", message: err})
            return
          }
          that.saving = true
          // 组装提交数据：去掉前端内部字段，port_id 空值转 null
          const payload = {
            line_name: that.form.line_name,
            line_type: that.form.line_type,
            is_use: that.form.is_use === 1 ? 1 : 0,
            provider: that.form.provider,
            circuit_code: that.form.circuit_code,
            bandwidth_mbps: that.form.bandwidth_mbps,
            cost: that.form.cost,
            a_end: that.form.a_end,
            a_odf: that.form.a_odf,
            a_patch_cable: that.form.a_patch_cable,
            a_images: that.form.a_images || [],
            z_end: that.form.z_end,
            z_odf: that.form.z_odf,
            z_patch_cable: that.form.z_patch_cable,
            z_images: that.form.z_images || [],
            line_path: that.form.line_path,
            distance: that.form.distance,
            route_map: that.form.route_map,
            remark: that.form.remark,
            links: (that.form.links || []).map(function (link) {
              const item = {
                link_name: link.link_name,
                has_z_end: link.has_z_end === 1 ? 1 : 0,
                remark: link.remark,
                a_device_ip: link.a_device_ip,
                a_device_name: link.a_device_name,
                a_port_name: link.a_port_name,
                a_port_id: link.a_port_id === "" ? null : link.a_port_id,
                a_port_desc: link.a_port_desc,
                z_device_ip: link.z_device_ip,
                z_device_name: link.z_device_name,
                z_port_name: link.z_port_name,
                z_port_id: link.z_port_id === "" ? null : link.z_port_id,
                z_port_desc: link.z_port_desc
              }
              if (link.id) {
                item.id = link.id
              }
              return item
            })
          }
          const request = that.form.id
            ? line_api.updateDedicatedLine(Object.assign({id: that.form.id}, payload), {})
            : line_api.addDedicatedLine(payload, {})
          request.then(function (res) {
            that.saving = false
            if (res.data && res.data.code === 0) {
              that.form_visible = false
              that.$message({type: "success", message: res.data.message || "保存成功"})
              that.getViews()
            } else {
              that.$message({type: "error", message: (res.data && res.data.message) || "保存失败"})
            }
          }).catch(function () {
            that.saving = false
            that.$message({type: "error", message: "保存失败，请检查网络"})
          })
        })
      },

      // ==================== 导出 ====================
      download_table() {
        if (this.table_total === 0) {
          return
        }
        const rows = this.table_info.map(function (line) {
          const t = lineTypeOf(line.line_type)
          return {
            "专线名称": line.line_name,
            "类型": t ? t.label : "",
            "状态": line.is_use === 1 ? "废弃" : "使用中",
            "供应商": line.provider,
            "线路编码": line.circuit_code,
            "带宽(Mbps)": line.bandwidth_mbps,
            "A端": line.a_end,
            "A端接入光交/外缆": line.a_odf,
            "A端引接缆": line.a_patch_cable,
            "Z端": line.z_end,
            "Z端接入光交/外缆": line.z_odf,
            "Z端引接缆": line.z_patch_cable,
            "路径": line.line_path,
            "距离": line.distance,
            "成本(元/月)": line.cost
          }
        })
        const sheet = XLSX.utils.json_to_sheet(rows)
        const book = XLSX.utils.book_new()
        XLSX.utils.book_append_sheet(book, sheet, "dedicated_lines")
        const d = new Date()
        const pad = n => String(n).padStart(2, "0")
        XLSX.writeFile(book, "dedicated_line_" + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + ".xlsx")
      }
    }
  }
</script>

<style scoped>
.dedicated-line {
  color: #303133;
}
.mono {
  font-family: Menlo, Consolas, "Courier New", monospace;
}
.empty-text {
  color: #c0c4cc;
}
.danger-text {
  color: #f56c6c;
}
.remark-text {
  white-space: pre-wrap;
  word-break: break-word;
}

/* 搜索区 */
.search-panel {
  padding: 14px 16px 4px;
  border: 1px solid #ebeef5;
  border-radius: 6px;
  background-color: #fafbfc;
}
.filter-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  column-gap: 16px;
}
.filter-grid /deep/ .el-form-item {
  margin-bottom: 10px;
}
.filter-grid /deep/ .el-select {
  width: 100%;
}
.search-actions {
  text-align: right;
  padding-bottom: 10px;
}

/* 工具栏 */
.list-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 16px 0 10px;
}
.list-title {
  display: flex;
  align-items: center;
  font-size: 15px;
  font-weight: 600;
}
.list-title > i {
  margin-right: 6px;
  color: #409eff;
}
.list-count {
  margin-left: 8px;
  padding: 0 8px;
  height: 18px;
  line-height: 18px;
  font-size: 12px;
  font-weight: normal;
  border-radius: 9px;
  color: #409eff;
  background-color: #ecf5ff;
}

/* 列表 */
.line-table /deep/ th {
  color: #606266;
  background-color: #f5f7fa !important;
}
.line-link {
  font-weight: 500;
  color: #409eff;
  cursor: pointer;
}
.line-link:hover {
  text-decoration: underline;
}
.copy-btn {
  margin-left: 6px;
  color: #c0c4cc;
  cursor: pointer;
  visibility: hidden;
}
.line-table /deep/ tr:hover .copy-btn {
  visibility: visible;
}
.copy-btn:hover {
  color: #409eff;
}
.link-tip {
  margin-left: 4px;
}
.line-tip {
  margin-left: 4px;
}
.pager {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}

/* 抽屉 */
.drawer-title {
  display: flex;
  align-items: center;
  color: #303133;
}
.drawer-title > i {
  margin-right: 8px;
  font-size: 18px;
  color: #409eff;
}
.drawer-title-main {
  font-size: 16px;
  font-weight: 600;
  margin-right: 10px;
}
.drawer-content {
  padding: 0 20px 20px;
}
.section {
  margin-bottom: 16px;
  padding: 14px 16px;
  border: 1px solid #ebeef5;
  border-radius: 6px;
}
.section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}
.section-title {
  display: flex;
  align-items: center;
  font-size: 14px;
  font-weight: 600;
}
.section-title > i {
  margin-right: 6px;
  color: #409eff;
}
.section-sub {
  margin-left: 8px;
  font-size: 12px;
  font-weight: normal;
  color: #909399;
}

/* 两端 */
.end-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  column-gap: 14px;
}
.end-card {
  padding: 10px 12px;
  border: 1px solid #ebeef5;
  border-radius: 6px;
}
.end-a {
  border-top: 3px solid #409eff;
}
.end-z {
  border-top: 3px solid #67c23a;
}
.end-card-title {
  margin-bottom: 8px;
  font-size: 13px;
  font-weight: 600;
}
.end-badge {
  display: inline-block;
  width: 18px;
  height: 18px;
  margin-right: 6px;
  line-height: 18px;
  text-align: center;
  font-size: 12px;
  color: #fff;
  border-radius: 3px;
  background-color: #909399;
}
.end-a .end-badge {
  background-color: #409eff;
}
.end-z .end-badge {
  background-color: #67c23a;
}
.end-empty {
  padding: 20px 0;
  text-align: center;
  color: #909399;
  background-color: #fafafa;
  border-radius: 4px;
}

/* 图片 */
.image-preview {
  margin-top: 8px;
}
.image-label {
  margin-bottom: 6px;
  font-size: 12px;
  color: #909399;
}
.image-list {
  display: flex;
  flex-wrap: wrap;
}
.thumb {
  width: 96px;
  height: 64px;
  object-fit: cover;
  margin: 0 8px 8px 0;
  border: 1px solid #ebeef5;
  border-radius: 4px;
  cursor: pointer;
}
.route-thumb {
  margin-left: 10px;
  vertical-align: middle;
}

/* 接口表 */
.port-cell {
  line-height: 1.5;
}
.port-device {
  font-weight: 500;
}
.port-ip {
  margin-left: 6px;
  font-size: 12px;
  font-weight: normal;
  color: #909399;
}
.port-name {
  font-size: 12px;
  color: #606266;
}
.port-desc {
  font-size: 12px;
  color: #909399;
}
.state-loading {
  font-size: 12px;
  color: #909399;
}
.state-tag {
  margin-left: 6px;
}

/* 端口状态：左侧 A/Z 两行标签，右侧刷新图标 */
.state-cell {
  display: flex;
  align-items: center;
  justify-content: center;
}
.state-lines {
  flex: none;
  min-width: 68px;
}
.state-line {
  display: flex;
  align-items: center;
  height: 22px;
}
.state-line .el-tag {
  min-width: 56px;
  text-align: center;
}
.state-cell .state-refresh {
  flex: none;
  margin-left: 4px;
  padding: 0;
  color: #909399;
}
.state-cell .state-refresh:hover {
  color: #409eff;
}

/* 互联组操作列 */
.op-row {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 22px;
}
.op-row .op-btn {
  padding: 0 2px;
  margin-left: 10px;
}
.op-row .op-side {
  flex: none;
}
.op-side {
  display: inline-block;
  width: 16px;
  height: 16px;
  line-height: 16px;
  margin-right: 6px;
  font-size: 11px;
  text-align: center;
  border-radius: 3px;
  color: #fff;
  background: #c0c4cc;
}
.op-side.op-a {
  background: #409eff;
}
.op-side.op-z {
  background: #67c23a;
}

/* 流量 / 端口回显弹窗 */
.dialog-title {
  display: flex;
  align-items: center;
  font-size: 16px;
  font-weight: 600;
  color: #303133;
}
.dialog-title > i {
  margin-right: 6px;
  color: #409eff;
}
.flow-target {
  margin-left: 12px;
  font-size: 13px;
  font-weight: normal;
  color: #606266;
}
.interval-tag {
  margin-left: 10px;
  padding: 0 8px;
  height: 20px;
  line-height: 20px;
  font-size: 12px;
  font-weight: normal;
  border-radius: 10px;
  color: #e6a23c;
  background: #fdf6ec;
}
.flow-alias {
  margin: -6px 0 10px;
  font-size: 12px;
  color: #909399;
}
.flow-alias i {
  margin-right: 4px;
}
.flow-charts {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
}
.flow-chart {
  margin-bottom: 10px;
  padding: 6px;
  border: 1px solid #ebeef5;
  border-radius: 6px;
}
.port-output-wrap {
  min-height: 120px;
}
.port-output /deep/ .el-textarea__inner {
  padding: 10px 12px;
  font-family: Menlo, Consolas, "Courier New", monospace;
  font-size: 12px;
  line-height: 1.6;
  color: #d4d4d4;
  background-color: #1e1e1e;
  border-color: #1e1e1e;
}
.table-hint {
  margin-top: 8px;
  font-size: 12px;
  color: #909399;
}
.table-hint i {
  margin-right: 4px;
}

/* 路径 */
.path-text {
  margin-bottom: 10px;
  font-size: 13px;
  line-height: 1.6;
  color: #606266;
}

/* 表单 */
.form-section-title {
  margin: 16px 0 10px;
  padding-left: 8px;
  font-size: 13px;
  font-weight: 600;
  color: #303133;
  border-left: 3px solid #409eff;
}
.form-section-title:first-child {
  margin-top: 0;
}
.form-section-title.with-toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-right: 4px;
}
.form-section-title.with-toggle .el-checkbox {
  font-weight: normal;
}
.form-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  column-gap: 16px;
}
.form-grid /deep/ .el-form-item {
  margin-bottom: 14px;
}
.form-grid /deep/ .el-select {
  width: 100%;
}
.image-uploader {
  display: flex;
  align-items: flex-start;
  flex-wrap: wrap;
}
.image-uploader .image-list {
  margin-left: 10px;
}
.image-item {
  position: relative;
}
.image-remove {
  position: absolute;
  top: 2px;
  right: 8px;
  padding: 2px;
  font-size: 12px;
  color: #fff;
  background-color: rgba(0, 0, 0, 0.45);
  border-radius: 50%;
  cursor: pointer;
}
.link-editor {
  margin-bottom: 12px;
  padding: 10px 12px;
  border: 1px dashed #dcdfe6;
  border-radius: 6px;
  background-color: #fafbfc;
}
.link-editor-header {
  display: flex;
  align-items: center;
  margin-bottom: 10px;
}
.link-name-input {
  width: 180px;
  margin-right: 16px;
}
.link-editor-header .el-checkbox {
  margin-right: auto;
}
.link-editor-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  column-gap: 14px;
}
.link-editor-grid.single {
  grid-template-columns: 1fr;
}
.link-remark-input {
  margin-top: 2px;
}
.link-end {
  display: flex;
  flex-direction: column;
}
.port-picked {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 56px;
  padding: 6px 10px;
  border: 1px solid #e4e7ed;
  border-radius: 4px;
  background-color: #fff;
  font-size: 12px;
  line-height: 20px;
  transition: border-color 0.2s, box-shadow 0.2s;
}
.port-picked:hover {
  border-color: #c6e2ff;
}
.port-picked.is-empty {
  border-style: dashed;
  border-color: #dcdfe6;
  background-color: #fafbfc;
  color: #c0c4cc;
}
.picked-main {
  flex: 1;
  min-width: 0;
  margin-right: 8px;
}
.picked-line1,
.picked-line2 {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.picked-name {
  font-weight: 600;
  color: #303133;
}
.picked-ip {
  margin-left: 8px;
  font-family: Menlo, Monaco, Consolas, monospace;
  color: #606266;
}
.picked-port {
  display: inline-block;
  padding: 0 6px;
  border-radius: 3px;
  background-color: #ecf5ff;
  color: #409eff;
  font-family: Menlo, Monaco, Consolas, monospace;
  line-height: 18px;
}
.picked-idx {
  margin-left: 8px;
  color: #909399;
}
.picked-desc {
  color: #909399;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.picked-btn {
  flex: none;
  padding: 0;
}
.picked-empty {
  color: #c0c4cc;
}
.link-end-title {
  margin-bottom: 6px;
  font-size: 12px;
  font-weight: 600;
}
.end-a-title {
  color: #409eff;
}
.end-z-title {
  color: #67c23a;
}
.add-link-btn {
  margin-top: 4px;
}
</style>
