import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import Button from '../components/ui/Button'
import ErrorState from '../components/ui/ErrorState'
import Reveal from '../components/ui/Reveal'
import { SkeletonText } from '../components/ui/Skeleton'
import { useDocumentMeta } from '../lib/useDocumentMeta'
import { useToast } from '../lib/ToastContext'
import { copyLink, shareArticle, whatsappUrl } from '../lib/share'
import { WhatsAppIcon } from '../components/SocialIcons'
import {
  useOpportunitiesQuery,
  useOpportunitiesShareFlag,
  getOpportunity,
  opportunityPath,
} from '../data/opportunities'
import { deadlineLine, formatDeadline, isOpen, todayKey } from '../../api/_lib/opportunityDeadline.js'

const APPLY_CLASS =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-green-900 bg-green-900 px-7 py-3.5 text-base font-bold text-white no-underline transition-[background-color,transform] duration-150 ease-out hover:scale-[1.03] hover:opacity-90 active:scale-[0.98]'

const SHARE_CLASS =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-md border border-hairline bg-surface px-5 py-3 text-sm font-bold text-ink no-underline transition-colors hover:border-brand hover:text-brand'

/**
 * The phone's own share sheet where it exists, with WhatsApp and Copy link underneath.
 *
 * Same controls as a news article (src/lib/share.js), but a listing is one link with one purpose,
 * so the fallbacks are not a row of networks -- they are what is offered when the sheet cannot open.
 */
function OpportunityShare({ title, path }) {
  const toast = useToast()
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'
  const [showFallbacks, setShowFallbacks] = useState(!canNativeShare)

  async function handleNative() {
    const result = await shareArticle({ title, path })
    if (result.ok || result.reason === 'dismissed') return
    setShowFallbacks(true)
    if (result.reason === 'error') {
      toast.error('Could not open the share sheet — try WhatsApp or copy the link.')
    }
  }

  function handleWhatsApp() {
    window.open(whatsappUrl(title, path), '_blank', 'noopener,noreferrer')
  }

  async function handleCopy() {
    const copied = await copyLink(path)
    if (copied) toast.success('Link copied to clipboard.')
    else toast.error('Could not copy the link — copy it from the address bar.')
  }

  return (
    <div className="flex flex-wrap gap-2">
      {canNativeShare && (
        <button type="button" onClick={handleNative} className={SHARE_CLASS}>
          <span className="material-symbols-outlined text-lg" aria-hidden="true">
            share
          </span>
          Share
        </button>
      )}
      {showFallbacks && (
        <>
          <button type="button" onClick={handleWhatsApp} className={SHARE_CLASS}>
            <WhatsAppIcon className="h-4 w-4" />
            WhatsApp
          </button>
          <button type="button" onClick={handleCopy} className={SHARE_CLASS}>
            <span className="material-symbols-outlined text-lg" aria-hidden="true">
              link
            </span>
            Copy link
          </button>
        </>
      )}
    </div>
  )
}

/** An optional section: no heading and no container at all when the admin left it empty. */
function DetailSection({ heading, children }) {
  if (!String(children ?? '').trim()) return null
  return (
    <section className="mt-8">
      <h2 className="mb-2 text-sm font-bold uppercase tracking-[.05em] text-brand-orange">{heading}</h2>
      <div className="whitespace-pre-line text-base leading-relaxed text-ink">{children}</div>
    </section>
  )
}

function NotFound({ onRetry }) {
  return (
    <div className="mx-auto max-w-[720px] px-5 py-16 sm:px-6">
      <div className="flex flex-col items-center rounded-lg border border-hairline bg-surface p-10 text-center shadow-md">
        <span className="material-symbols-outlined mb-4 text-5xl text-brand" aria-hidden="true">
          work_off
        </span>
        <h1 className="mb-3 text-2xl font-bold text-ink-900">This opportunity isn&rsquo;t here</h1>
        <p className="mb-8 max-w-md text-ink-muted">
          The link may be old, or the listing may have been removed. Open opportunities are all on the
          Opportunities page.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Link to="/opportunities" className="no-underline">
            <Button variant="primary">Browse opportunities</Button>
          </Link>
          <Button variant="secondary" onClick={onRetry}>
            Try again
          </Button>
        </div>
      </div>
    </div>
  )
}

// A child component for the same reason NewsDetail has one: the page returns early while loading and
// again when the id matches nothing, and a hook after those returns would run on some renders only.
function OpportunityMeta({ post }) {
  const description =
    post.description ||
    post.eligibility ||
    `${post.org} · ${post.type} · applications close ${formatDeadline(post.deadline)}`
  useDocumentMeta({
    title: post.title,
    description,
    path: opportunityPath(post.id),
    image: post.image_url,
  })
  return null
}

export default function OpportunityDetail() {
  const { id } = useParams()
  const { data, isLoading, isError, refetch } = useOpportunitiesQuery()
  const shareEnabled = useOpportunitiesShareFlag()
  const today = todayKey()

  if (isError && !data) {
    return (
      <div className="mx-auto max-w-[1200px] px-5 py-12 sm:px-6">
        <ErrorState message="Couldn't load this opportunity right now." onRetry={refetch} />
      </div>
    )
  }

  if (isLoading) {
    return (
      <div className="mx-auto max-w-[900px] px-5 py-12 sm:px-6">
        <div className="h-4 w-40 animate-pulse rounded-sm bg-hairline" />
        <div className="mt-6 h-52 w-full animate-pulse rounded-lg bg-hairline" />
        <div className="mt-6 h-3 w-24 animate-pulse rounded-sm bg-hairline" />
        <div className="mt-3 h-8 w-3/4 animate-pulse rounded-sm bg-hairline" />
        <div className="mt-4 h-4 w-56 animate-pulse rounded-sm bg-hairline" />
        <div className="mt-8">
          <SkeletonText lines={4} />
        </div>
      </div>
    )
  }

  const post = getOpportunity(data ?? [], id)
  if (!post) return <NotFound onRetry={refetch} />

  const open = isOpen(post.deadline, today)
  const path = opportunityPath(post.id)

  return (
    <div className="mx-auto max-w-[900px] px-5 pb-16 pt-8 sm:px-6">
      <OpportunityMeta post={post} />

      <Link
        to="/opportunities"
        className="inline-flex items-center gap-1 py-2 text-sm font-semibold text-brand no-underline hover:text-orange-500 hover:underline"
      >
        <span className="material-symbols-outlined text-base" aria-hidden="true">
          arrow_back
        </span>
        All opportunities
      </Link>

      <article className="mt-4">
        {/* object-contain, not cover: a flyer's whole point is its text, and cropping a portrait
            poster to a wide band cuts the bottom of it off. */}
        {post.image_url && (
          <div className="mb-8 overflow-hidden rounded-lg border border-hairline bg-surface-low">
            <img
              src={post.image_url}
              alt={`${post.title} flyer`}
              className="mx-auto max-h-[560px] w-full object-contain"
            />
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-bold uppercase tracking-[.05em] text-brand-orange">{post.type}</span>
          {!open && (
            <span className="rounded-full border border-hairline bg-surface-low px-3 py-1 text-xs font-bold text-ink-muted">
              Closed
            </span>
          )}
        </div>

        <h1 className="mt-2 text-3xl font-bold leading-tight text-ink-900 sm:text-4xl">{post.title}</h1>
        <p className="mt-2 text-lg text-ink-muted">{post.org}</p>

        <div className="mt-4 flex items-center gap-2 text-sm font-semibold text-orange-600">
          <span className="material-symbols-outlined text-lg" aria-hidden="true">
            schedule
          </span>
          <time dateTime={post.deadline}>{deadlineLine(post.deadline, today)}</time>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          {open ? (
            <a href={post.link} target="_blank" rel="noopener noreferrer" className={APPLY_CLASS}>
              Apply
              <span className="material-symbols-outlined text-lg" aria-hidden="true">
                arrow_forward
              </span>
            </a>
          ) : (
            <p className="text-sm text-ink-muted">
              Applications for this opportunity have closed.
            </p>
          )}
          {shareEnabled && <OpportunityShare title={post.title} path={path} />}
        </div>

        <Reveal>
          <DetailSection heading="About this opportunity">{post.description}</DetailSection>
          <DetailSection heading="Who can apply">{post.eligibility}</DetailSection>
          <DetailSection heading="Documents needed">{post.documents}</DetailSection>
        </Reveal>
      </article>
    </div>
  )
}
