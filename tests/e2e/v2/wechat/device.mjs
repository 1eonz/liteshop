/** 微信宿主替身。只实现实际编译包使用的页面导航、设备、网络和交易回调，业务逻辑全部来自产物。 */
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { exampleApi, localApi } from '../support/paths.mjs'
import { bounded, operation } from '../support/sandbox.mjs'

const deviceInfo = {
  brand: 'devtools', model: 'Simulator', version: '8.0', platform: 'devtools', SDKVersion: '3.9.0',
  language: 'zh_CN', pixelRatio: 2, windowWidth: 390, windowHeight: 844, screenWidth: 390, screenHeight: 844,
  safeArea: { left: 0, top: 44, right: 390, bottom: 810, width: 390, height: 766 }, statusBarHeight: 44,
}
const launch = { scene: 1001, path: 'pages/home/index', query: {} }

/** 与宿主一样先发成功或失败，再发完成，不把微信请求封成应用层 Promise。 */
function reply(options, data = {}, ok = true) {
  queueMicrotask(() => {
    if (ok) options?.success?.(data)
    else options?.fail?.(data)
    options?.complete?.(data)
  })
}

/** 未触发的系统通知只需要注册入口。它们不应伪造前台或网络恢复事件。 */
function subscribe() {}

/** 转发编译包的 wx.request，仅允许同一测试实例。HTTP 业务拒绝仍走 success 并携带真实状态。 */
function requestTask(api, state, options) {
  const url = new URL(options.url)
  assert.equal(url.origin, api.wechat ? exampleApi : localApi)
  const method = (options.method || 'GET').toUpperCase()
  const name = operation(method, url)
  const headers = new Headers(options.header)
  if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  let body
  if (method === 'GET') {
    for (const [key, value] of Object.entries(options.data ?? {})) {
      if (value != null) url.searchParams.set(key, value)
    }
  } else if (options.data != null) {
    body = typeof options.data === 'string' ? options.data : JSON.stringify(options.data)
  }
  const controller = new AbortController()
  state.calls.push(name)
  state.active++
  /** 暂停只影响下一次门店复核，释放后仍执行原查询，便于检查隐藏页收到迟到响应的处理。 */
  async function send() {
    if (name === 'getShop') {
      if (state.offline) return reply(options, { errMsg: 'request:fail offline' }, false)
      if (state.gate) {
        const gate = state.gate
        state.gate = undefined
        gate.entered.resolve()
        await bounded(gate.release.promise)
      }
    }
    const response = await fetch(api.origin + url.pathname + url.search, {
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]), method, headers, body,
      redirect: 'error',
    })
    reply(options, {
      statusCode: response.status, data: await response.json(),
      header: Object.fromEntries(response.headers), errMsg: 'request:ok',
    })
  }
  send().catch(() => {
    if (!controller.signal.aborted) state.failures.push('本机请求失败')
    reply(options, { errMsg: 'request:fail abort' }, false)
  }).finally(() => { state.active-- })
  return { abort: () => controller.abort(), onHeadersReceived: subscribe, offHeadersReceived: subscribe }
}

/** 原生收银台只核对参数与发回通知。取消不通知，成功仍经服务端回调接口入账。 */
function cashier(api, state, options) {
  assert.ok(api.wechat && options.signType === 'RSA' && options.package.startsWith('prepay_id='))
  assert.ok(options.paySign && options.nonceStr && options.timeStamp)
  state.payment ??= options.package
  assert.ok(state.payment === options.package)
  state.cashiers++
  // 中断用例只有真的进入收银台才结束进程。用户没点过的支付不能因等待超时被当成已拉起。
  if (state.interrupt) return state.interrupt()
  if (state.cashiers === 1) return reply(options, { errMsg: 'requestPayment:fail cancel' }, false)
  api.request('wechatCallback', { body: {} }).then(() => {
    reply(options, { errMsg: 'requestPayment:ok' })
  }).catch(() => {
    state.failures.push('离线回调未确认')
    reply(options, { errMsg: 'requestPayment:fail' }, false)
  })
}

/** 提供收货组件返回事件。取消和确认均需先离开小程序，应用重新出现在前台后才会收到结果。 */
function receipt(api, state, options, lifecycle) {
  assert.ok(api.wechat && options.businessType === 'weappOrderConfirm')
  assert.equal(options.extraData.merchant_id, '1000000001')
  assert.ok('prepay_id=' + options.extraData.merchant_trade_no === state.payment)
  const status = ++state.receipts === 1 ? 'cancel' : 'success'
  const event = {
    scene: 1038,
    referrerInfo: { appId: 'wx1183b055aeec94d1', extraData: { status, req_extradata: options.extraData } },
  }
  reply(options, { errMsg: 'openBusinessView:ok' })
  setImmediate(() => {
    lifecycle(event, [...state.showHandlers]).catch(() => state.failures.push('微信前后台恢复失败'))
  })
}

/** 分开保存页面导航、调用计数与本机内存。每轮都是新设备，拒绝授权只影响第一次请求。 */
export function createDevice(api, lifecycle) {
  const state = {
    storage: new Map(), showHandlers: new Set(), navigation: [], calls: [], failures: [],
    logins: 0, addresses: 0, cashiers: 0, receipts: 0, stops: 0, active: 0, refuse: false,
  }
  /** 等页面发出导航意图后，由测试宿主按注册路由入栈。 */
  const navigate = kind => options => {
    state.navigation.push({ kind, url: options.url })
    reply(options)
  }
  const wx = {
    env: { USER_DATA_PATH: 'wxfile://usr' },
    getSystemInfoSync: () => deviceInfo, getAppBaseInfo: () => deviceInfo, getWindowInfo: () => deviceInfo,
    getDeviceInfo: () => deviceInfo, getLaunchOptionsSync: () => launch, getEnterOptionsSync: () => launch,
    getAccountInfoSync: () => ({
      miniProgram: { appId: api.wechat ? 'wx0000000000000000' : 'touristappid', envVersion: 'develop', version: '0.1' },
    }),
    getMenuButtonBoundingClientRect: () => ({ width: 87, height: 32, left: 279, right: 366, top: 52, bottom: 84 }),
    canIUse: () => true, nextTick: callback => setImmediate(callback),
    getStorageSync: key => state.storage.get(key) ?? '', setStorageSync: (key, value) => state.storage.set(key, value),
    removeStorageSync: key => state.storage.delete(key),
    setStorage: options => { state.storage.set(options.key, options.data); reply(options) },
    getStorage: options => reply(options, { data: state.storage.get(options.key) }),
    getNetworkType: options => reply(options, { networkType: 'wifi' }),
    stopPullDownRefresh: options => { state.stops++; reply(options) },
    getRandomValues: options => reply(options, {
      randomValues: Uint8Array.from(randomBytes(options.length)).buffer, errMsg: 'getRandomValues:ok',
    }),
    getRandomValuesSync: length => Uint8Array.from(randomBytes(length)).buffer,
    navigateTo: navigate('push'), switchTab: navigate('tab'), redirectTo: navigate('redirect'),
    navigateBack: navigate('back'), reLaunch: navigate('relaunch'),
    request: options => requestTask(api, state, options),
    onAppShow: listener => state.showHandlers.add(listener), offAppShow: listener => state.showHandlers.delete(listener),
    checkSession: options => reply(options, { errMsg: 'checkSession:ok' }),
    /** 拒绝时不产生可交换的登录码，买家必须重新点击才能继续。 */
    login(options) {
      state.logins++
      if (state.refuse && state.logins === 1) return reply(options, { errMsg: 'login:fail cancel' }, false)
      reply(options, { code: randomBytes(16).toString('hex'), errMsg: 'login:ok' })
    },
    /** 只返回虚构的收货资料，尾号与服务端 OfflineChannel 的物流断言对应。 */
    chooseAddress(options) {
      state.addresses++
      if (state.refuse && state.addresses === 1) return reply(options, { errMsg: 'chooseAddress:fail cancel' }, false)
      reply(options, {
        userName: '测试买家', telNumber: '13000000000', provinceName: '浙江省', cityName: '杭州市',
        countyName: '西湖区', detailInfo: '测试路一号', errMsg: 'chooseAddress:ok',
      })
    },
    requestPayment: options => cashier(api, state, options),
    openBusinessView: options => receipt(api, state, options, lifecycle),
    getPrivacySetting: options => reply(options, { needAuthorization: false }),
  }
  // 平台外观和未触发的系统通知统一占位，不能在这里实现业务按钮或返回后端数据。
  for (const key of ['showToast', 'hideToast', 'showLoading', 'hideLoading', 'hideShareMenu', 'showShareMenu',
    'setNavigationBarTitle', 'setNavigationBarColor', 'setTabBarBadge', 'removeTabBarBadge', 'showTabBarRedDot',
    'hideTabBarRedDot', 'showNavigationBarLoading', 'hideNavigationBarLoading', 'pageScrollTo', 'requirePrivacyAuthorize']) {
    wx[key] = reply
  }
  for (const key of ['onNetworkStatusChange', 'onWindowResize', 'onAppHide', 'onError', 'onUnhandledRejection',
    'onKeyboardHeightChange', 'offKeyboardHeightChange', 'onNeedPrivacyAuthorization']) wx[key] = subscribe
  return { wx, state }
}
