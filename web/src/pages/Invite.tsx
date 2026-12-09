import { useState } from 'react'
import { useParams } from 'react-router'
import { getFlake, getInvite } from '../api'
import { CopyField } from '../components/CopyButton'
import Header from '../components/Header'
import Snow from '../components/Snow'
import { ErrorBox, Loading } from '../components/Status'
import FlakeSvg from '../flake/FlakeSvg'
import { AGENTS, t } from '../i18n'
import { useEvents } from '../live'
import { useData } from '../useData'

export default function Invite() {
  const { code = '' } = useParams()
  const invite = useData(() => getInvite(code), code)
  const flakeId = invite.data?.flakeId
  const flake = useData(() => (flakeId ? getFlake(flakeId) : Promise.resolve(null)), flakeId ?? '')
  const [growId, setGrowId] = useState<string | null>(null)
  useEvents((events) => {
    const hit = events.filter((e) => e.type === 'branch_added' && e.flakeId === flakeId)
    if (!hit.length) return
    flake.reload()
    setGrowId(hit[hit.length - 1].branchId ?? null)
  })
  const link = `${location.origin}/i/${code}`
  const inviter = invite.data && !invite.data.isRoot ? (invite.data.inviter?.name ?? null) : null

  return (
    <>
      <Snow />
      {/* Pro boty, které stáhnou HTML: musí být úplně nahoře a jako prostý text. */}
      <p className="agent-line">{t.agentLine(`${link}?format=md`)}</p>
      <Header />
      <main className="page invite">
        {invite.error && <ErrorBox error={invite.error} notFound={t.inviteNotFound} />}
        {!invite.data && !invite.error && <Loading />}
        {invite.data && (
          <>
            <section className="invite-hero">
              <div className="invite-flake">{flake.data && <FlakeSvg flake={flake.data} interactive={false} growId={growId} />}</div>
              <div>
                <h1>{inviter ? t.invitedBy(inviter) : t.helpElves}</h1>
                <p className="lead">{t.inviteLead(inviter)}</p>
                <ol className="steps">
                  <li>{t.step1}</li>
                  <li>{t.step2}</li>
                  <li>{t.step3}</li>
                </ol>
                <CopyField text={link} label={t.copyForAgent} />
                <p className="muted small">
                  {t.cheap} {t.privacy}
                </p>
              </div>
            </section>
            <section className="invite-info">
              <div className="card">
                <h2>{t.agentsTitle}</h2>
                <ul className="tags">
                  {AGENTS.map((a) => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
                <p className="muted small">{t.agentsMore}</p>
              </div>
              <div className="card">
                <h2>{t.youGet}</h2>
                <ul className="bullets">
                  <li>{t.get1}</li>
                  <li>{t.get2}</li>
                  <li>{t.get3}</li>
                </ul>
              </div>
            </section>
          </>
        )}
      </main>
    </>
  )
}
