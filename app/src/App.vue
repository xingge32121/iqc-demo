<script setup>
import { computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useDemo } from './store/demo.js'

const d = useDemo()
const route = useRoute()
const router = useRouter()

/* 手机上直接打开时，默认落到手机端检验，而不是压扁的 PC 页面 */
onMounted(() => {
  if (window.innerWidth < 640 && (route.path === '/' || route.path === '/dashboard')) {
    router.replace('/iqc/mobile')
  }
})

const menus = [
  {
    group: '概览',
    items: [{ path: '/dashboard', icon: 'DataAnalysis', label: '质量看板' }]
  },
  {
    group: '采购协同',
    items: [
      { path: '/purchase/orders', icon: 'Document', label: '采购订单' },
      { path: '/purchase/match', icon: 'Connection', label: '到货匹配', badge: () => d.pendingDeliveries, tone: 'warn' },
      { path: '/purchase/arrival-lines', icon: 'Tickets', label: '到货明细', badge: () => d.pendingLines.length },
      { path: '/purchase/receiving', icon: 'CircleClose', label: '收货异常', badge: () => d.openReceivingExceptions }
    ]
  },
  {
    group: '仓库管理',
    items: [
      { path: '/warehouse/arrival', icon: 'Van', label: '到货登记' }
    ]
  },
  {
    group: '质量检验',
    items: [
      { path: '/inspection/request', icon: 'List', label: '待质检', badge: () => d.iqcOrders.filter(o => o.requestStatus === '已审核' && o.status === '待检').length, tone: 'warn' },
      { path: '/iqc/mobile', icon: 'Cellphone', label: '手机端检验', badge: () => d.pendingIqc.length, tone: 'warn' },
      { path: '/inspection/done', icon: 'CircleCheck', label: '质检完成' },
      { path: '/quality/exceptions', icon: 'Warning', label: '异常台账', badge: () => d.openExceptions.length }
    ]
  },
  {
    group: '质量配置',
    items: [
      { path: '/quality/config', icon: 'SetUp', label: '分类与方案配置' },
      { path: '/quality/items', icon: 'Checked', label: '检验项目库' }
    ]
  },
  {
    group: '主数据',
    items: [
      { path: '/master/suppliers', icon: 'OfficeBuilding', label: '供应商' },
      { path: '/master/warehouses', icon: 'House', label: '仓库' },
      { path: '/master/categories', icon: 'Files', label: '产品类目' },
      { path: '/master/products', icon: 'Box', label: '产品' }
    ]
  }
]

const active = computed(() => {
  if (route.path.startsWith('/iqc/mobile')) return '/iqc/mobile'
  if (route.path.startsWith('/inspection/done')) return '/inspection/done'
  if (route.path.startsWith('/inspection/request')) return '/inspection/request'
  if (route.path.startsWith('/inspection/list')) return '/inspection/request'
  if (route.path.startsWith('/iqc/inspect') || route.path.startsWith('/oqc/inspect')) return '/inspection/request'
  if (route.path.startsWith('/purchase/orders')) return '/purchase/orders'
  if (route.path.startsWith('/warehouse/arrival')) return '/warehouse/arrival'
  return route.path
})

function go (path) {
  if (route.path !== path) router.push(path)
}

async function reset () {
  try {
    await ElMessageBox.confirm('将清空本次演示产生的所有数据，恢复到初始状态。', '重置演示数据', {
      confirmButtonText: '重置', cancelButtonText: '取消', type: 'warning'
    })
    d.resetDemo()
    router.push('/dashboard')
    ElMessage.success('演示数据已重置')
  } catch (e) { /* cancel */ }
}
</script>

<template>
  <div class="app">
    <header class="topbar">
      <div class="brand">
        <span class="logo">Q</span>
        <b>质量检验管理</b>
        <em>来料检验 IQC · 演示环境</em>
      </div>
      <div class="spacer" />
      <div class="today">
        <el-icon><Calendar /></el-icon>
        业务日期 {{ d.meta.date }}
        <span class="tiny" style="opacity:.7">· ERP 同步 {{ d.meta.syncedAt }}</span>
      </div>
      <div class="role">
        <span>登录人</span>
        <el-select :model-value="d.user" size="small" style="width:110px" @change="d.setUser">
          <el-option v-for="p in d.staff || []" :key="p.name" :label="p.name" :value="p.name" />
        </el-select>
        <span class="b b-gray" style="margin-left:6px">{{ d.currentAccount ? d.currentAccount.role : d.role }}</span>
      </div>
      <el-button size="small" @click="reset">
        <el-icon><RefreshLeft /></el-icon> 重置
      </el-button>
    </header>

    <div class="body">
      <aside class="side">
        <template v-for="m in menus" :key="m.group">
          <div class="grp">{{ m.group }}</div>
          <a
            v-for="it in m.items"
            :key="it.path"
            :class="{ on: active === it.path }"
            @click="go(it.path)"
          >
            <el-icon><component :is="it.icon" /></el-icon>
            {{ it.label }}
            <span v-if="it.badge && it.badge() > 0" class="cnt" :class="it.tone">{{ it.badge() }}</span>
          </a>
        </template>
      </aside>

      <main class="content">
        <router-view :key="$route.fullPath" />
      </main>
    </div>
  </div>
</template>
