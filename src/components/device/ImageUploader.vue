<template>
  <div class="image-uploader">
    <div
      ref="zone"
      class="paste-zone"
      :class="{'is-focus': focused}"
      tabindex="0"
      title="点击后按 Ctrl+V 粘贴截图"
      @click="focusZone"
      @focus="focused = true"
      @blur="focused = false"
      @paste="onPaste">
      <i class="el-icon-camera"></i>
      <span class="paste-tip">点击此处后 Ctrl+V 粘贴截图</span>
      <span class="pick-wrap" @mousedown.prevent>
        <el-upload
          action=""
          :show-file-list="false"
          :auto-upload="false"
          accept="image/*"
          :on-change="onChange"
          class="pick-btn">
          <el-button size="mini" type="text" icon="el-icon-folder-opened">或选择图片</el-button>
        </el-upload>
      </span>
    </div>
    <div v-if="current" class="preview">
      <img :src="current" class="thumb">
      <i class="el-icon-close image-remove" title="移除" @click="remove"></i>
    </div>
  </div>
</template>

<script>
  // 单个图片位，只保留一张；绑定 base64 / data URI 数组（长度 0 或 1）
  // 支持点击后 Ctrl+V 粘贴截图，也兼容选择文件
  export default {
    name: "ImageUploader",
    props: {
      value: {type: Array, default: () => []}
    },
    data() {
      return {
        focused: false
      }
    },
    computed: {
      current() {
        return (this.value && this.value.length) ? this.value[0] : ""
      }
    },
    methods: {
      focusZone() {
        if (this.$refs.zone) {
          this.$refs.zone.focus()
        }
      },
      onChange(file) {
        if (!file || !file.raw) {
          return
        }
        this.readFile(file.raw)
      },
      onPaste(e) {
        const items = (e.clipboardData && e.clipboardData.items) || []
        for (let i = 0; i < items.length; i++) {
          if (items[i].kind === "file" && items[i].type.indexOf("image/") === 0) {
            const file = items[i].getAsFile()
            if (file) {
              e.preventDefault()
              this.readFile(file)
              return
            }
          }
        }
      },
      readFile(file) {
        const reader = new FileReader()
        const that = this
        reader.onload = function (e) {
          that.$emit("input", [e.target.result])
        }
        reader.readAsDataURL(file)
      },
      remove() {
        this.$emit("input", [])
      }
    }
  }
</script>

<style scoped>
.image-uploader {
  display: flex;
  align-items: flex-start;
  flex-wrap: wrap;
}
.paste-zone {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: 200px;
  height: 96px;
  border: 1px dashed #dcdfe6;
  border-radius: 4px;
  background-color: #fafbfc;
  color: #909399;
  cursor: pointer;
  outline: none;
  transition: border-color 0.2s, background-color 0.2s;
}
.paste-zone:hover,
.paste-zone.is-focus {
  border-color: #409eff;
  background-color: #ecf5ff;
  color: #409eff;
}
.paste-zone > i {
  font-size: 20px;
  margin-bottom: 4px;
}
.paste-tip {
  font-size: 12px;
}
.pick-btn {
  margin-top: 2px;
  line-height: 1;
}
.preview {
  position: relative;
  margin-left: 2px;
}
.thumb {
  width: 160px;
  height: 96px;
  object-fit: cover;
  margin: 0 0 8px 10px;
  border: 1px solid #ebeef5;
  border-radius: 4px;
  cursor: zoom-in;
}
.image-remove {
  position: absolute;
  top: 4px;
  right: 6px;
  padding: 2px;
  font-size: 12px;
  color: #fff;
  background-color: rgba(0, 0, 0, 0.45);
  border-radius: 50%;
  cursor: pointer;
}
.image-remove:hover {
  background-color: #f56c6c;
}
</style>
