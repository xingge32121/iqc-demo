import { createRouter, createWebHashHistory } from 'vue-router'
import Dashboard from './views/Dashboard.vue'
import PurchaseOrders from './views/purchase/Orders.vue'
import Arrival from './views/warehouse/Arrival.vue'
import Match from './views/purchase/Match.vue'
import Receiving from './views/purchase/Receiving.vue'
import ArrivalLines from './views/purchase/ArrivalLines.vue'
import IqcList from './views/iqc/List.vue'
import IqcInspect from './views/iqc/Inspect.vue'
import IqcMobile from './views/iqc/Mobile.vue'
import OqcList from './views/oqc/List.vue'
import Config from './views/quality/Config.vue'
import Items from './views/quality/Items.vue'
import Exceptions from './views/quality/Exceptions.vue'
import Suppliers from './views/master/Suppliers.vue'
import Categories from './views/master/Categories.vue'
import Products from './views/master/Products.vue'

const routes = [
  { path: '/', redirect: '/dashboard' },
  { path: '/dashboard', component: Dashboard, meta: { title: '质量看板' } },
  { path: '/purchase/orders/:no?', component: PurchaseOrders, meta: { title: '采购订单' } },
  { path: '/warehouse/arrival', component: Arrival, meta: { title: '送货单登记' } },
  { path: '/purchase/match', component: Match, meta: { title: '到货匹配' } },
  { path: '/purchase/receiving', component: Receiving, meta: { title: '收货异常' } },
  { path: '/purchase/arrival-lines', component: ArrivalLines, meta: { title: '到货明细' } },
  { path: '/iqc/list', component: IqcList, meta: { title: '入库检验' } },
  { path: '/iqc/inspect/:no', component: IqcInspect, meta: { title: '检验作业' } },
  { path: '/iqc/mobile/:no?', component: IqcMobile, meta: { title: '手机端检验' } },
  { path: '/oqc/list', component: OqcList, meta: { title: '出货检验' } },
  { path: '/oqc/inspect/:no', component: IqcInspect, meta: { title: '出货检验作业' } },
  { path: '/quality/config', component: Config, meta: { title: '分类与方案配置' } },
  { path: '/quality/items', component: Items, meta: { title: '检验项目库' } },
  { path: '/quality/exceptions', component: Exceptions, meta: { title: '异常台账' } },
  { path: '/master/suppliers', component: Suppliers, meta: { title: '供应商' } },
  { path: '/master/categories', component: Categories, meta: { title: '产品类目' } },
  { path: '/master/products', component: Products, meta: { title: '产品' } }
]

export default createRouter({ history: createWebHashHistory(), routes })
