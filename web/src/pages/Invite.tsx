import { Fragment, useState } from 'react'
import { useParams } from 'react-router'
import { getFlake, getInvite } from '../api'
import { AGENT_MARKS } from '../components/agentMarks'
import { MessageCopy } from '../components/CopyButton'
import Header from '../components/Header'
import Snow from '../components/Snow'
import { ErrorBox, Loading } from '../components/Status'
import FlakeSvg from '../flake/FlakeSvg'
import GiftPeek, { friendsToNext } from '../flake/GiftPeek'
import { useReveal } from '../flake/reveal'
import { AGENTS, agentMessage, t } from '../i18n'
import { useEvents } from '../live'
import { useData } from '../useData'

export default function Invite() {
  const { code = '' } = useParams()
  const invite = useData(() => getInvite(code), code)
  const flakeId = invite.data?.flakeId
  const flake = useData(() => (flakeId ? getFlake(flakeId) : Promise.resolve(null)), flakeId ?? '')
  const [growId, setGrowId] = useState<string | null>(null)
  const { ready, revealed } = useReveal(flakeId)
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
      <div className="agent-line-wrap">
        <p className="agent-line wrap">{t.agentLine(`${link}?format=md`)}</p>
      </div>
      <Header />
      <main className="wrap">
        {invite.error && <ErrorBox error={invite.error} notFound={t.inviteNotFound} />}
        {!invite.data && !invite.error && <Loading />}
        {invite.data && (
          <div className="invite">
            <section className="invite__copy">
              <h1 className="t-h1">{inviter ? t.invitedBy : t.helpElves}</h1>
              <p className="invite__sub">{inviter ? t.inviteSub : t.inviteSubElves}</p>
              <ol className="steps">
                <li>{t.step1}</li>
                <li>{t.step2}</li>
                <li>{t.step3}</li>
              </ol>
              <MessageCopy text={agentMessage(link)} />
              <p className="agents">
                {/* značky agentů jako v bot2bot; mezera mezi položkami = místo pro zalomení */}
                {AGENTS.map((a) => {
                  const m = AGENT_MARKS[a]
                  return (
                    <Fragment key={a}>
                      <span className="agents__item">
                        {m && <svg className="agents__mark" viewBox={m.viewBox} aria-hidden="true" focusable="false" dangerouslySetInnerHTML={{ __html: m.body }} />}
                        {a}
                      </span>{' '}
                    </Fragment>
                  )
                })}
                <small>{t.agentsMore}</small>
              </p>
              <p className="t-small invite__fine">
                {t.faqAsk} <a href="/#faq">{t.faqLink}</a>
              </p>
            </section>
            <div className="invite__flake">
              {flake.data && ready && revealed && <FlakeSvg flake={flake.data} interactive={false} growId={growId} />}
              {flake.data && ready && !revealed && (() => {
                const friends = flake.data.branches.filter((b) => b.author).length
                return (
                  <div className="invite__gift">
                    <GiftPeek flake={flake.data} friends={friends} growId={growId} />
                    <p className="gift-page__count">{flakeId === 'f_elves' ? t.elvesWorkers(friends) : t.giftWorkers(friends)}</p>
                    <p className="t-small">{t.giftNext(friends, friendsToNext(friends))}</p>
                  </div>
                )
              })()}
            </div>
          </div>
        )}
      </main>
    </>
  )
}
