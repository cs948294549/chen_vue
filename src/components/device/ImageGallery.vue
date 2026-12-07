<template>
  <div class="image-gallery">
    <div class="image-label">{{ title }}</div>
    <div v-if="images && images.length" class="image-list">
      <el-image
        v-for="(img, idx) in images"
        :key="idx"
        :src="img"
        :preview-src-list="images"
        :initial-index="idx"
        fit="cover"
        class="thumb">
      </el-image>
    </div>
    <span v-else class="empty-text">暂无图片</span>
  </div>
</template>

<script>
  export default {
    name: "ImageGallery",
    props: {
      images: {type: Array, default: () => []},
      title: {type: String, default: "图片"}
    }
  }
</script>

<style scoped>
.image-gallery {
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
  margin: 0 8px 8px 0;
  border: 1px solid #ebeef5;
  border-radius: 4px;
  cursor: pointer;
}
.empty-text {
  color: #c0c4cc;
}
</style>
