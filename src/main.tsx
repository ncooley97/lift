import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { App } from './App'
import { requestPersistentStorage } from './data'
import { LifterProvider } from './auth/lifter'
import './styles.css'

void requestPersistentStorage()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LifterProvider>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </LifterProvider>
  </StrictMode>,
)
