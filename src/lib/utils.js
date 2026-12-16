// Дрібні допоміжні функції: ціни, дати, контакти, посткоди.

export const todayLondon = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(new Date())

export const addDays = (iso, n) => {
  const d = new Date(iso + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}

const dFmt = new Intl.DateTimeFormat('uk-UA', { day: 'numeric', month: 'short', timeZone: 'UTC' })
export const fmtDate = (iso) => (iso ? dFmt.format(new Date(iso + 'T00:00:00Z')) : '')
export const fmtRange = (a, b) => `${fmtDate(a)} – ${fmtDate(b)}`

// Друга ціна рахується автоматично: місяць = тиждень × 52 / 12.
export function estimatePrices(amount, period) {
  const n = Number(amount)
  if (!n || n <= 0) return { price_week: null, price_month: null, price_estimated: null }
  if (period === 'week')
    return { price_week: Math.round(n), price_month: Math.round((n * 52) / 12 / 10) * 10, price_estimated: 'month' }
  return { price_week: Math.round((n * 12) / 52 / 5) * 5, price_month: Math.round(n), price_estimated: 'week' }
}

export const hasPrice = (l) => l.price_week != null || l.price_month != null

export function priceText(l, period, { short = false } = {}) {
  const v = period === 'week' ? l.price_week : l.price_month
  if (v == null) return short ? '£?' : 'Ціна за запитом'
  const approx = l.price_estimated === period ? '≈' : ''
  const unit = short ? '' : period === 'week' ? ' / тиждень' : ' / місяць'
  return `${approx}£${v.toLocaleString('en-GB')}${unit}`
}

// Період, який вказав автор (другий рахується автоматично).
export const givenPeriod = (l) => (l.price_estimated === 'week' ? 'month' : 'week')

// Підпис на маркері карти: ціна так, як її дав автор, напр. «£170/тиж» або «£1000/міс».
export function pinLabel(l) {
  if (!hasPrice(l)) return '£?'
  const p = givenPeriod(l)
  const v = p === 'week' ? l.price_week : l.price_month
  return `£${v.toLocaleString('en-GB')}/${p === 'week' ? 'тиж' : 'міс'}`
}

export const typeLabel = (l) =>
  l.type === 'flat' ? 'Квартира' : l.room_size ? `Кімната ${l.room_size === 'single' ? 'Single' : 'Double'}` : 'Кімната'

export const placeLabel = (l) => [l.area, l.postcode_district].filter(Boolean).join(' · ')

// UK посткоди
export const POSTCODE_RE = /^[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}$/i
export const OUTCODE_RE = /^[A-Z]{1,2}\d[A-Z\d]?$/i

export function normalizePostcode(raw) {
  const s = (raw || '').toUpperCase().replace(/\s+/g, '')
  if (!s) return ''
  if (OUTCODE_RE.test(s)) return s
  if (s.length >= 5) return `${s.slice(0, -3)} ${s.slice(-3)}`
  return s
}
export const isValidPostcode = (pc) => POSTCODE_RE.test(pc) || OUTCODE_RE.test(pc)
export const outcodeOf = (pc) => normalizePostcode(pc).split(' ')[0]

export function normalizePhone(raw) {
  let v = (raw || '').replace(/[^\d+]/g, '')
  if (!v) return ''
  if (v.startsWith('00')) v = '+' + v.slice(2)
  if (v.startsWith('07')) v = '+44' + v.slice(1)
  if (v.startsWith('44')) v = '+' + v
  return v
}

export function normalizeTelegram(raw) {
  const v = (raw || '').trim().replace(/^https?:\/\/t\.me\//i, '')
  if (!v) return ''
  if (/^\+?[\d\s()-]{10,}$/.test(v)) return normalizePhone(v)
  return '@' + v.replace(/^@/, '')
}

export const telegramUrl = (t) => `https://t.me/${t.startsWith('@') ? t.slice(1) : t}`
export const whatsappUrl = (p) => `https://wa.me/${p.replace(/\D/g, '')}`

// Стабільний «зсув» маркера для приблизних локацій, щоб не показувати точний будинок
// і щоб маркери одного району не злипалися в одну точку.
export function jitter(id, lat, lng) {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) | 0
  const a = ((h >>> 0) % 360) * (Math.PI / 180)
  const r = 0.004 + (((h >>> 9) % 100) / 100) * 0.008
  return [lat + Math.sin(a) * r * 0.62, lng + Math.cos(a) * r]
}

export const fmtPhone = (p) => {
  const m = /^\+44(\d{4})(\d{6})$/.exec(p || '')
  return m ? `0${m[1]} ${m[2]}` : p
}

export function plural(n, one, few, many) {
  const a = n % 10, b = n % 100
  if (a === 1 && b !== 11) return one
  if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return few
  return many
}
