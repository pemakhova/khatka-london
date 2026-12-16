export const emptyFilters = {
  type: 'all',
  roomSize: 'any',
  checkIn: '',
  checkOut: '',
  budget: '',
  period: 'week',
  area: '',
  withPriceOnly: false,
}

function Seg({ options, value, onChange }) {
  return (
    <div className="seg">
      {options.map(([v, label]) => (
        <button key={v} type="button" className={value === v ? 'on' : ''} onClick={() => onChange(v)}>
          {label}
        </button>
      ))}
    </div>
  )
}

export default function Filters({ value: f, onChange }) {
  const set = (patch) => onChange({ ...f, ...patch })
  const dirty = JSON.stringify(f) !== JSON.stringify({ ...emptyFilters, period: f.period })
  return (
    <div className="filters">
      <div className="f-group">
        <label>Тип</label>
        <Seg
          value={f.type}
          onChange={(type) => set({ type, roomSize: type === 'room' ? f.roomSize : 'any' })}
          options={[['all', 'Усе'], ['room', 'Кімната'], ['flat', 'Квартира']]}
        />
      </div>
      <div className="f-group">
        <label>Кімната</label>
        <Seg
          value={f.roomSize}
          onChange={(roomSize) => set({ roomSize, type: roomSize === 'any' ? f.type : 'room' })}
          options={[['any', 'Будь-яка'], ['single', 'Single'], ['double', 'Double']]}
        />
      </div>
      <div className="f-group">
        <label>Заїзд</label>
        <input type="date" value={f.checkIn} onChange={(e) => set({ checkIn: e.target.value })} />
      </div>
      <div className="f-group">
        <label>Виїзд</label>
        <input type="date" value={f.checkOut} min={f.checkIn || undefined} onChange={(e) => set({ checkOut: e.target.value })} />
      </div>
      <div className="f-group">
        <label>Бюджет до, £</label>
        <div className="row">
          <input
            type="number" min="0" inputMode="numeric" className="narrow"
            placeholder={f.period === 'week' ? 'напр. 200' : 'напр. 900'}
            value={f.budget} onChange={(e) => set({ budget: e.target.value })}
          />
          <Seg value={f.period} onChange={(period) => set({ period, budget: '' })} options={[['week', 'за тиждень'], ['month', 'за місяць']]} />
        </div>
      </div>
      <div className="f-group">
        <label>Район або посткод</label>
        <input type="search" placeholder="напр. Ilford, E16" value={f.area} onChange={(e) => set({ area: e.target.value })} />
      </div>
      <label className="f-check">
        <input type="checkbox" checked={f.withPriceOnly} onChange={(e) => set({ withPriceOnly: e.target.checked })} />
        Тільки з ціною
      </label>
      {dirty && (
        <button className="link" type="button" onClick={() => onChange({ ...emptyFilters, period: f.period })}>
          Скинути
        </button>
      )}
    </div>
  )
}
