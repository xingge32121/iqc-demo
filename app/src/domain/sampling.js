/* 抽样：GB/T 2828.1 一般检验水平 II，AQL 1.0
   只做一张查表 + 一句解释，演示时能顶住"你们按什么标准抽样"这一问 */
const SAMPLE_SIZE = [
  { max: 8, n: 2 }, { max: 15, n: 3 }, { max: 25, n: 5 }, { max: 50, n: 8 },
  { max: 90, n: 13 }, { max: 150, n: 20 }, { max: 280, n: 32 }, { max: 500, n: 50 },
  { max: 1200, n: 80 }, { max: 3200, n: 125 }, { max: 10000, n: 200 },
  { max: 35000, n: 315 }, { max: 150000, n: 500 }
]

/* AQL 1.0 的接收/拒收数，按样本量 */
const AC_RE = {
  2: [0, 1], 3: [0, 1], 5: [0, 1], 8: [0, 1], 13: [0, 1], 20: [0, 1],
  32: [0, 1], 50: [1, 2], 80: [2, 3], 125: [3, 4], 200: [5, 6], 315: [7, 8], 500: [10, 11]
}

const LETTER = {
  2: 'A', 3: 'B', 5: 'C', 8: 'D', 13: 'E', 20: 'F', 32: 'G',
  50: 'H', 80: 'J', 125: 'K', 200: 'L', 315: 'M', 500: 'N'
}

export function samplePlan(lotQty) {
  const lot = Math.max(1, Number(lotQty) || 1)
  const row = SAMPLE_SIZE.find(r => lot <= r.max) || SAMPLE_SIZE[SAMPLE_SIZE.length - 1]
  const n = Math.min(row.n, lot)
  const [ac, re] = AC_RE[n] || [0, 1]
  return {
    lot,
    n,
    ac,
    re,
    letter: LETTER[n] || '—',
    desc: `GB/T 2828.1 一般检验水平 Ⅱ · AQL 1.0 · 样本字码 ${LETTER[n] || '—'} · 抽 ${n} / Ac ${ac} / Re ${re}`
  }
}

/* 已知实际抽样数时，直接取接收 / 拒收数（现场加抽、少抽都用这个） */
export function acReForSample(sampleN) {
  const n = Math.max(1, Number(sampleN) || 1)
  const [ac, re] = AC_RE[n] || [0, 1]
  return {
    n,
    ac,
    re,
    letter: LETTER[n] || '—',
    desc: `实际抽 ${n} · Ac ${ac} / Re ${re}`
  }
}
