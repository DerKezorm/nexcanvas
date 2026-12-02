import type { Look } from './looks'

/** A small sign for each look, the same in the library and at the item: a square as drawn, by hand, as a line drawing. */
export function LookIcon({ look, className = 'h-4 w-4' }: { look: Look; className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={className} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {look === 'smooth' && <rect x="3" y="3" width="14" height="14" rx="2" fill="currentColor" fillOpacity="0.35" strokeWidth="1.6" />}
      {look === 'sketch' && (
        <>
          <path d="M3.4 3.6Q10 2.6 16.6 3.4Q17.4 10 16.4 16.6Q10 17.6 3.6 16.4Q2.6 10 3.4 3.6L5.6 3.1" fill="currentColor" fillOpacity="0.35" strokeWidth="1.6" />
          <path d="M14.6 6.5L12.8 8.6M14.6 10L12.8 12.1M12 14.6L9.9 12.8" strokeWidth="1.1" />
        </>
      )}
      {look === 'line' && (
        <>
          <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" fillOpacity="0.35" stroke="none" />
          <rect x="2.5" y="2.5" width="13" height="13" rx="2" strokeWidth="1.6" />
        </>
      )}
    </svg>
  )
}
