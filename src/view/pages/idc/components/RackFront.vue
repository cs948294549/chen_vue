<template>
  <div
    class="rack-container"
    :class="{ 'is-compact': compact, 'no-scale': !showScale }"
    :style="{ '--cabinet': cabinetColor }">
    <div class="rack-view">
      <div v-if="showScale" class="rack-ruler">
        <div
          v-for="u in uList"
          :key="u"
          class="ruler-mark"
          :style="{ height: rowHeight + 'px' }">{{ u }}</div>
      </div>

      <div class="rack-frame" :style="{ height: totalHeight + 'px' }">
        <div
          v-for="u in uList"
          :key="u"
          class="rack-u-slot"
          :class="{ 'empty': !isOccupied(u), 'is-highlight': isHighlight(u) }"
          :data-u-position="u"
          :style="{ height: rowHeight + 'px', bottom: (u - 1) * rowHeight + 'px' }"
          @click="$emit('u-click', u)"></div>

        <div class="servers-container">
          <div
            v-for="d in deviceBlocks"
            :key="d.device_id"
            class="rack-server"
            :class="['style-' + styleOf(d), 'status-' + (d.status === undefined ? 2 : d.status), { 'is-compact': compact, 'has-conflict': d.u_conflict }]"
            :data-chassis="chassisOf(d)"
            :data-warranty="warrantyOf(d)"
            :style="deviceStyle(d)"
            :title="deviceTitle(d)"
            :draggable="draggable"
            @click.stop="$emit('device-click', d)"
            @dragstart.stop="$emit('device-dragstart', d, $event)"
            @dragend.stop="$emit('device-dragend')">
            <div class="server-info">
              <div class="server-sn">{{ d.sn || d.device_name || "--" }}</div>
              <span v-if="showSize(d)" class="server-size">{{ d.u_size }}U</span>
            </div>
            <span v-if="isDriveStyle(d)" class="server-drive-bank" aria-hidden="true"></span>
            <span v-else-if="isPortStyle(d)" class="port-bank" aria-hidden="true">
              <i v-for="n in portCount(d)" :key="n"></i>
            </span>
            <span v-else class="module-mark" aria-hidden="true"></span>
          </div>
        </div>

        <div
          v-if="dropHighlight"
          class="rack-drop-preview"
          :class="{ 'is-invalid': dropHighlight.valid === false, 'is-conflict': dropHighlight.conflict }"
          :style="dropPreviewStyle">
          <span class="drop-preview-text">{{ dropPreviewText }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script>
import { deviceTypeMeta, deviceStatusMeta } from "../idc_constants"

const WARRANTY_LABELS = {
  valid: "在保",
  expiring_soon: "即将过保",
  expired: "过保",
  unknown: "保修未知"
}

export default {
  name: "RackFront",
  props: {
    uHeight: { type: Number, default: 42 },
    devices: { type: Array, default: () => [] },
    rowHeight: { type: Number, default: 15 },
    showScale: { type: Boolean, default: true },
    compact: { type: Boolean, default: false },
    draggable: { type: Boolean, default: false },
    cabinetColor: { type: String, default: "#26966c" },
    highlight: { type: Object, default: null },
    dropHighlight: { type: Object, default: null }
  },
  computed: {
    uList() {
      const list = []
      for (let u = this.uHeight; u >= 1; u--) list.push(u)
      return list
    },
    totalHeight() {
      return this.uHeight * this.rowHeight
    },
    deviceBlocks() {
      return (this.devices || []).filter(d => d.start_u && d.end_u).slice().sort((a, b) => b.start_u - a.start_u)
    },
    dropPreviewStyle() {
      if (!this.dropHighlight) return {}
      const startU = Math.max(1, Number(this.dropHighlight.start_u) || 1)
      const endU = Math.max(startU, Number(this.dropHighlight.end_u) || startU)
      return {
        bottom: (startU - 1) * this.rowHeight + "px",
        height: (endU - startU + 1) * this.rowHeight + "px"
      }
    },
    dropPreviewText() {
      if (!this.dropHighlight) return ""
      const startU = Math.max(1, Number(this.dropHighlight.start_u) || 1)
      const endU = Math.max(startU, Number(this.dropHighlight.end_u) || startU)
      const range = startU === endU ? `U${startU}` : `U${startU}-U${endU}`
      if (this.dropHighlight.valid === false) return `${range} 不可放置`
      if (this.dropHighlight.conflict) return `${range} 冲突`
      return range
    }
  },
  methods: {
    isOccupied(u) {
      return (this.devices || []).some(d => d.start_u && d.end_u && u >= d.start_u && u <= d.end_u)
    },
    isHighlight(u) {
      if (!this.highlight) return false
      return u >= this.highlight.start_u && u <= this.highlight.end_u
    },
    deviceStyle(d) {
      const bottom = (d.start_u - 1) * this.rowHeight
      const height = (d.end_u - d.start_u + 1) * this.rowHeight
      return {
        bottom: bottom + "px",
        height: height + "px",
        width: "100%"
      }
    },
    chassisOf(d) {
      const u = Number(d.u_size) || 1
      if (u >= 8) return "8u"
      if (u >= 4) return "4u"
      if (u >= 2) return "2u"
      return "1u"
    },
    warrantyOf(d) {
      const w = d.warranty_status
      return Object.prototype.hasOwnProperty.call(WARRANTY_LABELS, w) ? w : "unknown"
    },
    showSize(d) {
      if (this.compact) return this.rowHeight >= 8
      return this.rowHeight >= 12
    },
    showDeviceText(d) {
      const minHeight = this.compact ? 8 : 12
      if (this.rowHeight < minHeight) return false
      const height = (d.end_u - d.start_u + 1) * this.rowHeight
      return height >= minHeight
    },
    styleOf(d) {
      return d.rack_style || d.device_type || "other"
    },
    isDriveStyle(d) {
      return ["server", "server-dense", "storage"].indexOf(this.styleOf(d)) >= 0
    },
    isPortStyle(d) {
      return ["switch", "switch-fiber", "router", "firewall"].indexOf(this.styleOf(d)) >= 0
    },
    portCount(d) {
      const style = this.styleOf(d)
      const u = Number(d.u_size) || 1
      if (style === "switch-fiber") return u <= 1 ? 4 : 6
      if (style === "router") return u <= 1 ? 4 : 6
      return u <= 1 ? 6 : 8
    },
    deviceTitle(d) {
      const meta = deviceTypeMeta(d.device_type)
      const warranty = WARRANTY_LABELS[this.warrantyOf(d)]
      const power = d.rated_power_w ? `${d.rated_power_w}W` : ""
      const status = deviceStatusMeta(d.status).label
      const conflict = d.u_conflict
        ? "U位冲突" + ((d.conflict_devices || []).length ? "（与 " + d.conflict_devices.map(c => c.device_name || c.sn).join("、") + "）" : "")
        : ""
      return [d.device_name, status, meta.label, d.model_name, `${d.u_size}U`, power, `U${d.start_u}-U${d.end_u}`, conflict, d.sn ? "SN " + d.sn : "", warranty].filter(Boolean).join(" · ")
    }
  }
}
</script>

<style scoped>
.rack-container {
  display: flex;
  justify-content: center;
  gap: 0;
  padding: 30px 22px 16px 10px;
  margin-bottom: 0;
  border-radius: 6px;
  background: linear-gradient(150deg, #e8eef1, #f6f8f8);
  box-shadow: none;
  box-sizing: border-box;
  width: 100%;
}
.rack-view {
  --rail: color-mix(in srgb, var(--cabinet), #1c2a30 35%);
  position: relative;
  display: flex;
  flex: 1 1 auto;
  width: 100%;
  max-width: 100%;
  box-sizing: border-box;
  border: solid var(--rail);
  border-width: 13px 7px 10px;
  border-radius: 2px;
  background: #181f26;
  box-shadow: 3px 8px 10px #16283438;
}
.rack-view::before,
.rack-view::after {
  content: "";
  position: absolute;
  pointer-events: none;
}
.rack-view::before {
  left: -7px;
  right: -7px;
  top: -24px;
  height: 11px;
  transform-origin: bottom left;
  transform: skewX(-46deg);
  background: linear-gradient(0deg, var(--cabinet), color-mix(in srgb, var(--cabinet), #fff 22%));
  border-top: 1px solid #647b80;
}
.rack-view::after {
  left: calc(100% + 7px);
  width: 11px;
  top: -13px;
  bottom: -10px;
  transform-origin: top left;
  transform: skewY(-44deg);
  background: linear-gradient(90deg, var(--rail), color-mix(in srgb, var(--cabinet), #111921 70%));
}
.rack-ruler {
  flex: 0 0 30px;
  display: flex;
  flex-direction: column;
  background: linear-gradient(90deg, #131a1e, #303a40 20%, #222b30 90%, #0c1215);
  border-right: 3px solid #131a1e;
  box-sizing: border-box;
  overflow: hidden;
}
.ruler-mark {
  display: flex;
  align-items: center;
  justify-content: center;
  color: #edf1f2;
  border-bottom: 1px solid #515b60;
  font: 10px ui-monospace, monospace;
  box-sizing: border-box;
  flex-shrink: 0;
  user-select: none;
}
.rack-frame {
  position: relative;
  flex: 1;
  min-width: 0;
  box-sizing: border-box;
  background:
    linear-gradient(90deg, #050a0eba, transparent 12% 88%, #06090dde),
    linear-gradient(120deg, #a1b6c018, transparent 33%, #02070b55 70%, transparent),
    radial-gradient(circle, #090e11 1.4px, #12181c 1.7px, transparent 2px) 0 0 / 7px 6px,
    radial-gradient(circle, #090e11 1.4px, #12181c 1.7px, transparent 2px) 3.5px 3px / 7px 6px,
    #344048;
  border-inline: 4px solid #454f55;
  box-shadow: inset 0 4px 7px #050a0dc9;
  overflow: hidden;
}
.rack-frame::before,
.rack-frame::after {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  width: 4px;
  pointer-events: none;
  background: repeating-linear-gradient(#14191c 0 3px, #69767c 3px 6px) center / 2px 100% no-repeat;
  z-index: 4;
}
.rack-frame::before {
  left: -4px;
}
.rack-frame::after {
  right: -4px;
}
.rack-u-slot {
  position: absolute;
  left: 0;
  right: 0;
  box-sizing: border-box;
  background: transparent;
  border-bottom: 1px solid #080d115c;
  transition: background-color 0.2s;
  z-index: 1;
  cursor: pointer;
}
.rack-u-slot.empty {
  background: transparent;
  border-color: #080d115c;
  box-shadow: inset 0 1px #adbfcb14;
}
.rack-u-slot.empty:hover {
  background: rgba(64, 158, 255, 0.14);
}
.rack-u-slot.is-highlight {
  background: rgba(64, 158, 255, 0.28);
}
.rack-drop-preview {
  position: absolute;
  left: 0;
  right: 0;
  z-index: 8;
  box-sizing: border-box;
  border: 2px solid #409eff;
  border-radius: 2px;
  background: rgba(64, 158, 255, 0.24);
  box-shadow: inset 0 0 8px rgba(64, 158, 255, 0.45), 0 0 6px rgba(64, 158, 255, 0.5);
  pointer-events: none;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: bottom 0.06s linear, height 0.06s linear;
}
.rack-drop-preview.is-invalid {
  border-color: #f56c6c;
  background: rgba(245, 108, 108, 0.24);
  box-shadow: inset 0 0 8px rgba(245, 108, 108, 0.45), 0 0 6px rgba(245, 108, 108, 0.5);
}
.drop-preview-text {
  padding: 0 4px;
  font: 600 10px/1.2 ui-monospace, monospace;
  color: #fff;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.servers-container {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 0 3px;
  z-index: 2;
  pointer-events: none;
}
.rack-server {
  --warranty: #a1a9b3;
  position: absolute;
  left: 0;
  right: 0;
  color: #f1f5f6;
  box-sizing: border-box;
  padding: 1px 8px 1px 10px;
  min-height: 0;
  display: flex;
  align-items: stretch;
  gap: 6px;
  border: 1px solid #111a1f;
  border-left: 4px solid var(--warranty);
  border-radius: 2px;
  background:
    linear-gradient(110deg, #0f171b33, transparent 30%, #ccd8e021 43%, transparent 69%),
    repeating-linear-gradient(#ffffff08 0 1px, #0000000d 1px 2px),
    linear-gradient(#939da2, #525e65 19%, #364047 56%, #252e34 88%, #566066);
  box-shadow: inset 0 1px #c0c9ce, inset 0 -1px #0c1216;
  text-shadow: 0 1px 1px #071116;
  overflow: hidden;
  cursor: grab;
  z-index: 3;
  pointer-events: auto;
  user-select: none;
}
.rack-server::after {
  content: "";
  position: absolute;
  inset: 3px 2px 3px auto;
  width: 3px;
  border-radius: 2px;
  background: var(--warranty);
}
.rack-server[data-warranty="valid"] {
  --warranty: #42c2ee;
}
.rack-server[data-warranty="expiring_soon"] {
  --warranty: #f2b947;
}
.rack-server[data-warranty="expired"] {
  --warranty: #ff826e;
}
.rack-server:hover {
  z-index: 10;
  outline: 2px solid var(--warranty);
  outline-offset: -2px;
}
.rack-server:active {
  cursor: grabbing;
}
.server-info {
  display: flex;
  flex: 1 1 57%;
  min-width: 0;
  width: auto;
  gap: 4px;
  align-items: center;
  text-align: left;
  padding: 0;
}
.server-sn,
.server-size {
  font: 600 11px/1.1 ui-monospace, monospace;
}
.server-sn {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.server-size {
  flex-shrink: 0;
  color: #e2ebef;
  font-size: 9px;
}
.server-drive-bank {
  --bay-width: 33.33%;
  --bay-height: 100%;
  flex: 1 1 40%;
  margin: 2px 0;
  border: 1px solid #10171b;
  border-radius: 2px;
  box-shadow: 0 1px #90999e80;
  background:
    linear-gradient(90deg, #070c0e 9%, transparent 10% 68%, #919da2 69% 77%, #334048 78% 94%, #0a1014 95%) 0 0 / var(--bay-width) 100%,
    linear-gradient(#0a1014 0 14%, #79848b 15% 28%, #273239 29% 55%, #10181d 56% 80%, #46535b 81% 90%, #080e12 91%) 0 0 / 100% var(--bay-height);
}
.rack-server[data-chassis="2u"] .server-drive-bank {
  --bay-width: 25%;
  --bay-height: 50%;
}
.rack-server[data-chassis="4u"] .server-drive-bank {
  --bay-width: 20%;
  --bay-height: 25%;
}
.rack-server[data-chassis="8u"] .server-drive-bank {
  --bay-width: 16.67%;
  --bay-height: 12.5%;
}
.rack-server[data-chassis="4u"],
.rack-server[data-chassis="8u"] {
  flex-direction: column;
  gap: 2px;
  padding-block: 5px;
}
.rack-server[data-chassis="4u"] .server-info,
.rack-server[data-chassis="8u"] .server-info {
  flex: 0 0 auto;
}
.port-bank {
  flex: 1 1 40%;
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 2px;
  margin: 2px 0;
  padding: 0 5px;
  border: 1px solid #10171b;
  border-radius: 2px;
  background: linear-gradient(#273239, #10181d);
  box-shadow: 0 1px #90999e80;
}
.port-bank i {
  display: inline-block;
  width: 4px;
  height: 4px;
  border-radius: 1px;
  background: #67c23a;
  border: 1px solid #1f3a14;
  box-shadow: 0 0 2px rgba(103, 194, 58, 0.55);
}
.module-mark {
  flex: 1 1 40%;
  height: 60%;
  align-self: center;
  border: 1px solid #10171b;
  border-radius: 2px;
  background: linear-gradient(90deg, #5a6470 0%, #343c45 100%);
}

/* 设备规划状态：预上架虚线、预下架斜纹 */
.rack-server.status-1 {
  outline: 1px dashed #f2b947;
  outline-offset: -2px;
}
.rack-server.status-3::before {
  content: "";
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: repeating-linear-gradient(45deg, rgba(245, 108, 108, 0.38) 0 4px, transparent 4px 8px);
  z-index: 1;
}

/* 机柜内样式：不同样式对应不同硬盘位 / 端口外观 */
.rack-server.style-server-dense .server-drive-bank {
  --bay-width: 16.67%;
  --bay-height: 100%;
}
.rack-server.style-storage .server-drive-bank {
  --bay-width: 25%;
  --bay-height: 50%;
}
.rack-server.style-storage {
  background:
    linear-gradient(110deg, #0f171b33, transparent 30%, #ccd8e021 43%, transparent 69%),
    repeating-linear-gradient(#ffffff08 0 1px, #0000000d 1px 2px),
    linear-gradient(#8e979e, #4f5b63 19%, #333d45 56%, #222a31 88%, #4e5960);
}
.rack-server.style-switch .port-bank i {
  background: #67c23a;
  border-color: #1f3a14;
  box-shadow: 0 0 2px rgba(103, 194, 58, 0.55);
}
.rack-server.style-switch-fiber .port-bank i {
  background: #42c2ee;
  border-color: #123d4d;
  box-shadow: 0 0 2px rgba(66, 194, 238, 0.6);
  border-radius: 50%;
}
.rack-server.style-router .port-bank i {
  background: #f2b947;
  border-color: #4d3a10;
  box-shadow: 0 0 2px rgba(242, 185, 71, 0.55);
}
.rack-server.style-firewall .port-bank i {
  background: #ff826e;
  border-color: #4d1c14;
  box-shadow: 0 0 2px rgba(255, 130, 110, 0.55);
}
.rack-server.style-transport .module-mark {
  background: linear-gradient(90deg, #9b59b6 0%, #4d2b5c 100%);
  border-color: #2b1833;
}
.rack-server.style-other .module-mark {
  background: linear-gradient(90deg, #76848b 0%, #3a444a 100%);
}

/* 紧凑模式：按排查看 / 卡片内使用 */
.rack-container.is-compact {
  padding: 10px 5px 4px 2px;
  border-radius: 4px;
  background: linear-gradient(150deg, #e8eef1, #f6f8f8);
}
.is-compact .rack-view {
  border-width: 6px 3px 5px;
}
.is-compact .rack-view::before,
.is-compact .rack-view::after {
  display: none;
}
.is-compact .rack-ruler {
  flex-basis: 18px;
  border-right-width: 2px;
}
.is-compact .ruler-mark {
  font-size: 6px;
  border-bottom-color: #3b454b;
}
.is-compact .rack-frame {
  border-inline-width: 2px;
}
.is-compact .rack-frame::before,
.is-compact .rack-frame::after {
  display: none;
}
.is-compact .servers-container {
  padding: 0 1px;
}
.is-compact .rack-server {
  padding: 0 3px;
  gap: 2px;
  border-left-width: 3px;
}
.is-compact .rack-server::after {
  inset: 1px 1px 1px auto;
  width: 2px;
}
.is-compact .server-sn {
  font-size: 7px;
}
.is-compact .server-size {
  font-size: 6px;
}
.is-compact .server-drive-bank,
.is-compact .port-bank {
  margin: 0;
}
.is-compact .port-bank {
  padding: 0 2px;
  gap: 1px;
}
.is-compact .port-bank i {
  width: 2px;
  height: 2px;
  border: 0;
}
.is-compact .rack-server[data-chassis="4u"],
.is-compact .rack-server[data-chassis="8u"] {
  padding-block: 2px;
  gap: 1px;
}
.is-compact .rack-u-slot.empty:hover {
  background: transparent;
}
</style>

<style scoped>
.rack-server.has-conflict {
  outline: 2px solid #f56c6c;
  outline-offset: -2px;
  z-index: 6;
}
.rack-drop-preview.is-conflict {
  border-color: #e6a23c;
  background: rgba(230, 162, 60, 0.24);
  box-shadow: inset 0 0 8px rgba(230, 162, 60, 0.45), 0 0 6px rgba(230, 162, 60, 0.5);
}
</style>
