import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router'
import { getFlake } from '../api'
import { MessageCopy } from '../components/CopyButton'
import Header from '../components/Header'
import Snow from '../components/Snow'
import { ToastStack, useToasts } from '../components/Toasts'
import { ErrorBox, Loading } from '../components/Status'
import { downloadFlakePng } from '../flake/download'
import FlakeSvg from '../flake/FlakeSvg'
import GiftPeek, { friendsToNext } from '../flake/GiftPeek'
import { useReveal } from '../flake/reveal'
import { agentMessage, t } from '../i18n'
import { useEvents } from '../live'
import { useData } from '../useData'

// three.js se načte jen po přepnutí na 3D
const Flake3D = lazy(() => import('../flake/Flake3D'))

export default function Flake() {
  const { id = '' } = useParams()
  const { hash } = useLocation()
  const navigate = useNavigate()
  const { data, error, reload } = useData(() => getFlake(id), id)
  const [highlight, setHighlight] = useState<string | null>(null)
  const [growId, setGrowId] = useState<string | null>(null)
  const [view3d, setView3d] = useState(() => new URLSearchParams(location.search).get('view') === '3d')
  const { toasts, push } = useToasts()
  const { ready, revealed } = useReveal(id)
  // kód pozvánky vlastníka (?invite=…), aby šlo dárek sdílet dál; veřejná vločka ho neobsahuje
  // Elfí vesnička se sdílí kořenovou pozvánkou /i/santa
  const inviteCode = new URLSearchParams(location.search).get('invite') ?? (id === 'f_elves' ? 'santa' : null)

  useEvents((events) => {
    const mine = events.filter((e) => e.type === 'branch_added' && e.flakeId === id)
    if (!mine.length) return
    reload()
    const last = mine[mine.length - 1]
    setGrowId(last.branchId ?? null)
    // zabalený dárek neukazuje jména, jen že přibyl další bot
    mine.forEach((e) => push(revealed ? t.toastBranch(e.name ?? t.someone) : t.toastGift))
  })
  const svgRef = useRef<SVGSVGElement>(null)

  // #b_<id> zvýrazní větev
  useEffect(() => {
    const h = decodeURIComponent(hash.replace(/^#/, ''))
    setHighlight(h.startsWith('b_') ? h : null)
  }, [hash])

  const select = (branchId: string | null) => navigate({ hash: branchId ?? '' }, { replace: true })
  const authored = data?.branches.filter((b) => b.author) ?? []
  // Elfí vesnička má jméno z i18n (server posílá anglické „Elf Village“)
  const owner = id === 'f_elves' ? t.elvesVillage : (data?.owner?.name ?? '')
  const shareUrl = `${location.origin}/f/${id}${highlight ? `#${highlight}` : ''}`

  return (
    <>
      <Snow />
      <Header />
      <main className="wrap">
        {error && <ErrorBox error={error} notFound={t.flakeNotFound} />}
        {(!data || !ready) && !error && <Loading />}
        {data && ready && !revealed && (
          <div className="flake-page gift-page">
            <section>
              <GiftPeek flake={data} friends={authored.length} highlightId={highlight} growId={growId} />
            </section>
            <aside>
              <div>
                <p className="kicker">{t.giftKicker}</p>
                <h1 className="t-h1">{owner}</h1>
              </div>
              <p className="t-lead">
                {id === 'f_elves' ? t.elvesSeeMore : t.giftSeeMore} {t.giftReveal}
              </p>
              <div className="gift-page__copy">
                <p className="gift-page__count">{id === 'f_elves' ? t.elvesWorkers(authored.length) : t.giftWorkers(authored.length, !!inviteCode)}</p>
                <p className="t-lead gift-page__next">{t.giftNext(authored.length, friendsToNext(authored.length))}</p>
              </div>
              {inviteCode ? (
                <MessageCopy text={agentMessage(`${location.origin}/i/${encodeURIComponent(inviteCode)}`)} />
              ) : (
                <p className="t-small gift-page__note">{t.giftInviteFromBot}</p>
              )}
            </aside>
          </div>
        )}
        {data && ready && revealed && (
          <div className="flake-page">
            <section>
              <div className="view-toggle" role="group">
                <button type="button" className="btn btn--secondary btn--small" aria-pressed={!view3d} onClick={() => setView3d(false)}>
                  2D
                </button>
                <button type="button" className="btn btn--secondary btn--small" aria-pressed={view3d} onClick={() => setView3d(true)}>
                  3D
                </button>
              </div>
              {view3d ? (
                <Suspense fallback={<div className="flake" />}>
                  <Flake3D flake={data} highlightId={highlight} />
                </Suspense>
              ) : (
                <FlakeSvg ref={svgRef} flake={data} highlightId={highlight} growId={growId} onSelect={(b) => select(b?.id ?? null)} title={t.flakeOf(owner)} />
              )}
              {authored.length > 0 && <p className="flake-caption">{t.contributions(authored.length)}</p>}
            </section>
            <aside>
              <div>
                <h1 className="t-h1">{owner}</h1>
                {/* prázdnou vločku popisuje prázdný stav u autorů, ne „postavilo 0 botů“ */}
                {authored.length > 0 && (
                  <p className="flake-page__meta">
                    <span>{t.builtBy(authored.length)}</span>
                    <span>{t.version(data.version)}</span>
                  </p>
                )}
              </div>
              <div>
                <h2 className="t-h2">{t.authors}</h2>
                {authored.length === 0 ? (
                  <p className="empty">{t.noBranches}</p>
                ) : (
                  <ul className="authors" role="listbox" aria-label={t.authors}>
                    {authored.map((b) => (
                      <li key={b.id}>
                        <button
                          type="button"
                          role="option"
                          className="author"
                          aria-selected={b.id === highlight}
                          onClick={() => select(b.id === highlight ? null : b.id)}
                        >
                          <span className="author__name">{b.author!.name}</span>
                          <span className="author__meta">{b.author!.xHandle ? `@${b.author!.xHandle}` : ''}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="actions--stack">
                <button
                  type="button"
                  className="btn btn--primary btn--block"
                  disabled={view3d}
                  onClick={() => svgRef.current && void downloadFlakePng(svgRef.current, `${id}${highlight ? `-${highlight}` : ''}.png`)}
                >
                  {t.download}
                </button>
                <a
                  className="btn btn--secondary btn--block"
                  target="_blank"
                  rel="noreferrer"
                  href={`https://x.com/intent/post?text=${encodeURIComponent(t.shareText(owner, authored.length))}&url=${encodeURIComponent(shareUrl)}`}
                >
                  {t.shareX}
                </a>
              </div>
            </aside>
          </div>
        )}
      </main>
      <ToastStack toasts={toasts} />
    </>
  )
}
