import EmptyState from '../../../../components/ui/EmptyState'

export function Panel({ title, description, actions, children, className = '' }) {
  return (
    <section className={['rounded-lg border border-hairline bg-surface p-5 shadow-md', className].join(' ')}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold text-ink-900">{title}</h2>
          {description && <p className="mt-1 max-w-2xl text-sm text-ink-muted">{description}</p>}
        </div>
        {actions}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  )
}

const noticeTones = {
  info: 'border-hairline bg-surface-low text-ink-muted',
  warning: 'border-warning/30 bg-warning-bg text-warning',
  danger: 'border-danger/30 bg-danger-bg text-danger',
  success: 'border-success/30 bg-success-bg text-success',
}

export function Notice({ tone = 'info', children }) {
  return (
    <div className={['rounded-md border px-4 py-3 text-sm', noticeTones[tone] ?? noticeTones.info].join(' ')}>
      {children}
    </div>
  )
}

export function SaveState({ error, message }) {
  if (!error && !message) return null
  return (
    <p role="status" className={['text-sm', error ? 'text-danger' : 'text-success'].join(' ')}>
      {error || message}
    </p>
  )
}

export function SportPicker({ sports, value, onChange, label = 'Sport' }) {
  if (sports.length === 0) {
    return <Notice>Add a sport on the Sports tab first.</Notice>
  }
  return (
    <label className="flex max-w-sm flex-col gap-1.5 font-body">
      <span className="text-xs font-semibold uppercase tracking-[.05em] text-brand-orange">{label}</span>
      <select
        value={value ?? ''}
        onChange={(event) => onChange(event.target.value)}
        className="min-h-11 rounded-md border border-hairline bg-surface px-3 py-2.5 text-base text-ink"
      >
        {sports.map((sport) => (
          <option key={sport.id} value={sport.id}>
            {sport.name}
          </option>
        ))}
      </select>
    </label>
  )
}

export function AdminEmpty({ title, description, icon = 'trophy' }) {
  return <EmptyState icon={icon} title={title} description={description} />
}

/** A small yes/no toggle that reads as a choice, not a checkbox lost in a form. */
export function Segmented({ options, value, onChange, label }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-semibold uppercase tracking-[.05em] text-brand-orange">{label}</span>
      <div role="group" aria-label={label} className="flex flex-wrap gap-1 rounded-md bg-surface-low p-1">
        {options.map((option) => {
          const active = option.value === value
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(option.value)}
              className={[
                'min-h-9 rounded-sm px-3 py-1.5 text-sm font-semibold transition-colors',
                active ? 'bg-brand text-white' : 'text-ink-muted hover:text-ink-900',
              ].join(' ')}
            >
              {option.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
