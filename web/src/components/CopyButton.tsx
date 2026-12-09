import { useState } from 'react'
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

export default function CopyButton({ text, label = t.copy, className = 'btn' }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false)
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        void copyText(text).then(() => {
          setDone(true)
          window.setTimeout(() => setDone(false), 2000)
        })
      }}
    >
      {done ? t.copied : label}
    </button>
  )
}

export function CopyField({ text, label }: { text: string; label?: string }) {
  return (
    <div className="copy-field">
      <code>{text}</code>
      <CopyButton text={text} label={label} className="btn btn-primary" />
    </div>
  )
}
