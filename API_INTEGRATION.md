# 后端 API 集成说明

本文档说明如何集成后端 API 以支持微信支付功能。

## 必需的 API 接口

### 1. 获取微信 JSAPI 配置

**接口地址：** `GET /api/wechat/config`

**请求参数：**
- `url` (string, 必需): 当前页面的完整 URL（包括协议、域名、路径和查询参数）

**响应示例：**
```json
{
  "appId": "wx1234567890abcdef",
  "timestamp": 1234567890,
  "nonceStr": "random_string_12345",
  "signature": "signature_string_from_backend"
}
```

**后端实现要点：**
1. 使用微信公众平台的 AppID 和 AppSecret
2. 调用微信接口获取 access_token
3. 调用微信接口获取 jsapi_ticket
4. 按照微信文档生成 signature：
   ```
   signature = sha1(jsapi_ticket=xxx&nonceStr=xxx&timestamp=xxx&url=xxx)
   ```

### 2. 创建支付订单

**接口地址：** `POST /api/payment/create`

**请求参数：**
```json
{
  "amount": 1,  // 支付金额（分）
  "description": "商品描述",
  "openid": "用户openid"  // 可选，如果前端能获取到
}
```

**响应示例：**
```json
{
  "timeStamp": "1234567890",
  "nonceStr": "random_string_12345",
  "package": "prepay_id=wx1234567890abcdef",
  "signType": "RSA",
  "paySign": "pay_signature_string"
}
```

**后端实现要点：**
1. 调用微信支付统一下单接口创建订单
2. 获取 prepay_id
3. 按照微信支付文档生成支付签名
4. 返回前端需要的支付参数

## 前端集成示例

### 更新 WeChatPayment.jsx

```javascript
// 初始化微信JSAPI
const init = async () => {
  try {
    // 获取当前页面URL
    const url = window.location.href.split('#')[0]
    
    // 调用后端接口获取配置
    const response = await fetch(`/api/wechat/config?url=${encodeURIComponent(url)}`)
    const config = await response.json()
    
    await initWeChat(config)
    console.log('微信JSAPI初始化成功')
  } catch (err) {
    console.error('微信JSAPI初始化失败:', err)
    setError('微信初始化失败，请刷新页面重试')
  }
}

// 创建支付订单
const handlePayment = async () => {
  setLoading(true)
  setError('')
  setPaymentStatus('paying')

  try {
    // 调用后端接口创建支付订单
    const response = await fetch('/api/payment/create', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: 1, // 1分钱，用于测试
        description: '示例商品'
      })
    })
    
    if (!response.ok) {
      throw new Error('创建订单失败')
    }
    
    const paymentParams = await response.json()

    // 调用微信支付
    await payWithWeChat(paymentParams, {
      onSuccess: () => {
        setPaymentStatus('success')
        setLoading(false)
        handlePlayAudio()
      },
      onCancel: () => {
        setPaymentStatus('idle')
        setLoading(false)
        setError('用户取消支付')
      },
      onFail: (err) => {
        setPaymentStatus('failed')
        setLoading(false)
        setError(err.errMsg || '支付失败')
      }
    })
  } catch (err) {
    setPaymentStatus('failed')
    setLoading(false)
    setError(err.message || '支付过程中发生错误')
  }
}
```

## Node.js 后端示例

### Express.js 示例

```javascript
const express = require('express')
const crypto = require('crypto')
const axios = require('axios')
const app = express()

app.use(express.json())

// 微信配置
const WECHAT_CONFIG = {
  appId: 'YOUR_APP_ID',
  appSecret: 'YOUR_APP_SECRET',
  mchId: 'YOUR_MCH_ID',
  apiKey: 'YOUR_API_KEY'
}

// 获取 access_token
async function getAccessToken() {
  const url = `https://api.weixin.qq.com/cgi-bin/token?grant_type=client_credential&appid=${WECHAT_CONFIG.appId}&secret=${WECHAT_CONFIG.appSecret}`
  const response = await axios.get(url)
  return response.data.access_token
}

// 获取 jsapi_ticket
async function getJsApiTicket() {
  const accessToken = await getAccessToken()
  const url = `https://api.weixin.qq.com/cgi-bin/ticket/getticket?access_token=${accessToken}&type=jsapi`
  const response = await axios.get(url)
  return response.data.ticket
}

// 生成签名
function generateSignature(ticket, nonceStr, timestamp, url) {
  const string1 = `jsapi_ticket=${ticket}&nonceStr=${nonceStr}&timestamp=${timestamp}&url=${url}`
  return crypto.createHash('sha1').update(string1).digest('hex')
}

// 获取微信JSAPI配置
app.get('/api/wechat/config', async (req, res) => {
  try {
    const url = req.query.url
    const ticket = await getJsApiTicket()
    const nonceStr = Math.random().toString(36).substr(2, 15)
    const timestamp = Math.floor(Date.now() / 1000)
    const signature = generateSignature(ticket, nonceStr, timestamp, url)

    res.json({
      appId: WECHAT_CONFIG.appId,
      timestamp,
      nonceStr,
      signature
    })
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
})

// 创建支付订单
app.post('/api/payment/create', async (req, res) => {
  try {
    const { amount, description } = req.body
    
    // 调用微信支付统一下单接口
    // 这里需要实现统一下单逻辑
    // 返回支付参数
    
    const paymentParams = {
      timeStamp: String(Math.floor(Date.now() / 1000)),
      nonceStr: Math.random().toString(36).substr(2, 15),
      package: 'prepay_id=wx1234567890', // 从统一下单接口获取
      signType: 'RSA',
      paySign: 'signature' // 生成支付签名
    }
    
    res.json(paymentParams)
  } catch (error) {
    res.status(500).json({ error: error.message })
  }
})

app.listen(3001, () => {
  console.log('Server running on port 3001')
})
```

## 注意事项

1. **安全性**
   - AppSecret 和 API Key 必须保存在服务器端，不能暴露给前端
   - 所有签名必须在服务器端生成

2. **URL 处理**
   - 获取配置时，URL 必须是当前页面的完整 URL
   - 不能包含 hash (#) 部分

3. **错误处理**
   - 实现完善的错误处理机制
   - 返回友好的错误信息给前端

4. **测试**
   - 使用微信开发者工具进行测试
   - 配置测试号或正式公众号进行测试

