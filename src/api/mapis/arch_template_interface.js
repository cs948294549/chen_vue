import axios from "../axios"
// 业务架构模板（配置模板）的增删改查与版本快照

export default {
  getTemplateList(params) {
    return axios.get("/arch_template/list", { params: params })
  },
  getTemplateDetail(params) {
    return axios.get("/arch_template/detail", { params: params })
  },
  createTemplate(data) {
    return axios.post("/arch_template/create", data)
  },
  updateTemplate(data) {
    return axios.post("/arch_template/update", data)
  },
  deleteTemplate(data) {
    return axios.post("/arch_template/delete", data)
  },
  duplicateTemplate(data) {
    return axios.post("/arch_template/duplicate", data)
  },
  getSnapshotList(params) {
    return axios.get("/arch_template/snapshot/list", { params: params })
  },
  getSnapshotDetail(params) {
    return axios.get("/arch_template/snapshot/detail", { params: params })
  },
}
