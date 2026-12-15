<script setup>
import { computed } from 'vue'
import { useDemo } from '../store/demo.js'

const props = defineProps({ exception: { type: Object, required: true } })
const d = useDemo()
const t = computed(() => d.traceOf(props.exception))

const money = (n) => (n || 0).toFixed(2)
</script>

<template>
  <div class="trace">
    <div v-if="t.supplier && t.supplier.name" class="node">
      <div class="h">供应商主数据</div>
      <div class="d">
        {{ t.supplier.name }}
        <span class="tiny muted2">（{{ t.supplier.code }} · {{ t.supplier.level || '未评级' }}）</span><br />
        结算方式 {{ t.supplier.settle || '—' }} · 采购员 {{ t.supplier.buyer || '李强' }}
      </div>
    </div>

    <div class="node">
      <div class="h">{{ t.po ? '采购订单 ' + t.po.no : '订单 ' + exception.orderNo }}</div>
      <div class="d" v-if="t.po">
        {{ t.po.org }} · {{ t.po.date }} · {{ t.po.payType }} · 状态
        <span class="b" :class="t.po.status === '已到货' ? 'b-ok' : 'b-warn'">{{ t.po.status }}</span><br />
        订单行 {{ t.po.lines.length }} 行，含税合计 ¥{{ money(t.po.lines.reduce((n, l) => n + l.qty * l.price, 0) * 1.13) }}
      </div>
      <div class="d" v-else>
        出货订单 {{ exception.orderNo }} · 订单数量 {{ exception.orderQty }} · 送检 {{ exception.inspQty }}<br />
        <span class="tiny muted2">{{ exception.source === 'OQC' ? '出货检验不对应采购订单' : '未找到对应采购订单' }}</span>
      </div>
    </div>

    <div v-if="t.delivery" class="node">
      <div class="h">送货单 {{ t.delivery.no }}</div>
      <div class="d">
        {{ t.delivery.date }} · 供应商单号 {{ t.delivery.supplierNoteNo || '未填写' }} · {{ t.delivery.lines.length }} 行合计
        ¥{{ money(t.delivery.totalAmount) }}<br />
        <span v-if="t.iqc" class="tiny muted2">本行：{{ t.iqc.lineNo }} 号，{{ t.iqc.qty }} {{ t.product.unit }}</span>
        <div v-if="t.line && t.line.splits && t.line.splits.length > 1" class="tiny muted2" style="margin-top:2px">
          本行共 {{ t.line.qty }} {{ t.line.unit }}，拆 {{ t.line.splits.length }} 张单：
          <span v-for="(s, i) in t.line.splits" :key="s.poNo">
            <span v-if="i" class="muted2"> / </span>{{ s.poNo.slice(-4) }} 行{{ s.poLineNo }} {{ s.qty }}
          </span>
        </div>
      </div>
    </div>

    <div class="node">
      <div class="h">{{ exception.source === 'OQC' ? '出货检验' : '来料检验' }} {{ t.iqc ? t.iqc.no : '—' }}
        <span v-if="t.iqc" class="b" :class="t.iqc.result === '合格' ? 'b-ok' : 'b-ng'">{{ t.iqc.result }}</span>
      </div>
      <div class="d" v-if="t.iqc">
        按方案 v{{ t.iqc.planVersion }} 检验 · AQL 抽 {{ t.iqc.sampleQty }}（Ac {{ t.iqc.ac }} / Re {{ t.iqc.re }}）· 检验员 {{ t.iqc.inspector }}
        <span v-if="t.line && t.line.splits && t.line.splits.length > 1" class="tiny muted2">
          · 拆单第 {{ t.iqc.splitNo }} / {{ t.line.splits.length }} 段
        </span><br />
        不合格 {{ t.iqc.defectQty }} 项，良率 {{ t.iqc.rate }}
      </div>
      <div class="d" v-else>—</div>
    </div>

    <div class="node ng">
      <div class="h" style="color:var(--ng)">异常单 {{ exception.no }}
        <span class="b" :class="exception.conclusion === '已闭环' ? 'b-ok' : 'b-warn'">{{ exception.conclusion }}</span>
      </div>
      <div class="d">
        {{ exception.desc }}<br />
        阶段 {{ exception.stage }} · 等级 <span class="b" :class="exception.severity === 'CR' ? 'b-ng' : exception.severity === 'MA' ? 'b-warn' : 'b-info'">{{ exception.severity }}</span>
        · 处置 {{ exception.disposition }} · 责任人 {{ exception.owner }}
      </div>
    </div>
  </div>
</template>
