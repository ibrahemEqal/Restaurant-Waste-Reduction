import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import { API_MODE } from './api/client'
import { Providers } from './app/providers'
import { router } from './app/router'
import './i18n'
import './styles/index.css'

async function enableMocks() {
  if (API_MODE !== 'mock') return
  const { worker } = await import('./mocks/browser')
  await worker.start({ onUnhandledFrame: 'bypass', quiet: true })
}

// The offline shell is for the installed app on live data; mock mode keeps MSW's worker instead.
if (API_MODE === 'live') {
  void import('virtual:pwa-register').then(({ registerSW }) => registerSW({ immediate: true }))
}

void enableMocks().then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <Providers>
        <RouterProvider router={router} />
      </Providers>
    </StrictMode>,
  )
})
