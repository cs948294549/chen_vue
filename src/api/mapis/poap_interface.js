import axios from "../axios"
// 自动化上线：配置模板的参数提取与渲染，均由后端 Jinja 承担

export default {
  // 从模板文本提取参数清单，支持 {source} 或 {configs:{厂商:{a,z}}}
  extractTemplateParams (data, params) {
    return axios.post("/poap/template/params", data, params)
  },
  // 校验模板语法（只允许 {{ }} / for / if）
  validateTemplate (data, params) {
    return axios.post("/poap/template/validate", data, params)
  },
  // 渲染配置，strict=false 时缺失参数渲染成占位标记供预览
  renderTemplate (data, params) {
    return axios.post("/poap/template/render", data, params)
  },
  // 可用语法与过滤器，供编辑器提示
  getTemplateSyntax (params) {
    return axios.get("/poap/template/syntax", params)
  },
}
