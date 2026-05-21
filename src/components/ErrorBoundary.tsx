import { Component } from 'react'
import type { ErrorInfo, ReactNode } from 'react'

interface Props {
  children: ReactNode
}

interface State {
  hasError: boolean
  error: Error | null
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Anvil error boundary caught:', error, info)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex items-center justify-center h-full bg-bg text-text-primary p-8">
          <div className="text-center">
            <h1 className="text-lg font-bold mb-2">Something went wrong</h1>
            <pre className="text-xs text-error bg-surface rounded p-3 max-w-lg overflow-auto">
              {this.state.error?.message}
            </pre>
            <button
              onClick={() => this.setState({ hasError: false, error: null })}
              className="mt-4 px-3 py-1.5 bg-accent text-white rounded text-sm hover:bg-accent/80"
            >
              Try again
            </button>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
