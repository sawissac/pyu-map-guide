import { useMemo } from 'react'
import type { Culler } from '../lib/culling'
import { partyPlans, usePartyKey } from '../lib/parties'
import { joinPlans } from '../lib/partyPlan'
import { PartyPeople } from './PartyPeople'
import { PartyPieces } from './PartyPieces'

/** The parties that admins put on buildings and roads. */
export function Parties({ culler, still }: { culler: Culler; still: boolean }) {
  const key = usePartyKey()
  // oxlint-disable-next-line react-hooks/exhaustive-deps
  const { copies, guests } = useMemo(() => joinPlans(partyPlans()), [key])
  return (
    copies.size > 0 && (
      <>
        <PartyPieces copies={copies} culler={culler} />
        <PartyPeople guests={guests} culler={culler} still={still} />
      </>
    )
  )
}
