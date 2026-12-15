/* 到货品名 → 料号 + 采购订单行 的匹配
   现实里最难的就是这一层：供应商送货单写的是口语品名，系统里是料号。
   这里用「历史映射 → 文本相似度 → 人工确认」四级，全部可解释。 */

export function normalize(s) {
  return String(s || '')
    .replace(/[\s，,、。．.（）()【】\[\]{}<>《》\-—_:：/\\'"·]/g, '')
    .toUpperCase()
}

const bigrams = s => {
  const m = new Map()
  for (let i = 0; i < s.length - 1; i++) {
    const g = s.slice(i, i + 2)
    m.set(g, (m.get(g) || 0) + 1)
  }
  return m
}

const tokens = s => s.match(/[A-Z]+\d+[A-Z]*|\d+[A-Z]+|\d+(?:\.\d+)?/g) || []

/* 0 ~ 0.99 */
export function similarity(a, b) {
  const x = normalize(a)
  const y = normalize(b)
  if (!x || !y) return 0
  if (x === y) return 1
  const A = bigrams(x)
  const B = bigrams(y)
  let inter = 0
  let total = 0
  A.forEach((v, k) => { total += v; if (B.has(k)) inter += Math.min(v, B.get(k)) })
  B.forEach(v => { total += v })
  const dice = total ? (2 * inter) / total : 0

  // 型号片段加权：M12 / 3P / 16P / 2.54 这些命中比字面更像"同一颗料"
  const ta = tokens(x)
  const tb = tokens(y)
  let bonus = 0
  if (ta.length && tb.length) {
    const hit = ta.filter(t => tb.includes(t)).length
    bonus = 0.3 * (hit / Math.max(ta.length, tb.length))
  }
  return Math.min(0.99, dice * 0.92 + bonus)
}

export function levelOf(score, hasAlias) {
  if (hasAlias) return { code: 'L2', name: 'L2 历史映射', cls: 'lv2' }
  if (score >= 0.95) return { code: 'L1', name: 'L1 精确', cls: 'lv1' }
  if (score >= 0.55) return { code: 'L3', name: 'L3 模糊', cls: 'lv3' }
  return { code: 'L4', name: 'L4 无匹配', cls: 'lv4' }
}

/* 给一行送货明细找候选：优先同供应商 + 未收完的采购订单行。
   供应商未知时（仓库只填了纸单上的名字）跨全部供应商找，供应商相似度只做排序提示，
   真正的认领由采购在弹窗里点选订单完成。 */
export function candidatesFor({ rawName, spec, desc, brand, supplierCode, supplierText, suppliers = [], products, purchaseOrders, aliases, keepPoLines = [] }) {
  /* 供应商已知就只查它的历史；未知就按品名查全部供货商的历史，再由订单行认领 */
  const aliasList = aliases.filter(a =>
    (!supplierCode || a.supplierCode === supplierCode) && normalize(a.rawName) === normalize(rawName)
  )
  const keep = new Set(keepPoLines)
  const typed = normalize(supplierText)

  const poLines = []
  purchaseOrders
    .filter(po => !supplierCode || po.supplierCode === supplierCode)
    .forEach(po => {
      const sup = suppliers.find(s => s.code === po.supplierCode)
      const supScore = typed && sup
        ? Math.max(
            similarity(supplierText, sup.name),
            similarity(supplierText, sup.short || ''),
            normalize(sup.name).includes(typed) ? 0.92 : 0
          )
        : 0
      po.lines.forEach(l => {
        if (l.arrivedQty >= l.qty && !keep.has(po.no + '#' + l.ln)) return
        const p = products.find(x => x.code === l.productCode)
        if (!p) return
        const s1 = similarity(`${rawName} ${spec || ''} ${desc || ''}`, p.name)
        const s2 = similarity(rawName, p.name)
        const s3 = brand && p.brand && normalize(brand) === normalize(p.brand) ? 0.06 : 0
        /* 纸单上抄了料号且完全一致 → 直接按精确处理 */
        const exactNo = !!spec && normalize(spec) === normalize(p.code)
        const al = aliasList.find(a => a.supplierCode === po.supplierCode && a.productCode === p.code)
        poLines.push({
          poNo: po.no,
          lineNo: l.ln,
          remain: l.qty - l.arrivedQty,
          product: p,
          score: exactNo ? 0.99 : Math.min(0.99, Math.max(s1, s2) + s3),
          exactNo,
          supplierCode: po.supplierCode,
          supplierName: sup ? sup.name : '',
          supplierScore: supScore,
          aliasHit: al ? al.hits : 0
        })
      })
    })

  /* 先按历史映射，再按产品相似度；同分时供应商名字更像的在前 */
  poLines.sort((a, b) =>
    (b.aliasHit ? 1 : 0) - (a.aliasHit ? 1 : 0) ||
    b.score - a.score ||
    b.supplierScore - a.supplierScore
  )
  const best = poLines[0]
  const hasAlias = !!(best && best.aliasHit)
  const score = hasAlias ? 0.96 : best ? best.score : 0
  const lv = levelOf(score, hasAlias)

  return {
    level: lv,
    score,
    best,
    candidates: poLines,
    aliasHits: hasAlias ? best.aliasHit : 0
  }
}
