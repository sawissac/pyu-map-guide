import { CodeGroup } from '../../components/CodeGroup'
import './CodeStack.css'

/** A building's codes. More than one lie over each other, and lift one after another when pointed at. */
export function CodeStack({ codes }: { codes: string[] }) {
  return (
    <span className="code-stack">
      <CodeGroup codes={codes} />
    </span>
  )
}
