import { fmtRange, givenPeriod, hasPrice, placeLabel, priceText, typeLabel } from '../lib/utils.js'

export default function ListingCard({ listing: l, active, onHover, onOpen }) {
  const photo = l.media?.find((m) => m.type === 'image')
  const video = l.media?.find((m) => m.type === 'video')
  const main = givenPeriod(l)
  const other = main === 'week' ? 'month' : 'week'
  return (
    <article
      className={`card ${active ? 'active' : ''}`}
      data-id={l.id}
      onMouseEnter={() => onHover(l.id)}
      onMouseLeave={() => onHover(null)}
      onClick={onOpen}
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && onOpen()}
    >
      <div className="card-photo">
        {photo ? <img src={photo.url} alt="" loading="lazy" /> : video ? <video src={video.url} muted playsInline preload="metadata" /> : (
          <div className="no-photo">{l.photos_in_post > 0 ? '📷 фото в пості' : l.type === 'flat' ? '🏢' : '🛏️'}</div>
        )}
      </div>
      {video && <span className="card-video">🎥</span>}
      <div className="card-body">
        <div className="tags">
          <span className={`tag tag-${l.type}`}>{typeLabel(l)}</span>
          {l.source === 'telegram' && <span className="tag tag-tg">з Telegram</span>}
        </div>
        <h3>{l.title}</h3>
        <div className="muted">{placeLabel(l)}</div>
        <div className="muted">📅 {fmtRange(l.available_from, l.available_to)}</div>
        <div className="card-price">
          <strong>{priceText(l, main)}</strong>
          {hasPrice(l) && <span className="muted small">{priceText(l, other)}</span>}
        </div>
      </div>
    </article>
  )
}
