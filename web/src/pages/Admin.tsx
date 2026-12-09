import { useEffect, useState } from 'react'
import { adminFreeze, adminJumpTo, getMission, MOCK } from '../api'
import Header from '../components/Header'
import { ErrorBox, Loading } from '../components/Status'
import { t } from '../i18n'
import { useData } from '../useData'

const TOKEN_KEY = 'santa-admin-token'
const JUMP_TO = '2026-12-24T16:59:30Z'

function loadToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? ''
  } catch {
    return ''
  }
}

export default function Admin() {
  const { data, error, reload } = useData(getMission, 'mission')
  const [token, setToken] = useState(loadToken)
  const [status, setStatus] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  // čas serveru obnovuj každé 2 s
  useEffect(() => {
    const id = window.setInterval(reload, 2000)
    return () => window.clearInterval(id)
  }, [reload])

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setStatus(null)
    try {
      await action()
      setStatus(t.adminDone)
      reload()
    } catch (e) {
      setStatus(t.adminFailed((e as Error).message))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Header />
      <main className="wrap admin stack">
        <span className="demo-badge">{t.adminBadge}</span>
        <h1 className="t-h1">{t.adminTitle}</h1>
        {error && <ErrorBox error={error} />}
        {!data && !error && <Loading />}
        {data && !data.demo && <p className="t-lead">{t.adminOnlyDemo}</p>}
        {data?.demo && (
          <div className="panel stack">
            <p>
              {t.adminServerTime}: <strong className="mono">{new Date(data.now).toISOString().replace('T', ' ').slice(0, 19)} UTC</strong>
              <br />
              {t.adminPhase}: <strong>{data.phase}</strong>
            </p>
            {!MOCK && (
              <form
                className="admin__row"
                onSubmit={(e) => {
                  e.preventDefault()
                  try {
                    localStorage.setItem(TOKEN_KEY, token)
                  } catch {
                    /* ignore */
                  }
                  setStatus(t.adminDone)
                }}
              >
                <label>
                  {t.adminToken}
                  <input type="password" value={token} autoComplete="off" onChange={(e) => setToken(e.target.value)} />
                </label>
                <button className="btn btn--secondary" type="submit">
                  {t.adminSave}
                </button>
              </form>
            )}
            <div className="actions">
              <button className="btn btn--primary" type="button" disabled={busy} onClick={() => run(() => adminJumpTo(token, JUMP_TO))}>
                {t.adminJump}
              </button>
              <button className="btn btn--secondary" type="button" disabled={busy} onClick={() => run(() => adminFreeze(token))}>
                {t.adminFreeze}
              </button>
            </div>
            {status && <p className="t-small">{status}</p>}
          </div>
        )}
      </main>
    </>
  )
}
