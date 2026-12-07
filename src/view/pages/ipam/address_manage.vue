<template>
  <div style="padding: 20px; background: #F0F2F5; min-height: 100vh;">
    <div style="margin-bottom: 20px;">
      <el-card shadow="hover" :body-style="{padding: '15px'}">
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <div style="display: flex; align-items: center;">
            <i class="el-icon-s-grid" style="font-size: 24px; color: #409EFF; margin-right: 12px;"></i>
            <span style="font-size: 18px; font-weight: 600; color: #303133;">IP地址管理</span>
          </div>
          <div>
            <el-button
              v-if="!batchDeleteMode"
              type="primary"
              size="medium"
              icon="el-icon-plus"
              @click="dialog_view_cfg=true;address_view_option={}">
              新增网段
            </el-button>
            <el-button
              v-if="!batchDeleteMode"
              size="medium"
              icon="el-icon-finished"
              @click="enterBatchDeleteMode">
              批量操作
            </el-button>
            <el-button
              v-if="!batchDeleteMode"
              size="medium"
              icon="el-icon-folder"
              @click="openFolderManage">
              文件夹管理
            </el-button>
            <template v-if="batchDeleteMode">
              <el-button
                type="danger"
                size="medium"
                icon="el-icon-delete"
                @click="batchDeleteNetworks"
                :disabled="selectedNetworks.length === 0">
                删除选中 ({{ selectedNetworks.length }})
              </el-button>
              <el-button
                type="primary"
                size="medium"
                icon="el-icon-folder-add"
                @click="openMoveToFolder"
                :disabled="selectedNetworks.length === 0">
                移入文件夹
              </el-button>
              <el-button
                size="medium"
                icon="el-icon-close"
                @click="exitBatchDeleteMode">
                取消
              </el-button>
            </template>
          </div>
        </div>
      </el-card>
    </div>
    <div style="display: flex;">
      <el-scrollbar style="height: 100%;margin: 10px;">
        <div style="width: 800px;max-height: 800px;min-height: 100px;">
          <!-- IP地址搜索框 -->
          <div style="margin-bottom: 15px; padding: 10px; background: #fff; border-radius: 4px; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
            <el-input
              v-model="searchIpAddress"
              placeholder="输入IP地址搜索（例如：192.168.1.0）"
              clearable
              @input="handleSearchIp"
              @clear="clearSearchIp"
              prefix-icon="el-icon-search"
              size="small">
              <el-button slot="append" icon="el-icon-search" @click="searchAndLocateIp">定位</el-button>
            </el-input>
            <div v-if="searchResultText" style="margin-top: 8px; font-size: 12px;" :style="{color: searchResultColor}">
              <i :class="searchResultIcon"></i> {{ searchResultText }}
            </div>
          </div>

          <!-- 网段树 -->
          <div v-loading="tree_loading" element-loading-text="加载网段树...">
            <el-tree
              ref="ipTree"
              :data="net_data"
              node-key="id"
              @node-click="show_node"
              :default-expanded-keys="default_expand"
              :default-expand-all="false"
              :expand-on-click-node="false"
              :highlight-current="true"
              :show-checkbox="batchDeleteMode"
              @check-change="handleCheckChange"
              :filter-node-method="filterNode">
              <span class="custom-tree-node" slot-scope="{ node, data }">
                <span v-if="data.is_group" style="display: flex; align-items: center; width: 100%;">
                  <i :class="node.expanded ? 'el-icon-folder-opened' : 'el-icon-folder'"
                     style="color: #409EFF; margin-right: 8px; font-size: 16px;"></i>
                  <span style="flex: 1;">
                    <span style="font-weight: 600; color: #409EFF;">{{ data.ip }}</span>
                    <span style="margin-left: 8px; color: #909399; font-size: 12px;">{{ data.role }}</span>
                  </span>
                </span>
                <span v-else-if="data.is_gap" style="display: flex; align-items: center; width: 100%; opacity: 0.6;">
                  <i class="el-icon-document" style="color: #C0C4CC; margin-right: 8px; font-size: 16px;"></i>
                  <span style="flex: 1;">
                    <span style="font-weight: 600; color: #C0C4CC;">{{ data.ip }}/{{data.mask}}</span>
                    <el-tag size="mini" type="warning" style="margin-left: 8px;">未登记</el-tag>
                    <span v-if="data.used_per" style="margin-left: 8px; padding: 2px 6px; background: #F4F4F5; border-radius: 3px; font-size: 11px; color: #C0C4CC;">
                      使用率: {{data.used_per}}
                    </span>
                  </span>
                </span>
                <span v-else style="display: flex; align-items: center; width: 100%;">
                  <i :class="data.children && data.children.length > 0 ? 'el-icon-folder' : 'el-icon-document'"
                     :style="{color: data.children && data.children.length > 0 ? '#E6A23C' : '#67C23A', marginRight: '8px', fontSize: '16px'}"></i>
                  <span style="flex: 1;">
                    <span style="font-weight: 600; color: #303133;">{{ data.ip }}/{{data.mask}}</span>
                    <el-tag v-if="data.status == '1'" size="mini" type="success" style="margin-left: 8px;">使用中</el-tag>
                    <el-tag v-if="data.status == '2'" size="mini" type="danger" style="margin-left: 8px;">已废弃</el-tag>
                    <el-tag v-if="data.status == '3'" size="mini" type="info" style="margin-left: 8px;">空闲</el-tag>
                    <span style="margin-left: 8px; color: #909399; font-size: 12px;">{{data.location}}</span>
                    <span style="margin-left: 8px; color: #606266; font-size: 12px;">{{data.role}}</span>
                    <span v-if="data.used_per" style="margin-left: 8px; padding: 2px 6px; background: #F2F6FC; border-radius: 3px; font-size: 11px; color: #909399;">
                      使用率: {{data.used_per}}
                    </span>
                  </span>
                </span>
              </span>
            </el-tree>
          </div>
        </div>
      </el-scrollbar>

      <div v-if="Object.keys(click_node_info).length>0" style="flex: 1; padding: 0 20px;">
        <div v-if="click_node_info.is_gap">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px; padding: 15px; background: #F4F4F5; border: 1px dashed #C0C4CC; border-radius: 8px;">
            <div style="display: flex; align-items: center;">
              <i class="el-icon-location-information" style="font-size: 24px; color: #C0C4CC; margin-right: 12px;"></i>
              <span style="font-size: 18px; font-weight: 600; color: #909399;">
                {{ click_node_info.ip }}/{{click_node_info.mask}}
              </span>
              <el-tag size="small" style="margin-left: 12px;" type="warning">未登记</el-tag>
            </div>
            <div>
              <el-button type="primary" size="small" icon="el-icon-plus" @click="registerGapNode(click_node_info)">登记为正式网段</el-button>
            </div>
          </div>

          <el-card shadow="hover">
            <el-row :gutter="20">
              <el-col :span="24">
                <div class="info-item">
                  <div class="info-label">
                    <i class="el-icon-sort"></i>
                    <span>IP范围</span>
                  </div>
                  <div class="info-value">
                    {{intToIp(click_node_info.start_ip)}} - {{intToIp(click_node_info.end_ip)}}
                    <el-tag size="mini" type="info" style="margin-left: 10px;">
                      合计 {{click_node_info.end_ip-click_node_info.start_ip-1}} 个
                    </el-tag>
                  </div>
                </div>
              </el-col>
            </el-row>
            <el-row :gutter="20">
              <el-col :span="12">
                <div class="info-item">
                  <div class="info-label">
                    <i class="el-icon-pie-chart"></i>
                    <span>使用率</span>
                  </div>
                  <div class="info-value">
                    <el-progress :percentage="parseFloat(click_node_info.used_per) || 0" :color="getProgressColor(click_node_info.used_per)"></el-progress>
                  </div>
                </div>
              </el-col>
            </el-row>
          </el-card>
        </div>
        <div v-else>
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px; padding: 15px; background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.1);">
            <div style="display: flex; align-items: center;">
              <i class="el-icon-location-information" style="font-size: 24px; color: #FFF; margin-right: 12px;"></i>
              <span style="font-size: 18px; font-weight: 600; color: #FFF;">
                {{ click_node_info.ip }}/{{click_node_info.mask}}
              </span>
              <el-tag size="small" style="margin-left: 12px;" type="info">{{click_node_info.location}}</el-tag>
              <el-tag size="small" style="margin-left: 8px;" type="success">{{click_node_info.role}}</el-tag>
            </div>
            <div>
              <el-button type="success" size="small" icon="el-icon-s-operation" @click="openAllocateDialog">分配子网段</el-button>
              <el-button type="warning" size="small" icon="el-icon-edit" @click="dialog_view_cfg_update=true;address_view_option=click_node_info">修改</el-button>
              <el-button type="danger" size="small" icon="el-icon-delete" @click="del_address(click_node_info)">删除</el-button>
            </div>
          </div>

          <el-card shadow="hover" style="margin-bottom: 20px;">
            <div slot="header" style="display: flex; align-items: center;">
              <i class="el-icon-document" style="margin-right: 8px; color: #409EFF;"></i>
              <span style="font-weight: 600;">网段详细信息</span>
            </div>
            <el-row :gutter="20">
              <el-col :span="12">
                <div class="info-item">
                  <div class="info-label">
                    <i class="el-icon-s-grid"></i>
                    <span>子网</span>
                  </div>
                  <div class="info-value">{{click_node_info.ip}}/{{click_node_info.mask}}</div>
                </div>
              </el-col>
              <el-col :span="12">
                <div class="info-item">
                  <div class="info-label">
                    <i class="el-icon-s-flag"></i>
                    <span>用途</span>
                  </div>
                  <div class="info-value">{{click_node_info.role}}</div>
                </div>
              </el-col>
            </el-row>

            <el-row :gutter="20">
              <el-col :span="12">
                <div class="info-item">
                  <div class="info-label">
                    <i class="el-icon-info"></i>
                    <span>状态</span>
                  </div>
                  <div class="info-value">
                    <el-tag v-if="click_node_info.status == '1'" size="small" type="success">使用中</el-tag>
                    <el-tag v-if="click_node_info.status == '2'" size="small" type="danger">已废弃</el-tag>
                    <el-tag v-if="click_node_info.status == '3'" size="small" type="info">空闲</el-tag>
                  </div>
                </div>
              </el-col>
              <el-col :span="12">
                <div class="info-item">
                  <div class="info-label">
                    <i class="el-icon-location-outline"></i>
                    <span>区域</span>
                  </div>
                  <div class="info-value">{{click_node_info.location}}</div>
                </div>
              </el-col>
            </el-row>

            <el-row :gutter="20">
              <el-col :span="24">
                <div class="info-item">
                  <div class="info-label">
                    <i class="el-icon-sort"></i>
                    <span>IP范围</span>
                  </div>
                  <div class="info-value">
                    {{intToIp(click_node_info.start_ip)}} - {{intToIp(click_node_info.end_ip)}}
                    <el-tag size="mini" type="info" style="margin-left: 10px;">
                      合计 {{click_node_info.end_ip-click_node_info.start_ip-1}} 个
                    </el-tag>
                  </div>
                </div>
              </el-col>
            </el-row>

            <el-row :gutter="20">
              <el-col :span="12">
                <div class="info-item">
                  <div class="info-label">
                    <i class="el-icon-connection"></i>
                    <span>ISP</span>
                  </div>
                  <div class="info-value">{{click_node_info.isp || '-'}}</div>
                </div>
              </el-col>
              <el-col :span="12">
                <div class="info-item">
                  <div class="info-label">
                    <i class="el-icon-link"></i>
                    <span>网关</span>
                  </div>
                  <div class="info-value">{{click_node_info.gateway || '-'}}</div>
                </div>
              </el-col>
            </el-row>

            <el-row :gutter="20">
              <el-col :span="12">
                <div class="info-item">
                  <div class="info-label">
                    <i class="el-icon-location-outline"></i>
                    <span>区域</span>
                  </div>
                  <div class="info-value">{{click_node_info.location}}</div>
                </div>
              </el-col>
              <el-col :span="12">
                <div class="info-item">
                  <div class="info-label">
                    <i class="el-icon-collection-tag"></i>
                    <span>业务标签</span>
                  </div>
                  <div class="info-value">{{click_node_info.label || '-'}}</div>
                </div>
              </el-col>
            </el-row>

            <el-row :gutter="20">
              <el-col :span="24">
                <div class="info-item">
                  <div class="info-label">
                    <i class="el-icon-edit-outline"></i>
                    <span>描述</span>
                  </div>
                  <div class="info-value">{{click_node_info.comment || '-'}}</div>
                </div>
              </el-col>
            </el-row>

            <el-row :gutter="20">
              <el-col :span="12">
                <div class="info-item">
                  <div class="info-label">
                    <i class="el-icon-pie-chart"></i>
                    <span>使用率</span>
                  </div>
                  <div class="info-value">
                    <el-progress :percentage="parseFloat(click_node_info.used_per) || 0" :color="getProgressColor(click_node_info.used_per)"></el-progress>
                  </div>
                </div>
              </el-col>
              <el-col :span="12">
                <div class="info-item">
                  <div class="info-label">
                    <i class="el-icon-time"></i>
                    <span>更新时间</span>
                  </div>
                  <div class="info-value">{{formatDate(click_node_info.update_time*1000)}}</div>
                </div>
              </el-col>
            </el-row>
          </el-card>
        </div>

        <div v-if="!click_node_info.is_gap" style="margin-top: 20px;margin-bottom: 10px;">
          <div v-if="click_node_info.children && click_node_info.children.length>0">
            <el-alert
              title="此网段包含子网段，请在左侧树中选择具体子网段查看IP地址信息"
              type="info"
              :closable="false"
              show-icon>
            </el-alert>
          </div>
          <div v-else>
            <el-card shadow="hover">
              <div slot="header" style="display: flex; justify-content: space-between; align-items: center;">
                <div style="display: flex; align-items: center;">
                  <i class="el-icon-s-grid" style="margin-right: 8px; color: #409EFF; font-size: 18px;"></i>
                  <span style="font-weight: 600; font-size: 16px;">IP地址列表</span>
                  <el-tag size="small" type="success" style="margin-left: 12px;">
                    当前页: {{ipam_address_data_page.length}} / 总计: {{ipam_address_total}}
                  </el-tag>
                </div>
                <div style="display: flex; align-items: center;">
                  <el-button type="success" size="small" icon="el-icon-plus" @click="dialog_add_reserve_ip=true;reserve_ip_option={}">新增保留IP</el-button>
                  <el-switch
                    v-model="filter_address_flag"
                    @change="tran_status_address"
                    active-text="仅已使用"
                    inactive-text="显示所有"
                    active-color="#67C23A"
                    inactive-color="#409EFF"
                    style="margin-left: 15px;">
                  </el-switch>
                </div>
              </div>
              <el-table
                  :data="ipam_address_data_page"
                  style="width: 100%"
                  height="350"
                  stripe
                  :header-cell-style="{background: '#F5F7FA', color: '#606266', fontWeight: '600'}">
                  <el-table-column
                    prop="ip_addr"
                    label="IP地址"
                    width="150">
                    <template slot-scope="scope">
                      <span style="color: #409EFF; font-weight: 500;">
                        <i class="el-icon-position" style="margin-right: 4px;"></i>
                        {{ scope.row.ip_addr }}
                      </span>
                    </template>
                  </el-table-column>
                  <el-table-column
                    prop="collect_type"
                    label="采集类型"
                    width="130">
                    <template slot-scope="scope">
                      <el-tag v-if="scope.row.collect_type" size="small" type="success">
                        {{ scope.row.collect_type }}
                      </el-tag>
                      <span v-else style="color: #C0C4CC;">未使用</span>
                    </template>
                  </el-table-column>
                  <el-table-column
                    prop="comment"
                    label="描述"
                    min-width="200"
                    show-overflow-tooltip>
                  </el-table-column>
                  <el-table-column
                    prop="update_time"
                    label="更新时间"
                    width="200">
                    <template slot-scope="scope">
                      <span v-if="scope.row.update_time" style="color: #909399;">
                        <i class="el-icon-time" style="margin-right: 4px;"></i>
                        {{ formatDate(scope.row.update_time * 1000) }}
                      </span>
                      <span v-else style="color: #C0C4CC;">-</span>
                    </template>
                  </el-table-column>
                  <el-table-column
                    label="操作"
                    width="100"
                    fixed="right">
                    <template slot-scope="scope">
                      <el-button
                        v-if="scope.row.collect_type"
                        type="danger"
                        size="mini"
                        icon="el-icon-delete"
                        @click="deleteIpAddress(scope.row)">
                        删除
                      </el-button>
                    </template>
                  </el-table-column>
                </el-table>
              <div style="margin-top: 15px; text-align: right;">
                <el-pagination
                  @size-change="handleSizeChange"
                  @current-change="handleCurrentChange"
                  :current-page="currentPage"
                  :page-sizes="[50, 100, 200, 500]"
                  :page-size="pageSize"
                  layout="total, sizes, prev, pager, next, jumper"
                  :total="ipam_address_total">
                </el-pagination>
              </div>
            </el-card>
          </div>
        </div>
      </div>

      <!-- 文件夹详情 -->
      <div v-if="click_folder_info" style="flex: 1; padding: 0 20px;">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px; padding: 15px; background: linear-gradient(135deg, #409EFF 0%, #36CFC9 100%); border-radius: 8px; box-shadow: 0 2px 8px rgba(0,0,0,0.1);">
          <div style="display: flex; align-items: center;">
            <i class="el-icon-folder-opened" style="font-size: 24px; color: #FFF; margin-right: 12px;"></i>
            <span style="font-size: 18px; font-weight: 600; color: #FFF;">{{ click_folder_info.ip }}</span>
            <el-tag size="small" style="margin-left: 12px;" type="info">{{ click_folder_info.children.length }} 个网段</el-tag>
            <el-tag size="small" style="margin-left: 8px;" type="success">
              整体使用率: {{ click_folder_info.used_per }}% ({{ click_folder_info.used_count }}/{{ click_folder_info.total_ips }})
            </el-tag>
          </div>
          <div>
            <el-button type="warning" size="small" icon="el-icon-edit" @click="openFolderForm(click_folder_info)">修改</el-button>
            <el-button type="danger" size="small" icon="el-icon-delete" @click="deleteFolder(click_folder_info)">删除文件夹</el-button>
          </div>
        </div>
        <div v-if="click_folder_info.comment" style="margin-bottom: 15px; color: #606266; font-size: 13px;">
          <i class="el-icon-document"></i> {{ click_folder_info.comment }}
        </div>

        <el-card shadow="hover">
          <div slot="header" style="display: flex; justify-content: space-between; align-items: center;">
            <div style="display: flex; align-items: center;">
              <i class="el-icon-s-grid" style="margin-right: 8px; color: #409EFF; font-size: 18px;"></i>
              <span style="font-weight: 600; font-size: 16px;">文件夹内网段</span>
            </div>
            <el-button type="danger" size="small" icon="el-icon-remove-outline"
                       :disabled="folderSelected.length === 0"
                       @click="removeFromFolder(folderSelected)">
              批量移出 ({{ folderSelected.length }})
            </el-button>
          </div>
          <el-table
            :data="click_folder_info.children"
            border
            stripe
            size="small"
            max-height="650"
            @selection-change="v => folderSelected = v"
            :header-cell-style="{background: '#F5F7FA', color: '#606266', fontWeight: '600'}">
            <el-table-column type="selection" width="45"></el-table-column>
            <el-table-column label="网段" min-width="150">
              <template slot-scope="s">
                <span style="color: #409EFF; font-weight: 600;">{{ s.row.ip }}/{{ s.row.mask }}</span>
              </template>
            </el-table-column>
            <el-table-column label="状态" width="90">
              <template slot-scope="s">{{ address_status_options[s.row.status] || '-' }}</template>
            </el-table-column>
            <el-table-column prop="location" label="区域" min-width="100"></el-table-column>
            <el-table-column prop="isp" label="运营商" width="100"></el-table-column>
            <el-table-column prop="role" label="用途" min-width="100"></el-table-column>
            <el-table-column prop="used_per" label="使用率(%)" width="100"></el-table-column>
            <el-table-column label="操作" width="130" align="center">
              <template slot-scope="s">
                <el-button type="text" size="mini" @click="locateFromFolder(s.row)">定位</el-button>
                <el-button type="text" size="mini" style="color: #F56C6C;" @click="removeFromFolder([s.row])">移出</el-button>
              </template>
            </el-table-column>
          </el-table>
        </el-card>
      </div>
    </div>

    <!-- 文件夹管理对话框 -->
    <el-dialog title="文件夹管理" :visible.sync="dialog_folder_manage" width="50%">
      <div style="margin-bottom: 10px; text-align: right;">
        <el-button type="primary" size="small" icon="el-icon-plus" @click="openFolderForm(null)">新建文件夹</el-button>
      </div>
      <el-table :data="folder_list" border size="small"
                :header-cell-style="{background: '#F5F7FA', color: '#606266', fontWeight: '600'}">
        <el-table-column prop="name" label="名称" min-width="140"></el-table-column>
        <el-table-column prop="sort" label="排序" width="80" align="center"></el-table-column>
        <el-table-column prop="comment" label="描述" min-width="160"></el-table-column>
        <el-table-column label="操作" width="140" align="center">
          <template slot-scope="s">
            <el-button type="text" size="mini" @click="openFolderForm(s.row)">修改</el-button>
            <el-button type="text" size="mini" style="color: #F56C6C;" @click="deleteFolder(s.row)">删除</el-button>
          </template>
        </el-table-column>
      </el-table>
    </el-dialog>

    <!-- 新建/修改文件夹对话框 -->
    <el-dialog :title="folder_form.id ? '修改文件夹' : '新建文件夹'" :visible.sync="dialog_folder_form" width="35%" append-to-body>
      <el-form :model="folder_form" size="small" label-width="80px">
        <el-form-item label="名称">
          <el-input v-model="folder_form.name" placeholder="例如: 公网互联地址" maxlength="64" clearable></el-input>
        </el-form-item>
        <el-form-item label="排序">
          <el-input-number v-model="folder_form.sort" :min="0" :max="9999"></el-input-number>
          <span style="margin-left: 8px; color: #909399; font-size: 12px;">越小越靠前</span>
        </el-form-item>
        <el-form-item label="描述">
          <el-input type="textarea" :rows="2" resize="none" v-model="folder_form.comment" maxlength="300"></el-input>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="submitFolderForm">确认</el-button>
          <el-button @click="dialog_folder_form=false">取消</el-button>
        </el-form-item>
      </el-form>
    </el-dialog>

    <!-- 移入文件夹对话框 -->
    <el-dialog title="移入文件夹" :visible.sync="dialog_move_folder" width="35%">
      <div style="margin-bottom: 15px; font-size: 13px; color: #606266;">
        将移入 <strong>{{ move_folder_nets.length }}</strong> 个最外层网段
        <span v-if="move_folder_skip > 0" style="color: #E6A23C;">（已忽略 {{ move_folder_skip }} 个非最外层网段）</span>
      </div>
      <el-select v-model="move_folder_target" placeholder="选择目标文件夹" style="width: 100%;" filterable>
        <el-option v-for="f in folder_list" :key="f.id" :label="f.name" :value="f.id"></el-option>
      </el-select>
      <div style="margin-top: 20px; text-align: right;">
        <el-button @click="dialog_move_folder=false">取消</el-button>
        <el-button type="primary" :disabled="!move_folder_target" @click="submitMoveToFolder">确认</el-button>
      </div>
    </el-dialog>

    <!-- 新增网段对话框 -->
    <el-dialog title="新增网段" :visible.sync="dialog_view_cfg" width="50%">
      <el-form v-model="address_view_option" size="mini" label-width="100px">
        <el-form-item label="网段">
          <el-input style="width: 500px;" placeholder="示例: 192.168.1.0/24" v-model="address_view_option.netaddr" @change="cal_ip_address(address_view_option.netaddr)" clearable></el-input>
          <div>开始IP: {{address_view_option.start_ip}} 结束IP:{{address_view_option.end_ip}}</div>
        </el-form-item>

        <el-form-item label="网关">
          <el-input style="width: 500px;" placeholder="可不填" v-model="address_view_option.gateway" clearable></el-input>
        </el-form-item>

        <el-form-item label="区域">
          <el-input style="width: 500px;" placeholder="区域" v-model="address_view_option.location" clearable></el-input>
        </el-form-item>
        <el-form-item label="运营商">
          <el-select v-model="address_view_option.isp" placeholder="isp" clearable>
            <el-option v-for="item in isp_options" :key="item" :label="item" :value="item"></el-option>
          </el-select>
        </el-form-item>
        <el-form-item label="用途">
          <el-input style="width: 500px;" placeholder="用途" v-model="address_view_option.role" clearable></el-input>
        </el-form-item>
        <el-form-item label="业务标签">
          <el-input style="width: 500px;" placeholder="业务标签" v-model="address_view_option.label" clearable></el-input>
        </el-form-item>

        <el-form-item label="状态">
          <el-select v-model="address_view_option.status" placeholder="状态" clearable>
            <el-option v-for="(item, key) in address_status_options" :key="key" :label="item" :value="key"></el-option>
          </el-select>
        </el-form-item>
        <el-form-item label="描述">
          <el-input
            type="textarea"
            :rows="3"
            resize="none"
            style="width: 500px;"
            placeholder="请输入描述"
            v-model="address_view_option.comment">
          </el-input>
        </el-form-item>
        <el-form-item label="管理员">
          <el-input style="width: 500px;" placeholder="管理员" v-model="address_view_option.manage_user" clearable></el-input>
        </el-form-item>

        <el-form-item>
          <el-button type="primary" @click="createAddress">确认</el-button>
          <el-button @click="dialog_view_cfg=false">取消</el-button>
        </el-form-item>
      </el-form>
    </el-dialog>

    <!-- 修改网段对话框 -->
    <el-dialog title="修改网段" :visible.sync="dialog_view_cfg_update" width="50%">
      <el-form v-model="address_view_option" size="mini" label-width="100px">
        <el-form-item label="网段信息">
          <div>{{ address_view_option.ip }}/{{address_view_option.mask}}</div>
        </el-form-item>

        <el-form-item label="网关">
          <el-input style="width: 500px;" placeholder="可不填" v-model="address_view_option.gateway" clearable></el-input>
        </el-form-item>

        <el-form-item label="区域">
          <el-input style="width: 500px;" placeholder="区域" v-model="address_view_option.location" clearable></el-input>
        </el-form-item>
        <el-form-item label="运营商">
          <el-select v-model="address_view_option.isp" placeholder="isp" clearable>
            <el-option v-for="item in isp_options" :key="item" :label="item" :value="item"></el-option>
          </el-select>
        </el-form-item>
        <el-form-item label="用途">
          <el-input style="width: 500px;" placeholder="用途" v-model="address_view_option.role" clearable></el-input>
        </el-form-item>
        <el-form-item label="业务标签">
          <el-input style="width: 500px;" placeholder="业务标签" v-model="address_view_option.label" clearable></el-input>
        </el-form-item>

        <el-form-item label="状态">
          <el-select v-model="address_view_option.status" placeholder="状态" clearable>
            <el-option v-for="(item, key) in address_status_options" :key="key" :label="item" :value="key"></el-option>
          </el-select>
        </el-form-item>
        <el-form-item label="描述">
          <el-input
            type="textarea"
            :rows="3"
            resize="none"
            style="width: 500px;"
            placeholder="请输入描述"
            v-model="address_view_option.comment">
          </el-input>
        </el-form-item>
        <el-form-item label="管理员">
          <el-input style="width: 500px;" placeholder="管理员" v-model="address_view_option.manage_user" clearable></el-input>
        </el-form-item>

        <el-form-item>
          <el-button type="primary" @click="updateAddress">确认</el-button>
          <el-button @click="dialog_view_cfg_update=false">取消</el-button>
        </el-form-item>
      </el-form>
    </el-dialog>

    <!-- 新增保留IP对话框 -->
    <el-dialog title="新增固定保留IP" :visible.sync="dialog_add_reserve_ip" width="40%">
      <el-form v-model="reserve_ip_option" size="small" label-width="120px">
        <el-form-item label="IP地址">
          <el-input style="width: 400px;" placeholder="例如: 192.168.1.1" v-model="reserve_ip_option.ip_addr" clearable></el-input>
        </el-form-item>

        <el-form-item label="采集类型">
          <el-input style="width: 400px;" placeholder="例如: 手动保留、网关、DNS等" v-model="reserve_ip_option.collect_type" clearable></el-input>
        </el-form-item>

        <el-form-item label="管理状态">
          <el-input style="width: 400px;" placeholder="例如: 在用、预留等" v-model="reserve_ip_option.admin_status" clearable></el-input>
        </el-form-item>

        <el-form-item label="描述">
          <el-input
            type="textarea"
            :rows="3"
            resize="none"
            style="width: 400px;"
            placeholder="请输入描述信息"
            v-model="reserve_ip_option.comment">
          </el-input>
        </el-form-item>

        <el-form-item>
          <el-button type="primary" @click="addReserveIp">确认</el-button>
          <el-button @click="dialog_add_reserve_ip=false">取消</el-button>
        </el-form-item>
      </el-form>
    </el-dialog>

    <!-- 分配子网段对话框 -->
    <el-dialog title="分配子网段" :visible.sync="dialog_allocate_subnet" width="90%" :close-on-click-modal="false">
      <!-- 第一步：输入分配参数 -->
      <div v-if="!allocate_subnets.length" style="padding: 20px;">
        <el-alert
          title="当前网段信息"
          type="info"
          :closable="false"
          style="margin-bottom: 20px;">
          <div style="font-size: 14px; line-height: 1.8;">
            <div><strong>父网段：</strong>{{ click_node_info.ip }}/{{ click_node_info.mask }}</div>
            <div><strong>IP范围：</strong>{{ intToIp(click_node_info.start_ip) }} - {{ intToIp(click_node_info.end_ip) }}</div>
            <div><strong>总IP数：</strong>{{ click_node_info.end_ip - click_node_info.start_ip + 1 }} 个</div>
            <div v-if="allocated_children_count"><strong>已有子网段：</strong>{{ allocated_children_count }} 个</div>
          </div>
        </el-alert>

        <el-form :model="allocate_params" size="medium" label-width="140px" style="max-width: 600px;">
          <el-form-item label="子网掩码长度">
            <el-select v-model="allocate_params.target_mask" placeholder="请选择掩码长度" style="width: 300px;">
              <el-option
                v-for="mask in available_masks"
                :key="mask"
                :label="`/${mask} (每个网段 ${Math.pow(2, 32 - mask)} 个IP)`"
                :value="mask">
              </el-option>
            </el-select>
          </el-form-item>

          <el-form-item label="起始IP地址">
            <el-input
              v-model="allocate_params.start_position"
              placeholder="可选，不填则从网段起始位置分配"
              style="width: 300px;"
              clearable>
            </el-input>
            <div style="color: #909399; font-size: 12px; margin-top: 5px;">
              指定从哪个IP地址开始分配（例如：{{ intToIp(click_node_info.start_ip) }}）
            </div>
          </el-form-item>

          <el-form-item label="分配数量">
            <el-input-number
              v-model="allocate_params.count"
              :min="1"
              :max="10"
              style="width: 300px;"
              placeholder="最多10个">
            </el-input-number>
            <div style="color: #909399; font-size: 12px; margin-top: 5px;">最多一次性分配10个子网段</div>
          </el-form-item>

          <el-form-item>
            <el-button type="primary" @click="calculateSubnets" icon="el-icon-s-operation">计算可分配网段</el-button>
            <el-button @click="dialog_allocate_subnet=false">取消</el-button>
          </el-form-item>
        </el-form>
      </div>

      <!-- 第二步：展示并编辑分配结果 -->
      <div v-else style="padding: 10px;">
        <el-alert
          :title="`找到 ${allocate_subnets.length} 个可分配的连续网段`"
          type="success"
          :closable="false"
          style="margin-bottom: 15px;">
          <div style="font-size: 12px; color: #67C23A;">
            可以根据需要编辑各网段的属性，然后提交创建
          </div>
        </el-alert>

        <el-table
          :data="allocate_subnets"
          border
          stripe
          style="width: 100%"
          :header-cell-style="{background: '#F5F7FA', color: '#606266', fontWeight: '600'}">
          <el-table-column type="index" label="序号" width="60" align="center"></el-table-column>

          <el-table-column label="网段" width="150" align="center">
            <template slot-scope="scope">
              <span style="color: #409EFF; font-weight: 600;">{{ scope.row.ip }}/{{ scope.row.mask }}</span>
            </template>
          </el-table-column>

          <el-table-column label="IP范围" width="280">
            <template slot-scope="scope">
              <div style="font-size: 12px;">
                {{ intToIp(scope.row.start_ip) }} - {{ intToIp(scope.row.end_ip) }}
                <el-tag size="mini" type="info" style="margin-left: 5px;">
                  {{ scope.row.end_ip - scope.row.start_ip + 1 }} 个IP
                </el-tag>
              </div>
            </template>
          </el-table-column>

          <el-table-column label="网关" width="140">
            <template slot-scope="scope">
              <el-input v-model="scope.row.gateway" size="mini" placeholder="可选"></el-input>
            </template>
          </el-table-column>

          <el-table-column label="区域" width="120">
            <template slot-scope="scope">
              <el-input v-model="scope.row.location" size="mini"></el-input>
            </template>
          </el-table-column>

          <el-table-column label="运营商" width="120">
            <template slot-scope="scope">
              <el-select v-model="scope.row.isp" size="mini" placeholder="选择" clearable>
                <el-option v-for="item in isp_options" :key="item" :label="item" :value="item"></el-option>
              </el-select>
            </template>
          </el-table-column>

          <el-table-column label="用途" width="140">
            <template slot-scope="scope">
              <el-input v-model="scope.row.role" size="mini"></el-input>
            </template>
          </el-table-column>

          <el-table-column label="业务标签" width="120">
            <template slot-scope="scope">
              <el-input v-model="scope.row.label" size="mini"></el-input>
            </template>
          </el-table-column>

          <el-table-column label="状态" width="110">
            <template slot-scope="scope">
              <el-select v-model="scope.row.status" size="mini">
                <el-option v-for="(item, key) in address_status_options" :key="key" :label="item" :value="key"></el-option>
              </el-select>
            </template>
          </el-table-column>

          <el-table-column label="描述" width="160">
            <template slot-scope="scope">
              <el-input v-model="scope.row.comment" size="mini" placeholder="可选"></el-input>
            </template>
          </el-table-column>

          <el-table-column label="管理员" width="120">
            <template slot-scope="scope">
              <el-input v-model="scope.row.manage_user" size="mini"></el-input>
            </template>
          </el-table-column>

          <el-table-column label="操作" width="100" align="center">
            <template slot-scope="scope">
              <el-button
                type="danger"
                size="mini"
                icon="el-icon-delete"
                circle
                @click="removeAllocateSubnet(scope.$index)">
              </el-button>
            </template>
          </el-table-column>
        </el-table>

        <div style="margin-top: 20px; text-align: right;">
          <el-button @click="resetAllocate" icon="el-icon-refresh-left">重新计算</el-button>
          <el-button type="primary" @click="submitAllocateSubnets" icon="el-icon-check">提交创建 ({{ allocate_subnets.length }}个)</el-button>
        </div>
      </div>
    </el-dialog>
  </div>
</template>

<script>
import ipam_api from "@/api/mapis/ipam_interface.js"

export default {
  data() {
    return {
      net_data: [],
      default_expand: [],
      tree_loading: false,  // 树形图加载状态

      // IP地址搜索
      searchIpAddress: '',
      searchResultText: '',
      searchResultColor: '',
      searchResultIcon: '',

      // 新增网段配置
      dialog_view_cfg: false,
      address_view_option: {},
      isp_options: ["静态三线", "BGP", "电信", "移动", "联通", "阿里云", "海外线路", "IPv6出口", "私有"],
      address_status_options: {
        "1": "使用中",
        "2": "已废弃",
        "3": "空闲"
      },

      // 修改网段信息
      dialog_view_cfg_update: false,

      // 新增保留IP
      dialog_add_reserve_ip: false,
      reserve_ip_option: {},

      // 当前选中节点
      click_node_info: {},

      // IP地址过滤
      filter_address_flag: false,
      ipam_address_data: [],
      ipam_address_data_show: [],
      ipam_address_data_page: [],
      ipam_address_total: 0,

      // 分页
      currentPage: 1,
      pageSize: 100,

      // 分配子网段
      dialog_allocate_subnet: false,
      allocate_params: {
        target_mask: null,
        count: 1,
        start_position: ''
      },
      available_masks: [],
      allocate_subnets: [],

      // 批量删除网段
      selectedNetworks: [],
      batchDeleteMode: false,

      // 网段树文件夹
      click_folder_info: null,   // 当前点击的文件夹
      folderSelected: [],
      folder_list: [],
      dialog_folder_manage: false,
      dialog_folder_form: false,
      folder_form: {},
      dialog_move_folder: false,
      move_folder_target: null,
      move_folder_nets: [],
      move_folder_skip: 0
    }
  },

  mounted() {
    this.getTreeNode()
  },

  computed: {
    // 真实子网段数量，不包含 is_gap 未登记占位节点
    allocated_children_count() {
      const children = this.click_node_info.children || []
      return children.filter(c => !c.is_gap).length
    }
  },

  methods: {
    // IP地址搜索处理
    handleSearchIp() {
      if (!this.searchIpAddress) {
        this.clearSearchIp()
        return
      }
    },

    // 清空搜索
    clearSearchIp() {
      this.searchResultText = ''
      this.searchResultColor = ''
      this.searchResultIcon = ''
      if (this.$refs.ipTree) {
        this.$refs.ipTree.filter('')
      }
    },

    // 搜索并定位IP
    searchAndLocateIp() {
      if (!this.searchIpAddress || !this.searchIpAddress.trim()) {
        this.$message({
          type: 'warning',
          message: '请输入要搜索的IP地址'
        })
        return
      }

      const searchIp = this.searchIpAddress.trim()

      // 验证IP地址格式
      if (!/^(\d+\.){3}\d+$/.test(searchIp)) {
        this.searchResultText = 'IP地址格式不正确'
        this.searchResultColor = '#F56C6C'
        this.searchResultIcon = 'el-icon-warning'
        return
      }

      // 将IP转换为整数用于范围判断
      const searchIpInt = this.ipToInt(searchIp)

      // 递归查找包含该IP的网段
      const findNodeByIp = (nodes, parentPath = []) => {
        for (let node of nodes) {
          const nodePath = [...parentPath, node.id]

          // 文件夹没有地址范围，直接往下层找
          if (node.is_group) {
            const groupResult = findNodeByIp(node.children || [], nodePath)
            if (groupResult) {
              return groupResult
            }
            continue
          }

          // start_ip和end_ip是字符串类型的整数，需要转换为数字进行比较
          const nodeStartIp = Number(node.start_ip)
          const nodeEndIp = Number(node.end_ip)

          // 判断IP是否在当前网段范围内
          if (searchIpInt >= nodeStartIp && searchIpInt <= nodeEndIp) {
            // 如果有子节点，继续在子节点中查找更精确的匹配
            if (node.children && node.children.length > 0) {
              const childResult = findNodeByIp(node.children, nodePath)
              if (childResult) {
                return childResult
              }
            }

            // 返回当前节点和路径
            return {
              node: node,
              path: nodePath
            }
          }
        }
        return null
      }

      const result = findNodeByIp(this.net_data)

      if (result) {
        // 展开父节点路径
        this.default_expand = result.path

        // 高亮并选中节点
        this.$nextTick(() => {
          if (this.$refs.ipTree) {
            this.$refs.ipTree.setCurrentKey(result.node.id)
          }

          // 触发节点点击事件，显示详细信息
          this.show_node(result.node)

          // 显示成功提示
          this.searchResultText = `已定位到网段: ${result.node.ip}/${result.node.mask}`
          this.searchResultColor = '#67C23A'
          this.searchResultIcon = 'el-icon-success'
        })
      } else {
        this.searchResultText = `未找到包含 ${searchIp} 的网段`
        this.searchResultColor = '#E6A23C'
        this.searchResultIcon = 'el-icon-info'
      }
    },

    // 树节点过滤方法
    filterNode(value, data) {
      if (!value) return true
      return data.ip.indexOf(value) !== -1
    },

    // 把未登记占位网段登记为正式网段：带入新增网段对话框
    registerGapNode(node) {
      this.address_view_option = {
        netaddr: `${node.ip}/${node.mask}`,
        start_ip: this.intToIp(node.start_ip),
        end_ip: this.intToIp(node.end_ip)
      }
      this.dialog_view_cfg = true
    },

    // 点击树节点
    show_node(node, treeNode) {
      console.log("点击了====", node)
      if (node.is_group) {
        // 文件夹：清掉网段详情，右侧展示文件夹内网段
        this.click_node_info = {}
        this.click_folder_info = node
        this.folderSelected = []
        if (treeNode) {
          treeNode.expanded = true
        }
        return
      }
      this.click_folder_info = null
      this.click_node_info = node
      this.filter_address_flag = false
      let that = this

      if (node.is_gap) {
        // 未登记占位节点：不是真实网段记录，不查IP列表
        return
      }

      if (this.click_node_info.children && this.click_node_info.children.length > 0) {
        console.log("展示子网段")
      } else {
        // 查询IP地址列表
        let post_data = {}
        post_data["start_ip"] = this.click_node_info["start_ip"]
        post_data["end_ip"] = this.click_node_info["end_ip"]
        this.ipam_address_data = []

        ipam_api.getIpamAddressList(post_data, {}).then(function(response) {
          if (response.data.code === 0 && response.data.data) {
            // 只存储已使用的IP地址
            that.ipam_address_data = response.data.data || []
            that.tran_status_address(false)
            that.$message({
              type: 'success',
              message: '查询成功'
            })
          } else {
            that.$message({
              type: 'error',
              message: '查询失败，请重试'
            })
          }
        }).catch(function(error) {
          console.log(error)
          that.$message({
            type: 'error',
            message: '查询失败，请重试'
          })
        })
      }
    },

    // 切换IP地址显示状态
    tran_status_address(val) {
      if (val) {
        // 仅显示已使用：直接使用数据库返回的数据
        this.ipam_address_data_show = this.ipam_address_data
        this.ipam_address_total = this.ipam_address_data.length
      } else {
        // 显示所有：已使用+未使用
        const startIp = parseInt(this.click_node_info["start_ip"])
        const endIp = parseInt(this.click_node_info["end_ip"])
        const totalIps = endIp - startIp + 1  // 包含起始和结束IP
        this.ipam_address_total = totalIps
        this.ipam_address_data_show = null // 标记为显示所有模式
      }

      this.currentPage = 1
      this.updatePageData()
    },

    // 更新当前页数据
    updatePageData() {
      if (this.ipam_address_data_show !== null) {
        // 仅已使用模式：直接分页
        const start = (this.currentPage - 1) * this.pageSize
        const end = start + this.pageSize
        this.ipam_address_data_page = this.ipam_address_data_show.slice(start, end)
      } else {
        // 显示所有模式：按需生成当前页的所有IP（已使用+未使用）
        const startIp = parseInt(this.click_node_info["start_ip"])
        const endIp = parseInt(this.click_node_info["end_ip"])

        // 构建已使用IP的映射表，方便快速查找
        const usedIpMap = {}
        this.ipam_address_data.forEach(item => {
          usedIpMap[parseInt(item.ip_deci)] = item
        })

        const pageData = []
        const skipCount = (this.currentPage - 1) * this.pageSize
        const startIndex = startIp + skipCount
        const endIndex = Math.min(startIndex + this.pageSize, endIp + 1)

        // 生成当前页的IP列表
        for (let i = startIndex; i < endIndex; i++) {
          if (usedIpMap[i]) {
            // 已使用的IP，使用数据库中的数据
            pageData.push(usedIpMap[i])
          } else {
            // 未使用的IP，生成空记录
            pageData.push({
              "ip_deci": i,
              "ip_addr": this.intToIp(i),
              "collect_type": "",
              "admin_status": "",
              "comment": "",
              "update_time": ""
            })
          }
        }

        this.ipam_address_data_page = pageData
      }
    },

    // 每页显示数量变化
    handleSizeChange(val) {
      this.pageSize = val
      this.currentPage = 1
      this.updatePageData()
    },

    // 当前页变化
    handleCurrentChange(val) {
      this.currentPage = val
      this.updatePageData()
    },

    // 获取树形结构数据
    getTreeNode() {
      let post_data = {}
      let that = this
      this.net_data = []
      this.tree_loading = true  // 开始加载
      // console.log('开始加载，tree_loading:', this.tree_loading)

      ipam_api.getNetworkAddressTree(post_data, {}).then(function(response) {
        // console.log('接口返回:', response.data)
        if (response.data.code === 0) {
          that.net_data = response.data.data || []
          // console.log('设置数据，条数:', that.net_data.length)
          // 刷新后重新指向当前文件夹，文件夹已不存在则关闭详情
          if (that.click_folder_info) {
            const folderId = that.click_folder_info.id
            that.click_folder_info = that.net_data.find(n => n.is_group && n.id === folderId) || null
            that.folderSelected = []
          }
        } else {
          that.$message({
            type: 'error',
            message: '查询失败，请重试'
          })
        }
      }).catch(function(error) {
        // console.log(error)
        that.$message({
          type: 'error',
          message: '查询失败，请重试'
        })
      }).finally(function() {
        that.tree_loading = false  // 加载完成
        // console.log('加载完成，tree_loading:', that.tree_loading)
      })
    },

    // 删除网段
    del_address(info) {
      // console.log("删除网段====", JSON.stringify(info))

      this.$confirm('此操作将删除该记录, 是否继续?', '提示', {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      }).then(() => {
        let post_data = {}
        post_data["ip"] = info["ip"]
        post_data["mask"] = info["mask"]

        let that = this
        ipam_api.deleteNetworkAddress(post_data, {}).then(function(response) {
          if (response.data.code === 0) {
            that.$message({
              type: 'success',
              message: '删除成功'
            })
            that.getTreeNode()
            that.click_node_info = {}
          } else {
            that.$message({
              type: 'error',
              message: '删除失败，请重试'
            })
          }
        }).catch(function(error) {
          // console.log(error)
          that.$message({
            type: 'error',
            message: '删除失败，请重试'
          })
        })
      }).catch((e) => {
        console.log(e)
      })
    },

    // 修改网段
    updateAddress() {
      // console.log("修改网段====", JSON.stringify(this.address_view_option))
      let that = this
      let post_data = {}

      post_data["ip"] = this.address_view_option["ip"]
      post_data["mask"] = this.address_view_option["mask"]
      post_data["gateway"] = this.address_view_option["gateway"]
      post_data["status"] = this.address_view_option["status"]
      post_data["location"] = this.address_view_option["location"]
      post_data["isp"] = this.address_view_option["isp"]
      post_data["role"] = this.address_view_option["role"]
      post_data["label"] = this.address_view_option["label"]
      post_data["comment"] = this.address_view_option["comment"]
      post_data["manage_user"] = this.address_view_option["manage_user"]

      ipam_api.updateNetworkAddress(post_data, {}).then(function(response) {
        if (response.data.code === 0) {
          that.dialog_view_cfg_update = false
          that.getTreeNode()
          that.$message({
            type: 'success',
            message: '修改成功'
          })
        } else {
          that.$message({
            type: 'error',
            message: '修改失败，请重试'
          })
        }
      }).catch(function(error) {
        console.log(error)
        that.$message({
          type: 'error',
          message: '修改失败，请重试'
        })
      })
    },

    // 新增网段
    createAddress() {
      // console.log("新增网段====", JSON.stringify(this.address_view_option))
      let that = this
      let post_data = {}
      let adds = this.address_view_option.netaddr.split("/")

      post_data["ip"] = adds[0]
      post_data["mask"] = adds[1]
      post_data["gateway"] = this.address_view_option["gateway"] || ""
      post_data["status"] = this.address_view_option["status"] || "1"
      post_data["location"] = this.address_view_option["location"] || ""
      post_data["isp"] = this.address_view_option["isp"] || ""
      post_data["role"] = this.address_view_option["role"] || ""
      post_data["label"] = this.address_view_option["label"] || ""
      post_data["comment"] = this.address_view_option["comment"] || ""
      post_data["manage_user"] = this.address_view_option["manage_user"] || ""

      // console.log("提交数据====", JSON.stringify(post_data))
      ipam_api.addNetworkAddress(post_data, {}).then(function(response) {
        if (response.data.code === 0) {
          that.dialog_view_cfg = false
          that.getTreeNode()
          that.$message({
            type: 'success',
            message: '添加成功'
          })
        } else {
          that.$message({
            type: 'error',
            message: '添加失败，请重试'
          })
        }
      }).catch(function(error) {
        console.log(error)
        that.$message({
          type: 'error',
          message: '添加失败，请重试'
        })
      })
    },

    // 计算网段范围
    cal_ip_address(net_addr) {
      // console.log("计算网段范围====", net_addr)
      if (/(\d+\.){3}\d+\/\d+/.test(net_addr)) {
        this.address_view_option.netaddr = this.address_view_option.netaddr.replace(/^\s*|\s*$/g, "")
        let net_array = net_addr.split("/")
        let ip = net_array[0]
        let mask_str = net_array[1]

        let mask_array = this.getMask(parseInt(mask_str)).split(".")
        let re_mask_array = this.getReMask(parseInt(mask_str)).split(".")

        let start_ip = ip.split(".").reduce(function(new_ip, item, idx) {
          if (idx == 0) {
            return "" + new_ip + (item & mask_array[idx])
          } else {
            return new_ip + "." + (item & mask_array[idx])
          }
        }, "")

        let end_ip = start_ip.split(".").reduce(function(new_ip, item, idx) {
          if (idx == 0) {
            return "" + new_ip + (item ^ re_mask_array[idx])
          } else {
            return new_ip + "." + (item ^ re_mask_array[idx])
          }
        }, "")

        this.address_view_option.start_ip = start_ip
        this.address_view_option.end_ip = end_ip
        // console.log(start_ip, end_ip)

        let cal_ip = start_ip + "/" + mask_str
        if (this.address_view_option.netaddr != cal_ip) {
          this.address_view_option.netaddr = cal_ip
          this.$message({
            type: 'info',
            message: '网段已规范化为: ' + cal_ip
          })
        }
        this.$forceUpdate()
      }
    },

    // 获取子网掩码
    getMask(leng) {
      if (leng >= 0 && leng <= 32) {
        return ('1'.repeat(leng) + '0'.repeat(32 - leng)).match(/.{1,8}/g).map(function(s) {
          return parseInt(s, 2)
        }).join('.')
      }
    },

    // 获取反向掩码
    getReMask(leng) {
      if (leng >= 0 && leng <= 32) {
        return ('0'.repeat(leng) + '1'.repeat(32 - leng)).match(/.{1,8}/g).map(function(s) {
          return parseInt(s, 2)
        }).join('.')
      }
    },

    // 整数转IP
    intToIp(INT) {
      INT = parseInt(INT)
      if (INT < 0 || INT > 0xFFFFFFFF) {
        return "0.0.0.0"
      }
      return (INT >>> 24) + "." + (INT >> 16 & 0xFF) + "." + (INT >> 8 & 0xFF) + "." + (INT & 0xFF)
    },

    // IP转整数
    ipToInt(ip) {
      const parts = ip.split('.')
      return ((parseInt(parts[0]) << 24) >>> 0) + (parseInt(parts[1]) << 16) + (parseInt(parts[2]) << 8) + parseInt(parts[3])
    },

    // 新增保留IP
    addReserveIp() {
      // console.log("新增保留IP====", JSON.stringify(this.reserve_ip_option))

      if (!this.reserve_ip_option.ip_addr) {
        this.$message({
          type: 'warning',
          message: 'IP地址不能为空'
        })
        return
      }

      // 验证IP地址格式
      if (!/^(\d+\.){3}\d+$/.test(this.reserve_ip_option.ip_addr)) {
        this.$message({
          type: 'warning',
          message: 'IP地址格式不正确'
        })
        return
      }

      let that = this
      let post_data = {}
      post_data["data_list"] = [{
        "ip_deci": this.ipToInt(this.reserve_ip_option.ip_addr),
        "ip_addr": this.reserve_ip_option.ip_addr,
        "collect_type": this.reserve_ip_option.collect_type || "手动保留",
        "admin_status": this.reserve_ip_option.admin_status || "",
        "comment": this.reserve_ip_option.comment || ""
      }]

      ipam_api.batchAddIpamAddress(post_data, {}).then(function(response) {
        if (response.data.code === 0) {
          that.dialog_add_reserve_ip = false
          that.reserve_ip_option = {}
          // 刷新当前节点的IP列表
          if (Object.keys(that.click_node_info).length > 0) {
            that.show_node(that.click_node_info)
          }
          that.$message({
            type: 'success',
            message: '添加成功'
          })
        } else {
          that.$message({
            type: 'error',
            message: response.data.message || '添加失败，请重试'
          })
        }
      }).catch(function(error) {
        console.log(error)
        that.$message({
          type: 'error',
          message: '添加失败，请重试'
        })
      })
    },

    // 格式化日期
    formatDate: function(value) {
      if (!value) return ""
      let date = new Date(value)
      let y = date.getFullYear()
      let MM = date.getMonth() + 1
      MM = MM < 10 ? ('0' + MM) : MM
      let d = date.getDate()
      d = d < 10 ? ('0' + d) : d
      let h = date.getHours()
      h = h < 10 ? ('0' + h) : h
      let m = date.getMinutes()
      let s = date.getSeconds()
      m = m < 10 ? ('0' + m) : m
      s = s < 10 ? ('0' + s) : s
      return y + '-' + MM + '-' + d + ' ' + h + ':' + m + ':' + s
    },

    // 根据使用率获取进度条颜色
    getProgressColor(used_per) {
      const percent = parseFloat(used_per) || 0
      if (percent < 50) {
        return '#67C23A'
      } else if (percent < 80) {
        return '#E6A23C'
      } else {
        return '#F56C6C'
      }
    },

    // 删除IP地址
    deleteIpAddress(row) {
      this.$confirm('确认删除该IP地址吗？', '提示', {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      }).then(() => {
        let that = this
        let post_data = {
          "ip_deci": row.ip_deci
        }

        ipam_api.deleteIpamAddress(post_data, {}).then(function(response) {
          if (response.data.code === 0) {
            that.$message({
              type: 'success',
              message: '删除成功'
            })
            // 刷新当前节点的IP列表
            if (Object.keys(that.click_node_info).length > 0) {
              that.show_node(that.click_node_info)
            }
          } else {
            that.$message({
              type: 'error',
              message: response.data.message || '删除失败，请重试'
            })
          }
        }).catch(function(error) {
          console.log(error)
          that.$message({
            type: 'error',
            message: '删除失败，请重试'
          })
        })
      }).catch(() => {
        // 取消删除
      })
    },

    // 打开分配子网段对话框
    openAllocateDialog() {
      // 验证当前网段掩码长度
      const currentMask = parseInt(this.click_node_info.mask)
      if (currentMask >= 30) {
        this.$message({
          type: 'warning',
          message: '当前网段掩码长度已达到/30或更大，无法继续分配子网段'
        })
        return
      }

      // 生成可选的掩码长度（从当前掩码+1到30）
      this.available_masks = []
      for (let i = currentMask + 1; i <= 30; i++) {
        this.available_masks.push(i)
      }

      // 重置参数
      this.allocate_params = {
        target_mask: currentMask + 1,
        count: 1,
        start_position: ''
      }
      this.allocate_subnets = []
      this.dialog_allocate_subnet = true
    },

    // 计算可分配的子网段
    calculateSubnets() {
      if (!this.allocate_params.target_mask) {
        this.$message({
          type: 'warning',
          message: '请选择子网掩码长度'
        })
        return
      }

      if (!this.allocate_params.count || this.allocate_params.count < 1 || this.allocate_params.count > 10) {
        this.$message({
          type: 'warning',
          message: '分配数量必须在1-10之间'
        })
        return
      }

      const targetMask = parseInt(this.allocate_params.target_mask)
      const count = parseInt(this.allocate_params.count)
      const parentStartIp = parseInt(this.click_node_info.start_ip)
      const parentEndIp = parseInt(this.click_node_info.end_ip)

      // 计算子网段大小
      const subnetSize = Math.pow(2, 32 - targetMask)

      // 确定起始位置
      let startIP = parentStartIp
      if (this.allocate_params.start_position && this.allocate_params.start_position.trim()) {
        // 验证起始IP格式
        const startIpStr = this.allocate_params.start_position.trim()
        if (!/^(\d+\.){3}\d+$/.test(startIpStr)) {
          this.$message({
            type: 'warning',
            message: '起始IP地址格式不正确'
          })
          return
        }

        const specifiedStartIp = this.ipToInt(startIpStr)

        // 验证起始IP是否在父网段范围内
        if (specifiedStartIp < parentStartIp || specifiedStartIp > parentEndIp) {
          this.$message({
            type: 'warning',
            message: `起始IP必须在父网段范围内 (${this.intToIp(parentStartIp)} - ${this.intToIp(parentEndIp)})`
          })
          return
        }

        startIP = specifiedStartIp
      }

      // 获取已占用的IP段（跳过 is_gap 占位节点，它们代表的是未登记空间）
      const occupiedRanges = []
      if (this.click_node_info.children && this.click_node_info.children.length > 0) {
        this.click_node_info.children.forEach(child => {
          if (child.is_gap) return
          occupiedRanges.push({
            start: parseInt(child.start_ip),
            end: parseInt(child.end_ip)
          })
        })
      }

      // 从指定位置开始，寻找连续的可用空间
      const availableSubnets = []
      let currentIP = startIP

      // 确保起始位置对齐到子网边界
      const alignmentBase = parentStartIp
      const offset = (currentIP - alignmentBase) % subnetSize
      if (offset !== 0) {
        currentIP += (subnetSize - offset)
      }

      while (currentIP + subnetSize - 1 <= parentEndIp && availableSubnets.length < count) {
        const subnetEnd = currentIP + subnetSize - 1

        // 检查是否与已有网段冲突
        let isConflict = false
        for (let range of occupiedRanges) {
          if (!(subnetEnd < range.start || currentIP > range.end)) {
            isConflict = true
            break
          }
        }

        if (!isConflict) {
          // 计算网络地址
          const networkIp = this.intToIp(currentIP)

          availableSubnets.push({
            ip: networkIp,
            mask: targetMask,
            start_ip: currentIP,
            end_ip: subnetEnd,
            // 继承父网段的字段
            gateway: this.click_node_info.gateway || '',
            location: this.click_node_info.location || '',
            isp: this.click_node_info.isp || '',
            role: this.click_node_info.role || '',
            label: this.click_node_info.label || '',
            status: this.click_node_info.status || '1',
            comment: '',
            manage_user: this.click_node_info.manage_user || ''
          })
        }

        // 移动到下一个子网位置
        currentIP += subnetSize
      }

      if (availableSubnets.length === 0) {
        this.$message({
          type: 'warning',
          message: '从指定位置未找到可分配的连续网段，请尝试减少分配数量、选择更大的掩码长度或更改起始位置'
        })
        return
      }

      if (availableSubnets.length < count) {
        this.$message({
          type: 'warning',
          message: `从指定位置仅找到 ${availableSubnets.length} 个可分配网段，少于请求的 ${count} 个`
        })
      }

      this.allocate_subnets = availableSubnets
    },

    // 移除分配列表中的某个网段
    removeAllocateSubnet(index) {
      this.$confirm('确认删除这个待分配的网段吗？', '提示', {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      }).then(() => {
        this.allocate_subnets.splice(index, 1)
        if (this.allocate_subnets.length === 0) {
          this.$message({
            type: 'info',
            message: '已清空分配列表'
          })
        }
      }).catch(() => {})
    },

    // 重新计算
    resetAllocate() {
      this.allocate_subnets = []
    },

    // 提交创建子网段
    submitAllocateSubnets() {
      if (this.allocate_subnets.length === 0) {
        this.$message({
          type: 'warning',
          message: '没有需要创建的网段'
        })
        return
      }

      this.$confirm(`确认创建 ${this.allocate_subnets.length} 个子网段吗？`, '提示', {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      }).then(() => {
        // 构建提交数据
        const submitData = this.allocate_subnets.map(subnet => {
          return {
            ip: subnet.ip,
            mask: subnet.mask.toString(),
            gateway: subnet.gateway,
            status: subnet.status,
            location: subnet.location,
            isp: subnet.isp,
            role: subnet.role,
            label: subnet.label,
            comment: subnet.comment,
            manage_user: subnet.manage_user
          }
        })

        // 打印提交内容
        console.log('==========批量创建网段提交数据==========')
        console.log('提交数量：', submitData.length)
        console.log('详细数据：', JSON.stringify(submitData, null, 2))
        console.log('========================================')

        // 显示加载提示
        const loading = this.$loading({
          lock: true,
          text: `正在创建 ${submitData.length} 个网段...`,
          spinner: 'el-icon-loading',
          background: 'rgba(0, 0, 0, 0.7)'
        })

        // 调用批量创建接口
        const that = this
        ipam_api.batchAddNetworkAddress({ networks: submitData }, {})
          .then(response => {
            loading.close()

            if (response.data.code === 0) {
              const result = response.data.data

              // 全部成功
              that.$message({
                type: 'success',
                message: result.message,
                duration: 3000
              })

              // 创建成功后刷新树并关闭对话框
              that.dialog_allocate_subnet = false
              that.allocate_subnets = []
              that.getTreeNode()
            } else {
              // 失败情况，显示详细信息
              const result = response.data.data
              let errorMessage = result.message

              if (result.failed_items && result.failed_items.length > 0) {
                errorMessage += '\n\n失败详情:\n' +
                  result.failed_items.map(item => `${item.ip}/${item.mask}: ${item.error}`).join('\n')
              }

              that.$alert(errorMessage, '批量创建失败', {
                type: 'error',
                confirmButtonText: '确定'
              })
            }
          })
          .catch(error => {
            loading.close()
            console.error('批量创建网段异常：', error)
            that.$message({
              type: 'error',
              message: '批量创建失败，请重试',
              duration: 3000
            })
          })
      }).catch(() => {})
    },

    // 进入批量删除模式
    enterBatchDeleteMode() {
      this.batchDeleteMode = true
      this.selectedNetworks = []
      this.$message({
        type: 'info',
        message: '请在左侧网段树中勾选网段，可删除或移入文件夹'
      })
    },

    // 退出批量删除模式
    exitBatchDeleteMode() {
      this.batchDeleteMode = false
      this.selectedNetworks = []
      if (this.$refs.ipTree) {
        this.$refs.ipTree.setCheckedKeys([])
      }
    },

    // 处理树节点勾选变化
    handleCheckChange() {
      if (this.$refs.ipTree) {
        // 文件夹和未登记占位都是虚拟节点，不参与删除/移动
        this.selectedNetworks = this.$refs.ipTree.getCheckedNodes().filter(n => !n.is_group && !n.is_gap)
      }
    },

    // ==================== 网段树文件夹 ====================

    // 查询文件夹列表
    getFolderList() {
      let that = this
      return ipam_api.getFolderList({}, {}).then(function(response) {
        if (response.data.code === 0) {
          that.folder_list = response.data.data || []
        } else {
          that.$message({ type: 'error', message: '查询文件夹失败' })
        }
      }).catch(function(error) {
        console.log(error)
        that.$message({ type: 'error', message: '查询文件夹失败' })
      })
    },

    // 打开文件夹管理
    openFolderManage() {
      this.dialog_folder_manage = true
      this.getFolderList()
    },

    // 打开新建/修改文件夹表单，folder 可以是文件夹列表行，也可以是树上的文件夹节点
    openFolderForm(folder) {
      if (folder) {
        this.folder_form = {
          id: folder.is_group ? folder.folder_id : folder.id,
          name: folder.is_group ? folder.ip : folder.name,
          sort: Number(folder.sort) || 0,
          comment: folder.comment || ''
        }
      } else {
        this.folder_form = { name: '', sort: 0, comment: '' }
      }
      this.dialog_folder_form = true
    },

    // 提交新建/修改文件夹
    submitFolderForm() {
      if (!this.folder_form.name || !this.folder_form.name.trim()) {
        this.$message({ type: 'warning', message: '请输入文件夹名称' })
        return
      }
      const post_data = {
        name: this.folder_form.name.trim(),
        sort: this.folder_form.sort || 0,
        comment: this.folder_form.comment || ''
      }
      let request
      if (this.folder_form.id) {
        post_data.id = this.folder_form.id
        request = ipam_api.updateFolder(post_data, {})
      } else {
        request = ipam_api.addFolder(post_data, {})
      }

      let that = this
      request.then(function(response) {
        if (response.data.code === 0) {
          that.$message({ type: 'success', message: response.data.message || '操作成功' })
          that.dialog_folder_form = false
          that.getFolderList()
          that.getTreeNode()
        } else {
          that.$message({ type: 'error', message: response.data.message || '操作失败' })
        }
      }).catch(function(error) {
        console.log(error)
        that.$message({ type: 'error', message: '操作失败，请重试' })
      })
    },

    // 删除文件夹（网段本身不删除，会回到最外层）
    deleteFolder(folder) {
      const folderId = folder.is_group ? folder.folder_id : folder.id
      const folderName = folder.is_group ? folder.ip : folder.name
      this.$confirm(`确认删除文件夹「${folderName}」吗？文件夹内的网段不会被删除，将回到最外层。`, '提示', {
        confirmButtonText: '确定',
        cancelButtonText: '取消',
        type: 'warning'
      }).then(() => {
        let that = this
        ipam_api.deleteFolder({ id: folderId }, {}).then(function(response) {
          if (response.data.code === 0) {
            that.$message({ type: 'success', message: '删除成功' })
            that.getFolderList()
            that.getTreeNode()
          } else {
            that.$message({ type: 'error', message: '删除失败，请重试' })
          }
        }).catch(function(error) {
          console.log(error)
          that.$message({ type: 'error', message: '删除失败，请重试' })
        })
      }).catch(() => {})
    },

    // 打开移入文件夹对话框：只放行最外层网段（树的第一层，或已在某个文件夹下的网段）
    openMoveToFolder() {
      const tree = this.$refs.ipTree
      const nets = []
      let skip = 0
      this.selectedNetworks.forEach(item => {
        const treeNode = tree.getNode(item.id)
        const isTop = treeNode && (treeNode.level === 1 || (treeNode.parent && treeNode.parent.data && treeNode.parent.data.is_group))
        if (isTop) {
          nets.push(item)
        } else {
          skip++
        }
      })
      if (nets.length === 0) {
        this.$message({ type: 'warning', message: '只能移动最外层网段，当前勾选中没有最外层网段' })
        return
      }
      this.move_folder_nets = nets
      this.move_folder_skip = skip
      this.move_folder_target = null
      this.dialog_move_folder = true
      this.getFolderList()
    },

    // 提交移入文件夹
    submitMoveToFolder() {
      const post_data = {
        folder_id: this.move_folder_target,
        nets: this.move_folder_nets.map(n => ({ ip: n.ip, mask: n.mask }))
      }
      let that = this
      ipam_api.moveToFolder(post_data, {}).then(function(response) {
        if (response.data.code === 0) {
          that.$message({ type: 'success', message: `已移入 ${post_data.nets.length} 个网段` })
          that.dialog_move_folder = false
          that.exitBatchDeleteMode()
          that.getTreeNode()
        } else {
          that.$message({ type: 'error', message: '移入失败，请重试' })
        }
      }).catch(function(error) {
        console.log(error)
        that.$message({ type: 'error', message: '移入失败，请重试' })
      })
    },

    // 从文件夹移出
    removeFromFolder(rows) {
      if (!rows || rows.length === 0) {
        return
      }
      const post_data = { folder_id: "", nets: rows.map(r => ({ ip: r.ip, mask: r.mask })) }
      let that = this
      ipam_api.moveToFolder(post_data, {}).then(function(response) {
        if (response.data.code === 0) {
          that.$message({ type: 'success', message: `已移出 ${rows.length} 个网段` })
          that.getTreeNode()
        } else {
          that.$message({ type: 'error', message: '移出失败，请重试' })
        }
      }).catch(function(error) {
        console.log(error)
        that.$message({ type: 'error', message: '移出失败，请重试' })
      })
    },

    // 从文件夹表格定位到树中的网段
    locateFromFolder(row) {
      const tree = this.$refs.ipTree
      if (this.click_folder_info) {
        this.default_expand = [this.click_folder_info.id]
      }
      this.$nextTick(() => {
        tree.setCurrentKey(row.id)
        this.show_node(row, tree.getNode(row.id))
      })
    },

    // 批量删除网段
    batchDeleteNetworks() {
      if (this.selectedNetworks.length === 0) {
        this.$message({
          type: 'warning',
          message: '请先选择要删除的网段'
        })
        return
      }

      const deleteCount = this.selectedNetworks.length
      const networkList = this.selectedNetworks.map(item => `${item.ip}/${item.mask}`).join('<br/>')

      this.$confirm(
        `确认删除以下 ${deleteCount} 个网段吗？<br/><br/>${networkList}<br/><br/><span style="color: #F56C6C;">注意：删除网段将同时删除该网段下的所有IP地址记录！</span>`,
        '批量删除网段确认',
        {
          confirmButtonText: '确定',
          cancelButtonText: '取消',
          type: 'warning',
          dangerouslyUseHTMLString: true
        }
      ).then(() => {
        const loading = this.$loading({
          lock: true,
          text: `正在删除 ${deleteCount} 个网段...`,
          spinner: 'el-icon-loading',
          background: 'rgba(0, 0, 0, 0.7)'
        })

        const that = this
        const deletePromises = this.selectedNetworks.map(network => {
          return ipam_api.deleteNetworkAddress({
            ip: network.ip,
            mask: network.mask
          }, {})
        })

        Promise.all(deletePromises)
          .then(responses => {
            loading.close()

            // 统计成功和失败的数量
            let successCount = 0
            let failCount = 0
            responses.forEach(response => {
              if (response.data.code === 0) {
                successCount++
              } else {
                failCount++
              }
            })

            if (failCount === 0) {
              that.$message({
                type: 'success',
                message: `成功删除 ${successCount} 个网段`,
                duration: 3000
              })
            } else {
              that.$message({
                type: 'warning',
                message: `删除完成：成功 ${successCount} 个，失败 ${failCount} 个`,
                duration: 3000
              })
            }

            // 退出批量删除模式
            that.exitBatchDeleteMode()

            // 清空当前选中节点
            that.click_node_info = {}

            // 刷新网段树
            that.getTreeNode()
          })
          .catch(error => {
            loading.close()
            console.error('批量删除网段异常：', error)
            that.$message({
              type: 'error',
              message: '批量删除失败，请重试',
              duration: 3000
            })
          })
      }).catch(() => {
        // 取消删除
      })
    }
  }
}
</script>

<style scoped>
.net_address {
  border: solid 1px #add9c0;
  border-collapse: collapse;
}

.net_lb {
  font-weight: bolder;
  text-align: right;
  padding: 6px;
  width: 120px;
}

.net_vl {
  text-align: left;
  padding: 6px;
  border-left: solid 1px lightgray;
  white-space: pre;
}

/* 信息项样式 */
.info-item {
  margin-bottom: 16px;
  padding: 8px 0;
  border-bottom: 1px solid #F0F0F0;
}

.info-item:last-child {
  border-bottom: none;
  margin-bottom: 0;
}

.info-label {
  display: flex;
  align-items: center;
  font-size: 13px;
  color: #909399;
  margin-bottom: 8px;
  font-weight: 500;
}

.info-label i {
  margin-right: 6px;
  color: #409EFF;
}

.info-value {
  font-size: 14px;
  color: #303133;
  padding-left: 20px;
}

/* 树节点样式优化 */
.custom-tree-node {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 14px;
  padding: 4px 8px;
  border-radius: 4px;
  transition: all 0.3s;
}

.custom-tree-node:hover {
  background-color: #F5F7FA;
}

/* 增加树节点的点击区域 */
::v-deep .el-tree-node__content {
  height: 36px;
  padding: 4px 0;
}

/* 当前选中节点高亮 */
::v-deep .el-tree-node.is-current > .el-tree-node__content {
  background-color: #E6F7FF;
  border-left: 3px solid #409EFF;
}

/* 树的整体样式 */
::v-deep .el-tree {
  background-color: #FAFAFA;
  padding: 10px;
  border-radius: 4px;
}

/* 展开/收起图标样式 */
::v-deep .el-tree-node__expand-icon {
  font-size: 16px;
  color: #606266;
}

::v-deep .el-tree-node__expand-icon.is-leaf {
  color: transparent;
}

/* 卡片样式优化 */
::v-deep .el-card {
  border-radius: 8px;
  transition: all 0.3s;
}

::v-deep .el-card__header {
  background-color: #F9FAFB;
  border-bottom: 1px solid #EBEEF5;
  padding: 15px 20px;
}

::v-deep .el-card__body {
  padding: 20px;
}
</style>
