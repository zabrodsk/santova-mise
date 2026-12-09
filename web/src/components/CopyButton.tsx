import { useState, type ReactNode } from 'react'
import { t } from '../i18n'

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    // fallback pro http a starší prohlížeče
    const ta = document.createElement('textarea')
    ta.value = text
    ta.style.position = 'fixed'
    ta.style.opacity = '0'
    document.body.appendChild(ta)
    ta.select()
    document.execCommand('copy')
    ta.remove()
  }
}

function useCopy(text: string) {
  const [done, setDone] = useState(false)
  const copy = () =>
    void copyText(text).then(() => {
      setDone(true)
      window.setTimeout(() => setDone(false), 2000)
    })
  return { done, copy }
}

/** Velké primární tlačítko „Zkopírovat odkaz pro agenta". */
export default function CopyButton({ text, label = t.copy, className = 'btn btn--primary' }: { text: string; label?: ReactNode; className?: string }) {
  const { done, copy } = useCopy(text)
  return (
    <button type="button" className={className} data-copied={done || undefined} onClick={copy}>
      {done ? t.copied : label}
    </button>
  )
}

/** Zpráva pro agenta: celý kopírovaný text je vidět, pod ním tlačítko. */
export function MessageCopy({ text, label = t.copyForAgent, heading }: { text: string; label?: string; heading?: string }) {
  const { done, copy } = useCopy(text)
  return (
    <div className="msgcopy">
      {heading && <p className="msgcopy__heading">{heading}</p>}
      <p className="msgcopy__text">{text}</p>
      <button type="button" className="btn btn--primary btn--block" data-copied={done || undefined} onClick={copy}>
        {done ? t.copied : label}
      </button>
    </div>
  )
}
