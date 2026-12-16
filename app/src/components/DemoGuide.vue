<script setup>
import { useRouter } from 'vue-router'
import { useDemo } from '../store/demo.js'

const d = useDemo()
const router = useRouter()

const steps = [
  {
    n: 1, title: '主数据：供应商 / 类目 / 产品', path: '/master/suppliers',
    tag: '来自 ERP',
    say: '“这三张表不是我们维护的，是 ERP 同步过来的。点一下同步，时间戳当场变。”'
  },
  {
    n: 2, title: '采购订单：这单货是哪张单的', path: '/purchase/orders',
    tag: '采购的活',
    say: '“德索的 PO2612090006，3 行、1120 个，都还没到货。仓库到货之后要靠它匹配。”'
  },
  {
    n: 3, title: '到货登记：仓库只记账，不猜料号', path: '/warehouse/arrival',
    tag: '仓库的活',
    say: '“仓库照抄送货单上的供应商和品名就行，不用认料号、也不用认供应商档案 —— 这是最省人、也最不容易错的一步。到货拍个照留痕。”'
  },
  {
    n: 4, title: '到货匹配：把口语品名对成料号', path: '/purchase/match',
    tag: '核心卖点',
    say: '“送货单上只写了‘德索’，采购在这里认领是哪个德索、哪颗料、挂哪几张采购订单。同一款料被多张订单买过也没关系，一行货可以拆到多张订单，但必须同一供应商同一产品，数量合计要对上。”'
  },
  {
    n: 5, title: '申请质检 → 采购经理审核 → 检验', path: '/purchase/match',
    tag: '质检的活',
    say: '“采购在订单行上申请质检，采购经理审核；审核通过才进入检验，检验完成才生成 IQC 检验单号。”'
  },
  {
    n: 6, title: '手机端检验：车间现场录入', path: '/iqc/mobile',
    tag: '核心卖点',
    say: '“同一张单，办公室开单、车间手机录。点开任务，接触电阻填 7.8，超 5mΩ 立刻变红；补一条‘重要’缺点，结束验货就出异常单号。”'
  },
  {
    n: 7, title: '异常台账：一键倒查到供应商', path: '/quality/exceptions',
    tag: '闭环',
    say: '“点开这条异常，供应商、采购单、送货单、当时拍的照片，一条链全在。这就是审核要看的东西。”'
  },
  {
    n: 8, title: '质量看板：数字是活的', path: '/dashboard',
    tag: '给老板看',
    say: '“刚才那一单不合格，合格率当场掉下来了。不是 P 的图。”'
  }
]

function jump (s) {
  router.push(s.path)
  d.guideOpen = false
}
</script>

<template>
  <el-drawer v-model="d.guideOpen" title="演示剧本" size="400px">
    <div class="muted small" style="margin-bottom:12px">
      按顺序点，每一步只说一句话。演示中途点错了，用顶部「重置」1 秒回到起点。
    </div>
    <div v-for="s in steps" :key="s.n" class="guide-step" @click="jump(s)">
      <div class="row-flex">
        <span class="n">{{ s.n }}</span>
        <b style="font-size:13px">{{ s.title }}</b>
        <span class="spacer" style="flex:1" />
        <span class="b b-gray">{{ s.tag }}</span>
      </div>
      <div class="say">{{ s.say }}</div>
    </div>
    <div class="tiny muted2" style="margin-top:14px;line-height:1.8">
      提示：默认角色是<span class="kbd">管理员</span>，所有按钮都亮，保证流程一次跑通。<br />
      想演示权限：切到「仓库员」——采购/检验按钮会变灰；切到「质量经理」才能做异常处置。这是刻意的。
    </div>
  </el-drawer>
</template>
