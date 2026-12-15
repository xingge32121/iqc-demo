<script setup>
import { computed, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { useDemo } from '../../store/demo.js'

const d = useDemo()
const kw = ref('')
const syncing = ref(false)

const rows = computed(() => d.suppliers.filter(s => {
  const k = kw.value.trim()
  return !k || s.name.includes(k) || s.code.includes(k) || (s.short || '').includes(k)
}))

const stat = computed(() => ({
  total: d.suppliers.length,
  strategic: d.suppliers.filter(s => s.level === '战略供应商').length,
  unreg: d.suppliers.filter(s => s.unregistered).length
}))

const productCount = code => d.products.filter(p => (p.supplierCodes || []).includes(code)).length

async function sync () {
  syncing.value = true
  await d.syncMaster()
  syncing.value = false
  ElMessage.success('供应商主数据已同步（来源：ERP 供应商档案）')
}
</script>

<template>
  <div class="page-head">
    <h2>供应商</h2>
    <span class="desc">主数据来自 ERP，本系统只读；到货登记时按名称/编码自动关联</span>
    <span class="spacer" />
    <el-input v-model="kw" size="small" placeholder="名称 / 编码" style="width:200px" clearable>
      <template #prefix><el-icon><Search /></el-icon></template>
    </el-input>
    <el-button size="small" :loading="syncing" @click="sync"><el-icon><Refresh /></el-icon> 同步 ERP</el-button>
  </div>

  <div class="stats" style="grid-template-columns:repeat(4,1fr)">
    <div class="stat"><div class="k">供应商总数</div><div class="v">{{ stat.total }}<small>家</small></div><div class="foot">最近同步 {{ d.meta.syncedAt }}</div></div>
    <div class="stat"><div class="k">战略 / 核心供应商</div><div class="v">{{ stat.strategic + 1 }}<small>家</small></div><div class="foot">德索系 2 家 · 建伟 1 家</div></div>
    <div class="stat"><div class="k">待建档</div><div class="v" :style="{ color: stat.unreg ? '#dc2626' : '#16a34a' }">{{ stat.unreg }}<small>家</small></div><div class="foot">到货登记时自动创建的临时档案</div></div>
    <div class="stat"><div class="k">在供料号</div><div class="v">{{ d.products.length }}<small>个</small></div><div class="foot">建立「供应商—产品」供货关系后才能匹配</div></div>
  </div>

  <div class="panel">
    <div class="panel-b flush">
      <el-table :data="rows" size="small">
        <el-table-column type="selection" width="42" />
        <el-table-column label="供应商编码" width="132">
          <template #default="{ row }"><span class="mono">{{ row.code }}</span></template>
        </el-table-column>
        <el-table-column label="供应商全称" min-width="270">
          <template #default="{ row }">
            {{ row.name }}
            <span v-if="row.unregistered" class="b b-ng" style="margin-left:6px">待建档</span>
          </template>
        </el-table-column>
        <el-table-column prop="short" label="简称" width="88" />
        <el-table-column label="供应商等级" width="106">
          <template #default="{ row }">
            <span v-if="row.level === '战略供应商'" class="b b-ok">{{ row.level }}</span>
            <span v-else-if="row.level === '核心供应商'" class="b b-info">{{ row.level }}</span>
            <span v-else class="muted2">{{ row.level || '-' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="供应商类型" width="96">
          <template #default="{ row }">{{ row.type || '-' }}</template>
        </el-table-column>
        <el-table-column label="合作状态" width="88">
          <template #default="{ row }">
            <span :class="row.status === '合作中' ? 'ok-txt' : 'muted2'">{{ row.status || '-' }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="buyer" label="采购人员" width="86" />
        <el-table-column prop="phone" label="联系方式" width="118">
          <template #default="{ row }"><span class="mono tiny">{{ row.phone || '-' }}</span></template>
        </el-table-column>
        <el-table-column prop="settle" label="结算方式" width="86" />
        <el-table-column prop="payType" label="支付方式" width="86">
          <template #default="{ row }">{{ row.payType || '-' }}</template>
        </el-table-column>
        <el-table-column label="在供料号" width="86" align="right">
          <template #default="{ row }">
            <span :class="productCount(row.code) ? '' : 'muted2'">{{ productCount(row.code) }}</span>
          </template>
        </el-table-column>
        <el-table-column prop="remark" label="备注" min-width="120" show-overflow-tooltip>
          <template #default="{ row }">{{ row.remark || '' }}</template>
        </el-table-column>
      </el-table>
    </div>
  </div>

  <div class="tiny muted2">
    这张表的字段与 ERP 一致（等级、类型、合作状态、结算/支付方式），演示时不必解释"是不是又一套主数据" —— 它就是 ERP 的那张表。
  </div>
</template>
