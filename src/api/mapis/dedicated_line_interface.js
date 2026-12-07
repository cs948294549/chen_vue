import axios from "../axios"

/*
专线管理相关接口
*/

export default {
  // 专线列表（不分页，不含图片内容）
  getDedicatedLineList(data, params) {
    return axios.post("/dedicated_line/list", data, params)
  },
  // 专线详情（含图片与互联组）
  getDedicatedLineDetail(data, params) {
    return axios.post("/dedicated_line/detail", data, params)
  },
  // 新增专线
  addDedicatedLine(data, params) {
    return axios.post("/dedicated_line/add", data, params)
  },
  // 更新专线
  updateDedicatedLine(data, params) {
    return axios.post("/dedicated_line/update", data, params)
  },
  // 删除专线
  deleteDedicatedLine(data, params) {
    return axios.post("/dedicated_line/delete", data, params)
  }
}
