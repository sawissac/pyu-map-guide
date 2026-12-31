import { lazy, Suspense, useSyncExternalStore, type ComponentProps } from 'react'
import { StageBoundary } from '../../components/StageFallback'
import { useTheme } from '../../lib/theme'
import './PartyPreview.css'

// The 3D code is large, and only this tab has a use for it.
const PartyStage = lazy(() => import('./PartyStage'))

const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
const subscribeToMotion = (onChange: () => void) => {
  motionQuery.addEventListener('change', onChange)
  return () => motionQuery.removeEventListener('change', onChange)
}

type PartyPreviewProps = Omit<ComponentProps<typeof PartyStage>, 'theme' | 'still'> & { label: string }

/** The place in 3D with its party on it. */
export function PartyPreview({ label, ...stage }: PartyPreviewProps) {
  const theme = useTheme()
  const still = useSyncExternalStore(subscribeToMotion, () => motionQuery.matches)
  return (
    <div className="party-preview" role="img" aria-label={label} data-testid="party-preview-content">
      <StageBoundary>
        <Suspense fallback={<span className="party-preview__wait">Building the model</span>}>
          <PartyStage {...stage} theme={theme} still={still} />
        </Suspense>
      </StageBoundary>
    </div>
  )
}
