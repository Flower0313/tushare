import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App'
import { isUnauthorized } from './api/client'
import { ThemeProvider } from './components/theme/ThemeProvider'
import '@fontsource-variable/inter/wght.css'
import '@fontsource-variable/manrope/wght.css'
import '@fontsource-variable/source-code-pro/wght.css'
import './styles/index.css'
import './styles/developer-platform.css'
import './styles/visual-system.css'
import './styles/platform.css'

// A 401 is already surfaced by the shell banner. Swallowing the resulting rejection
// keeps the console clean for callers that intentionally ignore the error value.
window.addEventListener('unhandledrejection', (event) => {
  if (isUnauthorized(event.reason)) event.preventDefault()
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ThemeProvider>
  </StrictMode>,
)
