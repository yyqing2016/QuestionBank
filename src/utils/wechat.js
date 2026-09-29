export const initWeChat = (config) => {
  return new Promise((resolve, reject) => {
    if (typeof window.wx === 'undefined') {
      const script = document.createElement('script')
      script.src = 'https://res.wx.qq.com/open/js/jweixin-1.6.0.js'
      script.onload = () => {
        configWeChat(config).then(resolve).catch(reject)
      }
      script.onerror = () => {
        reject(new Error('加载微信 JS-SDK 失败'))
      }
      document.head.appendChild(script)
    } else {
      configWeChat(config).then(resolve).catch(reject)
    }
  })
}

const configWeChat = (config) => {
  return new Promise((resolve, reject) => {
    window.wx.config({
      debug: false,
      appId: config.appId,
      timestamp: config.timestamp,
      nonceStr: config.nonceStr,
      signature: config.signature,
      jsApiList: ['chooseWXPay'],
    })

    window.wx.ready(() => resolve())
    window.wx.error((res) => {
      reject(new Error(res.errMsg || '微信配置失败'))
    })
  })
}

export const payWithWeChat = (paymentParams, callbacks = {}) => {
  return new Promise((resolve, reject) => {
    if (typeof window.wx === 'undefined') {
      reject(new Error('微信 JS-SDK 未加载'))
      return
    }

    window.wx.chooseWXPay({
      timestamp: paymentParams.timeStamp,
      nonceStr: paymentParams.nonceStr,
      package: paymentParams.package,
      signType: paymentParams.signType,
      paySign: paymentParams.paySign,
      success: (res) => {
        callbacks.onSuccess?.(res)
        resolve(res)
      },
      cancel: (res) => {
        callbacks.onCancel?.(res)
        reject(new Error('用户取消支付'))
      },
      fail: (err) => {
        callbacks.onFail?.(err)
        reject(new Error(err.errMsg || '支付失败'))
      },
    })
  })
}

export function isWeChatBrowser() {
  return /micromessenger/i.test(navigator.userAgent)
}
