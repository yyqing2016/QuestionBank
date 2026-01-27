/**
 * 微信JSAPI工具函数
 */

// 初始化微信JSAPI
export const initWeChat = (config) => {
  return new Promise((resolve, reject) => {
    if (typeof window.wx === 'undefined') {
      // 动态加载微信JS-SDK
      const script = document.createElement('script')
      script.src = 'https://res.wx.qq.com/open/js/jweixin-1.6.0.js'
      script.onload = () => {
        configWeChat(config).then(resolve).catch(reject)
      }
      script.onerror = () => {
        reject(new Error('加载微信JS-SDK失败'))
      }
      document.head.appendChild(script)
    } else {
      configWeChat(config).then(resolve).catch(reject)
    }
  })
}

// 配置微信JSAPI
const configWeChat = (config) => {
  return new Promise((resolve, reject) => {
    window.wx.config({
      debug: false, // 生产环境设为false
      appId: config.appId,
      timestamp: config.timestamp,
      nonceStr: config.nonceStr,
      signature: config.signature,
      jsApiList: ['chooseWXPay'] // 需要使用的JSAPI列表
    })

    window.wx.ready(() => {
      console.log('微信JSAPI配置成功')
      resolve()
    })

    window.wx.error((res) => {
      console.error('微信JSAPI配置失败:', res)
      reject(new Error(res.errMsg || '微信配置失败'))
    })
  })
}

// 调用微信支付
export const payWithWeChat = (paymentParams, callbacks) => {
  return new Promise((resolve, reject) => {
    if (typeof window.wx === 'undefined') {
      reject(new Error('微信JS-SDK未加载'))
      return
    }

    window.wx.chooseWXPay({
      timestamp: paymentParams.timeStamp,
      nonceStr: paymentParams.nonceStr,
      package: paymentParams.package,
      signType: paymentParams.signType,
      paySign: paymentParams.paySign,
      success: (res) => {
        console.log('支付成功:', res)
        if (callbacks?.onSuccess) {
          callbacks.onSuccess(res)
        }
        resolve(res)
      },
      cancel: (res) => {
        console.log('用户取消支付:', res)
        if (callbacks?.onCancel) {
          callbacks.onCancel(res)
        }
        reject(new Error('用户取消支付'))
      },
      fail: (err) => {
        console.error('支付失败:', err)
        if (callbacks?.onFail) {
          callbacks.onFail(err)
        }
        reject(err)
      }
    })
  })
}

// 播放语音
export const playAudio = () => {
  // 创建音频上下文
  const audioContext = new (window.AudioContext || window.webkitAudioContext)()
  
  // 创建音频源（使用Web Audio API生成提示音）
  const oscillator = audioContext.createOscillator()
  const gainNode = audioContext.createGain()
  
  oscillator.connect(gainNode)
  gainNode.connect(audioContext.destination)
  
  // 设置音调
  oscillator.frequency.value = 800
  oscillator.type = 'sine'
  
  // 设置音量
  gainNode.gain.setValueAtTime(0.3, audioContext.currentTime)
  gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.5)
  
  // 播放
  oscillator.start(audioContext.currentTime)
  oscillator.stop(audioContext.currentTime + 0.5)
  
  // 也可以使用HTML5 Audio播放音频文件
  // 如果项目中有音频文件，可以使用以下代码：
  /*
  const audio = new Audio('/audio/success.mp3')
  audio.play().catch(err => {
    console.error('播放音频失败:', err)
    // 如果播放失败，使用Web Audio API作为备选方案
    playAudioFallback()
  })
  */
}

// 备选音频播放方案（使用Web Audio API）
const playAudioFallback = () => {
  const audioContext = new (window.AudioContext || window.webkitAudioContext)()
  const oscillator = audioContext.createOscillator()
  const gainNode = audioContext.createGain()
  
  oscillator.connect(gainNode)
  gainNode.connect(audioContext.destination)
  
  oscillator.frequency.value = 800
  oscillator.type = 'sine'
  gainNode.gain.setValueAtTime(0.3, audioContext.currentTime)
  gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.5)
  
  oscillator.start(audioContext.currentTime)
  oscillator.stop(audioContext.currentTime + 0.5)
}

