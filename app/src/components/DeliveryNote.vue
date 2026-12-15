<script setup>
import { computed } from 'vue'
import { useDemo } from '../store/demo.js'

const props = defineProps({
  delivery: { type: Object, required: true },
  showMoney: { type: Boolean, default: true },
  compact: { type: Boolean, default: false }
})

const d = useDemo()
const supplier = computed(() => d.suppliers.find(s => s.code === props.delivery.supplierCode) || { name: props.delivery.sourceName || props.delivery.supplierText || '' })
const partyLabel = computed(() => (props.delivery.sourceType && props.delivery.sourceType !== '供应商送货') ? '往来单位' : '供应商')
const docLabel = computed(() => (props.delivery.sourceType && props.delivery.sourceType !== '供应商送货') ? '对方单号' : '供应商单号')
const total = computed(() =>
  props.delivery.lines.reduce((n, l) => n + (l.amount || 0), 0)
)
/* 异常行：单独挂异常区标识（已转待检 / 已退货的不再算） */
const abnormalLines = computed(() => (props.delivery.lines || []).filter(l =>
  l.abnormal && l.abnormal !== '无' && l.exceptionStatus !== '已转待检' && l.exceptionStatus !== '已退货'
))
const abnormalTags = computed(() => abnormalLines.value.map(l => l.storeTag).filter(Boolean).join('、'))
const cn = computed(() => {
  const n = Math.round(total.value)
  if (!n) return ''
  const digits = '零壹贰叁肆伍陆柒捌玖'
  const units = ['', '拾', '佰', '仟']
  const big = ['', '万', '亿']
  let s = ''
  let group = 0
  let num = n
  while (num > 0) {
    let part = num % 10000
    let gstr = ''
    let zero = false
    for (let i = 0; i < 4; i++) {
      const dig = part % 10
      if (dig === 0) {
        zero = true
      } else {
        gstr = digits[dig] + units[i] + (zero ? '零' : '') + gstr
        zero = false
      }
      part = Math.floor(part / 10)
    }
    s = gstr + big[group] + s
    num = Math.floor(num / 10000)
    group++
  }
  s = s.replace(/零+/g, '零').replace(/零$/, '')
  return (s || '零') + '元整'
})
</script>

<template>
  <div class="paper">
    <div class="p-title">送 货 单</div>
    <div class="p-meta">
      <span>NO. {{ delivery.no }}</span>
      <span>{{ delivery.noteDate || delivery.date }}</span>
    </div>
    <div class="p-head">
      <div><span class="lb">{{ partyLabel }}</span>{{ delivery.supplierText }}</div>
      <div v-if="!compact"><span class="lb">购货单位</span>{{ delivery.buyerOrg }}</div>
      <div v-if="!compact"><span class="lb">送 货 地 址</span>{{ delivery.addr }}</div>
      <div>
        <span class="lb">联系人</span>{{ delivery.contact || '—' }}<span style="margin-left:14px">{{ delivery.phone || '' }}</span>
        <span v-if="delivery.supplierNoteNo" style="margin-left:14px">
          <span class="lb">{{ docLabel }}</span>{{ delivery.supplierNoteNo }}
        </span>
      </div>
      <div v-if="delivery.warehouse">
        <span class="lb">收货仓库</span>{{ delivery.warehouse }}
        <span style="margin-left:14px"><span class="lb">外包装</span>{{ delivery.packingStatus || '正常' }}</span>
        <span style="margin-left:14px"><span class="lb">存放</span>{{ delivery.storeArea || '待检区' }} {{ delivery.storeTag || '' }}</span>
      </div>
      <div v-if="abnormalLines.length">
        <span class="lb">收货异常</span>
        <span class="ng-txt">{{ abnormalTags || abnormalLines.length + ' 行' }}</span>
        <span style="margin-left:6px">（{{ abnormalLines.length }} 行，{{ abnormalLines.map(l => l.abnormal).join('、') }}）</span>
      </div>
    </div>
    <table>
      <thead>
        <tr>
          <th style="width:26px">序</th>
          <th>货物名称</th>
          <th v-if="!compact" style="width:104px">规格型号</th>
          <th style="width:52px">品牌</th>
          <th style="width:44px">数量</th>
          <th style="width:32px">单位</th>
          <th v-if="showMoney" style="width:48px">单价</th>
          <th v-if="showMoney" style="width:52px">金额</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="l in delivery.lines" :key="l.ln">
          <td>{{ l.ln }}</td>
          <td>{{ l.rawName }}</td>
          <td v-if="!compact">{{ l.spec || '—' }}</td>
          <td>{{ l.brand || '—' }}</td>
          <td>{{ l.sentQty ?? l.qty }}</td>
          <td>{{ l.unit }}</td>
          <td v-if="showMoney">{{ l.price ? l.price.toFixed(2) : '—' }}</td>
          <td v-if="showMoney">{{ l.amount ? l.amount.toFixed(2) : '—' }}</td>
        </tr>
      </tbody>
    </table>
    <div class="p-foot" v-if="showMoney">
      <span>合计金额：¥{{ total.toFixed(2) }}</span>
      <span>大写：{{ cn }}</span>
    </div>
    <div class="p-foot">
      <span>送货人：{{ delivery.contact || '' }}</span>
      <span>收料员签字：<span style="display:inline-block;width:90px;border-bottom:1px solid #bbb">&nbsp;</span></span>
    </div>
    <img v-if="delivery.photo" class="p-photo" :src="delivery.photo" alt="送货单照片" />
    <div v-else-if="delivery.photoAt" class="p-shot">
      <span class="p-shot-ico">📷</span>
      <span>已拍照留痕 · {{ delivery.photoAt }}</span>
      <span class="tiny muted2">（演示版不存图片）</span>
    </div>
    <div v-else class="stamp">{{ supplier.name }}<br />发货专用章</div>
  </div>
</template>
