import { defineStore } from 'pinia'
import { buildSeed } from '../mock/seed.js'
import { candidatesFor } from '../domain/match.js'
import { samplePlan, acReForSample } from '../domain/sampling.js'
import { judge, batchVerdict, stateOf } from '../domain/judge.js'

const KEY = 'qms-demo-v1'

function load() {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) {
      const s = JSON.parse(raw)
      if (s && s.meta && s.suppliers) {
        /* 老缓存升级：补上后加的出货检验 / 仓库数据 */
        if (!s.oqcOrders) s.oqcOrders = buildSeed().oqcOrders
        const seedNow = buildSeed()
        /* 老缓存的账号表没有 roleKey / 仓库归属：整表换成新种子；否则只补新账号 */
        if (!s.staff || s.staff.some(x => !x.roleKey)) s.staff = seedNow.staff
        else seedNow.staff.forEach(acc => {
          if (!s.staff.some(x => x.name === acc.name)) s.staff.push(acc)
        })
        if (!s.dicts) s.dicts = seedNow.dicts
        else {
          ;['zoneType', 'warehouseType', 'warehouseCategory'].forEach(k => {
            if (!s.dicts[k]) s.dicts[k] = seedNow.dicts[k]
          })
        }
        if (!s.stocks) s.stocks = []
        if (!s.stockRequests) s.stockRequests = []
        if (!s.returns) s.returns = []
        /* 仓库主数据升级：旧结构只有 code/name/locations，没有库区/库位 */
        if (!s.warehouses || s.warehouses.some(w => !Array.isArray(w.zones) || !Array.isArray(w.bins))) {
          const legacyCode = { 'WH-01': 'CK00001', 'WH-02': 'CK00002', 'WH-03': 'CK00001' }
          s.warehouses = seedNow.warehouses
          s.stocks.forEach(st => {
            const code = legacyCode[st.warehouseCode] || st.warehouseCode
            const w = s.warehouses.find(x => x.code === code)
            if (!w) return
            st.warehouseCode = w.code
            st.warehouseName = w.name
            if (!(w.locations || []).includes(st.location)) st.location = (w.locations || [])[0] || st.location
          })
          ;(s.iqcOrders || []).forEach(o => {
            if (o.stockLoc) o.stockLoc = String(o.stockLoc).replace(/^原料仓/, '东莞仓')
          })
        }
        /* 产品图片按料号从种子补（旧缓存没有 image 字段） */
        const imgs = Object.fromEntries(buildSeed().products.map(p => [p.code, p.image || '']))
        ;(s.products || []).forEach(p => { if (!p.image) p.image = imgs[p.code] || '' })
        /* 老缓存：未匹配的送货行不该有价格（价格由采购匹配订单后带出） */
        const legacyPacking = { 编织袋: 'PE袋', 木箱: '纸箱', 托盘: '纸箱' }
        const legacyPkgUnit = { 托: '箱' }
        ;(s.deliveries || []).forEach(dv => {
          ;(dv.lines || []).forEach(l => {
            if (l.matchStatus !== '已匹配') { l.price = 0; l.amount = 0 }
            if (legacyPacking[l.packing]) l.packing = legacyPacking[l.packing]
            if (legacyPkgUnit[l.pkgUnit]) l.pkgUnit = legacyPkgUnit[l.pkgUnit]
          })
          dv.totalAmount = (dv.lines || []).reduce((n, l) => n + (l.amount || 0), 0)
        })
        return s
      }
    }
  } catch (e) { /* ignore */ }
  return buildSeed()
}

const PERMS = {
  purchase: ['arrival.match', 'supplier.create', 'po.create', 'inspection.request'],
  purchaseMgr: ['arrival.match', 'po.create', 'inspection.request', 'inspection.audit'],
  warehouse: ['arrival.create', 'stock.in'],
  inspector: ['iqc.inspect', 'iqc.assign'],
  manager: ['exception.dispose', 'config.edit'],
  admin: ['*']
}

/* 演示用：每个角色对应的登录人（旧缓存没有 user 时兜底） */
const ROLE_USERS = {
  purchase: '李强',
  warehouse: '张伟',
  inspector: '黄小玲',
  manager: '王经理',
  admin: '张伟'
}

export const useDemo = defineStore('demo', {
  state: () => {
    const saved = load()
    /* 登录人决定角色：缓存里的 user 优先，旧数据按角色兜底 */
    const acc = (saved.staff || []).find(x => x.name === saved.user) ||
      (saved.staff || []).find(x => x.roleKey === saved.role) ||
      (saved.staff || [])[0]
    return {
      ...saved,
      user: acc ? acc.name : '管理员',
      role: acc ? acc.roleKey : (saved.role || 'admin'),
      guideOpen: false,
      dirtyTick: 0
    }
  },

  getters: {
    /* 当前登录人：角色由登录人带出 */
    currentUser: (s) => s.user || ROLE_USERS[s.role] || '张伟',
    currentAccount: (s) => (s.staff || []).find(x => x.name === s.user) || null,
    suppliersByCode: (s) => Object.fromEntries(s.suppliers.map(x => [x.code, x])),
    productsByCode: (s) => Object.fromEntries(s.products.map(x => [x.code, x])),
    categoriesById: (s) => Object.fromEntries(s.categories.map(x => [x.id, x])),
    pendingIqc: (s) => s.iqcOrders.filter(o => o.status === '待检' && (!o.requestStatus || o.requestStatus === '已审核')),
    /* 待质检任务：审核通过、未完成（待质检页和菜单徽标共用） */
    inspectionTasks: (s) => s.iqcOrders.filter(o => o.requestStatus === '已审核'),
    /* 手机端待质检：审核通过、待检、没有草稿（手机端徽标和页签共用） */
    mobilePendingTasks: (s) => s.iqcOrders.filter(o => o.requestStatus === '已审核' && o.status === '待检' && !o.draft),
    openExceptions: (s) => s.exceptions.filter(e => e.conclusion !== '已闭环'),
    pendingLines: (s) => s.deliveries.filter(d => (d.sourceType || '供应商送货') === '供应商送货').flatMap(d => d.lines.filter(l => l.matchStatus !== '已匹配' && l.exceptionStatus !== '已退货' && l.exceptionStatus !== '待处理').map(l => ({ ...l, deliveryNo: d.no, supplierCode: d.supplierCode }))),
    pendingDeliveries: (s) => s.deliveries.filter(d => (d.sourceType || '供应商送货') === '供应商送货' && d.status !== '已匹配').length,
    /* 来源待确认：仓库不确定是供应商来料还是客户退货，等采购确认 */
    pendingSourceConfirm: (s) => s.deliveries.filter(d => d.sourceType === '待确认'),
    /* 收货异常：所有挂异常单号的明细行 */
    receivingExceptions: (s) => s.deliveries.flatMap(d => (d.lines || [])
      .filter(l => l.exceptionNo)
      .map(l => ({ ...l, deliveryNo: d.no, supplierText: d.supplierText, warehouse: d.warehouse }))),
    openReceivingExceptions: (s) => s.deliveries.reduce((n, d) => n + (d.lines || []).filter(l => l.exceptionStatus === '待处理').length, 0),
    /* 本月合格率：历史基线 + 今日实际 */
    monthPassRate: (s) => {
      const cur = s.history[s.history.length - 1]
      /* 免检批次不计入合格率 */
      const todayLots = s.iqcOrders.filter(o => o.status !== '待检' && o.result !== '免检')
      const todayNg = todayLots.filter(o => o.result === '不合格').length
      const lots = cur.lots + todayLots.length
      const ng = cur.ngLots + todayNg
      return lots ? (((lots - ng) / lots) * 100).toFixed(1) : '—'
    },
    todayArrivalLines: (s) => s.deliveries.filter(d => d.date === s.meta.date).reduce((n, d) => n + d.lines.length, 0),
    categoryPath: (s) => (id) => {
      const out = []
      let cur = s.categories.find(c => c.id === id)
      while (cur) {
        out.unshift(cur.name)
        cur = s.categories.find(c => c.id === cur.parentId)
      }
      return out.join(' / ')
    }
  },

  actions: {
    /* ---------- 基础 ---------- */
    can(perm) {
      const list = PERMS[this.role] || []
      return list.includes('*') || list.includes(perm)
    },
    setRole(r) { this.role = r },
    /* 切换登录人：角色跟着人走 */
    setUser(name) {
      const acc = (this.staff || []).find(x => x.name === name)
      this.user = name
      if (acc && acc.roleKey) this.role = acc.roleKey
      this.save()
    },
    save() {
      try {
        const { role, guideOpen, dirtyTick, ...data } = this.$state
        localStorage.setItem(KEY, JSON.stringify(data))
      } catch (e) { /* ignore */ }
    },
    resetDemo() {
      const role = this.role
      const user = this.user || '管理员'
      this.$state = { ...buildSeed(), role, user, guideOpen: false, dirtyTick: 1 }
      this.save()
      /* 收货登记的现场草稿是独立 key，重置演示时一并清掉，避免下次进页面恢复旧单据 */
      try { localStorage.removeItem('qms-arrival-draft-v1') } catch (e) {}
    },
    syncMaster() {
      return new Promise(resolve => {
        setTimeout(() => {
          this.meta.syncedAt = '2026-12-09 09:12'
          this.meta.syncCount += 1
          this.save()
          resolve(true)
        }, 1100)
      })
    },

    /* ---------- 方案 / 检验项 ---------- */
    planFor(categoryId) {
      let cid = categoryId
      let guard = 0
      while (cid && guard++ < 12) {
        const plan = this.plans.find(p => p.categoryId === cid)
        if (plan) {
          if (plan.source === 'explicit' || (plan.items || []).length) {
            const items = plan.items.map(code => this.itemTemplates.find(t => t.code === code)).filter(Boolean)
            return { items, version: plan.version, from: cid, source: plan.source }
          }
        }
        const cat = this.categories.find(c => c.id === cid)
        cid = cat ? cat.parentId : null
      }
      return { items: [], version: 0, from: null, source: 'none' }
    },
    itemsForOrder(order) {
      if (order.itemsSnapshot && order.itemsSnapshot.length) return order.itemsSnapshot
      const p = this.productsByCode[order.productCode]
      const plan = this.planFor(p ? p.categoryId : null)
      const snap = plan.items.map(t => ({ ...t }))
      order.itemsSnapshot = snap
      order.planVersion = order.planVersion || plan.version
      order.planSource = plan.from
      this.save()
      return snap
    },
    savePlan(categoryId, { items, source, iqc, oqc }) {
      let plan = this.plans.find(p => p.categoryId === categoryId)
      if (!plan) {
        plan = { categoryId, items: [], source: 'explicit', iqc: true, oqc: true, version: 0 }
        this.plans.push(plan)
      }
      plan.items = source === 'inherit' ? [] : [...items]
      plan.source = source
      plan.iqc = iqc
      plan.oqc = oqc
      plan.version += 1
      plan.updatedAt = this.meta.now
      plan.updatedBy = '叶燕蕊'
      this.save()
      return plan
    },
    addTemplate(item) {
      const maxNo = this.itemTemplates.reduce((m, t) => Math.max(m, +String(t.code).replace(/\D/g, '')), 0)
      const code = 'QI-' + String(maxNo + 1).padStart(3, '0')
      this.itemTemplates.push({ enabled: true, photo: false, comment: false, score: false, severity: 'MA', type: 'bool', ...item, code })
      this.save()
      return code
    },
    updateTemplate(code, patch) {
      const t = this.itemTemplates.find(x => x.code === code)
      if (t) Object.assign(t, patch)
      this.save()
    },
    /* 删除检验项：被方案引用时不允许删，避免方案里留下悬空编码 */
    deleteTemplate(code) {
      const used = this.plans.filter(p => (p.items || []).includes(code)).length
      if (used) return { ok: false, used }
      const idx = this.itemTemplates.findIndex(t => t.code === code)
      if (idx >= 0) this.itemTemplates.splice(idx, 1)
      this.save()
      return { ok: true }
    },

    /* ---------- 送货单 ---------- */
    nextDeliveryNo() {
      const base = this.meta.date.replace(/-/g, '')
      const nums = this.deliveries.filter(d => d.no.startsWith('SH' + base)).map(d => +d.no.slice(-2))
      const n = (nums.length ? Math.max(...nums) : 0) + 1
      return 'SH' + base + String(n).padStart(2, '0')
    },
    registerArrival(form) {
      /* 仓库只登记纸单信息：往来单位是手填文本，不认主数据（认领是采购在匹配时做的） */
      const no = this.nextDeliveryNo()
      const date = (form.receiveAt || this.meta.now).slice(0, 10)
      const ymd = date.replace(/-/g, '')
      const lotPrefix = ymd.slice(2)
      const photos = form.photos || { note: '', goods: '', packing: '' }
      const storeTag = (form.storeTag || '').trim() || ('待检' + String(101 + this.deliveries.filter(x => x.date === date).length))
      /* 收货仓库 / 库区 / 库位：仓库现场按账号带出，库位挂在库区下 */
      const wh = this.warehouses.find(w => w.name === (form.warehouse || '')) || this.warehouses[0]
      const zone = wh && (wh.zones || []).find(z => z.code === form.zoneCode)
      const zoneName = zone ? zone.name : '待检区'
      const storeBin = form.binCode || ''
      const sourceType = form.sourceType || '供应商送货'
      const isSupplier = sourceType === '供应商送货'
      const sourceName = (form.sourceName || '').trim()
      const sourceDocNo = form.sourceDocNo || ''
      /* 批次 LOT / 收货异常单号：按当天已有流水续号 */
      let lotSeq = this.deliveries.reduce((n, dv) => n + (dv.lines || []).filter(l => String(l.lot || '').startsWith(lotPrefix)).length, 0)
      let yjSeq = this.deliveries.reduce((n, dv) => n + (dv.lines || []).filter(l => String(l.exceptionNo || '').startsWith('YJ' + ymd)).length, 0)

      const lines = form.lines.map((l, i) => {
        const abnormal = l.abnormal && l.abnormal !== '无' ? l.abnormal : '无'
        const isAbn = abnormal !== '无'
        lotSeq += 1
        if (isAbn) yjSeq += 1
        return {
          ln: i + 1, rawName: l.rawName, spec: l.spec || '', desc: l.desc || '', brand: l.brand || '',
          sentQty: +l.sentQty || 0,
          qty: +l.qty || 0,
          unit: l.unit || '个', price: +l.price || 0,
          taxRate: l.taxRate == null ? 13 : +l.taxRate,
          packing: l.packing || '纸箱',
          pkgUnit: l.pkgUnit || '箱',
          pkgCount: +l.pkgCount || 1,
          pkgGroups: (l.pkgGroups || []).filter(g => (+g.count || 0) > 0).map(g => ({ count: +g.count || 0, qty: +g.qty || 0 })),
          countSegs: (l.countSegs || [])
            .filter(s => (+s.to || 0) >= (+s.from || 0) && (+s.qty || 0) > 0)
            .map(s => ({ from: +s.from || 0, to: +s.to || 0, perBox: +(s.perBox || 0), qty: +s.qty || 0 })),
          photos: (l.photos || []).filter(Boolean),
          perPackage: (Number(l.pkgCount) || 0) ? Math.round((Number(l.qty) || 0) / Number(l.pkgCount)) : 0,
          packingStatus: l.packingStatus || '正常',
          lot: l.lot || (lotPrefix + String(lotSeq).padStart(4, '0')),
          /* 有异常说明的行进异常区，挂独立的收货异常单号；其余行共用收货单的待检标识 */
          abnormal,
          abnormalDesc: isAbn ? (l.abnormalDesc || '') : '',
          storeArea: isAbn ? '异常区' : zoneName,
          storeBin: isAbn ? '' : storeBin,
          storeTag: isAbn ? ('异常' + String(201 + yjSeq - 1)) : storeTag,
          exceptionNo: isAbn ? ('YJ' + ymd + String(yjSeq).padStart(2, '0')) : '',
          exceptionStatus: isAbn ? '待处理' : '',
          exceptionRemark: '',
          exceptionAt: '',
          amount: +((l.sentQty || 0) * (l.price || 0)).toFixed(2),
          productCode: null, poNo: null, poLineNo: null, matchLevel: null,
          matchStatus: isSupplier ? '待匹配' : '无需匹配', note: ''
        }
      })

      const allAbn = lines.length > 0 && lines.every(l => l.exceptionStatus === '待处理')
      const delivery = {
        no,
        date,
        noteDate: form.noteDate || '',
        receiveAt: form.receiveAt || this.meta.now,
        receiver: form.receiver || '',
        warehouse: form.warehouse || '东莞仓',
        packingStatus: form.packingStatus || '正常',
        storeArea: zoneName,
        storeZoneCode: form.zoneCode || '',
        storeBin,
        storeTag,
        sourceType,
        sourceName,
        sourceDocNo,
        supplierCode: null,
        supplierText: isSupplier ? (sourceName || '未填写') : '',
        supplierNoteNo: isSupplier ? sourceDocNo : '',
        photo: '',
        photoAt: photos.note || '',
        photos: { ...photos },
        totalAmount: form.lines.reduce((n, l) => n + (l.sentQty || 0) * (l.price || 0), 0),
        /* 供应商到货进匹配池；其它来源登记后等采购确认，不参与匹配 */
        status: isSupplier ? (allAbn ? '收货异常' : '待匹配') : (sourceType === '待确认' ? '来源待确认' : '无需匹配'),
        lines
      }
      this.deliveries.unshift(delivery)
      this.save()
      return { delivery, unregistered: false }
    },

    /* 撤回登记：只有未匹配、未开检验单、未产生异常处理的单据才能整单撤回 */
    withdrawArrival(no) {
      const dv = this.deliveries.find(x => x.no === no)
      if (!dv) return { ok: false, msg: '单据不存在' }
      if ((dv.lines || []).some(l => l.matchStatus === '已匹配' || (l.splits || []).length)) {
        return { ok: false, msg: '已有货品匹配到采购订单，不能撤回' }
      }
      if (this.iqcOrders.some(o => o.arrivalNo === no)) {
        return { ok: false, msg: '已生成检验单，不能撤回' }
      }
      if ((dv.lines || []).some(l => l.exceptionNo)) {
        return { ok: false, msg: '已生成收货异常单，请先在「收货异常」处理' }
      }
      this.deliveries = this.deliveries.filter(x => x.no !== no)
      this.save()
      return { ok: true }
    },

    /* 收货异常处理：转待检（回到匹配池）/ 让步接收 / 退货 */
    resolveException(deliveryNo, ln, status, remark, handler) {
      if (!this.can('exception.dispose')) return null
      const dv = this.deliveries.find(x => x.no === deliveryNo)
      const line = dv && dv.lines.find(l => l.ln === ln)
      if (!line || line.exceptionStatus !== '待处理') return null
      line.exceptionStatus = status
      line.exceptionRemark = remark || ''
      line.exceptionHandler = handler || this.currentUser
      line.exceptionAt = this.meta.now
      if (status === '已转待检' || status === '让步接收') {
        line.storeArea = '待检区'
        line.storeTag = dv.storeTag
      }
      this.refreshDelivery(dv)
      this.save()
      return line
    },

    /* 采购确认来源：待确认 → 供应商送货 / 客户退货 / 其他物料 */
    confirmSource(deliveryNo, sourceType) {
      const dv = this.deliveries.find(x => x.no === deliveryNo)
      if (!dv) return null
      dv.sourceType = sourceType
      if (sourceType === '供应商送货') {
        dv.supplierText = dv.sourceName || dv.supplierText || '未填写'
        dv.supplierNoteNo = dv.sourceDocNo || ''
        const allAbn = (dv.lines || []).length > 0 && dv.lines.every(l => l.exceptionStatus === '待处理')
        dv.status = allAbn ? '收货异常' : '待匹配'
      } else {
        dv.supplierText = ''
        dv.supplierNoteNo = ''
        dv.status = '无需匹配'
      }
      this.save()
      return dv
    },
    /* 作废检验单：仅未提交的单；退回该段写进采购订单的到货数量，行回到待匹配 */
    voidIqc(no) {
      const o = this.iqcOrders.find(x => x.no === no)
      if (!o) return { ok: false, msg: '检验单不存在' }
      const isRequest = !!o.requestStatus
      if (!this.can('iqc.inspect') && !(isRequest && this.can('inspection.request'))) return { ok: false, msg: '没有作废权限' }
      if (o.status !== '待检') return { ok: false, msg: '已提交检验的单不能作废' }
      /* 新流程的申请单：只撤申请，不动采购订单已到货 */
      if (isRequest) {
        this.iqcOrders = this.iqcOrders.filter(x => x.no !== no)
        this.save()
        return { ok: true }
      }
      const dv = this.deliveries.find(x => x.no === o.arrivalNo)
      const line = dv && dv.lines.find(l => l.ln === o.lineNo)
      const split = line && (line.splits || []).find(s => s.iqcNo === no)
      /* 老数据没有 splits：按行上的 poNo/poLineNo 直接回退 */
      const legacy = !split && line && line.poNo && line.poNo === o.poNo &&
        (o.poLineNo == null || line.poLineNo === o.poLineNo)
      if (legacy) {
        const po = this.purchaseOrders.find(p => p.no === line.poNo)
        const pln = line.poLineNo ?? o.poLineNo
        const pl = po && po.lines.find(l => l.ln === pln)
        if (pl) pl.arrivedQty = Math.max(0, (pl.arrivedQty || 0) - (Number(o.qty) || 0))
        line.matchStatus = '待匹配'
        line.poNo = null
        line.poLineNo = null
        line.productCode = null
        line.matchLevel = null
        this.purchaseOrders.forEach(po => {
          if (po.status === '已到货' && !po.lines.every(l => (l.arrivedQty || 0) >= l.qty)) po.status = '待收货'
        })
      }
      if (split) {
        const po = this.purchaseOrders.find(p => p.no === split.poNo)
        const pl = po && po.lines.find(l => l.ln === split.poLineNo)
        if (pl) pl.arrivedQty = Math.max(0, (pl.arrivedQty || 0) - (Number(split.applied) || 0))
        line.splits = (line.splits || []).filter(s => s.iqcNo !== no)
        if (!line.splits.length) {
          delete line.splits
          line.matchStatus = '待匹配'
          line.poNo = null
          line.poLineNo = null
          line.productCode = null
          line.matchLevel = null
        } else {
          line.poNo = line.splits[0].poNo
          line.poLineNo = line.splits[0].poLineNo
          line.productCode = line.splits[0].productCode
          line.matchStatus = '已匹配'
        }
        this.purchaseOrders.forEach(po => {
          if (po.status === '已到货' && !po.lines.every(l => (l.arrivedQty || 0) >= l.qty)) po.status = '待收货'
        })
      }
      this.iqcOrders = this.iqcOrders.filter(x => x.no !== no)
      if (dv) this.refreshDelivery(dv)
      this.save()
      return { ok: true }
    },
    suggestions(deliveryNo) {
      const d = this.deliveries.find(x => x.no === deliveryNo)
      if (!d) return []
      return d.lines.map(l => {
        const base = candidatesFor({
          rawName: l.rawName, spec: l.spec, desc: l.desc, brand: l.brand, supplierCode: d.supplierCode || null, supplierText: d.supplierText,
          suppliers: this.suppliers,
          products: this.products, purchaseOrders: this.purchaseOrders, aliases: this.aliases,
          keepPoLines: (l.splits || []).map(s => s.poNo + '#' + s.poLineNo)
        })
        /* 已经挂在单上的 PO 行即使已收满，也要留在候选里，否则「调整」时看不到它 */
        const cands = [...base.candidates]
        ;(l.splits || []).forEach(s => {
          if (cands.some(c => c.poNo === s.poNo && c.lineNo === s.poLineNo)) return
          const po = this.purchaseOrders.find(p => p.no === s.poNo)
          const pl = po && po.lines.find(x => x.ln === s.poLineNo)
          const p = this.products.find(x => x.code === s.productCode)
          const sup = po ? this.suppliers.find(x => x.code === po.supplierCode) : null
          if (!pl || !p) return
          cands.push({
            poNo: s.poNo, lineNo: s.poLineNo,
            remain: Math.max(0, pl.qty - (pl.arrivedQty || 0)),
            product: p, score: 0.96, aliasHit: 0,
            supplierCode: po.supplierCode, supplierName: sup ? sup.name : '', supplierScore: 0,
            levelCode: (s.level || '').slice(0, 2)
          })
        })
        return { line: l, ...base, candidates: cands }
      })
    },
    learnAlias(supplierCode, rawName, productCode) {
      const a = this.aliases.find(x => x.supplierCode === supplierCode && x.rawName === rawName)
      if (a) {
        a.productCode = productCode
        a.hits += 1
      } else {
        this.aliases.push({ supplierCode, rawName, productCode, hits: 1 })
      }
    },
    nextIqcNo() {
      const d = this.meta.date.replace(/-/g, '')
      const nums = this.iqcOrders
        .map(o => String(o.inspectNo || o.no))
        .filter(x => x.startsWith('IQC' + d))
        .map(x => +x.split('-')[1])
      return 'IQC' + d + '-' + String((nums.length ? Math.max(...nums) : 0) + 1).padStart(3, '0')
    },

    /* ---------- 质检申请：采购订单行 → 申请单 → 采购经理审核 ---------- */
    nextRequestNo() {
      const base = this.meta.date.replace(/-/g, '')
      const prefix = 'SQ' + base
      const nums = this.iqcOrders
        .map(o => String(o.no))
        .filter(x => x.length === prefix.length + 2 && x.startsWith(prefix))
        .map(x => +x.slice(-2))
      return prefix + String((nums.length ? Math.max(...nums) : 0) + 1).padStart(2, '0')
    },
    /* 同一采购订单行已占用的申请数量（含已完成，驳回的单不释放） */
    poLineRequested(poNo, poLineNo) {
      return this.iqcOrders
        .filter(o => o.poNo === poNo && o.poLineNo === poLineNo && o.requestStatus !== '已作废')
        .reduce((n, o) => n + (+o.qty || 0), 0)
    },
    poLineAvailable(poNo, poLineNo) {
      const po = this.purchaseOrders.find(p => p.no === poNo)
      const pl = po && po.lines.find(l => l.ln === poLineNo)
      if (!pl) return 0
      return Math.max(0, (pl.arrivedQty || 0) - this.poLineRequested(poNo, poLineNo))
    },
    createInspectionRequest({ poNo, poLineNo, qty, remark, deliveryNo, lineNo, inspectMode, sampleN, exemptReason }) {
      if (!this.can('inspection.request')) return { ok: false, msg: '没有申请质检权限' }
      const po = this.purchaseOrders.find(p => p.no === poNo)
      const pl = po && po.lines.find(l => l.ln === poLineNo)
      if (!pl) return { ok: false, msg: '采购订单行不存在' }
      const dup = this.iqcOrders.find(o => o.requestStatus && (
        deliveryNo
          ? (o.arrivalNo === deliveryNo && o.lineNo === lineNo)
          : (o.poNo === poNo && o.poLineNo === poLineNo)))
      if (dup) return { ok: false, msg: '该行已申请质检 ' + dup.no }
      const n = Number(qty) || 0
      if (n <= 0) return { ok: false, msg: '申请数量必须大于 0' }
      /* 检验方式由申请方提出，审核时确认 / 调整 */
      const mode = inspectMode === '全检' ? '全检' : inspectMode === '免检' ? '免检' : '抽检'
      if (mode === '免检' && !(exemptReason || '').trim()) return { ok: false, msg: '免检请填写原因' }
      const sp = mode === '全检' ? acReForSample(n) : samplePlan(n)
      const sample = mode === '全检' ? n : Math.min(n, Math.max(1, Number(sampleN) || sp.n))
      const order = {
        no: this.nextRequestNo(), inspectNo: '', requestStatus: '待审核', type: 'IQC', sourceType: '采购',
        date: this.meta.date, poNo, poLineNo,
        arrivalNo: deliveryNo || '', lineNo: lineNo == null ? null : lineNo,
        supplierCode: po.supplierCode, productCode: pl.productCode,
        qty: n, requestQty: n,
        inspectMode: mode, sampleQty: sample, actualSampleQty: sample, ac: sp.ac, re: sp.re,
        exemptReason: mode === '免检' ? exemptReason.trim() : '',
        requestedBy: this.currentUser, requestedAt: this.meta.now, requestRemark: remark || '',
        auditedBy: '', auditedAt: '', auditRemark: '',
        inspector: '待分配', planVersion: 0, itemsSnapshot: [],
        status: '待检', result: '待检验', items: [], defectQty: 0, okQty: 0, rate: '—', submitAt: ''
      }
      this.iqcOrders.unshift(order)
      this.save()
      return { ok: true, order }
    },
    /* 整单申请：给收货单里已匹配、未申请的行各生成一张 SQ */
    createInspectionRequestsForDelivery(deliveryNo, remark) {
      const dv = this.deliveries.find(x => x.no === deliveryNo)
      if (!dv) return { ok: false, msg: '收货单不存在', created: [], skipped: [] }
      const created = []
      const skipped = []
      ;(dv.lines || []).forEach(l => {
        if (l.exceptionStatus === '已退货') return
        if (!l.poNo) { skipped.push({ ln: l.ln, msg: '未匹配采购订单' }); return }
        const req = this.iqcOrders.find(o => o.requestStatus &&
          ((o.arrivalNo === dv.no && o.lineNo === l.ln) || (o.poNo === l.poNo && o.poLineNo === l.poLineNo)))
        if (req) { skipped.push({ ln: l.ln, msg: '已申请 ' + req.no }); return }
        const avail = +l.qty || 0
        if (avail <= 0) { skipped.push({ ln: l.ln, msg: '没有到货数量' }); return }
        const r = this.createInspectionRequest({
          poNo: l.poNo, poLineNo: l.poLineNo, qty: avail, remark, deliveryNo: dv.no, lineNo: l.ln
        })
        if (r.ok) created.push(r.order)
        else skipped.push({ ln: l.ln, msg: r.msg })
      })
      return { ok: created.length > 0, created, skipped }
    },
    /* 采购经理审核：通过后进入检验任务，驳回要写意见 */
    auditInspectionRequest(no, { approve, remark, inspector, inspectMode, sampleN }) {
      if (!this.can('inspection.audit')) return { ok: false, msg: '没有审核权限' }
      const o = this.iqcOrders.find(x => x.no === no)
      if (!o || !o.requestStatus) return { ok: false, msg: '申请单不存在' }
      if (o.requestStatus !== '待审核') return { ok: false, msg: '这张申请单已审核' }
      if (!approve && !(remark || '').trim()) return { ok: false, msg: '驳回请填写意见' }
      o.auditedBy = this.currentUser
      o.auditedAt = this.meta.now
      o.auditRemark = remark || ''
      if (!approve) {
        o.requestStatus = '已驳回'
      } else {
        const p = this.productsByCode[o.productCode]
        const plan = this.planFor(p ? p.categoryId : null)
        /* 审核员确认 / 调整申请方提出的检验方式 */
        const mode = inspectMode === '全检' ? '全检' : inspectMode === '免检' ? '免检' : '抽检'
        const sp = mode === '全检' ? acReForSample(o.qty) : samplePlan(o.qty)
        o.inspectMode = mode
        o.sampleQty = mode === '全检' ? o.qty : Math.min(o.qty, Math.max(1, Number(sampleN) || sp.n))
        o.actualSampleQty = o.sampleQty
        o.ac = sp.ac
        o.re = sp.re
        o.inspector = inspector || this.suggestInspector(no) || '待分配'
        o.planVersion = plan.version
        o.itemsSnapshot = plan.items.map(t => ({ ...t }))
        if (mode === '免检') {
          /* 免检：审核通过即放行，不生成检验任务，留一条 IQC 记录 */
          o.requestStatus = '已完成'
          o.inspectNo = this.nextIqcNo()
          o.status = '已放行'
          o.result = '免检'
          o.okQty = o.qty
          o.rate = '—'
          o.submitAt = this.meta.now
          o.completedAt = this.meta.now
          o.exemptBy = this.currentUser
          o.exemptAt = this.meta.now
        } else {
          o.requestStatus = '已审核'
        }
      }
      this.save()
      return { ok: true, order: o }
    },
    /* 驳回后原单修改重提 */
    resubmitInspectionRequest(no, { qty, remark }) {
      if (!this.can('inspection.request')) return { ok: false, msg: '没有申请质检权限' }
      const o = this.iqcOrders.find(x => x.no === no)
      if (!o || o.requestStatus !== '已驳回') return { ok: false, msg: '只有已驳回的申请单能重提' }
      const avail = this.poLineAvailable(o.poNo, o.poLineNo) + (+o.qty || 0)
      const n = Number(qty) || 0
      if (n <= 0) return { ok: false, msg: '申请数量必须大于 0' }
      if (n > avail) return { ok: false, msg: `最多可申请 ${avail}` }
      o.qty = n
      o.requestQty = n
      if (remark !== undefined) o.requestRemark = remark
      o.requestStatus = '待审核'
      o.requestedBy = this.currentUser
      o.requestedAt = this.meta.now
      o.auditedBy = ''
      o.auditedAt = ''
      o.auditRemark = ''
      this.save()
      return { ok: true, order: o }
    },
    /* 送货行已分配数量（拆多张单时是各段之和） */
    lineAllocated(line) {
      if (!line) return 0
      if (line.splits && line.splits.length) return line.splits.reduce((n, s) => n + (Number(s.qty) || 0), 0)
      return line.matchStatus === '已匹配' ? line.qty : 0
    },
    /* 同一行拆出去的单：一单一段，各自有 PO 行和数量 */
    matchLine(deliveryNo, ln, { poNo, poLineNo, productCode, level }) {
      const d = this.deliveries.find(x => x.no === deliveryNo)
      const line = d && d.lines.find(l => l.ln === ln)
      if (!line) return null
      const r = this.matchLineSplit(deliveryNo, ln, [{ poNo, poLineNo, productCode, qty: line.qty, level }])
      return r.blocked ? null : r.splits
    },
    /* 一行拆多张采购订单行：分配 → 各自回写已到货 → 各自生成 IQC
       allocations: [{ poNo, poLineNo, productCode, qty, level }] */
    matchLineSplit(deliveryNo, ln, allocations) {
      const d = this.deliveries.find(x => x.no === deliveryNo)
      if (!d) return { blocked: 'no-delivery', iqcs: [] }
      const line = d.lines.find(l => l.ln === ln)
      if (!line) return { blocked: 'no-line', iqcs: [] }
      if (line.exceptionStatus === '待处理') return { blocked: 'exception', iqcs: [] }
      if (line.exceptionStatus === '已退货') return { blocked: 'returned', iqcs: [] }

      const list = (allocations || []).filter(a => (Number(a.qty) || 0) > 0)
      if (!list.length) return { blocked: 'empty', iqcs: [] }

      /* 一行货 = 一个供应商 + 一个产品：可拆多张订单，但不能跨供应商 / 跨产品 */
      const supOf = (a) => {
        const po = this.purchaseOrders.find(p => p.no === a.poNo)
        return po ? po.supplierCode : ''
      }
      const supCodes = [...new Set(list.map(supOf))]
      const prodCodes = [...new Set(list.map(a => a.productCode))]
      if (supCodes.length > 1) {
        return { blocked: 'supplier', iqcs: [], suppliers: supCodes.map(c => (this.suppliers.find(s => s.code === c) || {}).name || c) }
      }
      if (prodCodes.length > 1) return { blocked: 'product', iqcs: [], products: prodCodes }

      /* 同一张送货单的其他行已经认领了别的供应商 → 不允许（一车货只能是一个供应商） */
      const otherSup = [...new Set(d.lines
        .filter(l => l.ln !== ln && l.splits && l.splits.length)
        .flatMap(l => l.splits.map(s => {
          const po = this.purchaseOrders.find(p => p.no === s.poNo)
          return po ? po.supplierCode : ''
        }))
        .filter(Boolean))]
      if (otherSup.length && otherSup[0] !== supCodes[0]) {
        return { blocked: 'supplier', iqcs: [], suppliers: [otherSup[0], supCodes[0]].map(c => (this.suppliers.find(s => s.code === c) || {}).name || c) }
      }

      /* 已经开检 / 已申请质检的订单行不许重分配，现场数据不能回滚（有草稿也算开检） */
      const started = [
        ...(line.splits || [])
          .map(s => this.iqcOrders.find(o => o.no === s.iqcNo))
          .filter(o => o && (o.status !== '待检' || o.draft)),
        ...this.iqcOrders.filter(o => o.requestStatus && o.requestStatus !== '已驳回' &&
          list.some(a => a.poNo === o.poNo && a.poLineNo === o.poLineNo))
      ]
      if (started.length) return { blocked: 'started', iqcs: [], started }

      /* 1) 先回滚旧分配：只退「实际写进订单」的数量，超交部分本来就没写 */
      ;(line.splits || []).forEach(s => {
        const po = this.purchaseOrders.find(p => p.no === s.poNo)
        const pl = po && po.lines.find(l => l.ln === s.poLineNo)
        if (pl) pl.arrivedQty = Math.max(0, (pl.arrivedQty || 0) - (Number(s.applied) || 0))
        const idx = this.iqcOrders.findIndex(o => o.no === s.iqcNo)
        if (idx >= 0 && this.iqcOrders[idx].status === '待检') this.iqcOrders.splice(idx, 1)
      })
      /* 回滚后重算单据状态：收满才是「已到货」 */
      this.purchaseOrders.forEach(po => {
        if (po.status === '已到货' && !po.lines.every(l => (l.arrivedQty || 0) >= l.qty)) po.status = '待收货'
      })

      /* 2) 采购认领供应商：这时送货单才挂上主数据（仓库登记时只填了纸单名字） */
      const sup = this.suppliers.find(s => s.code === supCodes[0])
      if (sup) {
        if (d.supplierCode !== sup.code) d.supplierClaimedAt = this.meta.now
        d.supplierCode = sup.code
        d.supplierText = sup.name
      }

      /* 3) 逐段回写采购订单「已到货」 */
      const splits = []
      list.forEach(a => {
        const po = this.purchaseOrders.find(p => p.no === a.poNo)
        const pl = po ? po.lines.find(l => l.ln === a.poLineNo) : null
        const qty = Number(a.qty) || 0
        const remain = pl ? Math.max(0, pl.qty - (pl.arrivedQty || 0)) : 0
        const applied = Math.min(remain, qty)
        if (pl) {
          pl.arrivedQty = Math.min(pl.qty, (pl.arrivedQty || 0) + qty)
          if (po.lines.every(l => (l.arrivedQty || 0) >= l.qty)) po.status = '已到货'
        }
        splits.push({
          poNo: a.poNo, poLineNo: a.poLineNo, productCode: a.productCode,
          qty, applied, overQty: Math.max(0, qty - remain),
          level: a.level || '', iqcNo: ''
        })
      })

      /* 4) 匹配只做到货分配：质检由采购在采购订单上申请，不再自动生成检验单 */

      /* 5) 回写送货行（老字段取第一段，兼容只认 poNo 的地方） */
      line.productCode = splits[0].productCode
      line.poNo = splits[0].poNo
      line.poLineNo = splits[0].poLineNo
      line.matchLevel = splits[0].level
      line.matchStatus = '已匹配'
      line.splits = splits
      line.overQty = splits.reduce((n, s) => n + s.overQty, 0)

      /* 6) 价格归采购：仓库登记时不填价，匹配订单后把含税价 / 税率带回送货行 */
      const priced = splits.map(s => {
        const po = this.purchaseOrders.find(p => p.no === s.poNo)
        const pl = po && po.lines.find(l => l.ln === s.poLineNo)
        return { qty: s.qty, price: pl ? +pl.price || 0 : 0, taxRate: pl && pl.taxRate != null ? +pl.taxRate : 13 }
      })
      const pricedQty = priced.reduce((n, p) => n + p.qty, 0)
      if (pricedQty) {
        line.price = +(priced.reduce((n, p) => n + p.qty * p.price, 0) / pricedQty).toFixed(4)
        line.taxRate = priced[0].taxRate
        line.amount = +(((line.sentQty || line.qty) || 0) * line.price).toFixed(2)
      }
      d.totalAmount = +(d.lines || []).reduce((n, l) => n + (l.amount || 0), 0).toFixed(2)

      this.learnAlias(d.supplierCode, line.rawName, splits[0].productCode)
      this.refreshDelivery(d)
      this.save()
      return { blocked: false, splits, iqcs: [] }
    },
    refreshDelivery(d) {
      const lines = d.lines || []
      const active = lines.filter(l => l.exceptionStatus !== '已退货')
      const blocked = active.filter(l => l.exceptionStatus === '待处理')
      const matchable = active.filter(l => l.exceptionStatus !== '待处理')
      /* 还有异常行没处理：整单挂「收货异常」；全部退货：已退货 */
      if (active.length && !matchable.length) {
        d.status = blocked.length ? '收货异常' : '已退货'
        return
      }
      const all = matchable.length > 0 && matchable.every(l => l.matchStatus === '已匹配')
      const some = matchable.some(l => l.matchStatus === '已匹配')
      d.status = all ? '已匹配' : some ? '部分匹配' : '待匹配'
    },

    createSupplierFromDelivery(deliveryNo) {
      const d = this.deliveries.find(x => x.no === deliveryNo)
      const s = this.suppliers.find(x => x.code === d.supplierCode)
      if (s) {
        s.unregistered = false
        s.status = '合作中'
        s.level = '合格供应商'
        s.settle = '月结'
        s.buyer = '李强'
      }
      this.save()
    },

    /* ---------- 检验 ---------- */
    assignInspector(no, name) {
      const o = this.iqcOrders.find(x => x.no === no)
      if (o) o.inspector = name
      this.save()
    },
    assignOqcInspector(no, name) {
      const o = this.oqcOrders.find(x => x.no === no)
      if (o) o.inspector = name
      this.save()
    },
    /* 开检时的检验员建议：已指派优先；否则质检员本人优先；都不是则取质检员名单第一个 */
    suggestInspector (no) {
      const o = this.iqcOrders.find(x => x.no === no)
      if (!o) return ''
      if (o.inspector && o.inspector !== '待分配') return o.inspector
      const qcNames = (this.staff || []).filter(s => s.role === '质检员').map(s => s.name)
      if (qcNames.includes(this.currentUser)) return this.currentUser
      return qcNames[0] || ''
    },
    /* 开检前选检验方式：抽检（可定数量）/ 全检 / 免检（直接放行，仍需仓库入库） */
    setInspectMode(no, mode, sampleN, reason) {
      if (!this.can('iqc.inspect')) return null
      const o = this.iqcOrders.find(x => x.no === no)
      if (!o || o.status !== '待检') return null
      o.inspectMode = mode
      if (mode === '免检') {
        o.actualSampleQty = 0
        o.okQty = o.qty
        o.defectQty = 0
        o.rate = '—'
        o.result = '免检'
        o.status = '已放行'
        o.disposition = '入库'
        o.exemptReason = reason || ''
        o.exemptBy = this.currentUser
        o.exemptAt = this.meta.now
        o.submitAt = this.meta.now
        delete o.draft
      } else if (mode === '全检') {
        o.actualSampleQty = o.qty
        o.sampleQty = o.qty
        const sp = acReForSample(o.qty)
        o.ac = sp.ac; o.re = sp.re
      } else {
        const n = Math.min(Math.max(1, Number(sampleN) || o.sampleQty), o.qty)
        o.actualSampleQty = n
        o.sampleQty = n
        const sp = acReForSample(n)
        o.ac = sp.ac; o.re = sp.re
      }
      this.save()
      return o
    },
    /* 手机端「保存草稿」：不判定、不生成异常单，只把现场输入落盘 */
    saveInspectionDraft(no, { values, defects, actualSampleQty }) {
      const o = this.iqcOrders.find(x => x.no === no)
      if (!o) return null
      o.draft = {
        at: this.meta.now,
        actualSampleQty: Number(actualSampleQty) || o.sampleQty,
        values: JSON.parse(JSON.stringify(values || {})),
        defects: JSON.parse(JSON.stringify(defects || []))
      }
      this.save()
      return o.draft
    },
    clearInspectionDraft(no) {
      const o = this.iqcOrders.find(x => x.no === no)
      if (o) delete o.draft
      this.save()
    },
    /* 现场录入 → 检验结果行（IQC / OQC 共用） */
    buildInspectedItems(order, values) {
      return this.itemsForOrder(order).map(t => {
        const v = values[t.code] || {}
        const photos = Array.isArray(v.photos) ? v.photos : []
        const state = stateOf(t, v.value, v.state)
        const r = judge(t, v.value)
        return {
          code: t.code, name: t.name, group: t.group, type: t.type, way: t.way, std: t.std,
          unit: t.unit, min: t.min, max: t.max, severity: t.severity, requiredPhoto: !!t.photo,
          value: v.value === undefined ? '' : v.value,
          photo: !!v.photo || photos.length > 0, photos,
          comment: v.comment || '', state,
          ok: state === 'pass' ? true : state === 'fail' ? false : null,
          msg: state === 'pass' ? '合格'
            : state === 'fail' ? (r.msg || '不合格')
              : state === 'pending' ? '待定'
                : state === 'na' ? '不适用' : r.msg
        }
      })
    },
    /* 判定 + 回写单据 + 必要时开异常单（IQC / OQC 共用） */
    finishInspection(order, items, extras, { stage, source, orderNoText }) {
      /* 待定项默认不允许结束验货；现场确认后可跳过（skipPending），但要在总结页标出来 */
      const pending = items.filter(i => i.state === 'pending')
      if (pending.length && !extras.skipPending) return { blocked: true, pending }

      const actual = Number(extras.actualSampleQty) || order.sampleQty
      const sp = acReForSample(actual)
      const defects = (extras.defects || []).map((x, i) => ({
        id: 'DF' + String(i + 1).padStart(2, '0'),
        category: x.category, desc: x.desc || '', qty: Number(x.qty) || 1,
        affectedQty: Number(x.affectedQty) || 0, itemCode: x.itemCode || '',
        ngType: x.ngType || ''
      }))

      const v = batchVerdict({ items, sampleQty: actual, ac: sp.ac, re: sp.re, defects })
      /* 处置建议：合格默认入库，不合格默认隔离待处理 */
      const disposition = extras.disposition || (v.ok ? '入库' : '隔离待处理')

      order.items = items
      order.defects = defects
      order.actualSampleQty = actual
      order.defectQty = v.defectQty
      order.badUnits = v.badUnits
      order.okQty = Math.max(0, actual - v.badUnits)
      order.rate = ((order.okQty / (actual || 1)) * 100).toFixed(1) + '%'
      order.result = v.result
      order.disposition = disposition
      order.ngType = extras.ngType || ''
      order.ngDesc = extras.ngDesc || ''
      order.status = v.ok
        ? (disposition === '退货' ? '已退货' : disposition === '换货' ? '待换货' : disposition === '隔离待处理' ? '冻结待处理' : '已放行')
        : (disposition === '退货' ? '已退货' : disposition === '换货' ? '待换货' : '冻结待处理')
      order.submitAt = this.meta.now
      delete order.draft
      /* 新流程：检验完成才生成 IQC 单号，申请单转已完成 */
      if (this.iqcOrders.includes(order) && order.requestStatus) {
        if (!order.inspectNo) order.inspectNo = this.nextIqcNo()
        order.requestStatus = '已完成'
        order.completedAt = this.meta.now
      }

      let ex = null
      if (!v.ok) {
        const ng = v.ng
        const maxSeverity = defects.some(x => x.category === 'critical')
          ? 'CR'
          : ng.some(x => x.severity === 'CR') ? 'CR'
            : defects.some(x => x.category === 'major') || ng.some(x => x.severity === 'MA') ? 'MA' : 'MI'
        const catLabel = { critical: '严重', major: '重要', minor: '一般', cosmetic: '建议性' }
        const dText = defects
          .filter(x => x.category !== 'cosmetic')
          .map(x => `${catLabel[x.category] || ''}·${x.desc}（${x.affectedQty} 件）`)
          .join('；')
        ex = {
          no: 'NCR' + this.meta.date.replace(/-/g, '') + String(this.exceptions.length + 1).padStart(2, '0'),
          source, date: this.meta.date, productCode: order.productCode,
          orderNo: orderNoText, orderQty: order.qty, inspQty: actual,
          defectQty: v.badUnits, rate: ((v.badUnits / (actual || 1)) * 100).toFixed(1) + '%',
          desc: [
            ng.map(x => `${x.name}（实测 ${x.value}${x.unit || ''}，标准 ${x.std}）`).join('；'),
            dText,
            extras.ngDesc || '',
            v.reason
          ].filter(Boolean).join('；'),
          stage, severity: maxSeverity, owner: '叶燕蕊',
          supplierCode: order.supplierCode || '', measure: '待定', disposition,
          ngType: extras.ngType || '',
          conclusion: '待处理', inspector: order.inspector, iqcNo: order.no, createdAt: this.meta.now
        }
        this.exceptions.unshift(ex)
      }
      return { verdict: v, exception: ex, order }
    },
    submitInspection(no, values, extras = {}) {
      const o = this.iqcOrders.find(x => x.no === no)
      if (!o) return null
      const items = this.buildInspectedItems(o, values)
      const r = this.finishInspection(o, items, extras, { stage: '来料检验', source: 'IQC', orderNoText: o.poNo })
      if (!r.blocked) this.save()
      return r
    },
    submitOqc(no, values, extras = {}) {
      const o = this.oqcOrders.find(x => x.no === no)
      if (!o) return null
      const items = this.buildInspectedItems(o, values)
      const r = this.finishInspection(o, items, extras, { stage: '出货检验', source: 'OQC', orderNoText: o.orderNo })
      if (!r.blocked) this.save()
      return r
    },
    disposeException(no, { disposition, conclusion, measure, remark }) {
      const e = this.exceptions.find(x => x.no === no)
      if (!e) return
      if (disposition) e.disposition = disposition
      if (conclusion) e.conclusion = conclusion
      if (measure) e.measure = measure
      if (remark !== undefined) e.remark = remark
      if (e.disposition === '退货') {
        const o = this.iqcOrders.find(x => x.no === e.iqcNo) || this.oqcOrders.find(x => x.no === e.iqcNo)
        if (o) o.status = '已退货'
      }
      if (e.disposition === '换货') {
        const o = this.iqcOrders.find(x => x.no === e.iqcNo) || this.oqcOrders.find(x => x.no === e.iqcNo)
        if (o) o.status = '待换货'
      }
      if (e.disposition === '隔离待处理') {
        const o = this.iqcOrders.find(x => x.no === e.iqcNo) || this.oqcOrders.find(x => x.no === e.iqcNo)
        if (o) o.status = '冻结待处理'
      }
      if (e.disposition === '让步接收') {
        const o = this.iqcOrders.find(x => x.no === e.iqcNo) || this.oqcOrders.find(x => x.no === e.iqcNo)
        if (o) o.status = '让步放行'
      }
      this.save()
    },
    /* ---------- 入库 ---------- */
    nextStockNo() {
      const d = this.meta.date.replace(/-/g, '')
      const nums = this.stocks.filter(x => x.no.startsWith('RK' + d)).map(x => +x.no.split('-')[1])
      return 'RK' + d + '-' + String((nums.length ? Math.max(...nums) : 0) + 1).padStart(3, '0')
    },
    /* 检验放行后由仓库员入库：选仓库 + 库位；不合格批次只能进隔离仓 */
    stockIn(no, { warehouseCode, location, qty, remark }) {
      const o = this.iqcOrders.find(x => x.no === no)
      if (!o) return { ok: false, msg: '检验单不存在' }
      const isolation = o.status === '冻结待处理'
      if (!['已放行', '让步放行'].includes(o.status) && !isolation) {
        return { ok: false, msg: '只有「已放行 / 让步放行 / 冻结待处理」的批次才能入库' }
      }
      const wh = this.warehouses.find(w => w.code === warehouseCode)
      if (!wh) return { ok: false, msg: '请选择仓库' }
      const bin = (wh.bins || []).find(b => b.code === location)
      const zone = bin ? (wh.zones || []).find(z => z.code === bin.zoneCode) : null
      const isoZone = !!zone && zone.typeCode === 'ISO'
      if (isolation) {
        if (!isoZone) return { ok: false, msg: '冻结批次只能入隔离区库位' }
      } else if (o.disposition && o.disposition !== '入库') {
        return { ok: false, msg: `处置建议为「${o.disposition}」，不能入库` }
      }
      if (!location || !wh.locations.includes(location)) return { ok: false, msg: '请选择该仓库下的库位' }
      if (o.result === '不合格' && !isoZone) {
        return { ok: false, msg: '不合格批次只能入隔离区库位' }
      }
      const rec = {
        no: this.nextStockNo(),
        date: this.meta.date,
        at: this.meta.now,
        kind: isolation ? '隔离入库' : '入库',
        productCode: o.productCode,
        qty: Number(qty) || o.qty,
        warehouseCode: wh.code,
        warehouseName: wh.name,
        location,
        iqcNo: o.no,
        remark: remark || ''
      }
      this.stocks.unshift(rec)
      o.status = '已入库'
      if (isolation) o.isolated = true
      o.stockNo = rec.no
      o.stockAt = this.meta.now
      o.stockLoc = `${wh.name} · ${location}`
      /* 直接入库时，把该检验单待入库的申请一起闭环，避免两套状态打架 */
      ;(this.stockRequests || []).filter(r => r.iqcNo === o.no && r.status === '待入库').forEach(r => {
        r.status = '已入库'
        r.warehouseCode = rec.warehouseCode
        r.location = rec.location
        r.stockNo = rec.no
        r.confirmedBy = this.currentUser
        r.confirmedAt = this.meta.now
      })
      this.save()
      return { ok: true, record: rec }
    },

    /* ---------- 入库申请：质检完成 → 申请入库 → 仓库确认生成入库单 ---------- */
    nextStockRequestNo() {
      const base = this.meta.date.replace(/-/g, '')
      const nums = (this.stockRequests || [])
        .filter(r => String(r.no).startsWith('RKSQ' + base))
        .map(r => +String(r.no).slice(-2))
      return 'RKSQ' + base + String((nums.length ? Math.max(...nums) : 0) + 1).padStart(2, '0')
    },
    /* 同一检验单最近的一张入库申请（含已驳回，用于列表展示） */
    stockRequestOf(iqcNo) {
      return (this.stockRequests || [])
        .filter(r => r.iqcNo === iqcNo)
        .sort((a, b) => String(b.no).localeCompare(String(a.no)))[0] || null
    },
    createStockRequest(iqcNo, { qty, remark }) {
      const o = this.iqcOrders.find(x => x.no === iqcNo)
      if (!o) return { ok: false, msg: '检验单不存在' }
      if (!['已放行', '让步放行', '冻结待处理'].includes(o.status)) return { ok: false, msg: '该检验单还不能入库' }
      const last = this.stockRequestOf(iqcNo)
      if (last && last.status !== '已驳回') return { ok: false, msg: '已提交入库申请，等待仓库确认' }
      const n = Number(qty) || 0
      if (n <= 0) return { ok: false, msg: '入库数量必须大于 0' }
      const req = {
        no: this.nextStockRequestNo(), iqcNo,
        requestNo: o.requestNo || o.no, inspectNo: o.inspectNo || o.no,
        productCode: o.productCode, qty: n,
        unit: (this.productsByCode[o.productCode] || {}).unit || '个',
        requestedBy: this.currentUser, requestedAt: this.meta.now, remark: remark || '',
        status: '待入库', warehouseCode: '', location: '', stockNo: '',
        confirmedBy: '', confirmedAt: '', rejectRemark: ''
      }
      this.stockRequests.unshift(req)
      this.save()
      return { ok: true, request: req }
    },
    confirmStockRequest(no, { warehouseCode, location, qty, remark }) {
      if (!this.can('stock.in')) return { ok: false, msg: '没有入库权限' }
      const req = (this.stockRequests || []).find(r => r.no === no)
      if (!req || req.status !== '待入库') return { ok: false, msg: '入库申请不存在或已处理' }
      const o = this.iqcOrders.find(x => x.no === req.iqcNo)
      if (!o) return { ok: false, msg: '检验单不存在' }
      const r = this.stockIn(o.no, { warehouseCode, location, qty: qty || req.qty, remark: remark || req.remark })
      if (!r.ok) return r
      return { ok: true, request: req, record: r.record }
    },
    rejectStockRequest(no, remark) {
      if (!this.can('stock.in')) return { ok: false, msg: '没有入库权限' }
      const req = (this.stockRequests || []).find(r => r.no === no)
      if (!req || req.status !== '待入库') return { ok: false, msg: '入库申请不存在或已处理' }
      if (!(remark || '').trim()) return { ok: false, msg: '请填写驳回意见' }
      req.status = '已驳回'
      req.confirmedBy = this.currentUser
      req.confirmedAt = this.meta.now
      req.rejectRemark = remark.trim()
      this.save()
      return { ok: true }
    },

    /* ---------- 退货：异常台账申请 → 采购经理审核 → 仓库实退 ---------- */
    nextReturnRequestNo() {
      const base = this.meta.date.replace(/-/g, '')
      const nums = (this.returns || [])
        .filter(r => String(r.requestNo).startsWith('THSQ' + base))
        .map(r => +String(r.requestNo).slice(-2))
      return 'THSQ' + base + String((nums.length ? Math.max(...nums) : 0) + 1).padStart(2, '0')
    },
    nextReturnNo() {
      const base = this.meta.date.replace(/-/g, '')
      const nums = (this.returns || [])
        .filter(r => String(r.returnNo).startsWith('TH' + base))
        .map(r => +String(r.returnNo).split('-').pop())
      return 'TH' + base + '-' + String((nums.length ? Math.max(...nums) : 0) + 1).padStart(2, '0')
    },
    /* 同一异常单最近一张退货申请 */
    returnOfException(exceptionNo) {
      return (this.returns || [])
        .filter(r => r.exceptionNo === exceptionNo)
        .sort((a, b) => String(b.requestNo).localeCompare(String(a.requestNo)))[0] || null
    },
    createReturnRequest(exceptionNo, { qty, reason }) {
      if (!this.can('exception.dispose')) return { ok: false, msg: '没有申请退货权限' }
      const ex = this.exceptions.find(e => e.no === exceptionNo)
      if (!ex) return { ok: false, msg: '异常单不存在' }
      const last = this.returnOfException(exceptionNo)
      if (last && last.status !== '已驳回') return { ok: false, msg: '已有退货申请 ' + last.requestNo }
      const n = Number(qty) || 0
      if (n <= 0) return { ok: false, msg: '退货数量必须大于 0' }
      const req = {
        requestNo: this.nextReturnRequestNo(), returnNo: '',
        exceptionNo, iqcNo: ex.iqcNo || '',
        supplierCode: ex.supplierCode || '', productCode: ex.productCode || '',
        qty: n, unit: (this.productsByCode[ex.productCode] || {}).unit || '个',
        reason: reason || '',
        requestedBy: this.currentUser, requestedAt: this.meta.now,
        status: '待审核', auditedBy: '', auditedAt: '', auditRemark: '',
        warehouseCode: '', warehouseName: '', returnedQty: 0,
        returnedBy: '', returnedAt: '', returnRemark: ''
      }
      this.returns.unshift(req)
      this.save()
      return { ok: true, request: req }
    },
    auditReturnRequest(requestNo, { approve, remark }) {
      if (!this.can('inspection.audit')) return { ok: false, msg: '没有审核权限' }
      const r = (this.returns || []).find(x => x.requestNo === requestNo)
      if (!r || r.status !== '待审核') return { ok: false, msg: '退货申请不存在或已审核' }
      if (!approve && !(remark || '').trim()) return { ok: false, msg: '驳回请填写意见' }
      r.auditedBy = this.currentUser
      r.auditedAt = this.meta.now
      r.auditRemark = remark || ''
      if (approve) {
        r.status = '待退货'
        r.returnNo = this.nextReturnNo()
      } else {
        r.status = '已驳回'
      }
      this.save()
      return { ok: true, request: r }
    },
    confirmReturn(requestNo, { qty, warehouseCode, remark }) {
      if (!this.can('stock.in')) return { ok: false, msg: '没有仓库退货权限' }
      const r = (this.returns || []).find(x => x.requestNo === requestNo)
      if (!r || r.status !== '待退货') return { ok: false, msg: '退货单不存在或已处理' }
      const wh = this.warehouses.find(w => w.code === warehouseCode)
      if (!wh) return { ok: false, msg: '请选择退货仓库' }
      const n = Number(qty) || 0
      if (n <= 0) return { ok: false, msg: '实退数量必须大于 0' }
      r.returnedQty = n
      r.warehouseCode = wh.code
      r.warehouseName = wh.name
      r.returnedBy = this.currentUser
      r.returnedAt = this.meta.now
      r.returnRemark = remark || ''
      r.status = '已退货'
      /* 回写异常单和检验单 */
      const ex = this.exceptions.find(e => e.no === r.exceptionNo)
      if (ex && (!ex.disposition || ex.disposition === '待定')) ex.disposition = '退货'
      const o = this.iqcOrders.find(x => x.no === r.iqcNo || x.inspectNo === r.iqcNo)
      if (o) o.status = '已退货'
      this.save()
      return { ok: true, request: r }
    },

    /* ---------- 仓库主数据 ---------- */
    nextWarehouseNo() {
      const nums = this.warehouses.map(w => +String(w.code).replace(/\D/g, '')).filter(n => n > 0)
      return 'CK' + String((nums.length ? Math.max(...nums) : 0) + 1).padStart(5, '0')
    },
    /* locations 是入库弹窗在用的扁平库位列表：库位变化后同步 */
    syncWarehouseLocations(w) {
      if (!w) return
      w.locations = (w.bins || []).filter(b => b.status !== '停用').map(b => b.code)
    },
    zoneOf(warehouseCode, zoneCode) {
      const w = this.warehouses.find(x => x.code === warehouseCode)
      return w ? (w.zones || []).find(z => z.code === zoneCode) || null : null
    },
    addWarehouse(data) {
      const w = {
        code: this.nextWarehouseNo(),
        name: (data.name || '').trim(),
        short: (data.short || '').trim(),
        type: data.type || '普通仓',
        category: data.category || '综合仓',
        allowNegative: !!data.allowNegative,
        enableLocation: data.enableLocation !== false,
        manager: data.manager || '', phone: data.phone || '', tel: data.tel || '',
        region: data.region || '', address: data.address || '', remark: data.remark || '',
        status: '启用', zones: [], bins: [], locations: []
      }
      this.warehouses.push(w)
      this.save()
      return w
    },
    updateWarehouse(code, patch) {
      const w = this.warehouses.find(x => x.code === code)
      if (!w) return null
      Object.assign(w, patch)
      this.save()
      return w
    },
    addZone(warehouseCode, typeCode) {
      const w = this.warehouses.find(x => x.code === warehouseCode)
      const t = (this.dicts.zoneType || []).find(z => z.code === typeCode)
      if (!w || !t) return { ok: false, msg: '仓库或库区类型不存在' }
      if ((w.zones || []).some(z => z.typeCode === typeCode)) return { ok: false, msg: '该库区已启用' }
      w.zones.push({ code: w.code + '-' + typeCode, typeCode, name: t.name, desc: t.desc, status: '启用' })
      this.save()
      return { ok: true }
    },
    toggleZone(warehouseCode, zoneCode) {
      const z = this.zoneOf(warehouseCode, zoneCode)
      if (!z) return null
      z.status = z.status === '启用' ? '停用' : '启用'
      this.save()
      return z
    },
    removeZone(warehouseCode, zoneCode) {
      const w = this.warehouses.find(x => x.code === warehouseCode)
      if (!w) return { ok: false, msg: '仓库不存在' }
      if ((w.bins || []).some(b => b.zoneCode === zoneCode)) return { ok: false, msg: '库区下还有库位，不能删除' }
      w.zones = (w.zones || []).filter(z => z.code !== zoneCode)
      this.save()
      return { ok: true }
    },
    addBin(warehouseCode, { code, name, zoneCode, remark }) {
      const w = this.warehouses.find(x => x.code === warehouseCode)
      if (!w) return { ok: false, msg: '仓库不存在' }
      const c = (code || '').trim()
      if (!c) return { ok: false, msg: '库位编码必填' }
      if ((w.bins || []).some(b => b.code === c)) return { ok: false, msg: '库位编码已存在' }
      if (!(w.zones || []).some(z => z.code === zoneCode)) return { ok: false, msg: '请选择所属库区' }
      w.bins.push({ code: c, name: (name || '').trim() || c, zoneCode, remark: remark || '', status: '启用' })
      this.syncWarehouseLocations(w)
      this.save()
      return { ok: true }
    },
    updateBin(warehouseCode, oldCode, { code, name, zoneCode, remark, status }) {
      const w = this.warehouses.find(x => x.code === warehouseCode)
      const b = w && (w.bins || []).find(x => x.code === oldCode)
      if (!b) return { ok: false, msg: '库位不存在' }
      const c = (code || '').trim()
      if (!c) return { ok: false, msg: '库位编码必填' }
      if (c !== oldCode && w.bins.some(x => x.code === c)) return { ok: false, msg: '库位编码已存在' }
      if (!(w.zones || []).some(z => z.code === zoneCode)) return { ok: false, msg: '请选择所属库区' }
      Object.assign(b, { code: c, name: (name || '').trim() || c, zoneCode, remark: remark || '', status: status || '启用' })
      this.syncWarehouseLocations(w)
      this.save()
      return { ok: true }
    },
    removeBin(warehouseCode, code) {
      const w = this.warehouses.find(x => x.code === warehouseCode)
      if (!w) return { ok: false, msg: '仓库不存在' }
      if (this.stocks.some(st => st.warehouseCode === warehouseCode && st.location === code)) {
        return { ok: false, msg: '该库位已有库存流水，不能删除' }
      }
      w.bins = (w.bins || []).filter(b => b.code !== code)
      this.syncWarehouseLocations(w)
      this.save()
      return { ok: true }
    },

    /* 异常 → 链路追溯 */
    traceOf(exception) {
      const product = this.productsByCode[exception.productCode] || {}
      const supplier = this.suppliersByCode[exception.supplierCode] || {}
      const iqc = this.iqcOrders.find(o => o.no === exception.iqcNo) || this.oqcOrders.find(o => o.no === exception.iqcNo)
      const delivery = iqc && iqc.arrivalNo ? this.deliveries.find(d => d.no === iqc.arrivalNo) : null
      const po = this.purchaseOrders.find(p => p.no === (iqc ? (iqc.poNo || iqc.orderNo) : exception.orderNo))
      const line = delivery && iqc ? delivery.lines.find(l => l.ln === iqc.lineNo) : null
      return { product, supplier, iqc, delivery, po, line }
    }
  }
})
