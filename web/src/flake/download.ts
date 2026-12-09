// PNG z vykreslené vločky v prohlížeči (zadání 6.4).

export async function downloadFlakePng(svg: SVGSVGElement, filename: string, size = 1200): Promise<void> {
  const clone = svg.cloneNode(true) as SVGSVGElement
  const vb = svg.viewBox.baseVal
  clone.setAttribute('width', String(size))
  clone.setAttribute('height', String(size))
  // pozadí podle vlocka.md 11: radiální gradient #16294d → #070d1c
  const ns = 'http://www.w3.org/2000/svg'
  const grad = document.createElementNS(ns, 'radialGradient')
  grad.setAttribute('id', 'flake-bg')
  for (const [offset, color] of [['0', '#16294d'], ['1', '#070d1c']]) {
    const stop = document.createElementNS(ns, 'stop')
    stop.setAttribute('offset', offset)
    stop.setAttribute('stop-color', color)
    grad.appendChild(stop)
  }
  const defs = clone.querySelector('defs') ?? clone.insertBefore(document.createElementNS(ns, 'defs'), clone.firstChild)
  defs.appendChild(grad)
  const bg = document.createElementNS(ns, 'rect')
  bg.setAttribute('x', String(vb.x))
  bg.setAttribute('y', String(vb.y))
  bg.setAttribute('width', String(vb.width))
  bg.setAttribute('height', String(vb.height))
  bg.setAttribute('fill', 'url(#flake-bg)')
  defs.after(bg)
  // animace růstu by v obrázku nechala větev neviditelnou
  clone.querySelectorAll('.flake-grow path').forEach((p) => p.removeAttribute('pathLength'))
  clone.querySelectorAll('.flake-grow').forEach((g) => g.removeAttribute('class'))

  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml' }))
  try {
    const img = new Image()
    img.decoding = 'async'
    await new Promise<void>((ok, fail) => {
      img.onload = () => ok()
      img.onerror = () => fail(new Error('svg_load'))
      img.src = url
    })
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    canvas.getContext('2d')!.drawImage(img, 0, 0, size, size)
    const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/png'))
    if (!blob) throw new Error('png')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = filename
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  } finally {
    URL.revokeObjectURL(url)
  }
}
