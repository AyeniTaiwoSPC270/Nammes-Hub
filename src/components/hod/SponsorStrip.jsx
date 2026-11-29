/**
 * Sponsors render only when there are some: an empty "Supported by" band reads as a missing section,
 * and a placeholder logo would be a claim about who supports the games.
 */
export default function SponsorStrip({ sponsors }) {
  if (!sponsors || sponsors.length === 0) return null

  return (
    <section className="border-t border-hairline pt-8">
      <h2 className="text-center text-xs font-bold uppercase tracking-[.08em] text-ink-muted">Supported by</h2>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-x-10 gap-y-5">
        {sponsors.map((sponsor) => {
          const content = sponsor.logo_url ? (
            <img
              src={sponsor.logo_url}
              alt={sponsor.name}
              loading="lazy"
              decoding="async"
              className="max-h-12 w-auto opacity-70 grayscale transition hover:opacity-100 hover:grayscale-0"
            />
          ) : (
            <span className="text-sm font-semibold uppercase tracking-[.06em] text-ink-muted">{sponsor.name}</span>
          )
          return sponsor.link_url ? (
            <a
              key={sponsor.id}
              href={sponsor.link_url}
              target="_blank"
              rel="noreferrer noopener"
              className="no-underline"
            >
              {content}
            </a>
          ) : (
            <span key={sponsor.id}>{content}</span>
          )
        })}
      </div>
    </section>
  )
}
