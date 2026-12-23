import { createApp } from 'vue'
import { createRouter, createWebHashHistory } from 'vue-router'
import App from './App.vue'
import { store } from './store.js'
import './styles.scss'

const pages = [
  ['/', 'Обзор', () => import('./Dashboard.vue')],
  ['/campaigns', 'Кампании', () => import('./Campaigns.vue')],
  ['/rules', 'Автоправила', () => import('./Rules.vue')],
  ['/history', 'История', () => import('./History.vue')],
]
const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    ...pages.map(([path, name, component]) => ({ path, name, component })),
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  scrollBehavior: () => ({ top: 0 }),
})
router.afterEach((to) => {
  document.title = to.name + ' · Pulseboard'
})
createApp(App).use(store).use(router).mount('#app')
