import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../lib/AuthContext'
import { useToast } from '../lib/ToastContext'
import { useMerchBookingMutation, useMerchFlag, useMerchItemQuery, merchImageUrl } from '../data/merch'
import { formatNaira, MAX_QUANTITY, validateBooking } from '../../api/_lib/merchRules'
import { formatMerchDate, merchAvailability } from '../lib/merchStatus'
import ShareMerchItem from '../components/merch/ShareMerchItem'
import Button from '../components/ui/Button'
import EmptyState from '../components/ui/EmptyState'
import ErrorState from '../components/ui/ErrorState'
import FormField from '../components/ui/FormField'

export default function MerchItem() {
  const { id } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { user } = useAuth()
  const toast = useToast()
  const enabled = useMerchFlag()
  const itemQuery = useMerchItemQuery(id)
  const booking = useMerchBookingMutation()

  const [variantId, setVariantId] = useState(null)
  const [quantity, setQuantity] = useState(1)
  const [fullName, setFullName] = useState(() => user?.user_metadata?.full_name ?? user?.user_metadata?.name ?? '')
  const [phone, setPhone] = useState('')

  if (!enabled) {
    return (
      <div className="mx-auto max-w-[1080px] px-5 py-12 sm:px-6">
        <EmptyState icon="storefront" title="Merch is switched off" description="The store is not open right now." />
      </div>
    )
  }

  if (itemQuery.isPending) {
    return (
      <div className="mx-auto max-w-[1080px] px-5 py-12 sm:px-6">
        <div className="h-5 w-32 animate-pulse rounded-sm bg-hairline" />
        <div className="mt-6 grid gap-8 lg:grid-cols-[1.1fr_0.9fr]">
          <div className="aspect-[4/3] animate-pulse rounded-lg bg-hairline" />
          <div className="flex flex-col gap-3">
            <div className="h-8 w-2/3 animate-pulse rounded-sm bg-hairline" />
            <div className="h-4 w-1/2 animate-pulse rounded-sm bg-hairline" />
            <div className="h-24 animate-pulse rounded-md bg-hairline" />
          </div>
        </div>
      </div>
    )
  }

  if (itemQuery.isError) {
    return (
      <div className="mx-auto max-w-[1080px] px-5 py-12 sm:px-6">
        <ErrorState message="This item could not be loaded." onRetry={() => itemQuery.refetch()} />
      </div>
    )
  }

  const item = itemQuery.data
  if (!item) {
    return (
      <div className="mx-auto max-w-[1080px] px-5 py-12 sm:px-6">
        <EmptyState
          icon="storefront"
          title="This item is not available"
          description="It may have been closed or removed. See what else is on sale."
        />
        <div className="mt-6 text-center">
          <Link to="/merch" className="font-semibold text-brand hover:underline">
            Back to merch
          </Link>
        </div>
      </div>
    )
  }

  const variants = item.merch_variants ?? []
  const selected =
    variants.find((variant) => variant.id === variantId) ??
    variants.find((variant) => variant.stock == null || variant.stock > 0) ??
    variants[0] ??
    null
  const availability = merchAvailability(item)
  const perPerson = item.max_per_person ? Number(item.max_per_person) : MAX_QUANTITY
  const stockCap = selected?.stock == null ? MAX_QUANTITY : Number(selected.stock)
  const maxQuantity = Math.max(1, Math.min(MAX_QUANTITY, perPerson, stockCap))
  const chosenQuantity = Math.min(quantity, maxQuantity)
  const images = (item.image_paths ?? []).map(merchImageUrl).filter(Boolean)
  const canBook = Boolean(user) && Boolean(selected) && !availability.soldOut && stockCap > 0

  const submit = (event) => {
    event.preventDefault()
    if (!selected) {
      toast.error('Choose a size or colour first.')
      return
    }
    const problem = validateBooking({
      quantity: chosenQuantity,
      fullName,
      phone,
      maxPerPerson: item.max_per_person,
    })
    if (problem) {
      toast.error(problem)
      return
    }
    booking.mutate(
      { itemId: item.id, variantId: selected.id, quantity: chosenQuantity, fullName, phone },
      {
        onSuccess: (order) => {
          toast.success(`Booked. Your order code is ${order.order_code}.`)
          navigate(`/merch/orders/${order.order_code}`)
        },
        onError: (error) => toast.error(error.message),
      },
    )
  }

  return (
    <div className="mx-auto max-w-[1080px] px-5 py-12 sm:px-6">
      <Link to="/merch" className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-muted hover:text-brand">
        <span className="material-symbols-outlined text-base" aria-hidden="true">
          arrow_back
        </span>
        All merch
      </Link>

      <div className="mt-5 grid gap-8 lg:grid-cols-[1.1fr_0.9fr]">
        <div>
          {images.length ? (
            <div className="overflow-hidden rounded-lg border border-hairline bg-surface-low">
              <img src={images[0]} alt="" className="aspect-[4/3] w-full object-cover" />
            </div>
          ) : (
            <div className="flex aspect-[4/3] items-center justify-center rounded-lg border border-hairline bg-surface-low text-ink-muted">
              <span className="material-symbols-outlined text-6xl" aria-hidden="true">
                storefront
              </span>
            </div>
          )}
          {images.length > 1 && (
            <div className="mt-3 grid grid-cols-4 gap-3">
              {images.slice(1, 5).map((src, index) => (
                <img
                  key={`${src}-${index}`}
                  src={src}
                  alt=""
                  className="aspect-square w-full rounded-md border border-hairline object-cover"
                />
              ))}
            </div>
          )}
        </div>

        <div>
          <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${availability.soldOut ? 'bg-danger-bg text-danger' : 'bg-surface-low text-ink-muted'}`}>
            {availability.label}
          </span>
          <h1 className="mt-3 text-3xl font-bold text-ink-900">{item.name}</h1>
          <p className="mt-2 font-mono text-xl font-bold text-brand-orange">{formatNaira(item.price_ngn)}</p>

          <ShareMerchItem item={item} />

          {item.description && (
            <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-ink-muted">{item.description}</p>
          )}

          {item.pickup_note && (
            <div className="mt-5 rounded-md border border-hairline bg-surface-low p-4">
              <p className="text-xs font-semibold uppercase tracking-[.08em] text-brand-orange">Pickup</p>
              <p className="mt-1 whitespace-pre-line text-sm text-ink">{item.pickup_note}</p>
            </div>
          )}

          <form onSubmit={submit} className="mt-6 flex flex-col gap-5">
            {variants.length > 0 && (
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-[.05em] text-brand-orange">Choose</p>
                <div className="flex flex-wrap gap-2">
                  {variants.map((variant) => {
                    const out = variant.stock != null && Number(variant.stock) <= 0
                    const active = selected?.id === variant.id
                    return (
                      <button
                        key={variant.id}
                        type="button"
                        disabled={out}
                        onClick={() => setVariantId(variant.id)}
                        aria-pressed={active}
                        className={`rounded-md border px-3 py-2 text-sm font-semibold transition-colors ${
                          active
                            ? 'border-brand bg-brand text-white'
                            : out
                              ? 'cursor-not-allowed border-hairline bg-surface-low text-ink-muted line-through'
                              : 'border-hairline bg-surface text-ink hover:border-brand'
                        }`}
                      >
                        {variant.label}
                        {variant.stock != null && (
                          <span className={`ml-2 text-xs font-normal ${active ? 'text-white/80' : 'text-ink-muted'}`}>
                            {out ? 'sold out' : `${variant.stock} left`}
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {selected && (
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-semibold uppercase tracking-[.05em] text-brand-orange">Quantity</span>
                <select
                  value={chosenQuantity}
                  onChange={(event) => setQuantity(Number(event.target.value))}
                  className="min-h-11 max-w-32 rounded-md border border-hairline bg-surface px-3 py-2.5 text-base text-ink focus:border-brand focus:outline-none"
                >
                  {Array.from({ length: maxQuantity }).map((_, index) => (
                    <option key={index + 1} value={index + 1}>
                      {index + 1}
                    </option>
                  ))}
                </select>
                {item.max_per_person && (
                  <span className="text-xs text-ink-muted">Limited to {item.max_per_person} per person.</span>
                )}
              </label>
            )}

            {user ? (
              <>
                <FormField
                  label="Full name"
                  value={fullName}
                  onChange={(event) => setFullName(event.target.value)}
                  placeholder="The name the order should be collected under"
                  autoComplete="name"
                  required
                />
                <FormField
                  label="Phone number"
                  type="tel"
                  inputMode="tel"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  placeholder="0803 123 4567"
                  helper="Used to find your order at the pickup table."
                  autoComplete="tel"
                  required
                />
                <Button type="submit" loading={booking.isPending} disabled={!canBook}>
                  {availability.soldOut ? 'Not available' : `Book for ${formatNaira(item.price_ngn * chosenQuantity)}`}
                </Button>
                <p className="text-xs text-ink-muted">
                  Booking reserves the item. Payment is by bank transfer to the NAMMES account shown on the next page.
                  {item.sale_mode === 'preorder' && item.preorder_closes_at
                    ? ` The pre-order closes on ${formatMerchDate(item.preorder_closes_at)}.`
                    : ''}
                </p>
              </>
            ) : (
              <div className="rounded-md border border-hairline bg-surface-low p-4">
                <p className="text-sm text-ink">Sign in to book this item.</p>
                <Link
                  to="/login"
                  state={{ from: { pathname: location.pathname } }}
                  className="mt-3 inline-flex min-h-10 items-center rounded-md bg-brand px-5 py-2 text-sm font-bold text-white no-underline hover:opacity-90"
                >
                  Sign in
                </Link>
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  )
}
