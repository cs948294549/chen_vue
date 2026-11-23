// 设备厂商统一由后端 vendor 字段给出（采集侧 identify_device_vendor 识别），
// 前端不再用 sysdesc 正则猜厂商。标签颜色按字符串哈希分配，新增厂商无需改前端。

const TAG_TYPES = ["primary", "success", "info", "warning", "danger"]

export function vendorTagType(vendor) {
  const key = String(vendor || "")
  let hash = 0
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) % 2147483647
  }
  return TAG_TYPES[hash % TAG_TYPES.length]
}

// 空值和 unknown 都算未识别，调用方据此显示占位符
export function vendorOf(row) {
  const vendor = (row && row.vendor) || ""
  if (vendor === "" || vendor === "unknown") {
    return null
  }
  return {name: vendor, type: vendorTagType(vendor)}
}
