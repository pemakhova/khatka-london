// Геокодування через безкоштовний postcodes.io (без ключа).
import { OUTCODE_RE, normalizePostcode } from './utils.js'

const API = 'https://api.postcodes.io'
const CACHE_KEY = 'khatka-geo-v1'
let cache = {}
try { cache = JSON.parse(localStorage.getItem(CACHE_KEY) || '{}') } catch { cache = {} }
const save = () => { try { localStorage.setItem(CACHE_KEY, JSON.stringify(cache)) } catch {} }

// Повертає { lat, lng, area, district } або null.
export async function geocode(raw) {
  const pc = normalizePostcode(raw)
  if (!pc) return null
  if (cache[pc] !== undefined) return cache[pc]
  let out = null
  try {
    if (OUTCODE_RE.test(pc)) {
      const r = await fetch(`${API}/outcodes/${encodeURIComponent(pc)}`)
      if (r.ok) {
        const { result: x } = await r.json()
        out = { lat: x.latitude, lng: x.longitude, area: x.admin_district?.[0] || null, district: x.outcode }
      }
    } else {
      const r = await fetch(`${API}/postcodes/${encodeURIComponent(pc)}`)
      if (r.ok) {
        const { result: x } = await r.json()
        out = { lat: x.latitude, lng: x.longitude, area: x.admin_ward || x.admin_district, district: x.outcode, borough: x.admin_district }
      } else if (r.status === 404) {
        // посткод не знайдено (наприклад, новий) → центр району
        return geocode(pc.split(' ')[0])
      }
    }
  } catch {
    return null // мережа: не кешуємо, спробуємо пізніше
  }
  cache[pc] = out
  save()
  return out
}

// Заповнює координати для оголошень, у яких їх немає (імпорт з Telegram).
export async function fillCoords(listings) {
  const need = [...new Set(listings.filter((l) => l.lat == null && l.geocode_postcode).map((l) => l.geocode_postcode))]
  const results = {}
  await Promise.all(need.map(async (pc) => { results[pc] = await geocode(pc) }))
  return listings.map((l) => {
    if (l.lat != null || !results[l.geocode_postcode]) return l
    const g = results[l.geocode_postcode]
    return { ...l, lat: g.lat, lng: g.lng }
  })
}
