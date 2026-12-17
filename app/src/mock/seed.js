import { samplePlan } from '../domain/sampling.js'
import { PRODUCT_IMAGES } from './productImages.js'

export const DEMO_DATE = '2026-12-09'

/* ---------------- 主数据：全部来自客户 ERP 截图 ---------------- */
const suppliers = [
  { code: 'GYS261200702', name: '深圳市科耐特科技有限公司', short: '', level: '', type: '', status: '', buyer: '', phone: '', settle: '现结', payType: '', remark: '' },
  { code: 'GYS261200701', name: '安徽本宁电气有限公司', short: '', level: '', type: '', status: '', buyer: '', phone: '', settle: '月结', payType: '', remark: '' },
  { code: 'GYS261205002', name: '深圳亿联连接技术有限公司', short: '亿联', level: '', type: '生产厂家', status: '', buyer: '', phone: '', settle: '月结', payType: '', remark: '' },
  { code: 'GYS261205001', name: '宁波众诺电子科技有限公司', short: '', level: '', type: '生产厂家', status: '', buyer: '', phone: '', settle: '月结', payType: '', remark: '' },
  { code: 'GYS261128001', name: 'Elecbee 连接器（慈溪）有限公司', short: 'Elecbee', level: '', type: '生产厂家', status: '', buyer: '', phone: '', settle: '现结', payType: '', remark: '' },
  { code: 'GYS261127002', name: '宁波建伟电气有限公司', short: '', level: '核心供应商', type: '生产厂家', status: '合作中', buyer: '', phone: '', settle: '月结', payType: '', remark: '' },
  { code: 'GYS261127001', name: '东莞市德索精密工业有限公司', short: '东莞德索', level: '战略供应商', type: '生产厂家', status: '合作中', buyer: '李强', phone: '13800001111', settle: '月结', payType: '现结', remark: '' },
  { code: 'GYS261124001', name: '江门德索连接器有限公司', short: '江门德索', level: '战略供应商', type: '生产厂家', status: '合作中', buyer: '程玉珍', phone: '13012351236', settle: '现结', payType: '现结', remark: '' }
]

const categories = [
  { id: 'C-ROOT', parentId: null, name: '连接器', nameEn: 'Connectors, Interconnectors, Adapters', sort: 1, productCount: 640, status: '启用', level: 0 },
  { id: 'C-CIRC', parentId: 'C-ROOT', name: '圆形连接器', nameEn: 'Circular Connectors', sort: 1, productCount: 322, status: '启用', level: 1 },
  { id: 'C-CIRC-ASM', parentId: 'C-CIRC', name: '圆形连接器组件', nameEn: 'Circular Connector Assemblies', sort: 1, productCount: 316, status: '启用', level: 2 },
  { id: 'C-M', parentId: 'C-CIRC-ASM', name: 'M系列', nameEn: 'Sensor Connectors', sort: 1, productCount: 308, status: '启用', level: 3 },
  { id: 'C-M12', parentId: 'C-M', name: 'M12', nameEn: 'M12 Series', sort: 1, productCount: 286, status: '启用', level: 4 },
  { id: 'C-M12-ASM', parentId: 'C-M12', name: 'M12组装式', nameEn: 'M12 Field Assembly', sort: 1, productCount: 214, status: '启用', level: 5 },
  { id: 'C-GX', parentId: 'C-CIRC-ASM', name: 'GX系列', nameEn: 'GX Series Connectors', sort: 5, productCount: 0, status: '启用', level: 3 },
  { id: 'C-VG', parentId: 'C-CIRC-ASM', name: 'VG95234系列', nameEn: 'VG95234 Series Connectors', sort: 12, productCount: 0, status: '启用', level: 3 },
  { id: 'C-D38999', parentId: 'C-CIRC-ASM', name: 'D38999系列', nameEn: 'MIL-DTL-D38999 Connectors', sort: 15, productCount: 0, status: '启用', level: 3 },
  { id: 'C-26482', parentId: 'C-CIRC-ASM', name: '26482系列', nameEn: 'MIL-DTL-26482 Connectors', sort: 20, productCount: 0, status: '启用', level: 3 },
  { id: 'C-2PM', parentId: 'C-CIRC-ASM', name: '2PM系列', nameEn: '2PM Series Connectors', sort: 21, productCount: 0, status: '启用', level: 3 },
  { id: 'C-Y2M', parentId: 'C-CIRC-ASM', name: 'Y2M系列连接器', nameEn: 'Y2M Series Connectors', sort: 22, productCount: 8, status: '启用', level: 3 },
  { id: 'C-B2B', parentId: 'C-ROOT', name: '板对板连接器', nameEn: 'Board to Board Connectors', sort: 2, productCount: 96, status: '启用', level: 1 },
  { id: 'C-B2B-P', parentId: 'C-B2B', name: '板式连接器', nameEn: 'Pin Headers', sort: 1, productCount: 64, status: '启用', level: 2 },
  { id: 'C-W2B', parentId: 'C-ROOT', name: '线对板连接器', nameEn: 'Wire to Board Connectors', sort: 3, productCount: 188, status: '启用', level: 1 },
  { id: 'C-W2B-T', parentId: 'C-W2B', name: '端子', nameEn: 'Crimp Terminals', sort: 1, productCount: 120, status: '启用', level: 2 },
  { id: 'C-W2B-PIN', parentId: 'C-W2B', name: '排针排母', nameEn: 'Pin Headers & Sockets', sort: 2, productCount: 68, status: '启用', level: 2 },
  { id: 'C-USB', parentId: 'C-ROOT', name: 'USB连接器', nameEn: 'USB Connectors', sort: 4, productCount: 34, status: '启用', level: 1 }
]

const products = [
  {
    code: 'RHT-634-3325-03', name: 'M12-3P A扣 金属组装式母插头，螺丝锁接，屏蔽，直式',
    nameEn: 'M12-3P A Code Female Field Assembly Plug, Screw Termination, Shielded, Straight',
    unit: '个', brand: 'Renhotec', source: '采购', std: '标准品', categoryId: 'C-M12-ASM',
    supplierCodes: ['GYS261127001', 'GYS261124001']
  },
  {
    code: 'RHT-634-3371-03-PG9', name: 'M12-3P A扣 塑胶组装式母插头，螺丝锁接，非屏蔽，直式，适配出线6-8mm',
    nameEn: 'M12-3P A Code Female Field Assembly Plug, Screw Termination, Unshielded, Straight, Cable OD6-8mm',
    unit: '个', brand: 'Renhotec', source: '采购', std: '标准品', categoryId: 'C-M12-ASM',
    supplierCodes: ['GYS261205002']
  },
  {
    code: 'RHT-634-3538-T-3PE', name: 'M12公头组装插头，焊接，非屏蔽，直式',
    nameEn: 'M12 Male Field Assembly Plug, Solder Cup, Unshielded, Straight',
    unit: '个', brand: 'Renhotec', source: '采购', std: '标准品', categoryId: 'C-M12-ASM',
    supplierCodes: ['GYS261127001']
  },
  {
    code: 'RHT-634-3539-M-5PE', name: 'M12母头组装插头，焊接，非屏蔽，直式',
    nameEn: 'M12 Female Field Assembly Plug, Solder Cup, Unshielded, Straight',
    unit: '个', brand: 'Renhotec', source: '采购', std: '标准品', categoryId: 'C-M12-ASM',
    supplierCodes: ['GYS261205002', 'GYS261124001']
  },
  {
    code: 'RHT-634-3539-L-4PE', name: 'M12母头组装插头，焊接，屏蔽，直式',
    nameEn: 'M12 Female Field Assembly Plug, Solder Cup, Shielded, Straight',
    unit: '个', brand: 'Renhotec', source: '采购', std: '标准品', categoryId: 'C-M12-ASM',
    supplierCodes: ['GYS261127001']
  },
  {
    code: 'GX16-4P', name: '圆形航空插头 GX16-4芯 后装式 公母对接',
    nameEn: 'GX16 4-Pin Aviation Connector Plug & Socket',
    unit: '个', brand: 'Elecbee', source: '采购', std: '标准品', categoryId: 'C-GX',
    supplierCodes: ['GYS261128001']
  },
  {
    code: 'XH-254-T', name: '条形连接器 XH2.54 端子 压接式',
    nameEn: 'XH2.54 Crimp Terminal',
    unit: '个', brand: 'Elecbee', source: '采购', std: '标准品', categoryId: 'C-W2B-T',
    supplierCodes: ['GYS261128001']
  }
]

/* 产品图片：有图的用真实缩略图，没有的留空（前端显示占位图） */
products.forEach(p => { p.image = PRODUCT_IMAGES[p.code] || '' })

/* ---------------- 检验项库（5 分组，M12 真实检验项） ---------------- */
const itemTemplates = [
  { code: 'QI-001', group: '外观检查', name: '镀层均匀无露底', type: 'bool', way: '目视', std: '无发黑/起泡/露镍', severity: 'MA', photo: true, comment: false, score: false, enabled: true },
  { code: 'QI-002', group: '外观检查', name: '螺纹无毛刺缺损', type: 'bool', way: '目视', std: '螺纹连续，无崩牙', severity: 'MA', photo: true, comment: false, score: false, enabled: true },
  { code: 'QI-003', group: '尺寸检查', name: '螺纹规 M12×1', type: 'bool', way: '通止规', std: '通规过、止规不过', severity: 'CR', photo: false, comment: false, score: false, enabled: true },
  { code: 'QI-004', group: '尺寸检查', name: '针脚高度', type: 'num', way: '卡尺', std: '8.00±0.10', min: 7.9, max: 8.1, unit: 'mm', severity: 'MA', photo: false, comment: false, score: false, enabled: true },
  { code: 'QI-005', group: '尺寸检查', name: '总长', type: 'num', way: '卡尺', std: '25.00±0.10', min: 24.9, max: 25.1, unit: 'mm', severity: 'MA', photo: false, comment: false, score: false, enabled: true },
  { code: 'QI-006', group: '电气性能', name: '接触电阻', type: 'num', way: '微欧计', std: '≤5mΩ', min: 0, max: 5, unit: 'mΩ', severity: 'MA', photo: false, comment: false, score: false, enabled: true },
  { code: 'QI-007', group: '电气性能', name: '绝缘电阻', type: 'num', way: '兆欧表', std: '≥1000MΩ', min: 1000, max: 99999, unit: 'MΩ', severity: 'MA', photo: false, comment: false, score: false, enabled: true },
  { code: 'QI-008', group: '机械性能', name: '插拔力', type: 'num', way: '拉力计', std: '15~45N', min: 15, max: 45, unit: 'N', severity: 'MA', photo: false, comment: false, score: false, enabled: true },
  { code: 'QI-009', group: '机械性能', name: '锁紧扭矩', type: 'num', way: '扭力计', std: '0.6~1.0N·m', min: 0.6, max: 1.0, unit: 'N·m', severity: 'MI', photo: false, comment: false, score: false, enabled: true },
  { code: 'QI-010', group: '标识与包装', name: '料号/批次标识', type: 'bool', way: '目视', std: '料号、批次、日期齐全清晰', severity: 'MA', photo: true, comment: false, score: false, enabled: true }
]

/* ---------------- 分类—方案绑定 ---------------- */
const plans = [
  { categoryId: 'C-M12', items: ['QI-001', 'QI-002', 'QI-003', 'QI-004', 'QI-006', 'QI-008', 'QI-010'], source: 'explicit', iqc: true, oqc: true, version: 3, updatedAt: '2026-11-28 14:02', updatedBy: '叶燕蕊' },
  { categoryId: 'C-M12-ASM', items: [], source: 'inherit', iqc: true, oqc: true, version: 3, updatedAt: '2026-11-28 14:02', updatedBy: '叶燕蕊' },
  { categoryId: 'C-GX', items: ['QI-001', 'QI-003', 'QI-005', 'QI-006', 'QI-010'], source: 'explicit', iqc: true, oqc: false, version: 2, updatedAt: '2026-10-11 09:30', updatedBy: '黄小玲' },
  { categoryId: 'C-W2B-T', items: ['QI-001', 'QI-004', 'QI-006', 'QI-010'], source: 'explicit', iqc: true, oqc: true, version: 2, updatedAt: '2026-09-20 16:44', updatedBy: '叶燕蕊' },
  { categoryId: 'C-W2B-PIN', items: ['QI-001', 'QI-004', 'QI-010'], source: 'explicit', iqc: true, oqc: false, version: 1, updatedAt: '2026-09-20 16:44', updatedBy: '叶燕蕊' },
  { categoryId: 'C-B2B-P', items: ['QI-001', 'QI-002', 'QI-010'], source: 'explicit', iqc: true, oqc: true, version: 1, updatedAt: '2026-09-20 16:44', updatedBy: '叶燕蕊' },
  { categoryId: 'C-CIRC-ASM', items: [], source: 'inherit', iqc: true, oqc: true, version: 1, updatedAt: '2026-09-20 16:44', updatedBy: '叶燕蕊' }
]

/* ---------------- 采购订单 ---------------- */
const purchaseOrders = [
  {
    no: 'PO2612090006', org: '仁昊伟业', date: '2026-12-09 08:16:03', supplierCode: 'GYS261127001',
    payType: '银行转账', currency: '人民币', creator: 'admin002', status: '待收货', expectDate: '2026-12-09',
    lines: [
      { ln: 1, productCode: 'RHT-634-3325-03', qty: 500, price: 12.8, arrivedQty: 0 },
      { ln: 2, productCode: 'RHT-634-3538-T-3PE', qty: 300, price: 9.6, arrivedQty: 0 },
      { ln: 3, productCode: 'RHT-634-3539-L-4PE', qty: 200, price: 11.2, arrivedQty: 0 }
    ]
  },
  {
    no: 'PO2612090007', org: '仁昊伟业', date: '2026-12-09 08:40:22', supplierCode: 'GYS261127001',
    payType: '银行转账', currency: '人民币', creator: 'admin002', status: '待收货', expectDate: '2026-12-10',
    lines: [{ ln: 1, productCode: 'RHT-634-3325-03', qty: 200, price: 12.8, arrivedQty: 0 }]
  },
  {
    no: 'PO2612090005', org: '仁昊伟业', date: '2026-12-08 09:55:03', supplierCode: 'GYS261205002',
    payType: '信用证', currency: '人民币', creator: 'admin009', status: '已到货', expectDate: '2026-12-09',
    lines: [
      { ln: 1, productCode: 'RHT-634-3371-03-PG9', qty: 500, price: 10.5, arrivedQty: 500 },
      { ln: 2, productCode: 'RHT-634-3539-M-5PE', qty: 300, price: 11, arrivedQty: 300 }
    ]
  },
  {
    no: 'PO2612090003', org: '仁昊伟业', date: '2026-12-05 05:24:21', supplierCode: 'GYS261124001',
    payType: '现结', currency: '人民币', creator: 'admin009', status: '已到货', expectDate: '2026-12-07',
    lines: [{ ln: 1, productCode: 'RHT-634-3539-M-5PE', qty: 200, price: 11, arrivedQty: 200 }]
  },
  {
    no: 'PO2612090002', org: '仁昊伟业', date: '2026-12-09 07:40:12', supplierCode: 'GYS261128001',
    payType: '月结', currency: '人民币', creator: 'admin002', status: '待收货', expectDate: '2026-12-09',
    lines: [{ ln: 1, productCode: 'XH-254-T', qty: 1000, price: 0.15, arrivedQty: 0 }]
  },
  {
    /* 大批量盘点演示专用：1000 件 / 200 箱，避免与 SH2026120902（XH-254-T）撞单 */
    no: 'PO2612090008', org: '仁昊伟业', date: '2026-12-09 08:30:11', supplierCode: 'GYS261128001',
    payType: '月结', currency: '人民币', creator: 'admin002', status: '待收货', expectDate: '2026-12-09',
    lines: [{ ln: 1, productCode: 'GX16-4P', qty: 1000, price: 3.2, arrivedQty: 0 }]
  }
]

/* 订单头/行补齐采购员、跟单、税率（老数据兜底） */
purchaseOrders.forEach(po => {
  po.buyer = po.buyer || '李强'
  po.follower = po.follower || '王小明'
  po.lines.forEach(l => { if (l.taxRate == null) l.taxRate = 13 })
})

/* ---------------- 送货单（德索那张由「到货登记」现场生成） ---------------- */
const mkLine = (ln, rawName, spec, brand, qty, unit, price, extra = {}) => ({
  ln, rawName, spec, desc: '', brand, sentQty: qty, qty, unit, price, amount: +(qty * price).toFixed(2),
  packing: '纸箱', pkgUnit: '箱', pkgCount: 1, pkgGroups: [], perPackage: qty, packingStatus: '正常',
  lot: '', abnormal: '无', abnormalDesc: '', storeArea: '待检区', storeTag: '',
  exceptionNo: '', exceptionStatus: '', exceptionRemark: '', exceptionAt: '',
  productCode: null, poNo: null, poLineNo: null, matchLevel: null, matchStatus: '待匹配', note: '', ...extra
})

const deliveries = [
  {
    no: 'SH2026120901', date: '2026-12-09', noteDate: '2026-12-09', receiveAt: '2026-12-09 09:12',
    receiver: '张伟', warehouse: '东莞仓', packingStatus: '正常', storeArea: '待检区', storeTag: '待检101',
    photos: { note: '2026-12-09 09:12', goods: '2026-12-09 09:13', packing: '2026-12-09 09:13' },
    photoAt: '2026-12-09 09:12',
    supplierCode: 'GYS261205002', supplierText: '深圳亿联连接技术有限公司',
    supplierClaimedAt: '2026-12-09 09:20',
    supplierNoteNo: 'YL-20261209-018', contact: '陈志明', phone: '13900002222', buyerOrg: '仁昊伟业',
    addr: '东莞市长安镇长安街88号', photo: '', totalAmount: 8550, status: '已匹配',
    lines: [
      mkLine(1, 'M12-3P A扣 塑胶母插头 直式', 'RHT-634-3371-03-PG9', 'Renhotec', 500, '个', 10.5,
        { desc: 'M12 A编码 3芯 母头 直式 焊线', lot: '2612090001', storeTag: '待检101', productCode: 'RHT-634-3371-03-PG9', poNo: 'PO2612090005', poLineNo: 1, matchLevel: 'L2 历史映射', matchStatus: '已匹配' }),
      mkLine(2, 'M12母头组装插头 非屏蔽', 'RHT-634-3539-M-5PE', 'Renhotec', 300, '个', 11,
        { lot: '2612090002', storeTag: '待检101', productCode: 'RHT-634-3539-M-5PE', poNo: 'PO2612090005', poLineNo: 2, matchLevel: 'L2 历史映射', matchStatus: '已匹配' })
    ]
  },
  {
    no: 'SH2026120902', date: '2026-12-09', noteDate: '2026-12-09', receiveAt: '2026-12-09 10:05',
    receiver: '张伟', warehouse: '武汉仓', packingStatus: '正常', storeArea: '待检区', storeTag: '待检102',
    photos: { note: '2026-12-09 10:05', goods: '2026-12-09 10:06', packing: '2026-12-09 10:06' },
    photoAt: '2026-12-09 10:05',
    supplierCode: 'GYS261128001', supplierText: 'Elecbee 连接器（慈溪）有限公司',
    supplierClaimedAt: '2026-12-09 10:08',
    supplierNoteNo: '', contact: '周慧', phone: '13700003333', buyerOrg: '仁昊伟业',
    addr: '东莞市长安镇长安街88号', photo: '', totalAmount: 0, status: '待匹配',
    lines: [mkLine(1, '条形连接器 XH2.54 端子', 'XH-254-T', 'Elecbee', 1000, '个', 0,
      { lot: '2612090003', storeTag: '待检102', packing: 'PE袋', pkgUnit: '袋', pkgCount: 2, pkgGroups: [{ count: 2, qty: 500 }], perPackage: 500 })]
  },
  {
    /* 演示收货异常：一行正常，一行外箱破损 → 异常单 YJ2026120901 / 异常区 异常201 */
    no: 'SH2026120904', date: '2026-12-09', noteDate: '2026-12-09', receiveAt: '2026-12-09 10:40',
    receiver: '张伟', warehouse: '东莞仓', packingStatus: '破损', storeArea: '待检区', storeTag: '待检103',
    photos: { note: '2026-12-09 10:40', goods: '2026-12-09 10:41', packing: '2026-12-09 10:41' },
    photoAt: '2026-12-09 10:40',
    supplierCode: 'GYS261127001', supplierText: '东莞市德索精密工业有限公司',
    supplierClaimedAt: '2026-12-09 10:45',
    supplierNoteNo: 'DS-2026120908', contact: '周敏', phone: '13800001111', buyerOrg: '仁昊伟业',
    addr: '东莞市长安镇长安街88号', photo: '', totalAmount: 0, status: '待匹配',
    lines: [
      mkLine(1, 'M12-3P A扣金属母插头 屏蔽', 'RHT-634-3325-03', 'Renhotec', 200, '个', 0,
        { lot: '2612090004', storeTag: '待检103' }),
      mkLine(2, 'M12公头 焊接直式', 'RHT-634-3538-T-3PE', 'Renhotec', 300, '个', 0,
        {
          lot: '2612090005', abnormal: '破损', abnormalDesc: '外箱挤压变形，2 箱破损',
          storeArea: '异常区', storeTag: '异常201', exceptionNo: 'YJ2026120901', exceptionStatus: '待处理'
        })
    ]
  },
  {
    /* 演示来源待确认：仓库不知道这是供应商来料还是客户退货，等采购确认 */
    no: 'SH2026120906', date: '2026-12-09', noteDate: '2026-12-09', receiveAt: '2026-12-09 11:20',
    receiver: '张伟', warehouse: '东莞仓', packingStatus: '正常', storeArea: '待检区', storeTag: '待检104',
    photos: { note: '2026-12-09 11:20', goods: '', packing: '' },
    photoAt: '2026-12-09 11:20',
    sourceType: '待确认', sourceName: '东莞顺捷电子（纸单名称）', sourceDocNo: 'SF-20261209',
    supplierCode: null, supplierText: '', supplierNoteNo: '',
    contact: '李工', phone: '13600009999', buyerOrg: '仁昊伟业',
    addr: '东莞市长安镇长安街88号', photo: '', totalAmount: 0, status: '来源待确认',
    lines: [
      mkLine(1, 'M12防水密封圈', 'RHT-SEAL-M12', 'Renhotec', 100, '个', 0, { lot: '2612090006', storeTag: '待检104' })
    ]
  },
  {
    /* 历史到货：PO2612090003 的 200 件，串起送货单 → IQC → 异常单 NCR2026120501 */
    no: 'SH2026120501', date: '2026-12-05', noteDate: '2026-12-05', receiveAt: '2026-12-05 14:20',
    receiver: '张伟', warehouse: '东莞仓', packingStatus: '正常', storeArea: '待检区', storeTag: '待检101',
    photos: { note: '2026-12-05 14:20', goods: '2026-12-05 14:21', packing: '2026-12-05 14:21' },
    photoAt: '2026-12-05 14:20',
    supplierCode: 'GYS261124001', supplierText: '江门德索连接器有限公司', supplierClaimedAt: '2026-12-05 15:10',
    supplierNoteNo: 'JM-20261205-06', contact: '吴工', phone: '13500007777', buyerOrg: '仁昊伟业',
    addr: '东莞市长安镇长安街88号', photo: '', totalAmount: 2200, status: '已匹配',
    lines: [
      mkLine(1, 'M12母头组装插头 非屏蔽', 'RHT-634-3539-M-5PE', 'Renhotec', 200, '个', 11,
        {
          lot: '2612050001', storeTag: '待检101', productCode: 'RHT-634-3539-M-5PE',
          poNo: 'PO2612090003', poLineNo: 1, matchLevel: '手工匹配', matchStatus: '已匹配',
          splits: [{ poNo: 'PO2612090003', poLineNo: 1, productCode: 'RHT-634-3539-M-5PE', qty: 200, applied: 200, overQty: 0, level: '手工匹配', iqcNo: 'IQC20261205-001' }]
        })
    ]
  }
]

const aliases = [
  { supplierCode: 'GYS261205002', rawName: 'M12-3P A扣 塑胶母插头 直式', productCode: 'RHT-634-3371-03-PG9', hits: 4 },
  { supplierCode: 'GYS261205002', rawName: 'M12母头组装插头 非屏蔽', productCode: 'RHT-634-3539-M-5PE', hits: 3 },
  { supplierCode: 'GYS261127001', rawName: 'M12-3P A扣金属母插头 屏蔽', productCode: 'RHT-634-3325-03', hits: 6 }
]

/* ---------------- 检验单 ---------------- */
const seededQty = (lot) => {
  const s = samplePlan(lot)
  return { sampleQty: s.n, ac: s.ac, re: s.re }
}

const iqcOrders = [
  {
    no: 'IQC20261209-001', date: '2026-12-09', arrivalNo: 'SH2026120901', lineNo: 1,
    supplierCode: 'GYS261205002', productCode: 'RHT-634-3371-03-PG9', poNo: 'PO2612090005',
    buyer: '李强', inspector: '黄小玲', qty: 500, ...seededQty(500), planVersion: 3,
    status: '待检', result: '待检验', items: [], defectQty: 0, okQty: 0, rate: '—', submitAt: ''
  },
  {
    no: 'IQC20261209-002', date: '2026-12-09', arrivalNo: 'SH2026120901', lineNo: 2,
    supplierCode: 'GYS261205002', productCode: 'RHT-634-3539-M-5PE', poNo: 'PO2612090005',
    buyer: '李强', inspector: '待分配', qty: 300, ...seededQty(300), planVersion: 3,
    status: '待检', result: '待检验', items: [], defectQty: 0, okQty: 0, rate: '—', submitAt: '',
    draft: {
      at: '2026-12-09 09:40', actualSampleQty: 50,
      values: { 'QI-003': { value: 'OK', state: 'pass', comment: '', photos: [], photo: false } },
      defects: []
    }
  },
  {
    /* 历史检验：对应 12-05 江门德索到货，异常台账 NCR2026120501 引用这张单 */
    no: 'IQC20261205-001', date: '2026-12-05', arrivalNo: 'SH2026120501', lineNo: 1,
    supplierCode: 'GYS261124001', productCode: 'RHT-634-3539-M-5PE', poNo: 'PO2612090003',
    /* 老单补齐申请号，保证 申请 → 完成 → 入库 链路完整 */
    requestNo: 'SQ2026120501', requestStatus: '已完成', inspectNo: 'IQC20261205-001',
    requestedBy: '李强', requestedAt: '2026-12-05 09:10', auditedBy: '周海峰', auditedAt: '2026-12-05 09:20',
    buyer: '李强', inspector: '凌蓉', qty: 200, sampleQty: 50, actualSampleQty: 50, ac: 1, re: 2, planVersion: 3,
    status: '已入库', result: '合格', items: [], defectQty: 2, okQty: 48, rate: '96.0%',
    disposition: '入库', submitAt: '2026-12-05 16:20', stockNo: 'RK20261205-001', stockAt: '2026-12-05 16:40',
    stockLoc: '东莞仓 · A-01-01'
  },
  {
    /* 质检申请（新流程）：申请单号 SQ-来源-日期-流水，检验完成才生成 IQC 单号 */
    no: 'SQ2026120901', inspectNo: '', requestStatus: '待审核', type: 'IQC', sourceType: '采购',
    date: '2026-12-09', poNo: 'PO2612090005', poLineNo: 1,
    supplierCode: 'GYS261205002', productCode: 'RHT-634-3371-03-PG9',
    qty: 500, requestQty: 500,
    requestedBy: '李强', requestedAt: '2026-12-09 08:55', requestRemark: '德索来料，产线急用',
    auditedBy: '', auditedAt: '', auditRemark: '',
    inspector: '待分配', sampleQty: 0, ac: 0, re: 0, planVersion: 0, itemsSnapshot: [],
    status: '待检', result: '待检验', items: [], defectQty: 0, okQty: 0, rate: '—', submitAt: ''
  },
  {
    no: 'SQ2026120902', inspectNo: '', requestStatus: '已驳回', type: 'IQC', sourceType: '采购',
    date: '2026-12-09', poNo: 'PO2612090005', poLineNo: 2,
    supplierCode: 'GYS261205002', productCode: 'RHT-634-3539-M-5PE',
    qty: 300, requestQty: 300,
    requestedBy: '李强', requestedAt: '2026-12-09 09:00', requestRemark: '',
    auditedBy: '周海峰', auditedAt: '2026-12-09 09:08', auditRemark: '包装信息缺失，请补充后重提',
    inspector: '待分配', sampleQty: 0, ac: 0, re: 0, planVersion: 0, itemsSnapshot: [],
    status: '待检', result: '待检验', items: [], defectQty: 0, okQty: 0, rate: '—', submitAt: ''
  }
]

/* ---------------- 出货检验（OQC） ----------------
   列表字段对齐 ERP 导出：日期 / 料号 / 订单号 / 检验员 / 检验项目 / 来料数 / 抽检数 / 合格数 / 良率 / 结果 / 图纸 / 备注 / 上级料号 */
const mkDone = (codes) => codes.map(code => {
  const t = itemTemplates.find(x => x.code === code)
  const value = t.type === 'num' ? String(t.min ?? 0) : 'OK'
  return {
    code: t.code, name: t.name, group: t.group, type: t.type, way: t.way, std: t.std,
    unit: t.unit, min: t.min, max: t.max, severity: t.severity, requiredPhoto: !!t.photo,
    value, photo: !!t.photo, photos: [], comment: '', state: 'pass', ok: true, msg: '合格'
  }
})

const oqcOrders = [
  {
    no: 'OQC20261209-001', date: '2026-12-09', productCode: 'RHT-634-3325-03', orderNo: 'RNS20261209MW01',
    inspector: '黄小玲', parentCode: 'RHT-605-3760R2.0', qty: 500, ...seededQty(500), planVersion: 3,
    status: '待检', result: '待检验', okQty: 0, defectQty: 0, rate: '—', remark: '', drawing: '', submitAt: '', items: []
  },
  {
    no: 'OQC20261209-002', date: '2026-12-09', productCode: 'XH-254-T', orderNo: 'DOS20261209R01',
    inspector: '凌蓉', parentCode: 'RHT-P008-C35-BK', qty: 50, ...seededQty(50), planVersion: 2,
    status: '待检', result: '待检验', okQty: 0, defectQty: 0, rate: '—', remark: '客户急件', drawing: '', submitAt: '', items: []
  },
  {
    no: 'OQC20261208-001', date: '2026-12-08', productCode: 'RHT-634-3539-M-5PE', orderNo: 'RNS20261208MW02',
    inspector: '黄小玲', parentCode: 'RHT-605-3760R2.0', qty: 500, ...seededQty(500), planVersion: 3,
    status: '已放行', result: '合格', okQty: 50, defectQty: 0, rate: '100.0%',
    remark: '', drawing: '', submitAt: '2026-12-08 16:20',
    items: mkDone(['QI-001', 'QI-002', 'QI-003', 'QI-004', 'QI-006', 'QI-008', 'QI-010'])
  },
  {
    no: 'OQC20261208-002', date: '2026-12-08', productCode: 'RHT-634-3371-03-PG9', orderNo: 'DOS20261208R03',
    inspector: '凌蓉', parentCode: 'RHT-605-3771R1.0', qty: 200, ...seededQty(200), planVersion: 3,
    status: '已放行', result: '合格', okQty: 32, defectQty: 0, rate: '100.0%',
    remark: '', drawing: '', submitAt: '2026-12-08 11:05',
    items: mkDone(['QI-001', 'QI-002', 'QI-003', 'QI-004', 'QI-006', 'QI-008', 'QI-010'])
  },
  {
    no: 'OQC20261207-001', date: '2026-12-07', productCode: 'GX16-4P', orderNo: 'RNS20261207MW05',
    inspector: '黄小玲', parentCode: 'GX16-P4.0', qty: 300, ...seededQty(300), planVersion: 2,
    status: '已放行', result: '合格', okQty: 50, defectQty: 0, rate: '100.0%',
    remark: '抽检外观、尺寸', drawing: '', submitAt: '2026-12-07 15:42',
    items: mkDone(['QI-001', 'QI-003', 'QI-005', 'QI-006', 'QI-010'])
  }
]

/* ---------------- 仓库主数据：仓库 → 库区 → 库位（入库用） ---------------- */
const mkZone = (whCode, typeCode, name, desc, status = '启用') => ({
  code: whCode + '-' + typeCode, typeCode, name, desc, status
})
const mkBin = (code, name, zoneCode, remark = '', status = '启用') => ({ code, name, zoneCode, remark, status })
/* locations 是入库弹窗在用的扁平库位列表：从启用的库位派生，保持兼容 */
const warehouse = (w) => {
  w.bins = w.bins || []
  w.locations = w.bins.filter(b => b.status === '启用').map(b => b.code)
  return w
}

const warehouses = [
  warehouse({
    code: 'CK00001', name: '东莞仓', short: '东莞',
    type: '普通仓', category: '综合仓',
    allowNegative: false, enableLocation: true,
    manager: '张伟', phone: '13700008888', tel: '0769-88886666',
    region: '中国 / 广东省 / 东莞市', address: '东莞市长安镇长安街88号',
    remark: '总部仓：收货 + 质检 + 原材料 + 成品', status: '启用',
    zones: [
      mkZone('CK00001', 'RECV', '收货暂存区', '到货未验收前的临时存放'),
      mkZone('CK00001', 'QC', '待检区/质检区', '数量、外观、质量检验'),
      mkZone('CK00001', 'PUT', '上架暂存区', '验收后等待上架'),
      mkZone('CK00001', 'STORE', '常温存储区', '普通货架/地堆存储'),
      mkZone('CK00001', 'TEMP', '恒温恒湿区', '对温湿度有要求的物料'),
      mkZone('CK00001', 'ISO', '隔离区', '不合格、冻结、退货等待处理'),
      mkZone('CK00001', 'RAW', '原材料仓', '原材料/包材存储'),
      mkZone('CK00001', 'FG', '成品仓', '成品、待出库')
    ],
    bins: [
      mkBin('RECV-01', '收货暂存 1', 'CK00001-RECV'),
      mkBin('QC-101', '待检 101', 'CK00001-QC'),
      mkBin('QC-102', '待检 102', 'CK00001-QC'),
      mkBin('PUT-01', '上架暂存 1', 'CK00001-PUT'),
      mkBin('A-01-01', 'A区1排1层', 'CK00001-STORE'),
      mkBin('A-01-02', 'A区1排2层', 'CK00001-STORE'),
      mkBin('A-02-01', 'A区2排1层', 'CK00001-STORE'),
      mkBin('A-02-02', 'A区2排2层', 'CK00001-STORE'),
      mkBin('TH-01', '恒温恒湿 1', 'CK00001-TEMP'),
      mkBin('ISO-01', '隔离 1', 'CK00001-ISO'),
      mkBin('ISO-02', '隔离 2', 'CK00001-ISO'),
      mkBin('RM-01', '原料 1', 'CK00001-RAW'),
      mkBin('FG-01', '成品 1', 'CK00001-FG')
    ]
  }),
  warehouse({
    code: 'CK00002', name: '武汉仓', short: '武汉',
    type: '普通仓', category: '分仓',
    allowNegative: false, enableLocation: true,
    manager: '刘敏', phone: '13800002222', tel: '027-88887777',
    region: '中国 / 湖北省 / 武汉市', address: '武汉市东西湖区物流园 2 号库',
    remark: '区域分仓：收货 + 拣货 + 成品', status: '启用',
    zones: [
      mkZone('CK00002', 'RECV', '收货暂存区', '到货未验收前的临时存放'),
      mkZone('CK00002', 'QC', '待检区/质检区', '数量、外观、质量检验'),
      mkZone('CK00002', 'STORE', '常温存储区', '普通货架/地堆存储'),
      mkZone('CK00002', 'PICK', '拣货区', '按单拣选、备货出库'),
      mkZone('CK00002', 'FG', '成品仓', '成品、待出库')
    ],
    bins: [
      mkBin('RECV-01', '收货暂存 1', 'CK00002-RECV'),
      mkBin('QC-201', '待检 201', 'CK00002-QC'),
      mkBin('B-01-01', 'B区1排1层', 'CK00002-STORE'),
      mkBin('B-01-02', 'B区1排2层', 'CK00002-STORE'),
      mkBin('B-02-01', 'B区2排1层', 'CK00002-STORE'),
      mkBin('PICK-01', '拣货 1', 'CK00002-PICK'),
      mkBin('FG-01', '成品 1', 'CK00002-FG')
    ]
  }),
  warehouse({
    code: 'CK00003', name: '江门仓', short: '江门',
    type: '普通仓', category: '生产仓',
    allowNegative: false, enableLocation: true,
    manager: '陈静', phone: '13900003333', tel: '0750-66665555',
    region: '中国 / 广东省 / 江门市', address: '江门市蓬江区工业园 A 栋',
    remark: '生产配套仓：原材料 + 隔离 + 成品', status: '启用',
    zones: [
      mkZone('CK00003', 'RAW', '原材料仓', '原材料/包材存储'),
      mkZone('CK00003', 'STORE', '常温存储区', '普通货架/地堆存储'),
      mkZone('CK00003', 'ISO', '隔离区', '不合格、冻结、退货等待处理'),
      mkZone('CK00003', 'FG', '成品仓', '成品、待出库')
    ],
    bins: [
      mkBin('RM-01', '原料 1', 'CK00003-RAW'),
      mkBin('RM-02', '原料 2', 'CK00003-RAW'),
      mkBin('C-01-01', 'C区1排1层', 'CK00003-STORE'),
      mkBin('ISO-01', '隔离 1', 'CK00003-ISO'),
      mkBin('FG-01', '成品 1', 'CK00003-FG')
    ]
  })
]

/* 库存流水（入库单） */
const stocks = [
  {
    no: 'RK20261205-001', date: '2026-12-05', at: '2026-12-05 16:40',
    productCode: 'RHT-634-3539-M-5PE', qty: 200,
    warehouseCode: 'CK00001', warehouseName: '东莞仓', location: 'A-01-01',
    iqcNo: 'IQC20261205-001', remark: '历史入库'
  }
]

/* ---------------- 历史异常（已闭环），让台账不是空的 ---------------- */
const exceptions = [
  {
    no: 'NCR2026120501', source: 'IQC', date: '2026-12-05', productCode: 'RHT-634-3539-M-5PE',
    orderNo: 'PO2612090003', orderQty: 200, inspQty: 50, defectQty: 2, rate: '4.0%',
    desc: '接触电阻实测 6.4mΩ，超 ≤5mΩ 上限；螺纹局部毛刺',
    stage: '来料检验', severity: 'MA', owner: '叶燕蕊', supplierCode: 'GYS261124001',
    measure: '供应商 8D 已提交，第 2 批加严检验', disposition: '挑选使用', conclusion: '已闭环',
    inspector: '凌蓉', iqcNo: 'IQC20261205-001'
  },
  {
    no: 'NCR2026120802', source: 'IQC', date: '2026-12-08', productCode: 'RHT-634-3371-03-PG9',
    orderNo: 'PO2612090005', orderQty: 500, inspQty: 50, defectQty: 1, rate: '2.0%',
    desc: '针脚高度实测 8.16mm，超 8.00±0.10；同批其余项目合格',
    stage: '来料检验', severity: 'MI', owner: '叶燕蕊', supplierCode: 'GYS261205002',
    measure: '让步接收，通知产线调校工装', disposition: '让步接收', conclusion: '已闭环',
    inspector: '黄小玲', iqcNo: 'IQC20261208-001'
  }
]

/* ---------------- 看板基线（6 个月） ---------------- */
const history = [
  { month: '2026-07', lots: 168, ngLots: 9, inspQty: 8420, ngQty: 121 },
  { month: '2026-08', lots: 182, ngLots: 11, inspQty: 9130, ngQty: 148 },
  { month: '2026-09', lots: 176, ngLots: 7, inspQty: 8860, ngQty: 96 },
  { month: '2026-10', lots: 195, ngLots: 12, inspQty: 9740, ngQty: 163 },
  { month: '2026-11', lots: 210, ngLots: 8, inspQty: 10520, ngQty: 104 },
  { month: '2026-12', lots: 86, ngLots: 4, inspQty: 4310, ngQty: 52 }
]

const supplierPerf = [
  { code: 'GYS261128001', lots: 62, ngLots: 7 },
  { code: 'GYS261205002', lots: 88, ngLots: 6 },
  { code: 'GYS261124001', lots: 54, ngLots: 3 },
  { code: 'GYS261127001', lots: 96, ngLots: 4 },
  { code: 'GYS261127002', lots: 41, ngLots: 2 },
  { code: 'GYS261205001', lots: 33, ngLots: 1 },
  { code: 'GYS261200701', lots: 28, ngLots: 1 },
  { code: 'GYS261200702', lots: 19, ngLots: 0 }
]

const defectMix = [
  { name: '外观/镀层', value: 38 },
  { name: '尺寸超差', value: 24 },
  { name: '接触电阻', value: 17 },
  { name: '标识包装', value: 12 },
  { name: '插拔力', value: 9 }
]

const staff = [
  { id: 'U00', name: '管理员', role: '管理员', roleKey: 'admin', dept: '系统', warehouseCode: '' },
  { id: 'U01', name: '李强', role: '采购员', roleKey: 'purchase', dept: '采购部', warehouseCode: '' },
  { id: 'U02', name: '程玉珍', role: '采购员', roleKey: 'purchase', dept: '采购部', warehouseCode: '' },
  { id: 'U03', name: '张伟', role: '仓库员', roleKey: 'warehouse', dept: '仓储部', warehouseCode: 'CK00001' },
  { id: 'U04', name: '刘敏', role: '仓库员', roleKey: 'warehouse', dept: '仓储部', warehouseCode: 'CK00002' },
  { id: 'U05', name: '陈静', role: '仓库员', roleKey: 'warehouse', dept: '仓储部', warehouseCode: 'CK00003' },
  { id: 'U06', name: '黄小玲', role: '质检员', roleKey: 'inspector', dept: '品质部', warehouseCode: '' },
  { id: 'U07', name: '凌蓉', role: '质检员', roleKey: 'inspector', dept: '品质部', warehouseCode: '' },
  { id: 'U08', name: '王经理', role: '质量经理', roleKey: 'manager', dept: '品质部', warehouseCode: '' },
  { id: 'U09', name: '叶燕蕊', role: '质量经理', roleKey: 'manager', dept: '品质部', warehouseCode: '' },
  { id: 'U10', name: '周海峰', role: '采购经理', roleKey: 'purchaseMgr', dept: '采购部', warehouseCode: '' }
]

export function buildSeed() {
  return JSON.parse(JSON.stringify({
    meta: { date: DEMO_DATE, now: '2026-12-09 09:12', syncedAt: '2026-12-09 09:12', syncCount: 1 },
    staff,
    suppliers,
    categories,
    products,
    purchaseOrders,
    deliveries,
    aliases,
    itemTemplates,
    plans,
    iqcOrders,
    oqcOrders,
    warehouses,
    stocks,
    /* 入库申请：质检完成后申请，仓库确认后生成入库单 */
    stockRequests: [],
    /* 退货：异常台账申请 → 采购经理审核 → 仓库实退 */
    returns: [],
    exceptions,
    history,
    supplierPerf,
    defectMix,
    /* 基础字典：单位在登记页做下拉，后续加单位只改这里 */
    dicts: {
      unit: ['个', '米', '卷', '千克', '套'],
      pkgUnit: ['箱', '盒', '袋', '卷'],
      warehouseType: ['普通仓', '恒温恒湿仓', '危化品仓'],
      warehouseCategory: ['综合仓', '分仓', '生产仓', '线边仓', '退货仓'],
      /* 库区类型：仓库主数据里按需启用，说明文字直接展示给用户 */
      zoneType: [
        { code: 'RECV', name: '收货暂存区', desc: '到货未验收前的临时存放' },
        { code: 'QC', name: '待检区/质检区', desc: '数量、外观、质量检验' },
        { code: 'PUT', name: '上架暂存区', desc: '验收后等待上架' },
        { code: 'STORE', name: '常温存储区', desc: '普通货架/地堆存储' },
        { code: 'TEMP', name: '恒温恒湿区', desc: '对温湿度有要求的物料' },
        { code: 'ISO', name: '隔离区', desc: '不合格、冻结、退货等待处理' },
        { code: 'PICK', name: '拣货区', desc: '按单拣选、备货出库' },
        { code: 'RAW', name: '原材料仓', desc: '原材料/包材存储' },
        { code: 'FG', name: '成品仓', desc: '成品、待出库' }
      ]
    }
  }))
}
