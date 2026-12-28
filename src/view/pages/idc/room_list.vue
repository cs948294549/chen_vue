<template>
  <div class="idc-page">
    <div class="idc-toolbar">
      <div class="idc-title">
        <i class="el-icon-office-building"></i>
        <span>机房列表</span>
        <span class="idc-count">{{ rooms.length }}</span>
      </div>
      <div>
        <el-button size="mini" icon="el-icon-refresh" :loading="loading" @click="loadRooms">刷新</el-button>
        <el-button size="mini" type="primary" icon="el-icon-plus" @click="openRoomDialog()">新建机房</el-button>
      </div>
    </div>

    <el-table :data="rooms" size="small" border v-loading="loading">
      <el-table-column prop="room_code" label="机房编码" width="110">
        <template slot-scope="s"><span class="mono">{{ s.row.room_code }}</span></template>
      </el-table-column>
      <el-table-column prop="room_name" label="机房名称" min-width="140" show-overflow-tooltip></el-table-column>
      <el-table-column prop="location" label="位置 / 地址" min-width="220" show-overflow-tooltip>
        <template slot-scope="s">{{ s.row.location || "--" }}</template>
      </el-table-column>
      <el-table-column prop="provider" label="服务商" width="120" show-overflow-tooltip>
        <template slot-scope="s">{{ s.row.provider || "--" }}</template>
      </el-table-column>
      <el-table-column prop="module_count" label="模块数" width="80" align="center"></el-table-column>
      <el-table-column prop="cabinet_count" label="机柜数" width="80" align="center"></el-table-column>
      <el-table-column label="设备数" width="80" align="center">
        <template slot-scope="s">
          <a class="link-text" @click="goDevices(s.row)">{{ s.row.device_count }}</a>
        </template>
      </el-table-column>
      <el-table-column label="U 位使用率" width="180">
        <template slot-scope="s">
          <el-progress :percentage="s.row.usage_rate || 0" :stroke-width="8" :color="usageColor(s.row.usage_rate)"></el-progress>
          <div class="sub-text">{{ s.row.used_u || 0 }}U / {{ s.row.total_u || 0 }}U</div>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="200" fixed="right">
        <template slot-scope="s">
          <el-button type="text" size="mini" @click="openModuleDrawer(s.row)">模块</el-button>
          <el-button type="text" size="mini" @click="openRoomDialog(s.row)">编辑</el-button>
          <el-button type="text" size="mini" class="danger-btn" @click="removeRoom(s.row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <!-- 新建 / 编辑机房 -->
    <el-dialog :title="roomForm.room_id ? '编辑机房' : '新建机房'" :visible.sync="roomDialogVisible" width="520px" :close-on-click-modal="false">
      <el-form ref="roomForm" :model="roomForm" :rules="roomRules" label-width="100px" size="small">
        <el-form-item label="机房编码" prop="room_code">
          <el-input v-model.trim="roomForm.room_code" placeholder="如 DC07"></el-input>
        </el-form-item>
        <el-form-item label="机房名称" prop="room_name">
          <el-input v-model.trim="roomForm.room_name" placeholder="如 博兴机房"></el-input>
        </el-form-item>
        <el-form-item label="位置 / 地址">
          <el-input v-model.trim="roomForm.location" placeholder="请输入地址"></el-input>
        </el-form-item>
        <el-form-item label="服务商">
          <el-input v-model.trim="roomForm.provider" placeholder="如 世纪互联"></el-input>
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="roomForm.remark" type="textarea" :rows="3"></el-input>
        </el-form-item>
      </el-form>
      <div slot="footer">
        <el-button size="small" @click="roomDialogVisible = false">取消</el-button>
        <el-button size="small" type="primary" :loading="roomSaving" @click="saveRoom">确定</el-button>
      </div>
    </el-dialog>

    <!-- 机房模块管理 -->
    <el-drawer :visible.sync="moduleDrawerVisible" size="78%" :wrapper-closable="false">
      <div slot="title" class="drawer-title">
        <i class="el-icon-folder-opened"></i>
        <span>模块管理 · {{ currentRoom.room_code }} {{ currentRoom.room_name }}</span>
      </div>
      <div class="drawer-content">
        <div class="idc-toolbar">
          <div class="idc-sub-title">模块列表（{{ modules.length }}）</div>
          <div>
            <el-button size="mini" icon="el-icon-refresh" :loading="moduleLoading" @click="loadModules">刷新</el-button>
            <el-button size="mini" type="primary" icon="el-icon-plus" @click="openModuleDialog()">新增模块</el-button>
          </div>
        </div>
        <el-table :data="modules" size="small" border v-loading="moduleLoading">
          <el-table-column prop="module_code" label="模块编码" width="110">
            <template slot-scope="s"><span class="mono">{{ s.row.module_code }}</span></template>
          </el-table-column>
          <el-table-column prop="module_name" label="模块名称" min-width="150" show-overflow-tooltip></el-table-column>
          <el-table-column prop="physical_room" label="所在房间" min-width="150" show-overflow-tooltip>
            <template slot-scope="s">{{ s.row.physical_room || "--" }}</template>
          </el-table-column>
          <el-table-column label="布局" width="100" align="center">
            <template slot-scope="s">{{ s.row.grid_cols }} × {{ s.row.grid_rows }}</template>
          </el-table-column>
          <el-table-column label="排方向" width="100" align="center">
            <template slot-scope="s">
              <el-tag size="mini" :type="s.row.row_axis === 1 ? 'warning' : 'info'">{{ s.row.row_axis === 1 ? "纵向" : "横向" }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="cabinet_count" label="机柜数" width="80" align="center"></el-table-column>
          <el-table-column prop="device_count" label="设备数" width="80" align="center"></el-table-column>
          <el-table-column label="U 位使用率" width="160">
            <template slot-scope="s">
              <el-progress :percentage="s.row.usage_rate || 0" :stroke-width="8" :color="usageColor(s.row.usage_rate)"></el-progress>
              <div class="sub-text">{{ s.row.used_u || 0 }}U / {{ s.row.total_u || 0 }}U</div>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="260" fixed="right">
            <template slot-scope="s">
              <el-button type="text" size="mini" @click="goLayout(s.row)">布局</el-button>
              <el-button type="text" size="mini" @click="goOverview(s.row)">按排查看</el-button>
              <el-button type="text" size="mini" @click="openModuleDialog(s.row)">编辑</el-button>
              <el-button type="text" size="mini" class="danger-btn" @click="removeModule(s.row)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </div>
    </el-drawer>

    <!-- 新增 / 编辑模块 -->
    <el-dialog :title="moduleForm.module_id ? '编辑模块' : '新增模块'" :visible.sync="moduleDialogVisible" width="520px" :close-on-click-modal="false" append-to-body>
      <el-form ref="moduleForm" :model="moduleForm" :rules="moduleRules" label-width="100px" size="small">
        <el-form-item label="模块编码" prop="module_code">
          <el-input v-model.trim="moduleForm.module_code" placeholder="如 2F-4D"></el-input>
        </el-form-item>
        <el-form-item label="模块名称" prop="module_name">
          <el-input v-model.trim="moduleForm.module_name" placeholder="如 2F-4D 模块"></el-input>
        </el-form-item>
        <el-form-item label="所在房间">
          <el-input v-model.trim="moduleForm.physical_room" placeholder="如 2F-4D 机房（含楼层信息）"></el-input>
        </el-form-item>
        <el-form-item label="布局列数" prop="grid_cols">
          <el-input-number v-model="moduleForm.grid_cols" :min="1" :max="100" size="small"></el-input-number>
          <span class="inline-tip">默认 20</span>
        </el-form-item>
        <el-form-item label="布局行数" prop="grid_rows">
          <el-input-number v-model="moduleForm.grid_rows" :min="1" :max="100" size="small"></el-input-number>
          <span class="inline-tip">默认 10</span>
        </el-form-item>
        <el-form-item label="排方向">
          <el-radio-group v-model="moduleForm.row_axis" size="small">
            <el-radio-button :label="0">横向（按网格行分组）</el-radio-button>
            <el-radio-button :label="1">纵向（按网格列分组）</el-radio-button>
          </el-radio-group>
          <div class="inline-tip" style="margin-left: 0">决定按排查看时如何划分「排」：横向按行、纵向按列</div>
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="moduleForm.remark" type="textarea" :rows="3"></el-input>
        </el-form-item>
      </el-form>
      <div slot="footer">
        <el-button size="small" @click="moduleDialogVisible = false">取消</el-button>
        <el-button size="small" type="primary" :loading="moduleSaving" @click="saveModule">确定</el-button>
      </div>
    </el-dialog>
  </div>
</template>

<script>
import idcApi from "@/api/mapis/idc_interface"

const emptyRoom = () => ({ room_id: null, room_code: "", room_name: "", location: "", provider: "", remark: "" })
const emptyModule = roomId => ({
  module_id: null,
  room_id: roomId,
  module_code: "",
  module_name: "",
  physical_room: "",
  grid_cols: 20,
  grid_rows: 10,
  row_axis: 0,
  remark: ""
})

export default {
  name: "IdcRoomList",
  data() {
    return {
      loading: false,
      rooms: [],
      roomDialogVisible: false,
      roomSaving: false,
      roomForm: emptyRoom(),
      roomRules: {
        room_code: [{ required: true, message: "请输入机房编码", trigger: "blur" }],
        room_name: [{ required: true, message: "请输入机房名称", trigger: "blur" }]
      },
      moduleDrawerVisible: false,
      moduleLoading: false,
      modules: [],
      currentRoom: {},
      moduleDialogVisible: false,
      moduleSaving: false,
      moduleForm: emptyModule(null),
      moduleRules: {
        module_code: [{ required: true, message: "请输入模块编码", trigger: "blur" }],
        module_name: [{ required: true, message: "请输入模块名称", trigger: "blur" }],
        grid_cols: [{ required: true, message: "请输入布局列数", trigger: "change" }],
        grid_rows: [{ required: true, message: "请输入布局行数", trigger: "change" }]
      }
    }
  },
  created() {
    this.loadRooms()
  },
  methods: {
    usageColor(rate) {
      if (rate >= 90) return "#f56c6c"
      if (rate >= 70) return "#e6a23c"
      return "#67c23a"
    },
    loadRooms() {
      this.loading = true
      idcApi.roomList().then(list => {
        this.rooms = list || []
      }).catch(err => {
        this.$message.error(err.message || "加载机房列表失败")
      }).finally(() => {
        this.loading = false
      })
    },
    openRoomDialog(row) {
      this.roomForm = row ? Object.assign({}, emptyRoom(), row) : emptyRoom()
      this.roomDialogVisible = true
      this.$nextTick(() => {
        if (this.$refs.roomForm) this.$refs.roomForm.clearValidate()
      })
    },
    saveRoom() {
      this.$refs.roomForm.validate(valid => {
        if (!valid) return
        this.roomSaving = true
        idcApi.roomSave(this.roomForm).then(() => {
          this.$message.success("保存成功")
          this.roomDialogVisible = false
          this.loadRooms()
        }).catch(err => {
          this.$message.error(err.message || "保存失败")
        }).finally(() => {
          this.roomSaving = false
        })
      })
    },
    removeRoom(row) {
      this.$confirm(`确定删除机房「${row.room_code} ${row.room_name}」吗？机房下模块与机柜会一并删除。`, "删除机房", { type: "warning" }).then(() => {
        return idcApi.roomDelete(row.room_id)
      }).then(() => {
        this.$message.success("删除成功")
        this.loadRooms()
      }).catch(err => {
        if (err !== "cancel" && err !== "close") this.$message.error((err && err.message) || "删除失败")
      })
    },
    openModuleDrawer(row) {
      this.currentRoom = Object.assign({}, row)
      this.moduleDrawerVisible = true
      this.loadModules()
    },
    loadModules() {
      if (!this.currentRoom.room_id) return
      this.moduleLoading = true
      idcApi.moduleList({ room_id: this.currentRoom.room_id }).then(list => {
        this.modules = list || []
      }).catch(err => {
        this.$message.error(err.message || "加载模块失败")
      }).finally(() => {
        this.moduleLoading = false
      })
    },
    openModuleDialog(row) {
      this.moduleForm = row ? Object.assign({}, emptyModule(this.currentRoom.room_id), row) : emptyModule(this.currentRoom.room_id)
      this.moduleDialogVisible = true
      this.$nextTick(() => {
        if (this.$refs.moduleForm) this.$refs.moduleForm.clearValidate()
      })
    },
    saveModule() {
      this.$refs.moduleForm.validate(valid => {
        if (!valid) return
        this.moduleSaving = true
        idcApi.moduleSave(this.moduleForm).then(() => {
          this.$message.success("保存成功")
          this.moduleDialogVisible = false
          this.loadModules()
          this.loadRooms()
        }).catch(err => {
          this.$message.error(err.message || "保存失败")
        }).finally(() => {
          this.moduleSaving = false
        })
      })
    },
    removeModule(row) {
      this.$confirm(`确定删除模块「${row.module_code} ${row.module_name}」吗？`, "删除模块", { type: "warning" }).then(() => {
        return idcApi.moduleDelete(row.module_id)
      }).then(() => {
        this.$message.success("删除成功")
        this.loadModules()
        this.loadRooms()
      }).catch(err => {
        if (err !== "cancel" && err !== "close") this.$message.error((err && err.message) || "删除失败")
      })
    },
    goLayout(mod) {
      this.$router.push({ path: "/pages/idc/room_layout", query: { module_id: mod.module_id } })
    },
    goOverview(mod) {
      this.$router.push({ path: "/pages/idc/room_view", query: { module_id: mod.module_id } })
    },
    goDevices(room) {
      this.$router.push({ path: "/pages/idc/device_list", query: { room_id: room.room_id } })
    }
  }
}
</script>

<style scoped>
.idc-page {
  min-height: 100%;
}
.idc-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}
.idc-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  font-weight: 600;
  color: #303133;
}
.idc-count {
  font-size: 12px;
  font-weight: normal;
  color: #909399;
  background: #f4f4f5;
  border-radius: 10px;
  padding: 1px 8px;
}
.idc-sub-title {
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}
.mono {
  font-family: Menlo, Monaco, Consolas, monospace;
}
.sub-text {
  font-size: 11px;
  color: #909399;
  line-height: 1.4;
}
.link-text {
  color: #409eff;
  cursor: pointer;
}
.danger-btn {
  color: #f56c6c;
}
.inline-tip {
  margin-left: 10px;
  font-size: 12px;
  color: #909399;
}
.drawer-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 15px;
  font-weight: 600;
  color: #303133;
}
.drawer-content {
  padding: 0 20px 20px;
}
</style>
