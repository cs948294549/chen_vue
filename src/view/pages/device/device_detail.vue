<template>
  <DeviceDetailPanel
    ref="panel"
    :ip="ip"
    :enable-router-link="true"
    :initial-snapshot="initialSnapshot"
  ></DeviceDetailPanel>
</template>

<script>
import DeviceDetailPanel from '@/components/device/DeviceDetailPanel.vue'

export default {
  components: {
    DeviceDetailPanel
  },
  data () {
    return {
      ip: '',
      // 没带路由参数进入时，从 localStorage 读出来直接喂给 Panel 展示，不发请求
      initialSnapshot: null
    }
  },
  watch: {
    // 在详情页内点击 LLDP 邻居跳转时，组件复用，需要重新加载
    "$route.query.dev" (val) {
      if(typeof(val)=="string" && val){
        this.ip = val
      }
    }
  },
  mounted() {
    let query = this.$route.query;
    if(typeof(query.dev)!="string"){
      let cache = localStorage.getItem('fmManage_dev')
      if(typeof(cache)=="string"){
        //未带请求，使用缓存
        try {
          let cache_info = JSON.parse(cache)
          if(cache_info && cache_info.device_info && cache_info.device_info.ip){
            this.initialSnapshot = cache_info
            this.ip = cache_info.device_info.ip
          }
        } catch (e) {
          console.log("缓存解析失败", e)
        }
      }
    }else{
      // 带请求的直接刷新
      this.ip = query.dev
    }
  },
  beforeRouteLeave(to, from, next) {
    const panel = this.$refs.panel
    if(panel){
      let cache = {}
      cache["port_info"] = panel.port_info
      cache["device_info"] = panel.device_info
      localStorage.setItem('fmManage_dev', JSON.stringify(cache));
    }
    next()
  }
}
</script>
