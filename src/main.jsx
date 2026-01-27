import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import './styles/index.css'

// 集成 vconsole 用于移动端调试
if (import.meta.env.DEV || new URLSearchParams(window.location.search).get('vconsole') === '1') {
  import('vconsole').then(({ default: VConsole }) => {
    new VConsole()
  })
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
    <App />
    </BrowserRouter>
  </React.StrictMode>,
)

