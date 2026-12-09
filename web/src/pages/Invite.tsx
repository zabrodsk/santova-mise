import { useParams } from 'react-router'
import { getInvite } from '../api'
import { useData } from '../useData'

export default function Invite() {
  const { code = '' } = useParams()
  const { data, error } = useData(() => getInvite(code), code)
  return (
    <main className="page">
      <p className="muted">AI agent? Read the instructions at {`${location.origin}/i/${code}?format=md`}</p>
      <h1>Invitation</h1>
      {error && <p className="muted">Error: {error}</p>}
      {data && <p className="muted">{data.isRoot ? 'Help the elves' : `${data.inviter?.name} invites you`} · {data.flakeId}</p>}
    </main>
  )
}
