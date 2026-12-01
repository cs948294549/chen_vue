import axios from "../axios"

// 意图规划接口：意图定义（含统一入参与意图级转换脚本）
// 转换脚本一次推导全部「设备IP|模板|厂商」，在服务端独立子进程中执行，见 function_poap/intent_runner.py

function unwrap(res) {
  const body = (res && res.data) || {}
  if (body.code !== 0) {
    const message = body.message || '请求失败'
    const err = new Error(message)
    // 后端在 data 里放了结构化信息（如脚本失败的行号、kind），一并带给调用方
    err.data = Object.assign({}, body.data || {}, { message: message })
    throw err
  }
  return body.data
}

export default {
  // 列表：只取启用的意图，停用的不进列表
  listIntents() {
    return axios.get("/intent/list", { params: { page_size: 9999, is_active: 1 } })
      .then(unwrap)
      .then(d => (d && d.list) || [])
  },

  // 详情：含全部绑定与脚本全文
  getIntent(payload) {
    return axios.get("/intent/detail", { params: payload }).then(unwrap)
  },

  // 保存：按 iid upsert，脚本内容有变化的会升版本并写意图级快照
  saveIntent(def) {
    return axios.post("/intent/save", def).then(unwrap)
  },

  deleteIntent(payload) {
    return axios.post("/intent/delete", payload).then(unwrap)
  },

  duplicateIntent(payload) {
    return axios.post("/intent/duplicate", payload).then(unwrap)
  },

  // 可绑定的模板：只列启用的，停用的不该被新绑定引用
  listBindableTemplates() {
    return axios.get("/arch_template/list", { params: { page_size: 9999, is_active: 1 } })
      .then(unwrap)
      .then(d => (d && d.list) || [])
  },

  // 运行转换：{iid, inputs} 或 {def, inputs}（编辑页未保存时）
  runIntent(payload) {
    return axios.post("/intent/run", payload).then(unwrap)
  },

  // 脚本版本历史（只查看，不回滚）
  listSnapshots(payload) {
    return axios.get("/intent/snapshot/list", { params: payload }).then(unwrap)
  },

  getSnapshot(payload) {
    return axios.get("/intent/snapshot/detail", { params: payload }).then(unwrap)
  },

  // 单独测试意图转换脚本：{code, inputs, bindings}，不需要意图已保存
  testScript(payload) {
    return axios.post("/intent/test", payload).then(unwrap)
  }
}
