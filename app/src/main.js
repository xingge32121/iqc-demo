import { createApp } from 'vue'
import { createPinia } from 'pinia'
import ElementPlus from 'element-plus'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import 'element-plus/dist/index.css'
import * as Icons from '@element-plus/icons-vue'
import App from './App.vue'
import router from './router.js'
import './styles.css'
import { useDemo } from './store/demo.js'

const app = createApp(App)
app.use(createPinia())
app.use(router)
app.use(ElementPlus, { locale: zhCn, size: 'small' })
Object.entries(Icons).forEach(([k, v]) => app.component(k, v))
app.mount('#app')

const demo = useDemo()
demo.save()
demo.$subscribe(() => demo.save(), { detached: true })

if (import.meta.env.DEV) {
  window.__demo = demo
  window.__errs = []
  window.addEventListener('error', e => window.__errs.push(String(e.message)))
  const orig = console.error
  console.error = (...args) => { window.__errs.push(args.map(String).join(' ')); orig(...args) }
}
