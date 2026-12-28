<template>
  <div class="idc-page">
    <div class="idc-toolbar">
      <div class="idc-title">
        <i class="el-icon-collection"></i>
        <span>设备型号管理</span>
        <span class="idc-count">{{ models.length }}</span>
        <span class="title-tip">型号包含设备类型、机柜内样式与占用 U 数，设备通过型号引用带出</span>
      </div>
      <div>
        <el-button size="mini" icon="el-icon-refresh" :loading="loading" @click="loadModels">刷新</el-button>
        <el-button size="mini" type="primary" icon="el-icon-plus" @click="openDialog()">新增型号</el-button>
      </div>
    </div>

    <el-table :data="models" size="small" border v-loading="loading">
      <el-table-column prop="model_name" label="型号名称" min-width="200" show-overflow-tooltip></el-table-column>
      <el-table-column label="设备类型" width="150" align="center">
        <template slot-scope="s">
          <el-tag size="mini" :type="deviceTypeMeta(s.row.device_type).tag">{{ deviceTypeMeta(s.row.device_type).label }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="机柜内样式" width="140" align="center">
        <template slot-scope="s">
          <span class="style-label">{{ rackStyleMeta(s.row.rack_style).label }}</span>
        </template>
      </el-table-column>
      <el-table-column label="占用 U 数" width="90" align="center">
        <template slot-scope="s">{{ s.row.u_size }}U</template>
      </el-table-column>
      <el-table-column label="额定功率" width="100" align="center">
        <template slot-scope="s">{{ formatPower(s.row.rated_power_w) }}</template>
      </el-table-column>
      <el-table-column label="机柜内预览" width="230">
        <template slot-scope="s">
          <div class="model-preview">
            <RackFront
              :u-height="s.row.u_size"
              :devices="previewDevices(s.row)"
              :row-height="16"
              :show-scale="false"
              :cabinet-color="'#26966c'"
              compact />
          </div>
        </template>
      </el-table-column>
      <el-table-column prop="ref_count" label="引用设备数" width="120" align="center"></el-table-column>
      <el-table-column label="操作" width="180" align="center">
        <template slot-scope="s">
          <el-button type="text" size="mini" @click="openDialog(s.row)">编辑</el-button>
          <el-button type="text" size="mini" class="danger-btn" :disabled="s.row.ref_count > 0" @click="removeModel(s.row)">删除</el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog :title="form.model_id ? '编辑型号' : '新增型号'" :visible.sync="dialogVisible" width="500px" :close-on-click-modal="false">
      <el-form ref="form" :model="form" :rules="rules" label-width="100px" size="small">
        <el-form-item label="型号名称" prop="model_name">
          <el-input v-model.trim="form.model_name" placeholder="如 服务器-8U"></el-input>
        </el-form-item>
        <el-form-item label="设备类型" prop="device_type">
          <el-select v-model="form.device_type" filterable allow-create default-first-option placeholder="选择或输入设备类型" style="width: 100%" @change="handleTypeChange">
            <el-option v-for="t in typeOptions" :key="t.value" :label="`${t.label}（${t.value}）`" :value="t.value"></el-option>
          </el-select>
        </el-form-item>
        <el-form-item label="机柜内样式" prop="rack_style">
          <el-select v-model="form.rack_style" placeholder="选择在机柜中的面板样式" style="width: 100%">
            <el-option v-for="o in rackStyleOptions" :key="o.value" :label="o.label" :value="o.value"></el-option>
          </el-select>
        </el-form-item>
        <el-form-item label="占用 U 数" prop="u_size">
          <el-input-number v-model="form.u_size" :min="1" :max="20" size="small" :disabled="!!form.model_id && form.ref_count > 0"></el-input-number>
          <span class="inline-tip" v-if="form.model_id && form.ref_count > 0">已被 {{ form.ref_count }} 台设备引用，不能修改 U 数</span>
          <span class="inline-tip" v-else>1 ~ 20</span>
        </el-form-item>
        <el-form-item label="额定功率" prop="rated_power_w">
          <el-input-number v-model="form.rated_power_w" :min="0" :max="100000" :step="50" size="small"></el-input-number>
          <span class="inline-tip">W，单台设备额定功率，用于统计机柜是否超电</span>
        </el-form-item>
        <el-form-item label="机柜内预览">
          <div class="dialog-preview">
            <RackFront
              :u-height="form.u_size"
              :devices="dialogPreviewDevices"
              :row-height="22"
              :show-scale="false"
              :cabinet-color="'#26966c'"
              compact />
          </div>
          <div class="inline-tip" style="margin-left: 0; margin-top: 4px">按 {{ form.u_size }}U 高度与所选「{{ rackStyleMeta(form.rack_style).label }}」样式展示机柜内外观</div>
        </el-form-item>
      </el-form>
      <div slot="footer">
        <el-button size="small" @click="dialogVisible = false">取消</el-button>
        <el-button size="small" type="primary" :loading="saving" @click="saveModel">确定</el-button>
      </div>
    </el-dialog>
  </div>
</template>

<script>
import idcApi from "@/api/mapis/idc_interface"
import RackFront from "./components/RackFront.vue"
import { deviceTypeMeta, DEVICE_TYPE_OPTIONS, RACK_STYLE_OPTIONS, rackStyleMeta, defaultRackStyle, formatPower } from "./idc_constants"

const emptyForm = () => ({ model_id: null, model_name: "", device_type: "server", rack_style: "server", u_size: 1, rated_power_w: 0, ref_count: 0 })

export default {
  name: "IdcDeviceModel",
  components: { RackFront },
  data() {
    return {
      loading: false,
      models: [],
      dialogVisible: false,
      saving: false,
      form: emptyForm(),
      typeOptions: DEVICE_TYPE_OPTIONS,
      rackStyleOptions: RACK_STYLE_OPTIONS,
      rules: {
        model_name: [{ required: true, message: "请输入型号名称", trigger: "blur" }],
        device_type: [{ required: true, message: "请选择或输入设备类型", trigger: "change" }],
        rack_style: [{ required: true, message: "请选择机柜内样式", trigger: "change" }],
        u_size: [{ required: true, message: "请输入占用 U 数", trigger: "change" }],
        rated_power_w: [{ required: true, message: "请输入额定功率", trigger: "change" }]
      }
    }
  },
  computed: {
    dialogPreviewDevices() {
      const size = Number(this.form.u_size) || 1
      return [{
        device_id: "preview",
        device_name: this.form.model_name || "型号预览",
        device_type: this.form.device_type || "server",
        rack_style: this.form.rack_style || defaultRackStyle(this.form.device_type),
        model_name: this.form.model_name || "",
        u_size: size,
        start_u: 1,
        end_u: size,
        warranty_status: "valid"
      }]
    }
  },
  created() {
    this.loadModels()
  },
  methods: {
    deviceTypeMeta,
    rackStyleMeta,
    formatPower,
    handleTypeChange(type) {
      this.form.rack_style = defaultRackStyle(type)
    },
    previewDevices(model) {
      const size = Number(model.u_size) || 1
      return [{
        device_id: "preview-" + model.model_id,
        device_name: model.model_name,
        device_type: model.device_type,
        rack_style: model.rack_style || defaultRackStyle(model.device_type),
        model_name: model.model_name,
        u_size: size,
        start_u: 1,
        end_u: size,
        warranty_status: "valid"
      }]
    },
    loadModels() {
      this.loading = true
      idcApi.modelList().then(list => {
        this.models = list || []
      }).catch(err => {
        this.$message.error(err.message || "加载型号失败")
      }).finally(() => {
        this.loading = false
      })
    },
    openDialog(row) {
      this.form = row ? Object.assign({}, emptyForm(), row) : emptyForm()
      this.dialogVisible = true
      this.$nextTick(() => {
        if (this.$refs.form) this.$refs.form.clearValidate()
      })
    },
    saveModel() {
      this.$refs.form.validate(valid => {
        if (!valid) return
        this.saving = true
        idcApi.modelSave({
          model_id: this.form.model_id,
          model_name: this.form.model_name,
          device_type: this.form.device_type,
          rack_style: this.form.rack_style,
          u_size: this.form.u_size,
          rated_power_w: this.form.rated_power_w
        }).then(() => {
          this.$message.success("保存成功")
          this.dialogVisible = false
          this.loadModels()
        }).catch(err => {
          this.$message.error(err.message || "保存失败")
        }).finally(() => {
          this.saving = false
        })
      })
    },
    removeModel(row) {
      this.$confirm(`确定删除型号「${row.model_name}」吗？`, "删除型号", { type: "warning" }).then(() => {
        return idcApi.modelDelete(row.model_id)
      }).then(() => {
        this.$message.success("删除成功")
        this.loadModels()
      }).catch(err => {
        if (err !== "cancel" && err !== "close") this.$message.error((err && err.message) || "删除失败")
      })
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
.title-tip {
  font-size: 12px;
  font-weight: normal;
  color: #909399;
  margin-left: 6px;
}
.danger-btn {
  color: #f56c6c;
}
.inline-tip {
  margin-left: 10px;
  font-size: 12px;
  color: #909399;
}
.model-preview {
  width: 200px;
}
.dialog-preview {
  width: 360px;
  max-width: 100%;
}
.style-label {
  font-size: 12px;
  color: #606266;
}
</style>
