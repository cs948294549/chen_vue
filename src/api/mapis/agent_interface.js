import axios from "../axios"
import Cookies from "js-cookie"

/*
Agent 管理平台接口

后端: central-server/api/api_agent.py
设计文档: projects/claude_agent/docs/AGENT_SCHEDULING.md
*/

export default {
  // ---------- 角色路由表（role → IP:PORT）----------
  // check_health=true 时逐个探活，慢一些
  getEndpoints (data, params) {
    return axios.post("/agent/endpoints/list", data, params)
  },
  addEndpoint (data, params) {
    return axios.post("/agent/endpoints/add", data, params)
  },
  updateEndpoint (data, params) {
    return axios.post("/agent/endpoints/update", data, params)
  },
  deleteEndpoint (data, params) {
    return axios.post("/agent/endpoints/delete", data, params)
  },
  checkEndpointHealth (data, params) {
    return axios.post("/agent/endpoints/health", data, params)
  },

  // ---------- 任务 ----------
  // 提交即返回 task_id，拆解在后台异步跑
  createTask (data, params) {
    return axios.post("/agent/tasks/create", data, params)
  },
  getTasks (data, params) {
    return axios.post("/agent/tasks/list", data, params)
  },
  getTaskDetail (data, params) {
    return axios.post("/agent/tasks/detail", data, params)
  },
  // 中途追加消息给 TeamLeader（对话对象是"项目经理"不是"干活的人"）
  sendTaskMessage (data, params) {
    return axios.post("/agent/tasks/message", data, params)
  },

  // ---------- todo ----------
  getTodos (data, params) {
    return axios.post("/agent/tasks/todos", data, params)
  },
  getTodoDetail (data, params) {
    return axios.post("/agent/tasks/todo_detail", data, params)
  },
  // todo-list 的历次提交快照
  getTaskVersions (data, params) {
    return axios.post("/agent/tasks/versions", data, params)
  },

  // ---------- session 与交互记录 ----------
  getSessions (data, params) {
    return axios.post("/agent/tasks/sessions", data, params)
  },
  // 只有平台↔TeamLeader、平台↔Member 的指令与结果，不含成员内部执行过程
  getInteractions (data, params) {
    return axios.post("/agent/tasks/interactions", data, params)
  },

  // ---------- 调度器状态 ----------
  getSchedulerStats (params) {
    return axios.get("/agent/stats", params)
  },

  /*
   * 事件流 URL（SSE）
   *
   * 不走 axios：EventSource 是浏览器原生 API，自带断线重连，
   * 重连时自动带 Last-Event-ID 头，后端据此补发遗漏的事件。
   *
   * EventSource 不支持自定义请求头，所以 token 只能放 query 上，
   * 后端在该路由内单独校验（已从主认证流程排除）。
   */
  getEventsUrl (task_id) {
    const base = axios.defaults.baseURL || "/api"
    const token = Cookies.get("access_token") || ""
    return `${base}/agent/tasks/events?task_id=${encodeURIComponent(task_id)}`
      + `&token=${encodeURIComponent(token)}`
  }
}
