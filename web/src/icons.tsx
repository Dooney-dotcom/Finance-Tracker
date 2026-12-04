import { useRef, useState } from 'react'
import { usePopover } from './Controls'

/** Category icons: stroked paths on the 20px grid, 1.75 stroke, round caps, like the tab bar. Keys are stored in categories.icon. */
export const ICONS: Record<string, string> = {
  home: '<path d="M3.5 9.5 10 4l6.5 5.5"/><path d="M5 8.5V16h10V8.5"/><path d="M8.5 16v-4h3v4"/>',
  shield: '<path d="M10 3 4.5 5v4.5c0 3.4 2.4 6 5.5 7.5 3.1-1.5 5.5-4.1 5.5-7.5V5z"/><path d="m7.75 10 1.6 1.6 2.9-3.1"/>',
  repeat: '<path d="M15.5 8A6 6 0 0 0 4.6 7M4.5 12a6 6 0 0 0 10.9 1"/><path d="M15.5 4v4h-4M4.5 16v-4h4"/>',
  plane: '<path d="M10 3.5c.8 0 1.2.8 1.2 1.8v3.2l5.3 3v1.6l-5.3-1.5v3l1.6 1.2v1.2L10 16.5l-2.8.8v-1.2l1.6-1.2v-3l-5.3 1.5v-1.6l5.3-3V5.3c0-1 .4-1.8 1.2-1.8z"/>',
  receipt: '<path d="M5 3.5h10v13l-2-1.2-1.7 1.2-1.3-1.2-1.3 1.2L7 15.3l-2 1.2z"/><path d="M7.5 7.5h5M7.5 10.5h5"/>',
  bus: '<rect x="5" y="3.5" width="10" height="11" rx="2.5"/><path d="M5 10h10M7 16.5l1-2M13 16.5l-1-2"/>',
  car: '<path d="M4 11.5 5.6 7a1.5 1.5 0 0 1 1.4-1h6a1.5 1.5 0 0 1 1.4 1l1.6 4.5"/><rect x="3" y="11" width="14" height="4" rx="1.5"/><path d="M5 15v1.5M15 15v1.5"/>',
  fuel: '<path d="M4.5 16.5V5a1.5 1.5 0 0 1 1.5-1.5h5A1.5 1.5 0 0 1 12.5 5v11.5M3.5 16.5h10M4.5 9h8"/><path d="M12.5 7.5h1.5a1 1 0 0 1 1 1v5a1.25 1.25 0 0 0 2.5 0V7l-2-2"/>',
  bag: '<path d="M5 7h10l-.8 9.5H5.8z"/><path d="M7.5 7V6a2.5 2.5 0 0 1 5 0v1"/>',
  cart: '<path d="M3 4h2l1.6 8.5h8L16.5 7H6"/><circle cx="7.5" cy="15.5" r="1"/><circle cx="13.5" cy="15.5" r="1"/>',
  fork: '<path d="M6.5 3v4.5a1.5 1.5 0 0 0 3 0V3M8 9v8"/><path d="M14 17V3c-1.8.8-2.5 2.8-2.5 5v2.5H14"/>',
  cup: '<path d="M4.5 8h9v3.5a4.5 4.5 0 0 1-9 0z"/><path d="M13.5 9h1a2 2 0 0 1 0 4h-1.2M7 3.5v2M10 3.5v2"/>',
  dumbbell: '<path d="M6 10h8M5.5 6.5v7M14.5 6.5v7M3.5 8.5v3M16.5 8.5v3"/>',
  cap: '<path d="M2.5 8 10 4.5 17.5 8 10 11.5z"/><path d="M5.5 9.5V13c1.2 1.2 2.7 1.8 4.5 1.8s3.3-.6 4.5-1.8V9.5M17.5 8v4"/>',
  book: '<path d="M4 4.5A1.5 1.5 0 0 1 5.5 3H16v11.5H5.5A1.5 1.5 0 0 0 4 16z"/><path d="M4 16a1.5 1.5 0 0 0 1.5 1.5H16"/>',
  heart: '<path d="M10 16.5s-6.5-3.8-6.5-8.3A3.5 3.5 0 0 1 10 6a3.5 3.5 0 0 1 6.5 2.2c0 4.5-6.5 8.3-6.5 8.3z"/>',
  pill: '<rect x="2.9" y="7.25" width="14.2" height="5.5" rx="2.75" transform="rotate(-45 10 10)"/><path d="m8 8 4 4"/>',
  shirt: '<path d="M7 3.5 3.5 6l1.5 3 1.5-.8v8.3h7V8.2l1.5.8 1.5-3L13 3.5c-.4 1.2-1.6 2-3 2s-2.6-.8-3-2z"/>',
  ticket: '<path d="M3.5 6.5h13v2a1.5 1.5 0 0 0 0 3v2h-13v-2a1.5 1.5 0 0 0 0-3z"/><path d="M12 6.5v7" stroke-dasharray="1.5 1.8"/>',
  music: '<path d="M7.5 14.5V5l9-1.5V13"/><circle cx="5.5" cy="14.5" r="2"/><circle cx="14.5" cy="13" r="2"/>',
  game: '<path d="M6 6.5h8a3.5 3.5 0 0 1 3.4 4.3l-.6 2.7a2 2 0 0 1-3.5.8L12 13H8l-1.3 1.3a2 2 0 0 1-3.5-.8l-.6-2.7A3.5 3.5 0 0 1 6 6.5z"/><path d="M6.5 9v2.5M5.25 10.25h2.5"/>',
  case: '<rect x="3" y="6.5" width="14" height="9.5" rx="2"/><path d="M7.5 6.5V5A1.5 1.5 0 0 1 9 3.5h2A1.5 1.5 0 0 1 12.5 5v1.5M3 10.5h14"/>',
  note: '<rect x="2.5" y="5.5" width="15" height="9" rx="2"/><circle cx="10" cy="10" r="2"/><path d="M5.5 8.5v3M14.5 8.5v3"/>',
  gift: '<rect x="3.5" y="7.5" width="13" height="3.5" rx="1"/><path d="M4.5 11v5.5h11V11M10 7.5v9"/><path d="M10 7.5C9 5 6.5 4.5 6.5 6.25 6.5 7.5 10 7.5 10 7.5zM10 7.5c1-2.5 3.5-3 3.5-1.25 0 1.25-3.5 1.25-3.5 1.25z"/>',
  paw: '<circle cx="6" cy="8.5" r="1.5"/><circle cx="8.5" cy="5" r="1.5"/><circle cx="11.5" cy="5" r="1.5"/><circle cx="14" cy="8.5" r="1.5"/><path d="M10 10c-2.5 0-4.5 2.6-4.5 4.5 0 1.5 1.5 2 2.5 1.6.9-.3 1.4-.6 2-.6s1.1.3 2 .6c1 .4 2.5-.1 2.5-1.6 0-1.9-2-4.5-4.5-4.5z"/>',
  child: '<circle cx="10" cy="5" r="2"/><path d="M6 9l4 1 4-1M10 10v3M7.5 17l2.5-4 2.5 4"/>',
  phone: '<rect x="6" y="2.5" width="8" height="15" rx="2"/><path d="M9 14.5h2"/>',
  bolt: '<path d="M11 2.5 4.5 11H10l-1 6.5L15.5 9H10z"/>',
  scissors: '<circle cx="6" cy="14" r="2"/><circle cx="14" cy="14" r="2"/><path d="M7.4 12.6 14.5 3.5M12.6 12.6 5.5 3.5"/>',
  piggy: '<path d="M4 9.5c0-2.5 2.7-4 6-4 1.3 0 2.5.2 3.5.7l2-1.2v3l1 1.5h1v3h-1.5l-1.5 1.8v2.2h-2.5v-1.3h-3.5v1.3H6v-2.4C4.8 13 4 11.4 4 9.5z"/><path d="M2.5 8.5c0 1 .7 1.5 1.5 1.5"/>',
  dots: '<circle cx="5" cy="10" r="1"/><circle cx="10" cy="10" r="1"/><circle cx="15" cy="10" r="1"/>',
}
const ASK = '<path d="M7.75 7.5a2.25 2.25 0 1 1 3.2 2c-.6.3-.95.8-.95 1.5v.5"/><circle cx="10" cy="14.5" r=".6"/>'

/** A category's glyph in its own colour. Paths are our constants, never user text. */
export function Glyph({ icon, color, className = 'glyph' }: { icon: string | null | undefined; color?: string | null; className?: string }) {
  const d = icon === undefined ? ASK : ICONS[icon ?? ''] ?? ICONS.dots
  return <svg className={className} viewBox="0 0 20 20" aria-hidden="true" style={{ stroke: color ?? 'currentColor' }} dangerouslySetInnerHTML={{ __html: d }} />
}

/** Bump when logo sources change: browsers keep logos for a week. */
const LOGO_VERSION = 2

/** The record's tile: the brand's logo when the merchant is well known, else the category icon, else an orange "?". */
export function RecordIcon({ category, brand }: { category?: { icon: string | null; color: string | null }; brand?: string | null }) {
  const [failed, setFailed] = useState<string | null>(null)
  if (brand && failed !== brand) {
    return <span className="rec-ico logo"><img src={`${import.meta.env.VITE_API_URL}/api/logos/${brand}?v=${LOGO_VERSION}`} alt="" loading="lazy" onError={() => setFailed(brand)} /></span>
  }
  return category
    ? <span className="rec-ico"><Glyph icon={category.icon} color={category.color} /></span>
    : <span className="rec-ico gap"><Glyph icon={undefined} color="var(--ochre)" /></span>
}

/** Icon picker in the style of ColorField: a tile that opens a grid of the set. */
export function IconField({ label, value, color, onChange }: { label: string; value: string | null; color: string | null; onChange: (icon: string) => void }) {
  const anchor = useRef<HTMLButtonElement>(null)
  const { pop, hide } = usePopover(anchor)
  return (
    <>
      <button type="button" ref={anchor} className="rec-ico icon-btn" aria-label={label} aria-haspopup="dialog" onClick={() => pop.current?.showPopover()}>
        <Glyph icon={value} color={color} />
      </button>
      <div ref={pop} popover="auto" className="pop icon-grid" role="dialog" aria-label={label}>
        {Object.keys(ICONS).map((k) => (
          <button type="button" key={k} aria-label={k} aria-pressed={k === value} onClick={() => { onChange(k); hide(); anchor.current?.focus() }}>
            <Glyph icon={k} color={color} />
          </button>
        ))}
      </div>
    </>
  )
}

/** Interface icons, same grid and stroke as the category set. */
const UI = {
  search: '<circle cx="9" cy="9" r="5"/><path d="m13 13 3.5 3.5"/>',
  filter: '<path d="M3.5 6h13M6 10h8M8.5 14h3"/>',
  plus: '<path d="M10 4.5v11M4.5 10h11"/>',
  import: '<path d="M10 3.5v9M6.5 9 10 12.5 13.5 9"/><path d="M3.5 12.5v2a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-2"/>',
  close: '<path d="m5.5 5.5 9 9M14.5 5.5l-9 9"/>',
}
export function Icon({ name }: { name: keyof typeof UI }) {
  return <svg className="ui-icon" viewBox="0 0 20 20" aria-hidden="true" dangerouslySetInnerHTML={{ __html: UI[name] }} />
}
