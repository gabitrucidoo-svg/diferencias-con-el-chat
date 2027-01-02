import { useRef } from 'react'
// Arrastre propio: con mouse arranca al mover; con el dedo, al mantener apretado (así se puede desplazar la página).
// Los destinos son elementos con data-drop; onDrop recibe su valor y la posición.
export interface Drop { value: string; el: HTMLElement; x: number; y: number; grabY: number }
export function useDrag(onDrop: (d: Drop) => void) {
  const cb = useRef(onDrop); cb.current = onDrop
  return (e: React.PointerEvent<HTMLElement>) => {
    if (e.button) return
    const src = e.currentTarget, touch = e.pointerType !== 'mouse', x0 = e.clientX, y0 = e.clientY, box = src.getBoundingClientRect(), grabY = y0 - box.top
    let on = false, ghost: HTMLElement | null = null, over: HTMLElement | null = null, hold = 0, raf = 0, x = x0, y = y0
    const find = () => { const el = (document.elementsFromPoint(x, y).find(n => !ghost?.contains(n) && (n as HTMLElement).closest?.('[data-drop]')) as HTMLElement | undefined)?.closest<HTMLElement>('[data-drop]') ?? null; if (el !== over) { over?.classList.remove('drag-over'); el?.classList.add('drag-over'); over = el } }
    const start = () => {
      on = true; ghost = src.cloneNode(true) as HTMLElement; ghost.removeAttribute('id')
      Object.assign(ghost.style, { position: 'fixed', left: box.left + 'px', top: box.top + 'px', width: box.width + 'px', height: box.height + 'px', right: 'auto', margin: '0', zIndex: '100', pointerEvents: 'none', boxShadow: '0 12px 32px #0005', transform: 'scale(1.03)' })
      document.body.append(ghost); src.classList.add('dragging'); document.body.style.userSelect = 'none'; if (touch) navigator.vibrate?.(10)
      const tick = () => { const m = 70, d = y < m ? -10 : y > innerHeight - m - 60 ? 10 : 0; const sc = over?.closest<HTMLElement>('[data-scroll]'); if (d) (sc ?? document.scrollingElement as HTMLElement).scrollBy(0, d); raf = requestAnimationFrame(tick) }; tick()
    }
    const move = (ev: PointerEvent) => {
      x = ev.clientX; y = ev.clientY
      if (!on) { const far = Math.hypot(x - x0, y - y0); if (touch) { if (far > 10) end() } else if (far > 5) start(); if (!on) return }
      ghost!.style.left = box.left + x - x0 + 'px'; ghost!.style.top = box.top + y - y0 + 'px'; find()
    }
    const noScroll = (ev: TouchEvent) => { if (on) ev.preventDefault() }
    const noClick = (ev: Event) => { ev.stopPropagation(); ev.preventDefault() }
    const up = () => { if (on) { addEventListener('click', noClick, { capture: true, once: true }); setTimeout(() => removeEventListener('click', noClick, true), 60); find(); if (over) { const d = { value: over.dataset.drop!, el: over, x, y, grabY }; end(); cb.current(d); return } } end() }
    const end = () => { clearTimeout(hold); cancelAnimationFrame(raf); ghost?.remove(); over?.classList.remove('drag-over'); src.classList.remove('dragging'); document.body.style.userSelect = ''; removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', end); document.removeEventListener('touchmove', noScroll); src.removeEventListener('contextmenu', noClick) }
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', end); document.addEventListener('touchmove', noScroll, { passive: false })
    if (touch) { src.addEventListener('contextmenu', noClick); hold = window.setTimeout(start, 280) }
  }
}
