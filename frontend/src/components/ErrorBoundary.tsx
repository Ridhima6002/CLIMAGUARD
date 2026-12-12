/**
 * CLIMAGUARD Error Boundary
 *
 * Without a boundary, any render-time exception unmounts the ENTIRE React tree
 * and leaves a blank page. Boundaries are placed at three levels:
 *   - variant="app"    : last-resort, full-screen recovery screen (main.tsx)
 *   - variant="page"   : wraps route content so the shell / sidebar stay visible
 *   - variant="silent" : decorative widgets (e.g. the 3D skyline) — renders the
 *                        optional `fallback` (default: nothing) and the rest of the
 *                        page keeps working.
 *
 * Errors are still reported to the console (React logs caught errors, and we log
 * the component stack) — nothing is suppressed.
 *
 * `resetKeys`: when any value changes (e.g. the route path) the boundary resets,
 * so navigating away from a broken page recovers automatically.
 */
import { Component, type ErrorInfo, type ReactNode } from 'react'

type Variant = 'app' | 'page' | 'silent'

interface ErrorBoundaryProps {
  children: ReactNode
  variant?: Variant
  /** Label used in console output and the recovery UI, e.g. "Facilities page". */
  name?: string
  /** Rendered instead of the default UI for variant="silent". */
  fallback?: ReactNode
  resetKeys?: ReadonlyArray<unknown>
}

interface ErrorBoundaryState {
  error: Error | null
}

/** Vite/stale-deploy chunk failures are only fixable by a full reload. */
export function isChunkLoadError(error: Error | null): boolean {
  if (!error) return false
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|ChunkLoadError/i
    .test(`${error.name} ${error.message}`)
}

function keysChanged(a: ReadonlyArray<unknown> = [], b: ReadonlyArray<unknown> = []): boolean {
  return a.length !== b.length || a.some((v, i) => !Object.is(v, b[i]))
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { error: null }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(
      `[CLIMAGUARD] ${this.props.name ?? 'Component'} crashed and was contained by an error boundary:`,
      error,
      info.componentStack,
    )
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (this.state.error && keysChanged(prevProps.resetKeys, this.props.resetKeys)) {
      this.reset()
    }
  }

  reset = (): void => {
    this.setState({ error: null })
  }

  render(): ReactNode {
    const { error } = this.state
    if (!error) return this.props.children

    const variant = this.props.variant ?? 'page'
    if (variant === 'silent') return this.props.fallback ?? null

    const chunkError = isChunkLoadError(error)
    const isApp = variant === 'app'

    return (
      <div
        role="alert"
        data-error-boundary={this.props.name ?? variant}
        className={isApp
          ? 'min-h-screen flex items-center justify-center p-6'
          : 'flex items-center justify-center p-6 min-h-[50vh]'}
        style={isApp ? { background: '#04080F' } : undefined}
      >
        <div
          className="max-w-md w-full rounded-2xl p-6 text-center"
          style={{ background: 'rgba(10,18,32,0.85)', border: '1px solid rgba(255,181,71,0.25)' }}
        >
          <p className="text-xs font-semibold uppercase tracking-[0.15em] text-amber-400 mb-2">
            {isApp ? 'CLIMAGUARD encountered a problem' : `${this.props.name ?? 'This section'} failed to load`}
          </p>
          <p className="text-sm text-white/70 mb-1">
            {chunkError
              ? 'A newer version of the app is available or a file failed to download. Reload to continue.'
              : 'Something went wrong while displaying this view. The rest of the platform is unaffected.'}
          </p>
          <p className="text-xs text-white/35 mb-5 break-words font-mono">{error.message}</p>
          <div className="flex items-center justify-center gap-2 flex-wrap">
            {!chunkError && (
              <button type="button" onClick={this.reset} className="btn-primary text-xs py-1.5 px-3">
                Try again
              </button>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className={chunkError ? 'btn-primary text-xs py-1.5 px-3' : 'btn-ghost text-xs py-1.5 px-3'}
            >
              Reload page
            </button>
            {/* Plain anchor: works even if the router itself is what failed. */}
            <a href="/" className="btn-ghost text-xs py-1.5 px-3">Go to home</a>
          </div>
        </div>
      </div>
    )
  }
}
