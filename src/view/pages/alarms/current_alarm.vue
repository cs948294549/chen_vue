<template>
  <div class="parent-nested-page">
    <!-- 级别统计条：告警页最该一眼看到的信息，点一下就按它筛选。
         show-pending=false：这一页全是待处理的，那张卡等于重复显示总数 -->
    <AlarmStatsBar
      :groups="rawAlarmData"
      :active-severity="filter_severity"
      :active-status="filter_status"
      :active-muted="filter_muted"
      :has-filter="hasFilter"
      :show-pending="false"
      @pick="handleStatPick"
    />

    <!-- 操作栏：批量处理 + 筛选 + 展开折叠 + 刷新状态 -->
    <div class="global-operation-bar">
      <el-button type="primary" @click="handle_syslog" size="mini">处理选中告警</el-button>
      <!-- 屏蔽单独一个按钮：它不是改状态，是往 syslog_mute_rule 插规则 -->
      <el-button type="warning" @click="openMuteDialog" size="mini">屏蔽告警</el-button>
      <el-button type="success" :loading="isload" @click="extractLog" size="mini">导出告警数据</el-button>
      <el-button @click="expandAll" size="mini">全部展开</el-button>
      <el-button @click="collapseAll" size="mini">全部折叠</el-button>

      <el-select v-model="filter_state" placeholder="告警状态" size="mini" clearable class="filter-select">
        <el-option label="告警" value="open"></el-option>
        <el-option label="恢复" value="clear"></el-option>
      </el-select>
      <!-- 没有"处理状态"筛选框：这一页只有待处理的（后端按 status=0 过滤），
           筛也筛不出别的。要看已处理/已忽略的去历史告警页 -->
      <el-input v-model="filter_keyword" placeholder="事件码/对象" size="mini" clearable class="filter-input"></el-input>

      <span class="op-spacer"></span>
      <span class="refresh-tip">{{ lastRefreshText }}</span>
      <el-button :type="autoRefresh ? 'warning' : 'info'" @click="toggleAutoRefresh" size="mini" plain>
        {{ autoRefresh ? '暂停自动刷新' : '恢复自动刷新' }}
      </el-button>
      <el-button type="success" @click="fresh_alarm" size="mini" icon="el-icon-refresh">刷新</el-button>
    </div>

    <!-- 引入嵌套折叠列表组件 -->
    <NestedCollapseAlarmList
      :list-data="nestedAlarmListData"
      :collapsedStateCache="collapsedStateCache"
      :menuList="alarmMenu"
      v-if="nestedAlarmListData.length > 0"
      @all-select-change="changeData"
      @collapsed-state-change="handleCollapsedStateChange"
      @bnt_event="handleEvent"
      @view-device-logs="showDeviceLogs"
      @view-device-detail="showDeviceDetail"
    />
    <!-- 空态：区分"真没告警"和"筛选条件没匹配上" -->
    <div class="loading-tip" v-else>
      {{ rawAlarmData.length > 0 ? '当前筛选条件下没有告警，换个条件试试' : '暂无告警' }}
    </div>

    <el-dialog title="查看详情" :visible.sync="diag_detail_show" width="60%" append-to-body>
      <!-- 一条告警底下的日志条数就是列表里那个"N 条日志"（counter），
           窗口长的事件码几千条是常事，所以这里也会被截断 -->
      <div class="device-log-tip" v-if="serverLogTruncated">
        这条告警底下的日志超过 {{ serverLogLimit }} 条，这里只显示最近的 {{ serverLogLimit }} 条。
        <el-button
          type="text"
          size="mini"
          :loading="serverLogLoadingAll"
          @click="loadAllAlarmLogs"
        >加载全部</el-button>
        <span class="device-log-tip-weak">（量大时浏览器会卡顿）</span>
      </div>
      <!-- 引入日志展示组件，传入日志数据 -->
      <LogDisplay
        :log-data="serverLogData"
        :expired="serverLogExpired"
        card-title="系统运行日志"
        container-height="700px"
      />
    </el-dialog>

    <!-- 设备级全部日志：不限指纹，含没产生告警的日志 -->
    <el-dialog :title="deviceLogTitle" :visible.sync="diag_device_log_show" width="70%" append-to-body>
      <!-- 条数超上限时必须说清楚，不能静默截断 —— 看到 1000 条就以为
           只有 1000 条是最糟的情况。"加载全部"带 no_limit 重查一次 -->
      <div class="device-log-tip" v-if="deviceLogTruncated">
        日志条数超过 {{ deviceLogLimit }} 条，这里只显示最近的 {{ deviceLogLimit }} 条。
        <el-button
          type="text"
          size="mini"
          :loading="deviceLogLoadingAll"
          @click="loadAllDeviceLogs"
        >加载全部</el-button>
        <span class="device-log-tip-weak">（量大时浏览器会卡顿，也可以收窄时间范围或去 ES 查）</span>
      </div>
      <LogDisplay
        :log-data="deviceLogData"
        card-title="设备日志（按时间排序）"
        container-height="700px"
      />
    </el-dialog>

    <el-dialog title="处理告警" width="50%" :visible.sync="diag_handle_show" destroy-on-close :close-on-click-modal="false" append-to-body>
      <el-form label-width="100px" ref="handle_form" :model="handle_feature">
        <el-form-item label="选中告警数量" prop="selected_count">
          <el-input style="width: 500px;" placeholder="选中告警数量" v-model="handle_feature.selected_count" disabled readonly></el-input>
        </el-form-item>
        <el-form-item label="类型" prop="p_type">
          <el-select v-model="handle_feature.status" placeholder="请选择类型">
            <el-option v-for="item in typeOptions" :key="item.value" :label="item.label" :value="item.value"></el-option>
          </el-select>
        </el-form-item>
        <el-form-item label="描述信息">
          <el-input v-model="handle_feature.descr"></el-input>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" :loading="isload" @click="submitHandleForm" size="small">确定</el-button>
          <el-button type="info" @click="diag_handle_show=false" size="small">取消</el-button>
        </el-form-item>
      </el-form>
    </el-dialog>

    <!-- 屏蔽告警：往 syslog_mute_rule 插规则，不是改 alarm_list.status。
         L8 按 ip_reg/event_code_reg/object_reg + 时间窗匹配，命中的告警
         打 muted=1 + status=4 不发通知。所以这里要让人选清楚"屏蔽多宽"
         和"屏蔽多久" -->
    <el-dialog title="屏蔽告警（新增静默规则）" width="56%" :visible.sync="diag_mute_show" destroy-on-close :close-on-click-modal="false" append-to-body>
      <el-form label-width="120px" ref="mute_form" :model="mute_feature">
        <el-form-item label="选中告警">
          <el-input style="width: 520px;" v-model="mute_feature.summary" disabled readonly></el-input>
        </el-form-item>
        <el-form-item label="屏蔽范围">
          <el-select v-model="mute_feature.scope" placeholder="请选择范围" style="width: 360px;" @change="refreshMutePreview">
            <el-option v-for="item in muteScopeOptions" :key="item.value" :label="item.label" :value="item.value"></el-option>
          </el-select>
        </el-form-item>
        <el-form-item label="屏蔽时长">
          <el-select v-model="mute_feature.duration" placeholder="请选择时长" style="width: 360px;">
            <el-option v-for="item in muteDurationOptions" :key="item.value" :label="item.label" :value="item.value"></el-option>
          </el-select>
        </el-form-item>
        <el-form-item label="原因" prop="descr">
          <el-input style="width: 520px;" v-model="mute_feature.descr" placeholder="必填，写清为什么屏蔽（如：无法修复风扇，等换设备）"></el-input>
        </el-form-item>
        <el-form-item label="将生成的规则">
          <!-- 把真正要插库的三个判据摊开给人看。屏蔽是"以后都不报"的
               操作，范围写宽了会把真故障一起盖掉，必须让人确认 -->
          <div class="mute-preview">
            <div v-for="(r, idx) in mute_feature.preview" :key="idx" class="mute-preview-row">
              <span class="mute-preview-field">ip_reg</span><code>{{ r.ip_reg || '(不限)' }}</code>
              <span class="mute-preview-field">event_code_reg</span><code>{{ r.event_code_reg || '(不限)' }}</code>
              <span class="mute-preview-field">object_reg</span><code>{{ r.object_reg || '(不限)' }}</code>
            </div>
            <div v-if="!mute_feature.preview || mute_feature.preview.length === 0" class="mute-preview-empty">
              未选中告警
            </div>
            <div class="mute-preview-note" v-if="mute_feature.preview && mute_feature.preview.length > 1">
              选中的告警归并成 {{ mute_feature.preview.length }} 条规则（相同判据的只插一条）
            </div>
          </div>
        </el-form-item>
        <el-form-item>
          <el-button type="warning" :loading="isload" @click="submitMuteForm" size="small">确定屏蔽</el-button>
          <el-button type="info" @click="diag_mute_show=false" size="small">取消</el-button>
        </el-form-item>
      </el-form>
    </el-dialog>

    <!-- 设备详情抽屉：和拓扑页共用 DeviceDetailPanel，只能通过关闭按钮关闭 -->
    <el-drawer
      :visible.sync="deviceDetailVisible"
      direction="rtl"
      size="70%"
      custom-class="alarm-device-drawer"
      :wrapperClosable="false"
      destroy-on-close
      append-to-body>
      <div slot="title" class="drawer-title">
        <i class="el-icon-monitor"></i>设备详情
        <span class="drawer-ip">{{ deviceDetailIp }}</span>
        <el-button type="text" size="mini" icon="el-icon-top-right" @click="openFullDetail">在新页面打开</el-button>
      </div>
      <DeviceDetailPanel v-if="deviceDetailVisible" :ip="deviceDetailIp"></DeviceDetailPanel>
    </el-drawer>

  </div>
</template>

<script>
// 局部引入嵌套折叠列表组件
import NestedCollapseAlarmList from './alarm_sub/NestedCollapseAlarmList.vue';
// 引入日志展示组件
import LogDisplay from './alarm_sub/LogDisplay.vue';
// 级别统计条，和历史告警页共用
import AlarmStatsBar from './alarm_sub/AlarmStatsBar.vue';
import DeviceDetailPanel from '@/components/device/DeviceDetailPanel.vue';
import alarm_api from "@/api/mapis/alarm_interface.js"
import { downloadFile } from '@/utils/downloadUtil';

export default {
  name: 'ParentNestedAlarm',
  components: {
    NestedCollapseAlarmList,LogDisplay,AlarmStatsBar,DeviceDetailPanel
  },
  data() {
    return {
      // 定时器实例（必须保存，用于后续销毁）
      updateTimer: null,


      diag_detail_show:false,
      // 核心：折叠状态缓存对象（{ "ip地址": 折叠状态, ... }）
      collapsedStateCache: {},

      serverLogData: [],
      serverLogExpired: false,
      // 单条告警下钻的截断状态。后端默认返回最近 1000 条
      serverLogTruncated: false,
      serverLogLimit: 0,
      serverLogLoadingAll: false,
      // 这次下钻的是哪条告警。"加载全部"要拿它重查一次
      serverLogAlarmId: 0,

      // 设备级全部日志
      diag_device_log_show: false,
      deviceLogData: [],
      deviceLogTruncated: false,
      // 后端实际用的条数上限，提示文案里要显示，所以存下来不写死
      deviceLogLimit: 0,
      deviceLogLoadingAll: false,
      // 这次查的是哪台设备、哪段时间。"加载全部"要拿它重查一次
      deviceLogQuery: null,
      deviceLogTitle: '设备日志',

      // 设备详情抽屉
      deviceDetailVisible: false,
      deviceDetailIp: '',
      // 接口返回的原始分组数据。页面展示的 nestedAlarmListData 由它过滤出来，
      // 筛选条件变化时不用重新请求
      rawAlarmData: [],

      alarmMenu:[
        {"name": "show_detail",'icon':"el-icon-view",'type':"primary"},
      ],

      // 筛选条件
      filter_severity:"",
      filter_state:"",
      filter_status:"",
      filter_muted:"",
      filter_keyword:"",

      // 自动刷新
      autoRefresh:true,
      lastRefreshAt:0,

      isload:false,
      hanld_cache:"",
      diag_handle_show:false,
      handle_feature:{},
      // 没有 statusOptions：这一页后端按 status=0 过滤，没有处理状态筛选框。
      // 要按处理状态筛去历史告警页
      //
      // typeOptions 是人工处理表单可选值：
      //   不加 5 —— 系统判定忽略是 L5 定级规则自动产生的，不是人能选的
      //   不加 4 —— "屏蔽"不走这个表单了。屏蔽的本质是往告警静默
      //             (syslog_mute_rule) 插一条规则，让 L8 按 ip/事件码/
      //             对象去匹配，而不是把某几行的 status 直接改成 4。
      //             直接改 status 只影响已经存在的这几行，同一个故障
      //             下次再来还是会告警、还会发通知。
      //             屏蔽走单独的"屏蔽告警"按钮，见 openMuteDialog()
      typeOptions:[{"label":"已确认", "value": "1"},{"label":"已处理", "value": "2"},{"label":"忽略", "value": "3"}],

      // 屏蔽弹窗
      diag_mute_show:false,
      mute_feature:{},
      // 屏蔽时长选项。end_time 留空=永久，其余按小时算
      muteDurationOptions:[
        {"label":"1 小时", "value": 1},
        {"label":"6 小时", "value": 6},
        {"label":"12 小时", "value": 12},
        {"label":"1 天", "value": 24},
        {"label":"3 天", "value": 72},
        {"label":"7 天", "value": 168},
        {"label":"永久（手动解除）", "value": 0}
      ],
      // 判据粒度：决定生成的规则匹配多宽
      muteScopeOptions:[
        {"label":"仅这个对象（设备+事件码+对象）", "value": "object"},
        {"label":"这个设备的这类事件（设备+事件码）", "value": "event"},
        {"label":"这个设备的全部告警（仅设备）", "value": "device"}
      ]

    };
  },
  computed: {
    // 按筛选条件过滤，子项全被滤掉的设备整组不显示
    nestedAlarmListData() {
      const kw = this.filter_keyword.trim().toLowerCase();
      const groups = [];
      this.rawAlarmData.forEach(group => {
        const children = (group.children || []).filter(item => {
          if (this.filter_severity && String(item.severity) !== this.filter_severity) return false;
          if (this.filter_state && item.state !== this.filter_state) return false;
          if (this.filter_status && String(item.status) !== this.filter_status) return false;
          if (this.filter_muted && String(Number(item.muted)) !== this.filter_muted) return false;
          if (kw) {
            const hay = `${item.keyword || ''} ${item.alarm_object || ''}`.toLowerCase();
            if (hay.indexOf(kw) === -1) return false;
          }
          return true;
        });
        if (children.length > 0) {
          groups.push({ ...group, children: children });
        }
      });
      return groups;
    },
    lastRefreshText() {
      if (!this.lastRefreshAt) return '尚未刷新';
      const d = new Date(this.lastRefreshAt);
      const pad = (n) => n.toString().padStart(2, '0');
      return `更新于 ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    },
    hasFilter() {
      return !!(this.filter_severity || this.filter_state || this.filter_status
        || this.filter_muted || this.filter_keyword.trim());
    }
  },
  created() {
    // 1. 组件创建时，初始化定时任务（每 30 秒执行一次）
    this.initUpdateTimer();
  },
  mounted() {
    this.fresh_alarm();
  },
  beforeDestroy() {
    // 定时器之前只建不收，离开页面后还在后台每 30 秒打一次接口
    this.clearUpdateTimer();
  },
  methods:{
    /**
     * 初始化 30 秒定时更新定时器
     */
    initUpdateTimer() {
      // 先清理已有定时器（避免重复创建）
      this.clearUpdateTimer();

      // 2. 创建定时任务，每 30000 毫秒（30 秒）执行一次 fetchDataUpdate
      this.updateTimer = setInterval(() => {
        this.fresh_alarm();
      }, 30000); // 30 * 1000 = 30000 毫秒
    },

    /**
     * 清理定时任务
     */
    clearUpdateTimer() {
      if (this.updateTimer) {
        clearInterval(this.updateTimer);
        this.updateTimer = null; // 重置定时器实例，避免残留
      }
    },
    /**
     * 处理子组件上报的折叠状态变化（核心事件处理方法）
     * @param {Object} payload 子组件传递的载荷对象 { ip, isExpanded }
     */
    handleCollapsedStateChange(payload) {
      // 1. 解构载荷数据，做容错处理（避免子组件传递数据异常导致报错）
      const { ip, isExpanded } = payload || {};
      if (!ip || isExpanded === undefined) {
        console.warn('折叠状态更新失败：缺少有效参数');
        return;
      }

      // 2. 核心：使用 $set 更新缓存对象，保证 Vue 响应式更新
      // 原因：Vue 2 无法检测对象属性的新增/修改，$set 可触发视图更新，同步到子组件
      this.$set(this.collapsedStateCache, ip, isExpanded);

      // 3. 可选：打印日志，便于调试
      // console.log(`设备 ${ip} 折叠状态更新：`, isExpanded ? '展开' : '折叠');
    },

    changeData(val){
      // console.log("变更了数据===", val)
      this.hanld_cache = val["inner"]
    },

    handleEvent(key, data){
      if(key=="show_detail"){
        this.showDetail(data)
      }
    },
    /**
     * 单条告警下钻：这条告警底下有哪些原子日志（按指纹 + 时间范围）
     *
     * 后端默认返回最近 1000 条，超了弹窗顶部给提示和"加载全部"的入口
     */
    showDetail(item){
      this.serverLogData=[]
      this.serverLogExpired=false
      this.serverLogTruncated=false
      this.serverLogLimit=0
      this.serverLogLoadingAll=false
      this.serverLogAlarmId=item["alarm_id"]
      this.fetchAlarmLogs(false)
    },

    /**
     * 点"加载全部"：带 no_limit 重查一次
     */
    loadAllAlarmLogs(){
      if(!this.serverLogAlarmId) return
      this.serverLogLoadingAll = true
      this.fetchAlarmLogs(true)
    },

    /**
     * 拉这条告警的原子日志。noLimit=true 时后端全量返回
     * @param {Boolean} noLimit
     */
    fetchAlarmLogs(noLimit){
      let that = this
      if(!this.serverLogAlarmId) return
      const post_data = {"alarm_id": this.serverLogAlarmId}
      if(noLimit) post_data["no_limit"] = true

      alarm_api.getAlarmLogDetail(post_data,{}).then(function (response) {
        that.serverLogLoadingAll = false
        if(response.data.code==0){
          const detail = response.data["data"] || {}
          that.serverLogData=detail["logs"] || []
          that.serverLogExpired=!!detail["expired"]
          that.serverLogTruncated=!!detail["truncated"]
          that.serverLogLimit=Number(detail["limit"]) || 0
          that.diag_detail_show=true
          if(noLimit){
            that.$message({
              type: 'success',
              message: '已加载全部 ' + that.serverLogData.length + ' 条'
            });
          }
        }else{
          that.$message({
            type: 'error',
            message: '查询失败，请重试'+response.data.message
          });
        }
      })
      .catch(function (error) {
        that.serverLogLoadingAll = false
        console.log(error)
      })
    },

    /**
     * 设备级全部日志：这台设备在告警窗口内的所有日志，不限指纹
     *
     * 后端不限时间跨度，只限条数（默认 1000）。超了返回 truncated=True，
     * 弹窗顶部给提示和"加载全部"的入口
     * @param {Object} payload { ip, hostname, start_ts, end_ts }
     */
    showDeviceLogs(payload){
      this.deviceLogData = []
      this.deviceLogTruncated = false
      this.deviceLogLimit = 0
      this.deviceLogLoadingAll = false
      this.deviceLogTitle = '设备日志 - ' + (payload.hostname || payload.ip)
      // 存下来给"加载全部"重查用
      this.deviceLogQuery = {
        ip: payload.ip,
        start_ts: payload.start_ts,
        end_ts: payload.end_ts
      }
      this.fetchDeviceLogs(false)
    },

    /**
     * 点"加载全部"：带 no_limit 重查一次
     */
    loadAllDeviceLogs(){
      if(!this.deviceLogQuery) return
      this.deviceLogLoadingAll = true
      this.fetchDeviceLogs(true)
    },

    /**
     * 打开设备详情抽屉（与拓扑页共用 DeviceDetailPanel）
     * @param {Object} payload { ip }
     */
    showDeviceDetail(payload){
      const ip = payload && payload.ip
      if(!ip) return
      this.deviceDetailIp = ip
      this.deviceDetailVisible = true
    },
    openFullDetail(){
      if(!this.deviceDetailIp) return
      const route = this.$router.resolve({ path: '/pages/device/device_detail', query: { dev: this.deviceDetailIp } })
      window.open(route.href, '_blank')
    },

    /**
     * 拉设备日志。noLimit=true 时后端全量返回，不设条数上限
     * @param {Boolean} noLimit
     */
    fetchDeviceLogs(noLimit){
      let that = this
      if(!this.deviceLogQuery) return
      const post_data = Object.assign({}, this.deviceLogQuery)
      if(noLimit) post_data["no_limit"] = true

      alarm_api.getDeviceLogDetail(post_data, {}).then(function (response) {
        that.deviceLogLoadingAll = false
        if(response.data.code==0){
          const detail = response.data["data"] || {}
          that.deviceLogData = detail["logs"] || []
          that.deviceLogTruncated = !!detail["truncated"]
          that.deviceLogLimit = Number(detail["limit"]) || 0
          that.diag_device_log_show = true
          if(that.deviceLogData.length === 0){
            that.$message({
              type: 'info',
              message: '这段时间内没有日志记录（alarm_log 只留 7 天）'
            });
          }else if(noLimit){
            that.$message({
              type: 'success',
              message: '已加载全部 ' + that.deviceLogData.length + ' 条'
            });
          }
        }else{
          that.$message({
            type: 'error',
            message: '查询失败：'+response.data.message
          });
        }
      })
      .catch(function (error) {
        that.deviceLogLoadingAll = false
        console.log(error)
        that.$message({ type: 'error', message: '查询异常，请重试' })
      })
    },
    handle_syslog(){
      if(this.hanld_cache.length<=0){
        this.$message({
          type: 'error',
          message: '未选中告警'
        });
        return
      }
      this.$set(this.handle_feature, 'selected_count', this.hanld_cache.length)
      this.diag_handle_show=true
    },
    submitHandleForm(){
      // console.log("提交状态修改===", this.hanld_cache, this.handle_feature)
      let that = this
      let post_data = {}
      post_data["alarm_ids"] = this.hanld_cache
      post_data["handler"] = "chensong"
      post_data["status"] = String(this.handle_feature["status"])
      post_data["descr"] = this.handle_feature["descr"] || ""
      alarm_api.handleAlarmByIds(post_data,{}).then(function (response) {
        // console.log("handle log===",response.data)
        if(response.data.code==0){
          that.$message({
            type: 'success',
            message: '处理成功'
          });
          that.diag_handle_show=false
          that.fresh_alarm()
        }else{
          that.$message({
            type: 'error',
            message: '处理失败，请重试'+response.data.message
          });
        }
      })
      .catch(function (error) {
        console.log(error)
      })
    },

    /**
     * 从选中的 alarm_id 反查完整的告警对象
     *
     * **只在打开弹窗那一刻调一次**，结果存进 mute_feature.rows 当快照。
     * 提交时不要再调 —— 页面 30 秒自动刷新一次，刷新会清掉子组件的
     * 选中状态，这时候再查就是空的。
     *
     * hanld_cache 里只有 alarm_id（子组件的 getInnerItemUniqueKey 返回它），
     * 但构造静默规则要 ip / keyword / alarm_object 三个字段，得回 rawAlarmData
     * 里捞。用 String 比较：alarm_id 从后端过来可能是数字也可能是字符串
     *
     * **ip 要从外层 group 上取**：数据是按设备分组的，ip/hostname 在
     * group 那一层，子项只有 keyword/alarm_object/severity 这些
     * （见 NestedCollapseAlarmList 里 outerItem.ip 和 innerItem.* 的用法）。
     * 直接取 item.ip 会拿到 undefined，生成的 ip_reg 是 '^$'，规则永远
     * 匹配不上 —— 所以这里把 group 的 ip 挂到返回的行上
     */
    selectedAlarmRows(){
      const ids = (this.hanld_cache || []).map(id => String(id))
      const rows = []
      this.rawAlarmData.forEach(group => {
        (group.children || []).forEach(item => {
          if (ids.indexOf(String(item.alarm_id)) !== -1) {
            rows.push(Object.assign({}, item, {
              ip: item.ip || group.ip,
              hostname: item.hostname || group.hostname
            }))
          }
        })
      })
      return rows
    },

    /**
     * 正则转义：把设备 IP、事件码、对象名里的元字符escape掉
     *
     * 这三个判据在 L8 是当**正则**用的（re.search），不转义的话
     * "10.39.240.32" 里的点号会匹配任意字符，把 10x39x240x32 这种
     * 不存在的地址也算命中
     */
    escapeRegex(text){
      return String(text == null ? '' : text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    },

    /**
     * 按选中的范围生成要插的规则（去重）
     *
     * 三档范围对应三种判据组合，越往下越宽：
     *   object  设备 + 事件码 + 对象   只屏蔽这一个口/这一个电源
     *   event   设备 + 事件码          这台设备的这类事件全屏蔽
     *   device  只有设备               这台设备的所有告警全屏蔽
     *
     * 加 ^...$ 锚定：不锚的话 re.search 是子串匹配，"IF_DOWN" 会命中
     * 未来可能出现的 "IF_DOWN_XXX"，10.39.240.3 会命中 10.39.240.32
     */
    buildMuteRules(){
      // 用打开弹窗时存下的快照，**不要**重新读 hanld_cache ——
      // 这个页面每 30 秒自动刷新一次（initUpdateTimer），刷新会重建
      // 列表、清掉子组件的选中状态。弹窗开着的这段时间里只要赶上一次
      // 刷新，再去读实时选中状态就是空的，提交时就报"没有可生成的规则"
      const rows = this.mute_feature.rows || []
      const scope = this.mute_feature.scope || 'object'
      const seen = {}
      const rules = []
      rows.forEach(item => {
        const ip = '^' + this.escapeRegex(item.ip) + '$'
        let event_code_reg = ''
        let object_reg = ''
        if (scope === 'object') {
          event_code_reg = '^' + this.escapeRegex(item.keyword) + '$'
          object_reg = '^' + this.escapeRegex(item.alarm_object) + '$'
        } else if (scope === 'event') {
          event_code_reg = '^' + this.escapeRegex(item.keyword) + '$'
        }
        const rule = { ip_reg: ip, event_code_reg: event_code_reg, object_reg: object_reg }
        // 同判据的只插一条：选了同一个口的 down 和 up 两行，object 范围下
        // 生成的判据一样，没必要插两条一样的规则
        const key = rule.ip_reg + '|' + rule.event_code_reg + '|' + rule.object_reg
        if (!seen[key]) {
          seen[key] = true
          rules.push(rule)
        }
      })
      return rules
    },

    refreshMutePreview(){
      this.$set(this.mute_feature, 'preview', this.buildMuteRules())
    },

    openMuteDialog(){
      if(this.hanld_cache.length<=0){
        this.$message({
          type: 'error',
          message: '未选中告警'
        });
        return
      }
      const rows = this.selectedAlarmRows()
      if(rows.length<=0){
        // alarm_id 对不上 rawAlarmData，多半是选完之后列表刷新过
        this.$message({
          type: 'error',
          message: '选中的告警已失效，请刷新后重新选择'
        });
        return
      }
      // rows 存进快照：弹窗开着时页面可能自动刷新（30秒一次）把选中状态
      // 清掉，后面 buildMuteRules() 只认这份快照，不再读 hanld_cache
      // 默认最窄的范围，避免手一抖屏蔽一整台设备
      this.mute_feature = {
        rows: rows,
        summary: rows.length + ' 条告警（' + rows.slice(0, 3).map(
          r => (r.ip || '-') + ' ' + (r.keyword || '-')).join('；')
          + (rows.length > 3 ? ' …' : '') + '）',
        scope: 'object',
        duration: 24,
        descr: '',
        preview: []
      }
      this.refreshMutePreview()
      this.diag_mute_show = true
    },

    /**
     * 提交屏蔽：往 syslog_mute_rule 插规则
     *
     * 不调 handleAlarmByIds 改 status —— 那只影响已经存在的这几行，
     * 同一个故障下次再来还是会告警、还会发通知。插规则才是"以后都不报"。
     *
     * 插完不用再手动改这几行的状态：L8 的 handle() 在告警产生那一刻判
     * mute，规则 60 秒内被加载，下一条日志进来就会命中、自动打上
     * muted=1 + status=4
     */
    submitMuteForm(){
      const descr = (this.mute_feature.descr || '').trim()
      if(!descr){
        this.$message({ type: 'error', message: '请填写屏蔽原因' });
        return
      }
      const rules = this.buildMuteRules()
      if(rules.length<=0){
        this.$message({ type: 'error', message: '没有可生成的规则' });
        return
      }

      // 时间窗：start_time 用当前时刻（立即生效），end_time 按时长算。
      // 两个字段都是 epoch 秒的字符串 —— 后端 VARCHAR(10) 存的是
      // epoch，不是 datetime，传日期字符串的话 L8 取规则时那句
      // `start_time <= now` 做字符串比较会直接把规则过滤掉
      const now = Math.floor(Date.now() / 1000)
      const hours = Number(this.mute_feature.duration || 0)
      const start_time = String(now)
      const end_time = hours > 0 ? String(now + hours * 3600) : ''

      let that = this
      this.isload = true
      // 逐条插：接口是单条的（add_mute_rule），多条就并发发
      const tasks = rules.map(rule => alarm_api.addMuteRule({
        ip_reg: rule.ip_reg,
        event_code_reg: rule.event_code_reg,
        object_reg: rule.object_reg,
        start_time: start_time,
        end_time: end_time,
        enabled: 1,
        descr: descr
      }, {}))

      Promise.all(tasks).then(function (responses) {
        that.isload = false
        const failed = responses.filter(r => !r || !r.data || r.data.code != 0)
        if(failed.length === 0){
          that.$message({
            type: 'success',
            message: '已新增 ' + rules.length + ' 条静默规则，'
              + (end_time ? '生效至 ' + new Date(Number(end_time) * 1000).toLocaleString() : '永久生效')
              + '。规则 60 秒内生效，之后产生的告警不再发通知'
          });
          that.diag_mute_show = false
          that.fresh_alarm()
        }else{
          that.$message({
            type: 'error',
            message: rules.length + ' 条规则里有 ' + failed.length + ' 条插入失败：'
              + (failed[0] && failed[0].data ? failed[0].data.message : '未知错误')
          });
        }
      })
      .catch(function (error) {
        that.isload = false
        console.log(error)
        that.$message({ type: 'error', message: '新增静默规则异常，请重试' });
      })
    },

    fresh_alarm(){
      let that = this
      alarm_api.getCurrentAlarm({},{}).then(function (response) {
        // console.log("current log===",response.data)
        if(response.data.code==0){
          const newData = response.data["data"] || [];
          // 保留数组引用，仅清空内容并添加新数据（避免子组件整体重渲染）
          that.rawAlarmData.splice(0);
          that.rawAlarmData.push(...newData);
          that.lastRefreshAt = Date.now();
        }else{
          that.$message({
            type: 'error',
            message: '查询失败，请重试'+response.data.message
          });
        }
      })
      .catch(function (error) {
        console.log(error)
      })
    },

    /**
     * 统计条点击：再点一次同一张卡取消该筛选
     * @param {Object} payload { type: reset/severity/status/muted, value }
     */
    handleStatPick({ type, value }){
      if(type === 'reset'){
        this.resetFilter()
        return
      }
      const field = { severity: 'filter_severity', status: 'filter_status', muted: 'filter_muted' }[type]
      if(!field) return
      this[field] = this[field] === value ? '' : value
    },
    resetFilter(){
      this.filter_severity = ''
      this.filter_state = ''
      this.filter_status = ''
      this.filter_muted = ''
      this.filter_keyword = ''
    },

    /** 全部展开/折叠：把当前可见设备的 ip 一次性写进折叠状态缓存 */
    expandAll(){
      this.nestedAlarmListData.forEach(group => {
        this.$set(this.collapsedStateCache, group.ip, true)
      })
    },
    collapseAll(){
      this.nestedAlarmListData.forEach(group => {
        this.$set(this.collapsedStateCache, group.ip, false)
      })
    },

    toggleAutoRefresh(){
      this.autoRefresh = !this.autoRefresh
      if(this.autoRefresh){
        this.initUpdateTimer()
        this.$message({ type: 'success', message: '已恢复 30 秒自动刷新' })
      }else{
        this.clearUpdateTimer()
        this.$message({ type: 'info', message: '已暂停自动刷新' })
      }
    },

    extractLog(){
      // console.log("导出选中日志==", this.hanld_cache)
      let that = this
      if(this.hanld_cache.length<=0){
        this.$message({
          type: 'error',
          message: '未选中日志'
        });
        return
      }
      this.isload=true
      alarm_api.getAlarmByIds({"alarm_ids":this.hanld_cache},{}).then(function (response) {
        // console.log("log extract===",response.data)
        if(response.data.code==0){
          const newData = response.data["data"] || [];
          that.getExportContent(newData)
        }else{
          that.$message({
            type: 'error',
            message: '查询失败，请重试'+response.data.message
          });
        }
        that.isload=false
      })
      .catch(function (error) {
        console.log(error)
      })
    },

    getExportContent(alarm_datas){
      const device_log = {}
      alarm_datas.forEach((alarm, index) => {
        const hw = [alarm["vendor"], alarm["hardware"]].filter(Boolean).join(' ')
        let label = `[${alarm["ip"]}]${alarm["hostname"]}${hw ? ' (' + hw + ')' : ''}`
        if(!device_log[label]){
          device_log[label]=[]
        }
        device_log[label].push(alarm)
      });
      let exportContent = '';

      // 遍历顶层对象（获取 hostname 和对应的告警数组）
      const hostnameEntries = Object.entries(device_log);
      for (const [hostname, hostnameAlarms] of hostnameEntries) {
        // 拼接 hostname 分隔符（格式：=======hostname=========）
        const separator = `\n=======${hostname}=========\n`;
        exportContent += separator;

        // 拼接当前 hostname 下的所有聚合告警，一行一条。object_alias
        // 目前只有接口对象会有值（端口描述），没有就不加这段括号
        hostnameAlarms.forEach((alarm, index) => {
          const objectText = alarm.object_alias ? `${alarm.alarm_object}(${alarm.object_alias})` : alarm.alarm_object;
          const logLine = `[P${alarm.severity}][${alarm.state}] ${alarm.keyword} ${objectText} 条数:${alarm.counter} ${alarm.msg}\n`;
          exportContent += logLine;
        });
      }

      // 生成带时间戳的文件名
      const now = new Date();
      const timeStr = `${now.getFullYear()}${(now.getMonth() + 1).toString().padStart(2, '0')}${now.getDate().toString().padStart(2, '0')}${now.getHours().toString().padStart(2, '0')}${now.getMinutes().toString().padStart(2, '0')}`;
      const fileName = `switch_log_${timeStr}.log`;

      // 调用下载工具函数
      downloadFile(exportContent, fileName, 'text/plain');
    }


  },
};
</script>

<style scoped>
/* 原来写死 max-height:600px，告警一多就全挤在一个小滚动框里，
   外面大片空白。改成跟着视口走，页面自己滚 */
.parent-nested-page {
  width: 95%;
  max-width: 1600px;
  margin: 20px auto;
  padding: 20px;
  background-color: #f5f7fa;
  border-radius: 10px;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.06);
  box-sizing: border-box;
}

.loading-tip {
  font-size: 14px;
  color: #606266;
  padding: 50px 30px;
  text-align: center;
  background-color: #ffffff;
  border: 1px dashed #e4e7ed;
  border-radius: 8px;
}

/* 统计条的样式在 alarm_sub/AlarmStatsBar.vue 里 */

/* ---------- 操作/筛选栏 ---------- */
.global-operation-bar {
  margin-bottom: 16px;
  padding: 12px 16px;
  background-color: #ffffff;
  border: 1px solid #e4e7ed;
  border-radius: 8px;
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  align-items: center;
}

.filter-select {
  width: 120px;
}

.filter-input {
  width: 160px;
}

/* 把刷新相关的挤到最右边，和左边的操作按钮分开 */
.op-spacer {
  flex: 1;
  min-width: 10px;
}

.refresh-tip {
  font-size: 12px;
  color: #909399;
  white-space: nowrap;
}

/* 设备日志超上限的提示 */
.device-log-tip {
  margin-bottom: 10px;
  padding: 8px 12px;
  font-size: 13px;
  color: #e6a23c;
  background-color: #fdf6ec;
  border: 1px solid #faecd8;
  border-radius: 4px;
}

/* 屏蔽弹窗里"将生成的规则"预览区。屏蔽是"以后都不报"的操作，
   范围写宽了会把真故障一起盖掉，所以把要插库的三个判据摊开给人确认 */
.mute-preview {
  width: 520px;
  padding: 8px 10px;
  background-color: #fafafa;
  border: 1px solid #ebeef5;
  border-radius: 4px;
  font-size: 12px;
  line-height: 1.9;
  max-height: 180px;
  overflow-y: auto;
}

.mute-preview-row {
  white-space: nowrap;
  overflow-x: auto;
}

.mute-preview-field {
  display: inline-block;
  margin: 0 4px 0 10px;
  color: #909399;
}

.mute-preview-row:first-child .mute-preview-field:first-child {
  margin-left: 0;
}

.mute-preview code {
  padding: 1px 5px;
  color: #c7254e;
  background-color: #f9f2f4;
  border-radius: 3px;
}

.mute-preview-empty {
  color: #909399;
}

.mute-preview-note {
  margin-top: 4px;
  color: #e6a23c;
}

/* "加载全部"后面那句补充说明，弱化处理，不跟按钮抢 */
.device-log-tip-weak {
  color: #b88230;
  font-size: 12px;
}

/* 设备详情抽屉 */
.drawer-title {
  display: flex;
  align-items: center;
  font-size: 16px;
  font-weight: 600;
  color: #303133;
}
.drawer-title > i {
  margin-right: 6px;
  color: #409eff;
}
.drawer-ip {
  margin: 0 12px 0 10px;
  font-size: 13px;
  font-weight: normal;
  color: #606266;
  font-family: Menlo, Consolas, "Courier New", monospace;
}
</style>

<style>
/* 抽屉 append-to-body，需非 scoped 样式 */
.alarm-device-drawer .el-drawer__header {
  margin-bottom: 0;
  padding: 14px 20px;
  border-bottom: 1px solid #ebeef5;
}
.alarm-device-drawer .el-drawer__body {
  padding: 16px 20px;
  overflow-y: auto;
}
</style>
