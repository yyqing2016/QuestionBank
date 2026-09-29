import { PAY_CHANNEL_WX_PUB, PAY_ORDER_SUBMIT_URL } from '../config/api'
import { getOpenId } from './auth'
import { apiRequest } from './request'
import { initWeChat, isWeChatBrowser, payWithWeChat } from './wechat'

function hasWxPayParams(data) {
  if (!data) return false
  const pkg = data.packageValue || data.package
  return Boolean(data.timeStamp || data.timestamp) && data.nonceStr && pkg && data.paySign
}

function buildWxPayParams(paymentData) {
  const params = {
    timeStamp: String(paymentData.timeStamp ?? paymentData.timestamp ?? ''),
    nonceStr: paymentData.nonceStr,
    package: paymentData.packageValue || paymentData.package,
    signType: paymentData.signType || 'RSA',
    paySign: paymentData.paySign,
  }

  if (!params.timeStamp || !params.nonceStr || !params.package || !params.paySign) {
    throw new Error('支付参数不完整')
  }

  return params
}

// 支付单状态：0 待支付，10 已支付
function isPayOrderSuccess(data) {
  return data?.status === 10
}

function parseDisplayContent(displayContent) {
  if (!displayContent) return null
  if (typeof displayContent === 'object') return displayContent

  try {
    return JSON.parse(displayContent)
  } catch {
    return null
  }
}

function resolveWxPayParams(submitData) {
  if (!submitData) return null

  if (isPayOrderSuccess(submitData) && !submitData.displayContent) {
    return null
  }

  const { displayMode, displayContent } = submitData

  // displayMode=app：displayContent 为微信支付 JSON 字符串
  if (displayMode === 'app' || displayContent) {
    const paymentSource = parseDisplayContent(displayContent)
    if (hasWxPayParams(paymentSource)) {
      return buildWxPayParams(paymentSource)
    }
  }

  // displayMode=url：displayContent 为跳转链接（支付宝等）
  if (displayMode === 'url' && typeof displayContent === 'string' && displayContent.startsWith('http')) {
    window.location.href = displayContent
    return { redirected: true }
  }

  return null
}

async function fetchJsApiSignature(currentUrl) {
  const encodedUrl = encodeURIComponent(currentUrl)
  const candidates = [
    `exam/member/auth/create-weixin-jsapi-signature?url=${encodedUrl}`,
    `member/auth/create-weixin-jsapi-signature?url=${encodedUrl}`,
  ]

  for (const path of candidates) {
    try {
      const result = await apiRequest(path, { method: 'POST' })
      if (result?.data) return result.data
    } catch (err) {
      console.warn('JSAPI 签名接口失败:', path, err.message)
    }
  }

  throw new Error('获取微信 JSAPI 配置失败')
}

export async function ensureWeChatPayReady() {
  if (!isWeChatBrowser()) {
    throw new Error('请在微信中打开此页面完成支付')
  }

  const currentUrl = window.location.href.split('#')[0]
  const config = await fetchJsApiSignature(currentUrl)
  await initWeChat(config)
}

export async function requestPayOrderSubmit(payOrderId, channelCode = PAY_CHANNEL_WX_PUB) {
  const openid = getOpenId()
  if (!openid) {
    throw new Error('未获取到微信 OpenID，请重新登录后再试')
  }

  const payload = {
    id: payOrderId,
    channelCode,
    channelExtras: { openid },
    returnUrl: window.location.href.split('#')[0],
  }

  console.log('========== 提交支付订单接口请求 ==========')
  console.log('URL:', PAY_ORDER_SUBMIT_URL)
  console.log('Method: POST')
  console.log('Body:', JSON.stringify(payload, null, 2))
  console.log('==========================================')

  const result = await apiRequest('pay/order/submit', {
    method: 'POST',
    body: payload,
  })

  console.log('提交支付订单响应:', JSON.stringify(result, null, 2))

  if (!result?.data) {
    throw new Error('提交支付订单返回数据格式错误')
  }

  return result.data
}

export async function payExamOrder(payOrderId, callbacks = {}) {
  if (!payOrderId) {
    throw new Error('缺少支付单编号，请刷新订单后重试')
  }

  await ensureWeChatPayReady()
  const data = await requestPayOrderSubmit(payOrderId, PAY_CHANNEL_WX_PUB)

  if (isPayOrderSuccess(data)) {
    callbacks.onSuccess?.(data)
    return data
  }

  const paymentParams = resolveWxPayParams(data)
  if (!paymentParams) {
    throw new Error('未获取到微信支付参数，请稍后重试')
  }

  if (paymentParams.redirected) {
    return paymentParams
  }

  console.log('========== 调起微信支付 ==========')
  console.log('支付参数:', JSON.stringify(paymentParams, null, 2))
  console.log('==================================')

  try {
    await payWithWeChat(paymentParams, {
      onSuccess: (res) => {
        callbacks.onSuccess?.(res)
      },
      onCancel: (res) => {
        callbacks.onCancel?.(res)
      },
      onFail: (err) => {
        callbacks.onFail?.(err)
      },
    })
    return paymentParams
  } catch (err) {
    if (err.message === '用户取消支付') {
      callbacks.onCancel?.(err)
    } else {
      callbacks.onFail?.(err)
    }
    throw err
  }
}
