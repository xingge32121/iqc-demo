<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import * as echarts from 'echarts'
import { useDemo } from '../store/demo.js'

const d = useDemo()
const router = useRouter()

const inspected = computed(() => d.iqcOrders.filter(o => o.status !== '待检'))
const trend = computed(() => {
  const rows = d.history.map(h => ({
    month: h.month.slice(5) + '月',
    lots: h.lots,
    ng: h.ngLots,
    rate: +(((h.lots - h.ngLots) / h.lots) * 100).toFixed(1)
  }))
  const last = d.history[d.history.length - 1]
  const todayLots = inspected.value.length
  const todayNg = inspected.value.filter(o => o.result === '不合格').length
  rows[rows.length - 1] = {
    month: '12月',
    lots: last.lots + todayLots,
    ng: last.ngLots + todayNg,
    rate: +(((last.lots + todayLots - last.ngLots - todayNg) / (last.lots + todayLots)) * 100).toFixed(1)
  }
  return rows
})

const perf = computed(() => {
  const rows = d.supplierPerf.map(p => {
    const s = d.suppliersByCode[p.code] || { name: p.code, short: '' }
    const liveNg = d.exceptions.filter(e => e.supplierCode === p.code).length
    return {
      name: s.short || s.name.replace('有限公司', '').replace('有限责任公司', ''),
      lots: p.lots,
      ng: p.ngLots,
      rate: +(((p.ngLots + liveNg * 0.5) / p.lots) * 100).toFixed(1)
    }
  })
  return rows.sort((a, b) => b.rate - a.rate).slice(0, 6)
})

const kpi = computed(() => ({
  rate: d.monthPassRate,
  arrival: d.todayArrivalLines,
  pending: d.pendingIqc.length,
  exception: d.openExceptions.length
}))

const rateEl = ref(null)
const perfEl = ref(null)
const mixEl = ref(null)
let charts = []

function render () {
  charts.forEach(c => c && c.dispose())
  charts = []

  const c1 = echarts.init(rateEl.value)
  c1.setOption({
    grid: { left: 42, right: 18, top: 26, bottom: 26 },
    tooltip: { trigger: 'axis', valueFormatter: v => v + '%' },
    xAxis: { type: 'category', data: trend.value.map(t => t.month), axisLine: { lineStyle: { color: '#cbd5e1' } }, axisLabel: { color: '#64748b' } },
    yAxis: {
      type: 'value', min: 88, max: 100, splitLine: { lineStyle: { color: '#eef2f6' } },
      axisLabel: { color: '#94a3b8', formatter: '{value}%' }
    },
    series: [{
      type: 'line', smooth: true, symbolSize: 7, data: trend.value.map(t => t.rate),
      itemStyle: { color: '#0f766e' }, lineStyle: { width: 2.4 },
      areaStyle: { color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: 'rgba(15,118,110,.22)' }, { offset: 1, color: 'rgba(15,118,110,0)' }]) },
      markLine: {
        silent: true, symbol: 'none', lineStyle: { type: 'dashed', color: '#f59e0b' },
        data: [{ yAxis: 96, label: { formatter: '目标 96%', color: '#b45309', position: 'insideEndTop' } }]
      }
    }]
  })
  charts.push(c1)

  const c2 = echarts.init(perfEl.value)
  c2.setOption({
    grid: { left: 96, right: 32, top: 14, bottom: 18 },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    xAxis: { type: 'value', axisLabel: { color: '#94a3b8', formatter: '{value}%' }, splitLine: { lineStyle: { color: '#eef2f6' } } },
    yAxis: { type: 'category', inverse: true, data: perf.value.map(p => p.name), axisLabel: { color: '#475569', fontSize: 11 }, axisLine: { show: false }, axisTick: { show: false } },
    series: [{
      type: 'bar', barWidth: 12, data: perf.value.map(p => p.rate),
      itemStyle: {
        borderRadius: [0, 6, 6, 0],
        color: p => (p.value >= 8 ? '#dc2626' : p.value >= 5 ? '#f59e0b' : '#0f766e')
      },
      label: { show: true, position: 'right', formatter: '{c}%', color: '#64748b', fontSize: 11 }
    }]
  })
  charts.push(c2)

  const c3 = echarts.init(mixEl.value)
  c3.setOption({
    tooltip: { trigger: 'item', formatter: '{b}: {c}%' },
    legend: { bottom: 0, itemWidth: 9, itemHeight: 9, textStyle: { fontSize: 11, color: '#64748b' } },
    color: ['#0f766e', '#f59e0b', '#dc2626', '#2563eb', '#94a3b8'],
    series: [{
      type: 'pie', radius: ['46%', '68%'], center: ['50%', '44%'], avoidLabelOverlap: true,
      itemStyle: { borderColor: '#fff', borderWidth: 2 },
      label: { show: false },
      data: d.defectMix
    }]
  })
  charts.push(c3)
}

function onResize () { charts.forEach(c => c.resize()) }

onMounted(async () => {
  await nextTick()
  render()
  window.addEventListener('resize', onResize)
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', onResize)
  charts.forEach(c => c && c.dispose())
})
watch(() => [trend.value, perf.value], async () => { await nextTick(); render() }, { deep: true })

function openOrder (o) {
  router.push('/iqc/inspect/' + o.no)
}
</script>

<template>
  <div class="page-head">
    <h2>质量看板</h2>
    <span class="desc">数据随检验动作实时变化 · 基线为近 6 个月经营数据</span>
    <span class="spacer" />
    <el-button size="small" @click="router.push('/quality/exceptions')">异常台账</el-button>
    <el-button size="small" type="primary" @click="router.push('/inspection/request?kind=IQC')">去检验</el-button>
  </div>

  <div class="stats">
    <div class="stat">
      <div class="k">本月来料合格率</div>
      <div class="v">{{ kpi.rate }}<small>%</small></div>
      <div class="foot">目标 96% · 含今日 {{ inspected.length }} 批已检</div>
    </div>
    <div class="stat">
      <div class="k">今日到货明细行</div>
      <div class="v">{{ kpi.arrival }}<small>行</small></div>
      <div class="foot">共 {{ d.deliveries.filter(x => x.date === d.meta.date).length }} 张送货单</div>
    </div>
    <div class="stat">
      <div class="k">待检验批次</div>
      <div class="v" :style="{ color: kpi.pending ? '#b45309' : '#16a34a' }">{{ kpi.pending }}<small>批</small></div>
      <div class="foot">其中 {{ d.pendingLines.length }} 行尚未匹配料号</div>
    </div>
    <div class="stat">
      <div class="k">异常待处理</div>
      <div class="v" :style="{ color: kpi.exception ? '#dc2626' : '#16a34a' }">{{ kpi.exception }}<small>单</small></div>
      <div class="foot">累计 {{ d.exceptions.length }} 单，已闭环 {{ d.exceptions.length - kpi.exception }}</div>
    </div>
  </div>

  <div style="display:grid;grid-template-columns:1.35fr 1fr;gap:12px">
    <div class="panel" style="margin:0">
      <div class="panel-h"><b>来料批次合格率趋势</b><span class="spacer" /><span class="tiny muted2">近 6 个月</span></div>
      <div class="panel-b"><div ref="rateEl" style="height:236px" /></div>
    </div>
    <div class="panel" style="margin:0">
      <div class="panel-h"><b>缺陷分类占比</b><span class="spacer" /><span class="tiny muted2">近 6 个月</span></div>
      <div class="panel-b"><div ref="mixEl" style="height:236px" /></div>
    </div>
  </div>

  <div style="display:grid;grid-template-columns:1fr 1.1fr;gap:12px;margin-top:12px">
    <div class="panel" style="margin:0">
      <div class="panel-h"><b>供应商来料不良率 TOP</b><span class="spacer" /><span class="tiny muted2">批次不良率</span></div>
      <div class="panel-b"><div ref="perfEl" style="height:214px" /></div>
    </div>
    <div class="panel" style="margin:0">
      <div class="panel-h">
        <b>待检批次</b>
        <span class="spacer" />
        <span class="tiny muted2">点击直接进入检验作业</span>
      </div>
      <div class="panel-b" style="padding:0">
        <el-table :data="d.pendingIqc" size="small" @row-click="openOrder" style="cursor:pointer">
          <el-table-column prop="no" label="检验单号" width="170">
            <template #default="{ row }"><span class="mono link">{{ row.no }}</span></template>
          </el-table-column>
          <el-table-column label="料号 / 产品" min-width="200" show-overflow-tooltip>
            <template #default="{ row }">
              <div class="mono">{{ row.productCode }}</div>
              <div class="tiny muted2">{{ (d.productsByCode[row.productCode] || {}).name }}</div>
            </template>
          </el-table-column>
          <el-table-column label="来料 / 抽检" width="96">
            <template #default="{ row }">{{ row.qty }} / {{ row.sampleQty }}</template>
          </el-table-column>
          <el-table-column label="检验员" width="76">
            <template #default="{ row }">
              <span :class="row.inspector === '待分配' ? 'warn-txt' : ''">{{ row.inspector }}</span>
            </template>
          </el-table-column>
          <el-table-column label="状态" width="70">
            <template #default="{ row }"><span class="b b-warn">{{ row.status }}</span></template>
          </el-table-column>
          <template #empty><div class="center muted" style="padding:24px">暂无待检批次</div></template>
        </el-table>
      </div>
    </div>
  </div>
</template>
