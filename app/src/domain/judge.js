/* 判定规则：布尔项 + 计量项，全部是纯函数，方便以后搬去 PHP / Java */

/* 四态：合格 / 不合格 / 待定 / 不适用
   待定 = 现场判不了，等复检；不适用 = 本次不检，不计入结论 */
export const STATES = [
  { key: 'pass', label: '合格', en: 'Pass', cls: 'pass' },
  { key: 'fail', label: '不合格', en: 'Fail', cls: 'fail' },
  { key: 'pending', label: '待定', en: 'Pending', cls: 'pending' },
  { key: 'na', label: '不适用', en: 'N/A', cls: 'na' }
]

/* 缺点分级：和 CR / MA / MI 一一对应，建议性不参与拒收 */
export const DEFECT_CATS = [
  { key: 'critical', label: '严重', en: 'Critical', sev: 'CR', color: '#dc2626' },
  { key: 'major', label: '重要', en: 'Major', sev: 'MA', color: '#ea580c' },
  { key: 'minor', label: '一般', en: 'Minor', sev: 'MI', color: '#f59e0b' },
  { key: 'cosmetic', label: '建议性', en: 'Cosmetic', sev: '', color: '#94a3b8' }
]

export function judge(it, value) {
  if (value === '' || value === null || value === undefined) return { ok: null, msg: '', level: '' }
  if (it.type === 'bool') {
    if (value === 'OK') return { ok: true, msg: '合格', level: 'ok' }
    if (value === 'NG') return { ok: false, msg: '不合格', level: 'ng' }
    /* 兼容四态值 */
    if (value === 'pass') return { ok: true, msg: '合格', level: 'ok' }
    if (value === 'fail') return { ok: false, msg: '不合格', level: 'ng' }
    return { ok: null, msg: '', level: '' }
  }
  const n = Number(value)
  if (Number.isNaN(n)) return { ok: null, msg: '非数值', level: '' }
  const ok = (it.min === undefined || n >= it.min) && (it.max === undefined || n <= it.max)
  return { ok, msg: ok ? '合格' : '超差', level: ok ? 'ok' : 'ng' }
}

/* 单项结论：人工指定优先（待定 / 不适用），否则按实测值自动判 */
export function stateOf(it, value, override) {
  if (override === 'pass' || override === 'fail' || override === 'pending' || override === 'na') return override
  const r = judge(it, value)
  if (r.ok === true) return 'pass'
  if (r.ok === false) return 'fail'
  return null
}

export function stateMeta(key) {
  return STATES.find(s => s.key === key) || { key: '', label: '未检', en: '', cls: '' }
}

/* 一批的结论：
   1) 关键项/主要项(CR/MA) 任一不合格 → 整批不合格
   2) 不良数(件) > Ac → 拒收
   3) 不适用项不参与判定；待定项在界面上阻塞提交
   缺点记录只补「受影响数量」这个口径，判定仍以检验项为准 */
export function batchVerdict({ items = [], sampleQty = 0, ac = 0, re = 1, defects = [] }) {
  const st = (i) => i.state || (i.ok === true ? 'pass' : i.ok === false ? 'fail' : null)
  const active = items.filter(i => st(i) !== 'na')
  const pending = active.filter(i => st(i) === 'pending')
  const na = items.filter(i => st(i) === 'na')
  const ng = active.filter(i => st(i) === 'fail')
  const critical = ng.filter(i => (i.severity || 'MA') !== 'MI')

  /* 记了缺点，就用「受影响件数」当不良数；没记就退回「不合格项数」 */
  const counted = defects.filter(x => x.category !== 'cosmetic')
  const badUnits = counted.length
    ? counted.reduce((n, x) => n + (Number(x.affectedQty) || 0), 0)
    : ng.length

  const aqlOk = badUnits <= ac
  const ok = critical.length === 0 && aqlOk

  const defectSummary = DEFECT_CATS.map(c => {
    const list = defects.filter(x => x.category === c.key)
    return {
      ...c,
      records: list.length,
      affected: list.reduce((n, x) => n + (Number(x.affectedQty) || 0), 0)
    }
  })

  return {
    ok,
    ng,
    pending,
    na,
    defectQty: ng.length,
    badUnits,
    aqlOk,
    ac,
    re,
    result: ok ? '合格' : '不合格',
    reason: ok
      ? (na.length ? `所检项目全部合格，另有 ${na.length} 项不适用` : '所检项目全部合格')
      : critical.length
        ? `关键项 ${critical.map(i => i.name).join('、')} 超差，整批判不合格`
        : `不良数 ${badUnits} 超过接收数 Ac=${ac}，整批判不合格`,
    yield: sampleQty ? ((sampleQty - badUnits) / sampleQty * 100) : 0,
    defectSummary
  }
}

/* 不良率（按抽样数算） */
export function rate(okQty, total) {
  if (!total) return '—'
  return ((okQty / total) * 100).toFixed(1) + '%'
}
