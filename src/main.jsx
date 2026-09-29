import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { AuthProvider } from './contexts/AuthContext'
import { initDebugTokenFromUrl } from './utils/debugToken'
import './styles/index.css'

initDebugTokenFromUrl()

if (new URLSearchParams(window.location.search).get('vconsole') === '1') {
  sessionStorage.setItem('vconsole', '1')
}

if (import.meta.env.DEV || sessionStorage.getItem('vconsole') === '1') {
  import('vconsole').then(({ default: VConsole }) => {
    new VConsole()
  })
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>,
)
