import { useState, useEffect } from 'react'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import WeChatPayment from './components/WeChatPayment'
import PayOnline from './components/PayOnline'
import DeviceVoiceList from './components/DeviceVoiceList'
import './styles/App.css'

const APP_VERSION = 'v1.1.1'

function App() {
  const location = useLocation()
  let [isWeChat, setIsWeChat] = useState(false)
  isWeChat = true

  useEffect(() => {
    // 检测是否在微信环境中
    const ua = navigator.userAgent.toLowerCase()
    const isWeChatBrowser = /micromessenger/.test(ua)
    setIsWeChat(isWeChatBrowser)

    if (!isWeChatBrowser) {
      console.warn('请在微信中打开此页面')
    }
  }, [])

  return (
    <div className="app">
      <div className="container">
        <Routes>
          {/* 默认路由，重定向到 /payment */}
          <Route path="/" element={<Navigate to="/payment" replace />} />
          
          {/* 原微信支付页面 */}
          <Route 
            path="/payment" 
            element={
              <>
        {isWeChat ? (
          <WeChatPayment />
        ) : (
          <div className="warning">
            <p>⚠️ 请在微信中打开此页面</p>
            <p>或使用微信扫码访问</p>
          </div>
        )}
        <div className="version-pill">版本 {APP_VERSION}</div>
              </>
            } 
          />
          
          {/* PayOnline 在线支付页面 */}
          <Route 
            path="/pay-online" 
            element={
              <>
                {isWeChat ? (
                  <PayOnline />
                ) : (
                  <div className="warning">
                    <p>⚠️ 请在微信中打开此页面</p>
                    <p>或使用微信扫码访问</p>
                  </div>
                )}
                <div className="version-pill">版本 {APP_VERSION}</div>
              </>
            } 
          />
          
          {/* DeviceVoiceList 设备语音列表页面 */}
          <Route 
            path="/device-voice-list" 
            element={
              <>
                <DeviceVoiceList />
                <div className="version-pill">版本 {APP_VERSION}</div>
              </>
            } 
          />
        </Routes>
      </div>
    </div>
  )
}

export default App

