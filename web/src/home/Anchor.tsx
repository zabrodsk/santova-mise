/** Kotva stuhy: „pramen.pořadí“, polohu určuje CSS (.rb-a--pramen-pořadí). */
export default function Anchor({ at, twist }: { at: string; twist?: number }) {
  return <i className={`rb-a rb-a--${at.replace('.', '-')}`} data-rb={at} data-twist={twist} aria-hidden="true" />
}
