import { Component, StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { ToastProvider } from './components/ui'
import { getDb, requestPersistentStorage } from './lib/db'

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  render() {
    if (!this.state.error) return this.props.children
    return <Fatal message={this.state.error.message} />
  }
}

function Fatal({ message }: { message: string }) {
  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-md flex-col justify-center px-6 text-center">
      <div className="text-[40px]">⚠️</div>
      <h1 className="mt-3 text-[22px] font-semibold">Something went wrong</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-muted">
        Your saved data is stored safely on this device and has not been changed. Please close and reopen the app.
      </p>
      <p className="mt-3 break-words font-mono text-[12px] text-faint">{message}</p>
      <button className="mt-6 min-h-[52px] rounded-2xl bg-accent font-semibold text-accent-ink" onClick={() => location.reload()}>
        Reload
      </button>
    </div>
  )
}

const root = createRoot(document.getElementById('root')!)

getDb()
  .open()
  .then(() => {
    requestPersistentStorage()
    root.render(
      <StrictMode>
        <ErrorBoundary>
          <ToastProvider>
            <App />
          </ToastProvider>
        </ErrorBoundary>
      </StrictMode>,
    )
  })
  .catch((e: Error) => {
    root.render(
      <Fatal
        message={`Local storage is unavailable (${e.name}). If you're in Private Browsing, switch to a normal tab or open the app from your Home Screen.`}
      />,
    )
  })
