import { FileStack } from 'lucide-react'
import { Link } from 'react-router'

export function Brand() {
  return (
    <Link className="brand" to="/" aria-label="WATHIQA AI home">
      <span className="brand-icon">
        <FileStack size={23} strokeWidth={2.1} />
      </span>
      <span>
        WATHIQA <b>AI</b>
      </span>
    </Link>
  )
}
