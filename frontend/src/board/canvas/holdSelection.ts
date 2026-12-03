/**
 * While a press on the board lasts, the page selects no text: drawing over the board with the mouse otherwise marked
 * the names in the open shape library beside it. The class goes again when the press ends, wherever the pointer is.
 */
export const PRESSING = 'nc-pressing'

export function holdSelection(doc: Document = document): void {
  const html = doc.documentElement
  doc.getSelection()?.removeAllRanges()
  if (html.classList.contains(PRESSING)) return
  html.classList.add(PRESSING)
  const view = doc.defaultView
  const done = () => {
    html.classList.remove(PRESSING)
    view?.removeEventListener('pointerup', done, true)
    view?.removeEventListener('pointercancel', done, true)
  }
  view?.addEventListener('pointerup', done, true)
  view?.addEventListener('pointercancel', done, true)
}
