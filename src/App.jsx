import { useEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import ExamRecordPage from './components/ExamRecordPage'
import PaperDetailPage from './components/PaperDetailPage'
import IndexTab from './components/tabs/IndexTab'
import PaperListTab from './components/tabs/PaperListTab'
import MineTab from './components/tabs/MineTab'
import OrderTab from './components/tabs/OrderTab'
import RecordTab from './components/tabs/RecordTab'
import WrongTab from './components/tabs/WrongTab'
import MainLayout from './layouts/MainLayout'
import { APP_VERSION } from './config/appVersion'
import { isWeChatBrowser } from './utils/wechat'
import './styles/App.css'

function PaperDetailRedirect() {
  const location = useLocation()
  return <Navigate to={`/main/pay${location.search}`} replace />
}

function WeChatOnlyPage({ children }) {
  const [isWeChat, setIsWeChat] = useState(false)

  useEffect(() => {
    const inWeChat = isWeChatBrowser()
    setIsWeChat(inWeChat)
    if (!inWeChat) {
      console.warn('请在微信中打开此页面')
    }
  }, [])

  if (!isWeChat) {
    return (
      <div className="app auth-shell">
        <div className="container">
          <div className="warning">
            <p>⚠️ 请在微信中打开此页面</p>
            <p>或使用微信扫码访问</p>
          </div>
          <div className="version-pill">版本 {APP_VERSION}</div>
        </div>
      </div>
    )
  }

  return children
}

function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/main" replace />} />
      <Route path="/login" element={<Navigate to="/main" replace />} />
      <Route path="/home" element={<Navigate to="/main" replace />} />

      <Route path="/paper/detail" element={<PaperDetailRedirect />} />
      <Route path="/exam/record" element={<ExamRecordPage />} />

      <Route path="/main" element={<MainLayout />}>
        <Route index element={<IndexTab />} />
        <Route path="paper-list" element={<PaperListTab />} />
        <Route path="records" element={<RecordTab />} />
        <Route path="wrong" element={<WrongTab />} />
        <Route path="papers" element={<OrderTab />} />
        <Route path="mine" element={<MineTab />} />
        <Route
          path="pay"
          element={
            <WeChatOnlyPage>
              <PaperDetailPage />
            </WeChatOnlyPage>
          }
        />
      </Route>
    </Routes>
  )
}

export default App
