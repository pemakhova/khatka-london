import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getByToken, removeListing, updateListing } from '../lib/api.js'
import { estimatePrices, fmtRange, placeLabel, typeLabel } from '../lib/utils.js'

export default function ManagePage() {
  const { token } = useParams()
  const [l, setL] = useState(undefined)
  const [form, setForm] = useState(null)
  const [msg, setMsg] = useState('')
  const [confirmRemove, setConfirmRemove] = useState(false)

  useEffect(() => {
    getByToken(token).then((x) => {
      setL(x)
      if (x) {
        const period = x.price_estimated === 'week' ? 'month' : 'week'
        setForm({
          available_from: x.available_from,
          available_to: x.available_to,
          period,
          price: (period === 'week' ? x.price_week : x.price_month) ?? '',
        })
      }
    }).catch(() => setL(null))
  }, [token])

  if (l === undefined) return <div className="page narrow-page">Завантаження…</div>
  if (l === null) return (
    <div className="page narrow-page">
      <h2>Оголошення не знайдено</h2>
      <p>Можливо, його вже знято або термін минув. Перевірте посилання.</p>
      <Link to="/">На головну</Link>
    </div>
  )

  const save = async (e) => {
    e.preventDefault()
    if (form.available_to < form.available_from) { setMsg('Дата «до» раніше за дату «з»'); return }
    const patch = { available_from: form.available_from, available_to: form.available_to, ...estimatePrices(form.price, form.period) }
    await updateListing(token, patch)
    setL({ ...l, ...patch })
    setMsg('Збережено ✓')
  }

  const remove = async () => {
    await removeListing(token)
    setL(null)
  }

  return (
    <div className="page narrow-page">
      <h1>Моє оголошення</h1>
      <div className="manage-summary">
        <span className={`tag tag-${l.type}`}>{typeLabel(l)}</span>
        <h3>{l.title}</h3>
        <div className="muted">{placeLabel(l)} · {fmtRange(l.available_from, l.available_to)}</div>
        <Link to={`/listing/${l.id}`}>Подивитися на сайті →</Link>
      </div>

      <form onSubmit={save}>
        <h3>Змінити дати й ціну</h3>
        <div className="row gap">
          <div className="field"><label>Доступно з</label>
            <input type="date" value={form.available_from} onChange={(e) => setForm({ ...form, available_from: e.target.value })} /></div>
          <div className="field"><label>Доступно до</label>
            <input type="date" value={form.available_to} onChange={(e) => setForm({ ...form, available_to: e.target.value })} /></div>
        </div>
        <div className="field"><label>Ціна, £</label>
          <div className="row">
            <input type="number" min="1" className="grow" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
            <div className="seg">
              <button type="button" className={form.period === 'week' ? 'on' : ''} onClick={() => setForm({ ...form, period: 'week' })}>за тиждень</button>
              <button type="button" className={form.period === 'month' ? 'on' : ''} onClick={() => setForm({ ...form, period: 'month' })}>за місяць</button>
            </div>
          </div>
        </div>
        <button className="btn btn-primary">Зберегти</button> <span className="muted">{msg}</span>
      </form>

      <div className="danger">
        <h3>Житло вже здали?</h3>
        {confirmRemove ? (
          <div className="row gap">
            <span>Точно зняти? Повернути не вийде.</span>
            <button className="btn btn-danger" onClick={remove}>Так, зняти</button>
            <button className="btn" onClick={() => setConfirmRemove(false)}>Ні</button>
          </div>
        ) : (
          <button className="btn btn-danger" onClick={() => setConfirmRemove(true)}>Зняти оголошення</button>
        )}
      </div>
    </div>
  )
}
