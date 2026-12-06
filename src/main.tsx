import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'
import { isMakePreviewHost } from './lib/safe-area'
import { hideVerticalIndicators } from './lib/scroll-indicators'

if (window.self !== window.top && isMakePreviewHost(window.location.hostname)) {
  document.documentElement.setAttribute('data-make-device-preview', '')
}

const root = document.getElementById('root')!
const stopObservingScrollIndicators = hideVerticalIndicators(root)
if (import.meta.hot) import.meta.hot.dispose(stopObservingScrollIndicators)

ReactDOM.createRoot(root).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
