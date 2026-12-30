import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'
import './motion.css'
import { readAuthLink, captureEmailLink } from './lib/authLinks'

// A Site URL fallback can deliver the email callback to the homepage.
const link = readAuthLink()
if (location.pathname === '/ucet/' || (location.pathname === '/' && (link.recovery || link.signup || link.failed))) {
  history.replaceState(history.state, '', '/ucet' + location.search + location.hash)
}

captureEmailLink()
// Opening another email link can be a same-document navigation.
window.addEventListener('hashchange', () => {
  const next = readAuthLink()
  if (next.failed || next.recovery || next.signup || next.hasToken) location.reload()
})

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
