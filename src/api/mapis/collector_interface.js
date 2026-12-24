import axios from "../axios"

/*
设备白屏变更相关接口

*/

export default {
  //snmp接口 fast_snmpget
  getSNMPGET(data, params) {
    return axios.post("/collector/snmp_get", data, params)
  },
  getSNMPWALK(data, params) {
    return axios.post("/collector/snmp_walk", data, params)
  },
  //collector相关数据
  findDevs (data, params) {
    return axios.post("/collector/getfullsearch", data, params)
  },
  getDevs (data, params) {
    return axios.post("/collector/getdeviceslist", data, params)
  },
  getPorts_ex (data, params) {
    return axios.post("/collector/getports_ex", data, params)
  },
  getPortInfo (data, params) {
    return axios.post("/collector/getportinfo", data, params)
  },
  getLLDPS (data, params) {
    return axios.post("/collector/getlldps", data, params)
  },

  getARPList (data, params) {
    return axios.post("/collector/getarp_list", data, params)
  },
  getGateV4List (data, params) {
    return axios.post("/collector/gates_v4", data, params)
  },
  getGateV6List (data, params) {
    return axios.post("/collector/gates_v6", data, params)
  },
  // 文本 IP 翻译：每行第一个 IP 后补 (归属)，交换机优先，查不到再查服务器
  transIP (data, params) {
    return axios.post("/collector/trans_ip", data, params)
  },
  getMACList (data, params) {
    return axios.post("/collector/get_torarp", data, params)
  },
  getSNList (data, params) {
    return axios.post("/collector/getdevice_sn", data, params)
  },
  getDeviceSummary (data, params) {
    return axios.post("/collector/device_summary", data, params)
  },
  // 端口历史流量（数据来自 Zabbix，按 35d 保留期分段取 history / trend）
  getPortTraffic (data, params) {
    return axios.post("/collector/port_traffic", data, params)
  },

  //command相关数据
  getCurrentInterface (data, params) {
    return axios.post("/command/dis_cur_interface", data, params)
  },
  getInterface (data, params) {
    return axios.post("/command/dis_interface", data, params)
  },
  getTransceiver (data, params) {
    return axios.post("/command/dis_transceiver", data, params)
  },
  getLogging (data, params) {
    return axios.post("/command/dis_logging", data, params)
  },
  getARPs (data, params) {
    return axios.post("/command/dis_arp", data, params)
  },
  getRoutes (data, params) {
    return axios.post("/command/dis_routes", data, params)
  },
  getCommonFunction (data, params) {
    return axios.post("/command/dis_common", data, params)
  },
  execDiyCmds(data, params) {
    return axios.post("/command/exec_dev_cmds", data, params)
  },

  // SSH 终端相关接口
  createSSHSession(data, params) {
    return axios.post("/webssh/create_session", data, params)
  },
  sendSSH(data, params) {
    return axios.post("/webssh/send_command", data, params)
  },
  closeSSHSession(data, params) {
    return axios.post("/webssh/close_session", data, params)
  },
  getSSHSessionStatus(params) {
    return axios.get("/webssh/session_status", { params: params })
  },

  // L3 路由拓扑
  getL3Routers (params) {
    return axios.get('/l3/routers', { params: params })
  },
  getL3RouterDetail (ip) {
    return axios.get(`/l3/routers/${ip}`)
  },

  // 路由路径追踪
  getRoutePath (data) {
    return axios.post("/collector/route_path", Object.assign({ mode: "full" }, data))
  },
  streamRoutePath (data, options) {
    return axios.postStream("/collector/route_path", Object.assign({ mode: "stream" }, data), options)
  },
  getRoutePathRecords (data) {
    return axios.post("/collector/route_path_records", data)
  },
  getRoutePathRecordDetail (id) {
    return axios.post("/collector/route_path_record_detail", { id: id })
  },
  deleteRoutePathRecords (ids) {
    return axios.post("/collector/route_path_record_delete", { ids: ids })
  },

}
