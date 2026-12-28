import axios from "../axios"

/*
 * 机房管理接口：对接后端 /idc/* 真实接口
 */
function post(url, data) {
  return axios.post(url, data || {}).then(res => {
    if (!res || !res.data) return { code: 403, message: "无权限或登录失效" }
    return res.data
  })
}

function unwrap(p) {
  return new Promise((resolve, reject) => {
    p.then(body => {
      if (body && body.code === 0) resolve(body.data)
      else reject({ code: (body && body.code) || 500, message: (body && body.message) || "请求失败" })
    }).catch(err => {
      const body = err && err.data
      reject({ code: (body && body.code) || 500, message: (body && body.message) || "网络或服务异常" })
    })
  })
}

export default {
  // ==================== 机房 ====================
  roomList() {
    return unwrap(post("/idc/room/list", {}))
  },
  roomDetail(roomId) {
    return unwrap(post("/idc/room/detail", { room_id: roomId }))
  },
  roomSave(data) {
    return unwrap(post("/idc/room/save", data))
  },
  roomDelete(roomId) {
    return unwrap(post("/idc/room/delete", { room_id: roomId }))
  },

  // ==================== 模块 ====================
  moduleList(params) {
    return unwrap(post("/idc/module/list", params || {}))
  },
  moduleDetail(moduleId) {
    return unwrap(post("/idc/module/detail", { module_id: moduleId }))
  },
  moduleSave(data) {
    return unwrap(post("/idc/module/save", data))
  },
  moduleDelete(moduleId) {
    return unwrap(post("/idc/module/delete", { module_id: moduleId }))
  },
  moduleLayout(moduleId) {
    return unwrap(post("/idc/module/layout", { module_id: moduleId }))
  },
  moduleLayoutSave(data) {
    return unwrap(post("/idc/module/layout/save", data))
  },
  moduleOverview(moduleId) {
    return unwrap(post("/idc/module/overview", { module_id: moduleId }))
  },

  // ==================== 机柜 ====================
  cabinetList(params) {
    return unwrap(post("/idc/cabinet/list", params || {}))
  },
  cabinetDetail(cabinetId) {
    return unwrap(post("/idc/cabinet/detail", { cabinet_id: cabinetId }))
  },
  cabinetSave(data) {
    return unwrap(post("/idc/cabinet/save", data))
  },
  cabinetDelete(cabinetId) {
    return unwrap(post("/idc/cabinet/delete", { cabinet_id: cabinetId }))
  },
  cabinetFreeU(cabinetId, uSize, excludeDeviceId) {
    const payload = { cabinet_id: cabinetId }
    if (uSize) payload.u_size = uSize
    if (excludeDeviceId) payload.exclude_device_id = excludeDeviceId
    return unwrap(post("/idc/cabinet/free_u", payload))
  },

  // ==================== 设备 ====================
  deviceList(data) {
    return unwrap(post("/idc/device/list", data || {}))
  },
  deviceDetail(deviceId) {
    return unwrap(post("/idc/device/detail", { device_id: deviceId }))
  },
  deviceSave(data) {
    return unwrap(post("/idc/device/save", data))
  },
  devicePlace(data) {
    return unwrap(post("/idc/device/place", data))
  },
  deviceUnplace(deviceId) {
    return unwrap(post("/idc/device/unplace", { device_id: deviceId }))
  },
  deviceDelete(deviceId) {
    return unwrap(post("/idc/device/delete", { device_id: deviceId }))
  },
  deviceSummary(params) {
    return unwrap(post("/idc/device/summary", params || {}))
  },
  devicePlanRack(data) {
    return unwrap(post("/idc/device/plan_rack", data))
  },
  deviceConfirmRack(deviceId) {
    return unwrap(post("/idc/device/confirm_rack", { device_id: deviceId }))
  },
  deviceCancelRack(deviceId) {
    return unwrap(post("/idc/device/cancel_rack", { device_id: deviceId }))
  },
  devicePlanUnrack(deviceId) {
    return unwrap(post("/idc/device/plan_unrack", { device_id: deviceId }))
  },
  deviceCancelUnrack(deviceId) {
    return unwrap(post("/idc/device/cancel_unrack", { device_id: deviceId }))
  },
  deviceConfirmUnrack(deviceId) {
    return unwrap(post("/idc/device/confirm_unrack", { device_id: deviceId }))
  },

  // 待录入设备（后端扫描 CMDB / 线上数据后按 SN 比对生成的待录入记录）
  deviceRequestList(params) {
    return unwrap(post("/idc/device/request/list", params || {}))
  },
  deviceRequestUpdate(data) {
    return unwrap(post("/idc/device/request/update", data))
  },
  deviceRequestApprove(data) {
    return unwrap(post("/idc/device/request/approve", data))
  },

  // ==================== 布线 ====================
  cableList(params) {
    return unwrap(post("/idc/cable/list", params || {}))
  },
  cableSummary(params) {
    return unwrap(post("/idc/cable/summary", params || {}))
  },
  cableDetail(cableId) {
    return unwrap(post("/idc/cable/detail", { cable_id: cableId }))
  },
  cableSave(data) {
    return unwrap(post("/idc/cable/save", data))
  },
  cableDelete(cableId) {
    return unwrap(post("/idc/cable/delete", { cable_id: cableId }))
  },
  cableConfirmDeploy(cableId) {
    return unwrap(post("/idc/cable/confirm_deploy", { cable_id: cableId }))
  },
  cablePlanRemove(cableId) {
    return unwrap(post("/idc/cable/plan_remove", { cable_id: cableId }))
  },
  cableConfirmRemove(cableId) {
    return unwrap(post("/idc/cable/confirm_remove", { cable_id: cableId }))
  },
  cableCancelRemove(cableId) {
    return unwrap(post("/idc/cable/cancel_remove", { cable_id: cableId }))
  },

  // ==================== 型号 ====================
  modelList() {
    return unwrap(post("/idc/model/list", {}))
  },
  modelSave(data) {
    return unwrap(post("/idc/model/save", data))
  },
  modelDelete(modelId) {
    return unwrap(post("/idc/model/delete", { model_id: modelId }))
  }
}
