import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { fetchListings } from '../lib/api.js'
import { fillCoords } from '../lib/geo.js'
import { hasPrice, plural } from '../lib/utils.js'
import Filters, { emptyFilters } from '../components/Filters.jsx'
import ListingCard from '../components/ListingCard.jsx'
import MapView from '../components/MapView.jsx'
import ListingDetails from '../components/ListingDetails.jsx'

function applyFilters(list, f) {
  const q = f.area.trim().toLowerCase()
  const budget = Number(f.budget) || 0
  return list.filter((l) => {
    if (f.type !== 'all' && l.type !== f.type) return false
    if (f.roomSize !== 'any' && l.room_size !== f.roomSize) return false
    if (f.checkIn && l.available_from > f.checkIn) return false
    if (f.checkOut && l.available_to < f.checkOut) return false
    if (f.withPriceOnly && !hasPrice(l)) return false
    if (budget) {
      const p = f.period === 'week' ? l.price_week : l.price_month
      if (p != null && p > budget) return false
    }
    if (q) {
      const hay = [l.area, l.postcode_district, l.title].filter(Boolean).join(' ').toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })
}

function sortList(list, sort, period) {
  const key = period === 'week' ? 'price_week' : 'price_month'
  const arr = [...list]
  if (sort === 'cheap') arr.sort((a, b) => (a[key] ?? 1e9) - (b[key] ?? 1e9))
  else if (sort === 'soon') arr.sort((a, b) => a.available_from.localeCompare(b.available_from))
  else arr.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
  return arr
}

export default function SearchPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [all, setAll] = useState(null)
  const [error, setError] = useState('')
  const [filters, setFilters] = useState(emptyFilters)
  const [sort, setSort] = useState('new')
  const [activeId, setActiveId] = useState(null)
  const [mobileView, setMobileView] = useState('list')
  const listRef = useRef(null)

  useEffect(() => {
    let alive = true
    fetchListings()
      .then(async (data) => {
        if (!alive) return
        setAll(data)
        const withCoords = await fillCoords(data)
        if (alive) setAll(withCoords)
      })
      .catch((e) => alive && setError(e.message || 'Не вдалося завантажити оголошення'))
    return () => { alive = false }
  }, [])

  const results = useMemo(
    () => (all ? sortList(applyFilters(all, filters), sort, filters.period) : []),
    [all, filters, sort]
  )

  const openListing = (lid) => {
    setActiveId(lid)
    navigate(`/listing/${lid}`)
    const el = listRef.current?.querySelector(`[data-id="${lid}"]`)
    el?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }

  const selected = id ? all?.find((l) => l.id === id) : null

  return (
    <div className="search">
      <Filters value={filters} onChange={setFilters} />
      <div className="mobile-toggle">
        <button className={mobileView === 'list' ? 'on' : ''} onClick={() => setMobileView('list')}>Список</button>
        <button className={mobileView === 'map' ? 'on' : ''} onClick={() => setMobileView('map')}>Карта</button>
      </div>
      <div className={`split show-${mobileView}`}>
        <section className="list-pane" ref={listRef}>
          <div className="list-head">
            <strong>{all ? `${results.length} ${plural(results.length, 'оголошення', 'оголошення', 'оголошень')}` : 'Завантаження…'}</strong>
            <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Сортування">
              <option value="new">Спершу нові</option>
              <option value="cheap">Спершу дешевші</option>
              <option value="soon">Найближчий заїзд</option>
            </select>
          </div>
          {error && <div className="error">{error}</div>}
          {all && results.length === 0 && (
            <div className="empty">
              Нічого не знайдено. Спробуйте змінити дати чи бюджет.
              <button className="link" onClick={() => setFilters(emptyFilters)}>Скинути фільтри</button>
            </div>
          )}
          {results.map((l) => (
            <ListingCard
              key={l.id}
              listing={l}
              active={l.id === activeId}
              onHover={setActiveId}
              onOpen={() => openListing(l.id)}
            />
          ))}
        </section>
        <section className="map-pane">
          <MapView listings={results} activeId={activeId} onSelect={openListing} />
        </section>
      </div>
      {id && (
        <ListingDetails
          id={id}
          preloaded={selected}
          onClose={() => navigate('/')}
        />
      )}
    </div>
  )
}
