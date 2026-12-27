import { Component, type ReactNode } from 'react'
import './StageFallback.css'

type Props = { children: ReactNode }
type State = { failed: boolean }

/** Catches a stage that cannot start, usually because WebGL is off. */
export class StageBoundary extends Component<Props, State> {
  state: State = { failed: false }

  static getDerivedStateFromError(): State {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="stage-fallback" role="alert" data-testid="stage-boundary-error-message">
        <p className="stage-fallback__text">
          The 3D campus needs WebGL 2. Turn on hardware acceleration in your browser settings, then reload.
        </p>
      </div>
    )
  }
}
