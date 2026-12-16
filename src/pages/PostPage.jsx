import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { createListing, uploadMedia } from '../lib/api.js'
import { MAX_PHOTOS, MAX_VIDEOS, VIDEO_SECONDS, prepareImage, prepareVideo } from '../lib/media.js'
import { geocode } from '../lib/geo.js'
import {
  addDays, estimatePrices, isValidPostcode, normalizePhone, normalizePostcode,
  normalizeTelegram, outcodeOf, todayLondon,
} from '../lib/utils.js'


const init = {
  type: 'room', room_size: '', title: '', postcode: '', show_address: false, address: '',
  available_from: todayLondon(), available_to: addDays(todayLondon(), 14),
  price: '', period: 'week', deposit: '', bills_included: false, description: '',
  contact_name: '', telegram: '', phone: '', whatsapp: '', wa_same: false,
}

function Field({ label, hint, error, children, required }) {
  return (
    <div className={`field ${error ? 'has-err' : ''}`}>
      <label>{label}{required && <span className="req"> *</span>}</label>
      {children}
      {hint && !error && <div className="hint">{hint}</div>}
      {error && <div className="err">{error}</div>}
    </div>
  )
}

export default function PostPage() {
  const [f, setF] = useState(init)
  const [photos, setPhotos] = useState([]) // { file, preview }
  const [errors, setErrors] = useState({})
  const [askNoPrice, setAskNoPrice] = useState(false)
  const [busy, setBusy] = useState('')
  const [done, setDone] = useState(null)
  const [copied, setCopied] = useState(false)
  const fileRef = useRef(null)
  const set = (patch) => setF((x) => ({ ...x, ...patch }))
  const on = (k) => (e) => set({ [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  const [mediaMsg, setMediaMsg] = useState('')
  const addFiles = (fileList) => {
    const files = [...fileList] // копія: input очищається одразу після вибору
    setMediaMsg('')
    setPhotos((cur) => {
      const next = [...cur]
      for (const file of files) {
        const isVideo = file.type.startsWith('video/')
        if (!isVideo && !file.type.startsWith('image/')) continue
        const count = next.filter((x) => x.isVideo === isVideo).length
        if (isVideo && count >= MAX_VIDEOS) { setMediaMsg(`Можна додати до ${MAX_VIDEOS} відео`); continue }
        if (!isVideo && count >= MAX_PHOTOS) { setMediaMsg(`Можна додати до ${MAX_PHOTOS} фото`); continue }
        next.push({ file, isVideo, preview: URL.createObjectURL(file) })
      }
      return next
    })
  }

  function validate() {
    const e = {}
    if (f.type === 'room' && !f.room_size) e.room_size = 'Оберіть Single або Double'
    if (f.title.trim().length < 5) e.title = 'Напишіть короткий заголовок, напр. «Double кімната біля Stratford»'
    const pc = normalizePostcode(f.postcode)
    if (!pc) e.postcode = 'Вкажіть посткод або хоча б район (напр. E16)'
    else if (!isValidPostcode(pc)) e.postcode = 'Схоже, посткод з помилкою. Приклад: E16 2HT або E16'
    if (f.show_address && !f.address.trim()) e.address = 'Вкажіть адресу або зніміть галочку'
    if (f.show_address && pc && !pc.includes(' ')) e.postcode = 'Для точної адреси потрібен повний посткод, напр. E16 2HT'
    if (!f.available_from) e.available_from = 'Вкажіть дату'
    else if (f.available_from < addDays(todayLondon(), -1)) e.available_from = 'Дата вже минула'
    if (!f.available_to) e.available_to = 'Вкажіть дату'
    else if (f.available_to < f.available_from) e.available_to = 'Дата «до» раніше за дату «з»'
    if (f.price && !(Number(f.price) > 0)) e.price = 'Ціна має бути числом'
    if (!f.contact_name.trim()) e.contact_name = 'Як до вас звертатися?'
    if (!f.telegram.trim() && !f.phone.trim() && !f.whatsapp.trim() && !(f.wa_same && f.phone.trim()))
      e.contacts = 'Вкажіть хоча б один контакт: Telegram, телефон або WhatsApp'
    return e
  }

  async function submit(ev, allowNoPrice = false) {
    ev?.preventDefault()
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length) {
      setTimeout(() => document.querySelector('.has-err, .err-box')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 0)
      return
    }
    if (!f.price && !allowNoPrice) { setAskNoPrice(true); return }
    setAskNoPrice(false)

    try {
      setBusy('Шукаю посткод на карті…')
      const pc = normalizePostcode(f.postcode)
      const exact = f.show_address
      const geoKey = exact ? pc : outcodeOf(pc)
      const g = await geocode(geoKey)
      if (!g) {
        setBusy('')
        setErrors({ postcode: 'Не вдалося знайти цей посткод. Перевірте його.' })
        return
      }
      const prepared = []
      for (const p of photos) {
        if (p.isVideo) {
          setBusy(`Готую відео (до ${VIDEO_SECONDS} с)…`)
          try { prepared.push(await prepareVideo(p.file)) } catch (err) {
            setBusy(''); setErrors({ media: err.message }); return
          }
        } else {
          setBusy('Стискаю фото…')
          prepared.push(await prepareImage(p.file))
        }
      }
      if (prepared.length) setBusy('Завантажую фото й відео…')
      const media = await uploadMedia(prepared)
      setBusy('Публікую…')
      const phone = normalizePhone(f.phone)
      const payload = {
        type: f.type,
        room_size: f.type === 'room' ? f.room_size : null,
        title: f.title.trim(),
        description: f.description.trim() || null,
        address: exact ? f.address.trim() : null,
        postcode: exact ? pc : null,
        postcode_district: g.district || outcodeOf(pc),
        geocode_postcode: geoKey,
        area: g.area || null,
        lat: g.lat, lng: g.lng,
        location_approx: !exact,
        available_from: f.available_from,
        available_to: f.available_to,
        ...estimatePrices(f.price, f.period),
        deposit: f.deposit.trim() ? (/^\d+$/.test(f.deposit.trim()) ? `£${f.deposit.trim()}` : f.deposit.trim()) : null,
        bills_included: f.bills_included || null,
        contact_name: f.contact_name.trim(),
        telegram: normalizeTelegram(f.telegram) || null,
        phone: phone || null,
        whatsapp: (f.wa_same ? phone : normalizePhone(f.whatsapp)) || null,
        media,
      }
      const res = await createListing(payload)
      setDone(res)
      window.scrollTo(0, 0)
    } catch (err) {
      setErrors({ submit: 'Не вдалося опублікувати: ' + (err.message || 'помилка мережі') })
    } finally {
      setBusy('')
    }
  }

  if (done) {
    const manageUrl = `${window.location.origin}/manage/${done.token}`
    return (
      <div className="page narrow-page">
        <div className="success">
          <h2>🎉 Оголошення опубліковано!</h2>
          <p><Link to={`/listing/${done.id}`}>Подивитися оголошення на карті →</Link></p>
          <div className="manage-box">
            <strong>Збережіть це посилання.</strong> Тільки через нього можна змінити дати й ціну або зняти оголошення.
            <div className="copy-row">
              <input readOnly value={manageUrl} onFocus={(e) => e.target.select()} />
              <button className="btn btn-primary" onClick={async () => { await navigator.clipboard.writeText(manageUrl); setCopied(true) }}>
                {copied ? 'Скопійовано ✓' : 'Скопіювати'}
              </button>
            </div>
            <div className="hint">Порада: надішліть його собі в «Збережені» в Telegram.</div>
          </div>
          <p className="small muted">Оголошення автоматично зникне з сайту після {f.available_to.split('-').reverse().join('.')}.</p>
        </div>
      </div>
    )
  }

  const est = estimatePrices(f.price, f.period)

  return (
    <div className="page narrow-page">
      <h1>Розмістити житло</h1>
      <p className="muted">Без реєстрації. Займе 2 хвилини. Поля з * обов'язкові.</p>
      <form onSubmit={submit} noValidate>
        <Field label="Що здаєте" required>
          <div className="seg big">
            <button type="button" className={f.type === 'room' ? 'on' : ''} onClick={() => set({ type: 'room' })}>Кімнату</button>
            <button type="button" className={f.type === 'flat' ? 'on' : ''} onClick={() => set({ type: 'flat', room_size: '' })}>Квартиру цілком</button>
          </div>
        </Field>

        {f.type === 'room' && (
          <Field label="Розмір кімнати" required error={errors.room_size} hint="Single — ліжко на одного, Double — двоспальне ліжко">
            <div className="seg big">
              <button type="button" className={f.room_size === 'single' ? 'on' : ''} onClick={() => set({ room_size: 'single' })}>Single</button>
              <button type="button" className={f.room_size === 'double' ? 'on' : ''} onClick={() => set({ room_size: 'double' })}>Double</button>
            </div>
          </Field>
        )}

        <Field label="Заголовок" required error={errors.title}>
          <input maxLength={80} value={f.title} onChange={on('title')} placeholder="Напр. Світла double кімната біля Stratford" />
        </Field>

        <div className="price-block">
          <Field label="Ціна" error={errors.price} hint={
            est.price_week ? `≈ £${f.period === 'week' ? est.price_month : est.price_week} на ${f.period === 'week' ? 'місяць' : 'тиждень'}` :
            'Оголошення з ціною знаходять у рази частіше'
          }>
            <div className="row">
              <span className="prefix">£</span>
              <input type="number" min="1" inputMode="numeric" value={f.price} onChange={on('price')} placeholder="напр. 180" className="grow" />
              <div className="seg">
                <button type="button" className={f.period === 'week' ? 'on' : ''} onClick={() => set({ period: 'week' })}>за тиждень</button>
                <button type="button" className={f.period === 'month' ? 'on' : ''} onClick={() => set({ period: 'month' })}>за місяць</button>
              </div>
            </div>
          </Field>
          <div className="row gap">
            <Field label="Депозит">
              <input value={f.deposit} onChange={on('deposit')} placeholder="напр. 500 або «2 тижні»" />
            </Field>
            <label className="f-check pad-top">
              <input type="checkbox" checked={f.bills_included} onChange={on('bills_included')} /> Рахунки включені
            </label>
          </div>
        </div>

        <Field label="Посткод" required error={errors.postcode} hint="Повний (E16 2HT) або тільки район (E16). На карті покажемо лише район.">
          <input value={f.postcode} onChange={on('postcode')} onBlur={() => set({ postcode: normalizePostcode(f.postcode) })} placeholder="E16 2HT" autoCapitalize="characters" />
        </Field>
        <label className="f-check">
          <input type="checkbox" checked={f.show_address} onChange={on('show_address')} /> Показувати точну адресу
        </label>
        {f.show_address && (
          <Field label="Адреса" required error={errors.address}>
            <input value={f.address} onChange={on('address')} placeholder="напр. 12 Victoria Road" />
          </Field>
        )}

        <div className="row gap">
          <Field label="Доступно з" required error={errors.available_from}>
            <input type="date" value={f.available_from} min={todayLondon()} onChange={on('available_from')} />
          </Field>
          <Field label="Доступно до" required error={errors.available_to}>
            <input type="date" value={f.available_to} min={f.available_from} onChange={on('available_to')} />
          </Field>
        </div>

        <Field label="Опис" hint="Хто живе поруч, що поруч, транспорт, умови">
          <textarea rows={5} maxLength={3000} value={f.description} onChange={on('description')} />
        </Field>

        <Field label="Фото й відео" error={errors.media || mediaMsg} hint={`До ${MAX_PHOTOS} фото і ${MAX_VIDEOS} відео. Відео довше ${VIDEO_SECONDS} с обріжемо до перших ${VIDEO_SECONDS} с.`}>
          <div
            className="drop"
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files) }}
          >
            📷 🎥 Перетягніть фото чи відео сюди або натисніть, щоб обрати
            <input ref={fileRef} type="file" accept="image/*,video/*" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = '' }} />
          </div>
          {photos.length > 0 && (
            <div className="thumbs">
              {photos.map((p, i) => (
                <div className="thumb" key={p.preview}>
                  {p.isVideo ? <video src={p.preview} muted playsInline preload="metadata" /> : <img src={p.preview} alt="" />}
                  {p.isVideo && <span className="thumb-badge">🎥</span>}
                  <button type="button" onClick={() => setPhotos(photos.filter((_, j) => j !== i))} aria-label="Видалити">×</button>
                </div>
              ))}
            </div>
          )}
        </Field>

        <h3>Контакти</h3>
        <Field label="Ваше ім'я (як до вас звертатися)" required error={errors.contact_name}>
          <input value={f.contact_name} onChange={on('contact_name')} placeholder="напр. Сергій" />
        </Field>
        {errors.contacts && <div className="err-box">{errors.contacts}</div>}
        <div className="row gap wrap">
          <Field label="Telegram"><input value={f.telegram} onChange={on('telegram')} placeholder="@username" /></Field>
          <Field label="Телефон"><input type="tel" value={f.phone} onChange={on('phone')} placeholder="07…" /></Field>
        </div>
        <label className="f-check">
          <input type="checkbox" checked={f.wa_same} onChange={on('wa_same')} /> WhatsApp на цьому ж номері
        </label>
        {!f.wa_same && (
          <Field label="WhatsApp"><input type="tel" value={f.whatsapp} onChange={on('whatsapp')} placeholder="07…" /></Field>
        )}

        {errors.submit && <div className="err-box">{errors.submit}</div>}

        {askNoPrice ? (
          <div className="warn-box">
            <strong>Ви не вказали ціну.</strong> Люди фільтрують за бюджетом, тож без ціни оголошення побачать рідше.
            <div className="row gap">
              <button type="button" className="btn btn-primary" onClick={() => { setAskNoPrice(false); document.querySelector('.price-block input')?.focus() }}>
                Додати ціну
              </button>
              <button type="button" className="btn" onClick={() => submit(null, true)}>Опублікувати без ціни</button>
            </div>
          </div>
        ) : (
          <button className="btn btn-primary btn-big" disabled={!!busy}>{busy || 'Опублікувати'}</button>
        )}
      </form>
    </div>
  )
}
