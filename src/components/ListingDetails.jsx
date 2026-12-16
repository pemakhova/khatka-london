import { useEffect, useState } from 'react'
import { fetchListing } from '../lib/api.js'
import { fmtDate, fmtPhone, givenPeriod, placeLabel, priceText, telegramUrl, typeLabel, whatsappUrl } from '../lib/utils.js'

function Gallery({ media }) {
  const [i, setI] = useState(0)
  const imgs = media.filter((m) => m.type === 'image' || m.type === 'video')
  if (!imgs.length) return null
  const cur = imgs[i]
  return (
    <div className="gallery">
      {cur.type === 'video'
        ? <video key={cur.url} src={cur.url} controls playsInline preload="metadata" />
        : <img src={cur.url} alt="" />}
      {imgs.length > 1 && (
        <>
          <button className="g-prev" onClick={() => setI((i - 1 + imgs.length) % imgs.length)} aria-label="Попереднє фото">‹</button>
          <button className="g-next" onClick={() => setI((i + 1) % imgs.length)} aria-label="Наступне фото">›</button>
          <div className="g-count">{i + 1} / {imgs.length}</div>
        </>
      )}
    </div>
  )
}

export default function ListingDetails({ id, preloaded, onClose }) {
  const [l, setL] = useState(preloaded)
  const [state, setState] = useState(preloaded ? 'ok' : 'loading')
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    if (preloaded) { setL(preloaded); setState('ok'); return }
    fetchListing(id).then((x) => { setL(x); setState(x ? 'ok' : 'gone') }).catch(() => setState('gone'))
  }, [id, preloaded])

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const share = async () => {
    try { await navigator.clipboard.writeText(window.location.href); setCopied(true); setTimeout(() => setCopied(false), 2000) } catch {}
  }

  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <button className="modal-close" onClick={onClose} aria-label="Закрити">×</button>
        {state === 'loading' && <p>Завантаження…</p>}
        {state === 'gone' && <p>Оголошення вже неактуальне або його знято.</p>}
        {state === 'ok' && l && (
          <>
            <Gallery media={l.media || []} />
            {!(l.media || []).length && l.photos_in_post > 0 && l.source_url && (
              <a className="photo-placeholder" href={l.source_url} target="_blank" rel="noreferrer">
                📷 Фото ({l.photos_in_post}) — в оригінальному пості в Telegram →
              </a>
            )}
            <div className="tags">
              <span className={`tag tag-${l.type}`}>{typeLabel(l)}</span>
              {l.bills_included && <span className="tag">Рахунки включені</span>}
            </div>
            <h2>{l.title}</h2>
            <div className="muted">
              📍 {l.address && !l.location_approx ? `${l.address}, ${l.postcode || ''}` : placeLabel(l)}
              {l.location_approx && <span className="small"> (на карті — приблизно)</span>}
            </div>

            <div className="d-grid">
              <div>
                <div className="d-label">Доступно</div>
                <div className="d-val">{fmtDate(l.available_from)} – {fmtDate(l.available_to)}</div>
                {l.dates_assumed && <div className="small muted">дати уточнюйте в автора</div>}
              </div>
              <div>
                <div className="d-label">Ціна</div>
                <div className="d-val">{priceText(l, givenPeriod(l))}</div>
                {l.price_week != null && <div className="small muted">{priceText(l, givenPeriod(l) === 'week' ? 'month' : 'week')}</div>}
              </div>
              {l.deposit && (
                <div>
                  <div className="d-label">Депозит</div>
                  <div className="d-val">{l.deposit}</div>
                </div>
              )}
            </div>

            {l.description && <p className="desc">{l.description}</p>}

            <div className="contacts">
              <div className="d-label">Контакт{l.contact_name ? `: ${l.contact_name}` : ''}</div>
              <div className="contact-btns">
                {l.telegram && <a className="btn btn-tg" href={telegramUrl(l.telegram)} target="_blank" rel="noreferrer">Telegram</a>}
                {l.whatsapp && <a className="btn btn-wa" href={whatsappUrl(l.whatsapp)} target="_blank" rel="noreferrer">WhatsApp</a>}
                {l.phone && <a className="btn" href={`tel:${l.phone}`}>📞 {fmtPhone(l.phone)}</a>}
                {l.contact_via_post && !l.phone && !l.whatsapp && !l.telegram && l.source_url && (
                  <a className="btn btn-tg" href={l.source_url} target="_blank" rel="noreferrer">Написати автору в Telegram</a>
                )}
              </div>
              <p className="small muted">Ніколи не переказуйте депозит, не побачивши житло й договір.</p>
            </div>

            <div className="d-foot">
              {l.source === 'telegram' && l.source_url && (
                <a className="source" href={l.source_url} target="_blank" rel="noreferrer">
                  з Telegram-групи «Українці в Лондоні» →
                </a>
              )}
              <button className="link" onClick={share}>{copied ? 'Посилання скопійовано' : 'Поділитися'}</button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
