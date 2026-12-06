import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { App } from './App'
import { requestPersistentStorage } from './data'
import { LifterProvider } from './auth/lifter'
import { newDeviceRestore, startAutoSync } from './sync'
import './styles.css'

void requestPersistentStorage()
startAutoSync()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LifterProvider restore={newDeviceRestore}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </LifterProvider>
  </StrictMode>,
)
