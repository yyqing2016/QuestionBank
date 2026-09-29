# 微信支付 React 应用

一个基于 React 的微信支付应用，支持微信扫码支付，支付成功后自动播放语音提示。

## 功能特性

- ✅ 微信 JSAPI 支付集成
- ✅ 支付状态实时反馈
- ✅ 支付成功后自动播放语音
- ✅ 现代化的 UI 设计
- ✅ 响应式布局，适配移动端

## 技术栈

- React 18
- Vite
- 微信 JS-SDK
- Web Audio API

## 快速开始

### 安装依赖

```bash
npm install
```

### 开发模式

```bash
npm run dev
```

应用将在 `http://localhost:3000` 启动

### 构建生产版本

```bash
npm run build
```

## 配置说明

### 1. 微信 JSAPI 配置

在 `src/components/WeChatPayment.jsx` 中，需要配置以下信息：

```javascript
const config = {
  appId: 'YOUR_APP_ID', // 微信公众号 AppID
  timestamp: Date.now(),
  nonceStr: 'random_string',
  signature: 'signature_from_backend' // 需要从后端获取
}
```

**重要提示：** 微信 JSAPI 的配置信息（特别是 signature）必须从后端服务器获取，不能在前端直接生成。

### 2. 支付参数配置

在 `handlePayment` 函数中，需要调用后端接口获取支付参数：

```javascript
const paymentParams = {
  timeStamp: String(Date.now()),
  nonceStr: 'random_string',
  package: 'prepay_id=wx1234567890', // 从后端获取
  signType: 'RSA',
  paySign: 'signature_from_backend' // 从后端获取
}
```

### 3. 后端接口要求

你需要实现以下后端接口：

1. **获取微信配置接口** (`/api/wechat/config`)
   - 返回：`{ appId, timestamp, nonceStr, signature }`

2. **创建支付订单接口** (`/api/payment/create`)
   - 返回：`{ timeStamp, nonceStr, package, signType, paySign }`

## 项目结构

```
introduction-to-markers/
├── src/
│   ├── components/
│   │   └── WeChatPayment.jsx    # 微信支付组件
│   ├── utils/
│   │   └── wechat.js            # 微信 JSAPI 工具函数
│   ├── styles/
│   │   ├── index.css            # 全局样式
│   │   ├── App.css              # 主应用样式
│   │   └── WeChatPayment.css    # 支付组件样式
│   ├── App.jsx                  # 主应用组件
│   └── main.jsx                 # 入口文件
├── index.html
├── package.json
├── vite.config.js
└── README.md
```

## 使用说明

1. **在微信中打开页面**
   - 用户需要通过微信扫码或在微信中打开页面
   - 应用会自动检测是否在微信环境中

2. **初始化微信 JSAPI**
   - 页面加载时自动初始化微信 JS-SDK
   - 需要从后端获取配置信息

3. **发起支付**
   - 点击"立即支付"按钮
   - 调用后端接口创建支付订单
   - 调起微信支付界面

4. **支付成功**
   - 支付成功后自动播放语音提示
   - 显示成功状态

## 注意事项

1. **微信 JS-SDK 配置**
   - 必须在微信环境中使用
   - 需要配置 JS 接口安全域名
   - signature 必须从后端生成

2. **支付参数**
   - 所有支付参数必须从后端获取
   - 不能在前端生成签名

3. **音频播放**
   - 当前使用 Web Audio API 生成提示音
   - 如需播放自定义音频文件，请将音频文件放在 `public/audio/` 目录下

4. **HTTPS 要求**
   - 生产环境必须使用 HTTPS
   - 微信 JSAPI 需要安全域名

## 开发建议

1. 使用微信开发者工具进行调试
2. 配置微信公众平台的 JS 接口安全域名
3. 实现后端接口获取配置和支付参数
4. 测试支付流程的各个状态

## License

MIT

```bash

#正式环境

npm run build

cd dist && zip -r ../dist_clean.zip . -x ".*" -x "__MACOSX/*" && cd ..

scp dist_clean.zip root@124.221.138.128://www/wwwroot/tkapp.colorfulcloud.news

H7EY3%r[Jb.ef]wG

ssh root@124.221.138.128

H7EY3%r[Jb.ef]wG

cd /www/wwwroot/tkapp.colorfulcloud.news

sudo rm -rf assets  favicon.ico index.html assets audio

unzip -o dist_clean.zip

systemctl restart nginx

#正式环境
