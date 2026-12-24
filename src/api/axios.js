import axios from "axios"
import Cookies from "js-cookie"
import { Message } from "element-ui"
import router from "@/router"
import store from "@/vuex"
import lmd5 from '@/utils/MD5.js'

// axios默认配置
axios.defaults.timeout = 1000000 // 超时时间

axios.defaults.withCredentials = false

// 接口地址走同源相对路径: 浏览器自动补当前页面的 origin, http/https 自适应
// 反代由外层 nginx 的 ^~ /api/ 承担, 换域名/端口无需重新构建
axios.defaults.baseURL = process.env.API_BASE_URL || "/api"

const header_sign = ()=>{
  const secret = Cookies.get("token_sign")
  let current_timestamp = parseInt(new Date().getTime()/1000)
  let sign = lmd5.hex_md5(secret+current_timestamp)
  return {"sign": sign, "timestamp":current_timestamp}
}

// 构造与 axios 拦截器一致的认证头，供 fetch 流式请求复用
const buildAuthHeaders = ()=>{
  const headers = {
    "Content-Type": "application/json;charset=UTF-8"
  }
  const token = Cookies.get("access_token")
  if (token) {
    const sign_info = header_sign()
    headers.Authorization = `Bearer ${token}`
    headers["Apptime"] = sign_info["timestamp"]
    headers["Sessionid"] = sign_info["sign"]
  }
  return headers
}

// POST + SSE 流式请求（axios 会把整个响应缓冲完，流式场景用 fetch 读取）
// options: { onEvent(eventName, payload), signal }
axios.postStream = async function (url, data, options) {
  const opts = options || {}
  const baseURL = process.env.API_BASE_URL || "/api"
  const resp = await fetch(baseURL + url, {
    method: "POST",
    headers: buildAuthHeaders(),
    body: JSON.stringify(data),
    signal: opts.signal
  })
  if (!resp.ok) {
    throw new Error("HTTP " + resp.status)
  }
  if (!resp.body) {
    throw new Error("当前浏览器不支持流式响应")
  }
  const reader = resp.body.getReader()
  const decoder = new TextDecoder("utf-8")
  let buffer = ""
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    let sepIndex
    while ((sepIndex = buffer.indexOf("\n\n")) !== -1) {
      const chunk = buffer.slice(0, sepIndex)
      buffer = buffer.slice(sepIndex + 2)
      let eventName = "message"
      const dataLines = []
      chunk.split("\n").forEach(function (line) {
        if (line.startsWith("event:")) {
          eventName = line.slice(6).trim()
        } else if (line.startsWith("data:")) {
          dataLines.push(line.slice(5).trim())
        }
      })
      if (dataLines.length === 0) continue
      let payload = {}
      try {
        payload = JSON.parse(dataLines.join("\n"))
      } catch (e) {
        payload = { type: eventName, raw: dataLines.join("\n") }
      }
      if (opts.onEvent) opts.onEvent(eventName, payload)
    }
  }
}
// http request 拦截器
axios.interceptors.request.use(config => {
  const token = Cookies.get("access_token")
  if (!config.headers["Content-Type"]){
    config.headers["Content-Type"] = "application/json;charset=UTF-8"
  }
  const sign_info = header_sign()

  if (token) {
    config.headers.Authorization = `Bearer ${token}`
    config.headers["Apptime"] = sign_info["timestamp"]
    config.headers["Sessionid"] = sign_info["sign"]

  }
  return config
}, error => {
  return Promise.reject(error.response)
},


// http response 拦截器
axios.interceptors.response.use(response => {
  if(response.data.code==403){
    Message({
      message: "用户没有访问页面权限",
      type: "warning"
    })
  }else if(response.data.code==401){
    // 如果是登录接口返回401，不要触发logout（用户本来就没登录），只弹提示让Login.vue自己处理
    if(response.config.url && response.config.url.includes('/system/login')){
      return Promise.resolve(response)
    }
    Message({
      message: "用户登录失效, 请退出重新登录",
      type: "warning"
    })
    store.dispatch("user/logout")
    router.push("/login")
  }else{
    return Promise.resolve(response)
  }
} , error => {
  if (!error.response) {
    // 网络错误或请求被取消
    Message({
      message: "网络连接失败，请检查网络",
      type: "error"
    })
  } else if (error.response.status === 401) {
    Message({
      message: "用户登录失效, 请退出重新登录",
      type: "warning"
    })
    store.dispatch("user/logout")
    router.push("/login")
  } else if (error.response.status === 403) {
    Message({
      message: "用户没有访问页面权限",
      type: "warning"
    })
  } else if (error.response.status === 404) {
    Message({
      message: "请求的资源不存在",
      type: "warning"
    })
  } else if (error.response.status >= 500) {
    Message({
      message: "服务器内部错误，请稍后重试",
      type: "error"
    })
  }
  return Promise.reject(error.response)
})
)

export default axios
