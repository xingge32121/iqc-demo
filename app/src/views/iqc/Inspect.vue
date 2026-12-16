<script setup>
import { computed, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElNotification } from 'element-plus'
import { useDemo } from '../../store/demo.js'
import { judge } from '../../domain/judge.js'
import StockInDialog from '../../components/StockInDialog.vue'

const d = useDemo()
const route = useRoute()
const router = useRouter()

const isOqc = computed(() => route.path.startsWith('/oqc'))
const order = computed(() => {
  const src = isOqc.value ? d.oqcOrders : d.iqcOrders
  return src.find(o => o.no === route.params.no)
})
/* 返回：未完成回申请质检，已完成回质检完成 */
const listPath = computed(() => {
  if (isOqc.value) return '/inspection/done?kind=OQC'
  return order.value && order.value.status !== '待检'
    ? '/inspection/done?kind=IQC'
    : '/inspection/request?kind=IQC'
})
const product = computed(() => (order.value ? d.productsByCode[order.value.productCode] : null))
const supplier = computed(() => (order.value ? d.suppliersByCode[order.value.supplierCode] : null))
const delivery = computed(() => (order.value ? d.deliveries.find(x => x.no === order.value.arrivalNo) : null))
const dLine = computed(() => (delivery.value && order.value ? delivery.value.lines.find(l => l.ln === order.value.lineNo) : null))
const plan = computed(() => (order.value ? d.planFor(product.value ? product.value.categoryId : null) : { items: [], version: 0 }))
const editable = computed(() => order.value && order.value.status === '待检' &&
  (!order.value.requestStatus || order.value.requestStatus === '已审核') && d.can('iqc.inspect'))

const items = computed(() => {
  if (!order.value) return []
  if (order.value.status === '待检') return d.itemsForOrder(order.value)
  return order.value.items.length ? order.value.items : d.itemsForOrder(order.value)
})

const vals = reactive({})
const resultDialog = ref(false)
const submitResult = ref(null)

function init () {
  if (!order.value) return
  items.value.forEach(it => {
    const existed = (order.value.items || []).find(x => x.code === it.code)
    vals[it.code] = { value: existed ? existed.value : '', photo: existed ? existed.photo : false, url: '', comment: '' }
  })
}
init()

const grouped = computed(() => {
  const map = {}
  items.value.forEach(it => {
    if (!map[it.group]) map[it.group] = []
    map[it.group].push(it)
  })
  return Object.entries(map).map(([group, list]) => ({ group, list }))
})

const judged = computed(() => items.value.filter(it => vals[it.code] && vals[it.code].value !== '' && vals[it.code].value !== undefined).length)

/* 已提交的单用存档结果，待检的单用实时判定 */
function okOf (it) {
  if (order.value && order.value.status !== '待检' && it.ok !== undefined) return it.ok
  return judge(it, vals[it.code] ? vals[it.code].value : '').ok
}
const msgOf = (it) => (okOf(it) === true ? '合格' : okOf(it) === false ? '不合格' : '')

const ngList = computed(() => items.value.filter(it => okOf(it) === false))
const missingPhoto = computed(() => items.value.filter(it => it.photo && !(vals[it.code] && vals[it.code].photo)))

/* ---------- 处置建议（仅 IQC） ---------- */
const NG_TYPES = ['外观', '尺寸', '电气', '包装', '其他']
const disposition = ref('入库')
const ngType = ref('')
const ngDesc = ref('')
watch(() => ngList.value.length, n => {
  if (isOqc.value) return
  disposition.value = n ? '隔离待处理' : '入库'
}, { immediate: true })
const inspectRate = computed(() => {
  const o = order.value
  return o && o.qty ? (((o.sampleQty || 0) / o.qty) * 100).toFixed(1) + '%' : '—'
})
function inferNgType () {
  const g = (ngList.value[0] || {}).group || ''
  if (g.includes('外观')) return '外观'
  if (g.includes('尺寸')) return '尺寸'
  if (g.includes('电气') || g.includes('性能')) return '电气'
  if (g.includes('包装')) return '包装'
  return ngList.value.length ? '其他' : ''
}

const stockDialog = ref(false)
const canStock = computed(() => !!order.value && ['已放行', '让步放行'].includes(order.value.status) && d.can('stock.in'))

const currentVerdict = computed(() => {
  if (!ngList.value.length) return { cls: 'ok', text: '当前输入：全部合格', detail: '未发现超差项' }
  return {
    cls: 'ng',
    text: `当前输入：${ngList.value.length} 项不合格`,
    detail: ngList.value.map(i => `${i.name} ${vals[i.code].value}${i.unit || ''}`).join('、')
  }
})

function mark (code, v) {
  vals[code].value = v
}
function onValue (it) {
  const r = judge(it, vals[it.code].value)
  if (r.ok === false) {
    /* 只为即时反馈，真正判定在提交时 */
  }
}

function pickPhoto (it, file) {
  const f = (file && file.raw) || file
  if (!f || !f.size) return
  const reader = new FileReader()
  reader.onload = () => {
    vals[it.code].photo = true
    vals[it.code].url = reader.result
  }
  reader.readAsDataURL(f)
}

function demoBad () {
  items.value.forEach(it => {
    if (it.type === 'bool') { vals[it.code].value = 'OK'; vals[it.code].photo = it.photo ? true : vals[it.code].photo }
    else if (it.code === 'QI-006') { vals[it.code].value = 7.8 }
    else if (it.code === 'QI-004') { vals[it.code].value = 8.02 }
    else if (it.code === 'QI-008') { vals[it.code].value = 28 }
    else if (it.code === 'QI-009') { vals[it.code].value = 0.8 }
    else if (it.code === 'QI-005') { vals[it.code].value = 25.01 }
    else if (it.code === 'QI-003') { vals[it.code].value = 'OK' }
    else if (it.type === 'num') { vals[it.code].value = it.min }
  })
  ElMessage.warning('已填入一组实测值：接触电阻 7.8mΩ 超过 ≤5mΩ —— 注意看红色高亮')
}

function demoGood () {
  items.value.forEach(it => {
    if (it.type === 'bool') vals[it.code].value = 'OK'
    else if (it.code === 'QI-004') vals[it.code].value = 8.01
    else if (it.code === 'QI-005') vals[it.code].value = 25.02
    else if (it.code === 'QI-006') vals[it.code].value = 3.2
    else if (it.code === 'QI-007') vals[it.code].value = 2000
    else if (it.code === 'QI-008') vals[it.code].value = 26
    else if (it.code === 'QI-009') vals[it.code].value = 0.82
    else if (it.type === 'num') vals[it.code].value = it.min
  })
  ElMessage.success('已填入一组合格实测值')
}

function submit () {
  if (!editable.value) return
  const unjudged = items.value.filter(it => vals[it.code].value === '' || vals[it.code].value === undefined)
  if (unjudged.length) return ElMessage.warning(`还有 ${unjudged.length} 项未判定：${unjudged.map(i => i.name).join('、')}`)
  if (missingPhoto.value.length) {
    return ElMessage.error(`「必须拍照」项缺少照片：${missingPhoto.value.map(i => i.name).join('、')}`)
  }
  const res = isOqc.value
    ? d.submitOqc(order.value.no, vals)
    : d.submitInspection(order.value.no, vals, {
      disposition: disposition.value,
      ngType: ngType.value || inferNgType(),
      ngDesc: ngDesc.value.trim() || ngList.value.map(i => `${i.name}（实测 ${vals[i.code].value}${i.unit || ''}）`).join('；')
    })
  submitResult.value = res
  if (!res.verdict.ok) {
    resultDialog.value = true
  } else {
    ElNotification({
      title: '检验完成 · 合格放行',
      message: `${order.value.no} 已判定合格，良率 ${order.value.rate}，库存状态：已放行`,
      type: 'success', duration: 3600
    })
  }
}

const bCls = s => ({ CR: 'b-ng', MA: 'b-warn', MI: 'b-info' }[s] || 'b-gray')
</script>

<template>
  <template v-if="order">
    <div class="page-head">
      <h2>{{ isOqc ? '出货检验' : '检验作业' }}</h2>
      <span class="mono muted">
        {{ order.no }}
        <template v-if="order.inspectNo && order.inspectNo !== order.no"> · 检验单 {{ order.inspectNo }}</template>
      </span>
      <span class="b" :class="order.status === '待检' ? 'b-warn' : order.result === '合格' ? 'b-ok' : 'b-ng'">{{ order.status }}</span>
      <span class="spacer" />
      <el-button size="small" @click="router.push(listPath)">返回列表</el-button>
      <el-button v-if="!isOqc" size="small" type="primary" plain @click="router.push('/iqc/mobile/' + order.no)">
        <el-icon><Cellphone /></el-icon> 手机端
      </el-button>
      <el-button v-if="order.status !== '待检'" size="small" type="primary" @click="router.push('/quality/exceptions')">查看异常台账</el-button>
      <el-button v-if="canStock" size="small" type="success" @click="stockDialog = true">
        <el-icon><Box /></el-icon> 入库
      </el-button>
    </div>

    <div v-if="order.stockLoc" class="panel" style="border-color:#bae0c8;background:#f4fbf6">
      <div class="panel-b small" style="color:#15803d">
        已入库：<b>{{ order.stockNo }}</b> · {{ order.stockLoc }} · {{ order.stockAt }}（可在「入库检验」列表查看库存流水）
      </div>
    </div>

    <div class="panel">
      <div class="panel-b" style="display:flex;gap:22px;flex-wrap:wrap;align-items:center">
        <div>
          <div class="tiny muted2">料号</div>
          <div class="mono" style="font-weight:600">{{ order.productCode }}</div>
        </div>
        <div style="min-width:260px">
          <div class="tiny muted2">产品</div>
          <div>{{ product && product.name }}</div>
        </div>
        <div v-if="isOqc">
          <div class="tiny muted2">订单号</div>
          <div class="mono">{{ order.orderNo }}</div>
        </div>
        <div v-if="isOqc">
          <div class="tiny muted2">上级料号</div>
          <div class="mono">{{ order.parentCode || '—' }}</div>
        </div>
        <div v-if="!isOqc">
          <div class="tiny muted2">供应商</div>
          <div>{{ supplier && supplier.name }}</div>
        </div>
        <div v-if="delivery">
          <div class="tiny muted2">收货</div>
          <div class="mono tiny">{{ delivery.no }}</div>
          <div class="tiny muted2">{{ delivery.receiveAt || delivery.date }}</div>
        </div>
        <div v-if="delivery && delivery.noteDate">
          <div class="tiny muted2">送货单日期</div>
          <div class="tiny">{{ delivery.noteDate }}</div>
        </div>
        <div v-if="delivery && delivery.receiver">
          <div class="tiny muted2">收料员</div>
          <div class="tiny">{{ delivery.receiver }}</div>
        </div>
        <div v-if="delivery && (delivery.warehouse || delivery.storeTag)">
          <div class="tiny muted2">存放</div>
          <div class="tiny">
            {{ delivery.warehouse || '东莞仓' }} · {{ delivery.storeArea || '待检区' }}
            <b class="mono">{{ delivery.storeTag || '' }}</b>
          </div>
        </div>
        <div v-if="dLine && (dLine.spec || dLine.desc)">
          <div class="tiny muted2">纸单信息</div>
          <div v-if="dLine.spec" class="mono tiny">{{ dLine.spec }}</div>
          <div v-if="dLine.desc" class="tiny muted2">{{ dLine.desc }}</div>
          <div class="tiny muted2">送 {{ dLine.sentQty ?? dLine.qty }} / 实收 {{ dLine.qty }}</div>
        </div>
        <div>
          <div class="tiny muted2">来料 / 抽检</div>
          <div><b>{{ order.qty }}</b> / <b>{{ order.sampleQty }}</b> {{ product && product.unit }}
            <span v-if="order.inspectMode" class="chip" style="margin-left:4px">{{ order.inspectMode }}</span>
          </div>
        </div>
        <div>
          <div class="tiny muted2">检验员</div>
          <div :class="order.inspector === '待分配' ? 'warn-txt' : ''">{{ order.inspector }}</div>
        </div>
        <div>
          <div class="tiny muted2">检验方案</div>
          <div>
            v{{ order.planVersion }}
            <span v-if="plan.version > order.planVersion" class="b b-warn" style="margin-left:4px">现行 v{{ plan.version }}</span>
          </div>
        </div>
        <span style="flex:1" />
        <div class="verdict" style="min-width:230px">
          <el-icon :color="missingPhoto.length ? '#f59e0b' : '#0f766e'"><InfoFilled /></el-icon>
          <div class="tiny">
            GB/T 2828.1 一般水平 Ⅱ · AQL 1.0<br />
            抽 {{ order.sampleQty }} · Ac {{ order.ac }} / Re {{ order.re }}
          </div>
        </div>
      </div>
    </div>

    <div v-if="plan.version > order.planVersion" class="panel" style="border-color:#fcd9a4;background:#fffaf0">
      <div class="panel-b small" style="color:#b45309">
        该产品类目的检验方案已升级到 <b>v{{ plan.version }}</b>（{{ plan.items.length }} 项），
        本单仍按 <b>v{{ order.planVersion }}</b> 的快照执行 —— 改方案不会追溯篡改已经开出的检验单，这是审核要求。
      </div>
    </div>

    <div style="display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:12px;align-items:start">
      <div>
        <div v-for="g in grouped" :key="g.group" class="panel">
          <div class="panel-h">
            <b>{{ g.group }}</b>
            <span class="chip gray">{{ g.list.length }} 项</span>
            <span class="spacer" />
            <span class="tiny muted2">{{ g.list[0].way }}为主</span>
          </div>
          <div class="panel-b">
            <div
              v-for="it in g.list" :key="it.code"
              class="item-card"
              :class="{ ng: okOf(it) === false }"
            >
              <div class="t">
                <b>{{ it.name }}</b>
                <span class="mono tiny muted2">{{ it.code }}</span>
                <span class="b" :class="bCls(it.severity)" style="font-size:10px">{{ it.severity }}</span>
                <span v-if="it.photo" class="chip" style="font-size:10px">必须拍照</span>
                <span style="flex:1" />
                <span v-if="okOf(it) === true" class="b b-ok">{{ msgOf(it) }}</span>
                <span v-else-if="okOf(it) === false" class="b b-ng">{{ msgOf(it) }}</span>
                <span class="tiny muted2">{{ it.way }}</span>
              </div>
              <div class="std">判定标准：{{ it.std }}<span v-if="it.unit" class="muted2">（{{ it.unit }}）</span></div>

              <div class="ctl">
                <template v-if="editable">
                  <template v-if="it.type === 'bool'">
                    <el-radio-group
                      :model-value="vals[it.code].value"
                      size="small"
                      @update:model-value="v => mark(it.code, v)"
                    >
                      <el-radio-button value="OK">合格</el-radio-button>
                      <el-radio-button value="NG">不合格</el-radio-button>
                    </el-radio-group>
                  </template>
                  <template v-else>
                    <el-input
                      v-model="vals[it.code].value"
                      size="small" style="width:130px"
                      :placeholder="`${it.min ?? ''} ~ ${it.max ?? ''}`"
                      @input="onValue(it)"
                    >
                      <template #suffix><span class="tiny muted2">{{ it.unit }}</span></template>
                    </el-input>
                    <span class="tiny muted2">实测值</span>
                  </template>

                  <template v-if="it.photo">
                    <el-upload
                      :auto-upload="false" :show-file-list="false" accept="image/*"
                      :on-change="e => pickPhoto(it, e)"
                    >
                      <el-button size="small" :type="vals[it.code].photo ? 'success' : 'default'" plain>
                        <el-icon><Camera /></el-icon> {{ vals[it.code].photo ? '已拍照' : '拍照留证' }}
                      </el-button>
                    </el-upload>
                  </template>
                </template>
                <template v-else>
                  <span class="small">
                    实测值 <b class="mono">{{ vals[it.code].value || '—' }}</b>
                    <span v-if="it.unit" class="muted2">{{ it.unit }}</span>
                    <span v-if="it.photo" class="chip" style="margin-left:6px">{{ vals[it.code].photo ? '照片已存档' : '无照片' }}</span>
                  </span>
                </template>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div style="position:sticky;top:0">
        <div class="panel">
          <div class="panel-h"><b>判定汇总</b></div>
          <div class="panel-b">
            <div class="row-flex" style="justify-content:space-between;margin-bottom:8px">
              <span class="muted small">已判定</span>
              <b>{{ judged }} / {{ items.length }}</b>
            </div>
            <el-progress
              :percentage="items.length ? Math.round(judged / items.length * 100) : 0"
              :stroke-width="8" :show-text="false"
              :color="judged === items.length ? '#16a34a' : '#0f766e'"
            />
            <div class="verdict" :class="currentVerdict.cls" style="margin-top:12px">
              <div>
                <div style="font-weight:600">{{ currentVerdict.text }}</div>
                <div class="tiny muted" style="margin-top:2px">{{ currentVerdict.detail }}</div>
              </div>
            </div>

            <div v-if="missingPhoto.length" class="tiny warn-txt" style="margin-top:8px">
              ⚠ {{ missingPhoto.length }} 项「必须拍照」还没上传，提交会被拦截
            </div>

            <template v-if="editable">
              <template v-if="!isOqc">
                <div class="tiny muted2" style="margin-top:10px">
                  检验比例 <b class="mono">{{ inspectRate }}</b>
                  （抽检 {{ order.sampleQty }} / 来料 {{ order.qty }}）
                </div>
                <template v-if="ngList.length">
                  <div class="tiny muted2" style="margin-top:8px">不合格类型</div>
                  <el-select v-model="ngType" size="small" style="width:100%">
                    <el-option v-for="t in NG_TYPES" :key="t" :label="t" :value="t" />
                  </el-select>
                  <div class="tiny muted2" style="margin-top:8px">不合格描述</div>
                  <el-input
                    v-model="ngDesc" type="textarea" :rows="2" size="small"
                    placeholder="留空则自动带出不合格项"
                  />
                  <div class="tiny muted2" style="margin-top:8px">处置建议</div>
                  <el-radio-group v-model="disposition" size="small">
                    <el-radio-button value="入库" disabled>入库</el-radio-button>
                    <el-radio-button value="退货">退货</el-radio-button>
                    <el-radio-button value="换货">换货</el-radio-button>
                    <el-radio-button value="隔离待处理">隔离待处理</el-radio-button>
                  </el-radio-group>
                </template>
              </template>
              <el-button type="primary" style="width:100%;margin-top:12px" @click="submit">
                <el-icon><Check /></el-icon> 提交检验
              </el-button>
              <el-button style="width:100%;margin:6px 0 0" plain @click="demoBad">
                <el-icon><VideoPlay /></el-icon> 演示不合格场景
              </el-button>
              <el-button style="width:100%;margin:6px 0 0" link @click="demoGood">演示合格场景</el-button>
            </template>
            <div v-else-if="order.status !== '待检'" class="tiny muted" style="margin-top:10px">
              该单已于 {{ order.submitAt }} 提交，结论：<b :class="order.result === '合格' ? 'ok-txt' : 'ng-txt'">{{ order.result }}</b>（{{ order.rate }}）
            </div>
            <div v-else class="tiny warn-txt" style="margin-top:10px">
              当前角色仅可查看，无权提交判定。
            </div>
          </div>
        </div>

        <div class="panel">
          <div class="panel-h"><b>判定规则</b></div>
          <div class="panel-b tiny muted" style="line-height:2">
            · 关键项 <b class="ng-txt">CR</b> / 主要项 <b class="warn-txt">MA</b> 任一超差 → 整批不合格<br />
            · 计数判定：不合格数 &gt; Ac({{ order.ac }}) → 拒收<br />
            · 不合格 → 库存冻结 + 自动开异常单，等待 MRB 处置<br />
            · 必须拍照项缺失 → 不允许提交
          </div>
        </div>
      </div>
    </div>

    <!-- 不合格弹窗 -->
    <el-dialog v-model="resultDialog" title="检验不合格 · 已自动生成异常单" width="540px">
      <template v-if="submitResult">
        <div class="verdict ng" style="margin-bottom:12px">
          <el-icon color="#dc2626"><WarningFilled /></el-icon>
          <div>
            <div style="font-weight:600">{{ order.no }} · {{ order.productCode }}</div>
            <div class="tiny muted">抽检 {{ order.sampleQty }}，不合格 {{ order.defectQty }}，良率 {{ order.rate }}</div>
          </div>
        </div>
        <div class="small" style="line-height:1.9">
          <div><span class="muted">异常单号：</span><b class="mono">{{ submitResult.exception.no }}</b></div>
          <div><span class="muted">判定依据：</span>{{ submitResult.verdict.reason }}</div>
          <div><span class="muted">异常描述：</span>{{ submitResult.exception.desc }}</div>
          <div><span class="muted">库存动作：</span>该批置为 <b class="ng-txt">冻结</b>，实物移入隔离区，未处置前不得领用、不结算</div>
        </div>
      </template>
      <template #footer>
        <el-button @click="resultDialog = false">留在此页</el-button>
        <el-button type="primary" @click="resultDialog = false; router.push('/quality/exceptions')">
          去异常台账处置
        </el-button>
      </template>
    </el-dialog>

    <StockInDialog v-model="stockDialog" :order="order" />
  </template>

  <div v-else class="panel"><div class="panel-b center muted">检验单不存在，<span class="link" @click="router.push(listPath)">返回列表</span></div></div>
</template>
