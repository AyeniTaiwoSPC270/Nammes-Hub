import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  useMerchAdminItemsQuery,
  saveMerchItem,
  deleteMerchItem,
  uploadMerchImage,
  removeMerchImages,
  invalidateMerch,
  merchImageUrl,
} from '../../../data/merch'
import { formatNaira } from '../../../../api/_lib/merchRules'
import { useToast } from '../../../lib/ToastContext'
import Button from '../../../components/ui/Button'
import EmptyState from '../../../components/ui/EmptyState'
import ErrorState from '../../../components/ui/ErrorState'
import FormField from '../../../components/ui/FormField'
import { SkeletonTable } from '../../../components/ui/Skeleton'
import { matchesAdminQuery, useAdminQueryFilter } from '../../../lib/useAdminQueryFilter'

const STATUS_CLASS = {
  draft: 'bg-surface-low text-ink-muted',
  live: 'bg-success-bg text-success',
  closed: 'bg-danger-bg text-danger',
}

function newFolder() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

function blankItem() {
  return {
    id: null,
    name: '',
    description: '',
    image_paths: [],
    sale_mode: 'preorder',
    price_ngn: '',
    preorder_closes_at: '',
    max_per_person: '',
    unpaid_expiry_days: 7,
    payment_instructions: '',
    pickup_note: '',
    status: 'draft',
    sort_order: 0,
    merch_variants: [{ label: 'Standard', stock: null, sort_order: 0 }],
  }
}

// datetime-local is the only input that shows a date and time in the admin's own clock. The database
// stores timestamptz, so the conversion happens at the edge of the form rather than in a string.
function toLocalInput(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (number) => String(number).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function fromLocalInput(value) {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

export default function AdminMerchItems() {
  const toast = useToast()
  const queryClient = useQueryClient()
  const itemsQuery = useMerchAdminItemsQuery()
  const [query, setQuery] = useAdminQueryFilter()
  const [draft, setDraft] = useState(null)
  const [originalImages, setOriginalImages] = useState([])
  const [folder] = useState(newFolder)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)

  const setField = (key, value) => setDraft((current) => ({ ...current, [key]: value }))
  const setVariant = (index, key, value) =>
    setDraft((current) => ({
      ...current,
      merch_variants: current.merch_variants.map((variant, i) =>
        i === index ? { ...variant, [key]: value } : variant,
      ),
    }))

  const openNew = () => {
    setDraft(blankItem())
    setOriginalImages([])
  }

  const openEdit = (item) => {
    setDraft({
      ...item,
      price_ngn: String(item.price_ngn),
      preorder_closes_at: toLocalInput(item.preorder_closes_at),
      max_per_person: item.max_per_person == null ? '' : String(item.max_per_person),
      unpaid_expiry_days: String(item.unpaid_expiry_days ?? 7),
      merch_variants: (item.merch_variants ?? []).map((variant) => ({ ...variant })),
    })
    setOriginalImages(item.image_paths ?? [])
  }

  const closeEditor = async () => {
    // A failed save must not leave a photo of an item that never existed in the public bucket.
    if (!draft?.id) {
      const orphaned = (draft?.image_paths ?? []).filter((path) => !originalImages.includes(path))
      await removeMerchImages(orphaned)
    }
    setDraft(null)
  }

  const changeMode = (mode) => {
    setDraft((current) => ({
      ...current,
      sale_mode: mode,
      merch_variants: current.merch_variants.map((variant) => ({
        ...variant,
        // Ready stock cannot be uncounted, so switching to it gives every choice a starting zero
        // rather than leaving a null the save would then refuse.
        stock: mode === 'stock' ? (variant.stock ?? 0) : variant.stock,
      })),
    }))
  }

  const uploadPhotos = async (event) => {
    const files = Array.from(event.target.files ?? [])
    event.target.value = ''
    if (!files.length) return
    setUploading(true)
    for (const file of files) {
      try {
        const path = await uploadMerchImage(file, draft.id ?? folder)
        setDraft((current) => ({ ...current, image_paths: [...(current.image_paths ?? []), path] }))
      } catch (error) {
        toast.error(error.message)
      }
    }
    setUploading(false)
  }

  const removePhoto = async (path) => {
    setDraft((current) => ({ ...current, image_paths: current.image_paths.filter((item) => item !== path) }))
    // Only delete immediately for a new item; an existing item may have the photo saved and the
    // admin may change their mind, in which case Cancel must leave the live photo alone.
    if (!draft.id) await removeMerchImages([path])
  }

  const save = async (event) => {
    event.preventDefault()
    setSaving(true)
    try {
      await saveMerchItem({
        item: {
          ...draft,
          price_ngn: Number(draft.price_ngn),
          preorder_closes_at: fromLocalInput(draft.preorder_closes_at),
          max_per_person: draft.max_per_person === '' ? null : Number(draft.max_per_person),
          unpaid_expiry_days: Number(draft.unpaid_expiry_days) || 7,
        },
        variants: draft.merch_variants,
      })
      const stale = originalImages.filter((path) => !draft.image_paths.includes(path))
      if (stale.length) await removeMerchImages(stale)
      invalidateMerch(queryClient)
      queryClient.invalidateQueries({ queryKey: ['merch', 'admin-items'] })
      toast.success('Item saved.')
      setDraft(null)
    } catch (error) {
      toast.error(error.message)
    } finally {
      setSaving(false)
    }
  }

  const remove = async (item) => {
    if (!window.confirm(`Delete "${item.name}"? Items with orders cannot be deleted — close them instead.`)) return
    try {
      await deleteMerchItem(item.id)
      await removeMerchImages(item.image_paths ?? [])
      queryClient.invalidateQueries({ queryKey: ['merch', 'admin-items'] })
      toast.success('Item deleted.')
    } catch (error) {
      toast.error(error.message)
    }
  }

  if (itemsQuery.isPending) return <SkeletonTable columns={5} rows={4} />
  if (itemsQuery.isError) {
    return <ErrorState message="The merch items could not be loaded." onRetry={() => itemsQuery.refetch()} />
  }

  if (draft) {
    return (
      <form onSubmit={save} className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-ink-900">{draft.id ? 'Edit item' : 'New item'}</h2>
            <p className="text-sm text-ink-muted">
              Draft and closed items are hidden from /merch. Only a live item can be booked.
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" type="button" onClick={closeEditor} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" size="sm" loading={saving}>
              Save item
            </Button>
          </div>
        </div>

        <section className="rounded-lg border border-hairline bg-surface p-5 shadow-md">
          <h3 className="text-sm font-bold text-ink-900">The item</h3>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <FormField label="Name" value={draft.name} onChange={(e) => setField('name', e.target.value)} required />
            <FormField
              label="Price in ₦"
              type="number"
              inputMode="numeric"
              value={draft.price_ngn}
              onChange={(e) => setField('price_ngn', e.target.value)}
              helper="Whole naira only. Orders keep the price they were booked at."
              required
            />
            <div className="sm:col-span-2">
              <FormField
                label="Description"
                type="textarea"
                value={draft.description}
                onChange={(e) => setField('description', e.target.value)}
                rows={4}
                helper="Shown as plain text on the item page."
              />
            </div>
            <FormField
              label="Sale mode"
              type="select"
              value={draft.sale_mode}
              onChange={(e) => changeMode(e.target.value)}
              options={['preorder', 'stock']}
              helper="preorder: open until a deadline, produced as one batch. stock: a counted number of units."
            />
            <FormField
              label="Status"
              type="select"
              value={draft.status}
              onChange={(e) => setField('status', e.target.value)}
              options={['draft', 'live', 'closed']}
              helper="live is on sale. closed stops new bookings; existing orders continue."
            />
            {draft.sale_mode === 'preorder' && (
              <FormField
                label="Pre-order closes"
                type="datetime-local"
                value={draft.preorder_closes_at}
                onChange={(e) => setField('preorder_closes_at', e.target.value)}
                helper="After this time no new bookings are accepted. Existing unpaid orders still pay until they expire."
                required
              />
            )}
            <FormField
              label="Sort order"
              type="number"
              inputMode="numeric"
              value={draft.sort_order}
              onChange={(e) => setField('sort_order', e.target.value)}
              helper="Lower numbers appear first."
            />
          </div>
        </section>

        <section className="rounded-lg border border-hairline bg-surface p-5 shadow-md">
          <h3 className="text-sm font-bold text-ink-900">Limits and expiry</h3>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <FormField
              label="Per-person limit"
              type="number"
              inputMode="numeric"
              value={draft.max_per_person}
              onChange={(e) => setField('max_per_person', e.target.value)}
              helper="Leave blank for no per-person limit."
            />
            <FormField
              label="Unpaid order expires in (days)"
              type="number"
              inputMode="numeric"
              value={draft.unpaid_expiry_days}
              onChange={(e) => setField('unpaid_expiry_days', e.target.value)}
              helper="Only Booked orders expire. A receipt already with an admin waits without a clock."
            />
          </div>
        </section>

        <section className="rounded-lg border border-hairline bg-surface p-5 shadow-md">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-ink-900">Choices</h3>
              <p className="text-sm text-ink-muted">
                Size, colour, both or neither. An item with no choices keeps one row labelled Standard.
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() =>
                setDraft((current) => ({
                  ...current,
                  merch_variants: [
                    ...current.merch_variants,
                    { label: '', stock: current.sale_mode === 'stock' ? 0 : null, sort_order: current.merch_variants.length },
                  ],
                }))
              }
            >
              Add choice
            </Button>
          </div>

          <div className="mt-4 flex flex-col gap-3">
            {draft.merch_variants.map((variant, index) => (
              <div key={variant.id ?? `new-${index}`} className="grid gap-3 rounded-md bg-surface-low p-3 sm:grid-cols-[1fr_160px_auto]">
                <FormField
                  label="Label"
                  value={variant.label}
                  onChange={(e) => setVariant(index, 'label', e.target.value)}
                  placeholder="L / Black, or Standard"
                  required
                />
                <FormField
                  label={draft.sale_mode === 'stock' ? 'Stock' : 'Stock (optional)'}
                  type="number"
                  inputMode="numeric"
                  value={variant.stock ?? ''}
                  onChange={(e) => setVariant(index, 'stock', e.target.value)}
                  helper={draft.sale_mode === 'stock' ? 'Required for ready stock.' : 'Blank means no cap.'}
                />
                <div className="flex items-end">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={draft.merch_variants.length === 1}
                    onClick={() =>
                      setDraft((current) => ({
                        ...current,
                        merch_variants: current.merch_variants.filter((_, i) => i !== index),
                      }))
                    }
                  >
                    Remove
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-lg border border-hairline bg-surface p-5 shadow-md">
          <h3 className="text-sm font-bold text-ink-900">Payment and pickup</h3>
          <div className="mt-4 grid gap-4">
            <FormField
              label="Payment instructions"
              type="textarea"
              rows={5}
              value={draft.payment_instructions}
              onChange={(e) => setField('payment_instructions', e.target.value)}
              helper="The NAMMES account details. Shown to a student as plain text on their order page, after they book."
            />
            <FormField
              label="Pickup note"
              type="textarea"
              rows={3}
              value={draft.pickup_note}
              onChange={(e) => setField('pickup_note', e.target.value)}
              helper="Place and date. Shown on the item page and in the ready-for-pickup email."
            />
          </div>
        </section>

        <section className="rounded-lg border border-hairline bg-surface p-5 shadow-md">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-ink-900">Photos</h3>
              <p className="text-sm text-ink-muted">JPEG, PNG or WebP, up to 5 MB each. The first photo is the cover.</p>
            </div>
            <label className="inline-flex min-h-10 cursor-pointer items-center rounded-md border border-hairline px-4 py-2 text-sm font-bold text-brand hover:border-brand">
              {uploading ? 'Uploading…' : 'Add photos'}
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                disabled={uploading}
                onChange={uploadPhotos}
              />
            </label>
          </div>
          {(draft.image_paths ?? []).length > 0 && (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {draft.image_paths.map((path) => (
                <div key={path} className="group relative overflow-hidden rounded-md border border-hairline">
                  <img src={merchImageUrl(path)} alt="" className="aspect-square w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => removePhoto(path)}
                    className="absolute right-1 top-1 rounded-full bg-danger px-2 py-0.5 text-xs font-bold text-white"
                  >
                    Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <div className="flex justify-end gap-2">
          <Button variant="ghost" type="button" onClick={closeEditor} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            Save item
          </Button>
        </div>
      </form>
    )
  }

  const allItems = itemsQuery.data ?? []
  const visibleItems = query.trim()
    ? allItems.filter((item) => matchesAdminQuery(query, [item.name, item.description, item.status]))
    : allItems

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-ink-muted">
          {visibleItems.length} item{visibleItems.length === 1 ? '' : 's'}. New items start as drafts.
        </p>
        <Button size="sm" onClick={openNew}>
          New item
        </Button>
      </div>

      <label className="relative block max-w-sm">
        <span className="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lg text-ink-muted" aria-hidden="true">
          search
        </span>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search items"
          aria-label="Search merch items"
          className="min-h-10 w-full rounded-md border border-hairline bg-surface py-2 pl-10 pr-3 text-sm text-ink-900 focus:border-brand focus:outline-none"
        />
      </label>

      {visibleItems.length ? (
        <div className="flex flex-col gap-3">
          {visibleItems.map((item) => {
            const variantCount = item.merch_variants?.length ?? 0
            const stockTotal = (item.merch_variants ?? []).reduce(
              (sum, variant) => sum + (variant.stock ?? 0),
              0,
            )
            return (
              <div
                key={item.id}
                className="flex flex-wrap items-center gap-4 rounded-lg border border-hairline bg-surface p-4 shadow-md"
              >
                <div className="h-16 w-16 shrink-0 overflow-hidden rounded-md bg-surface-low">
                  {item.image_paths?.[0] ? (
                    <img src={merchImageUrl(item.image_paths[0])} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center text-ink-muted">
                      <span className="material-symbols-outlined" aria-hidden="true">
                        storefront
                      </span>
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-bold text-ink-900">{item.name}</p>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold uppercase ${STATUS_CLASS[item.status]}`}>
                      {item.status}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-ink-muted">
                    {formatNaira(item.price_ngn)} ·{' '}
                    {item.sale_mode === 'preorder'
                      ? `Pre-order${item.preorder_closes_at ? ` until ${new Date(item.preorder_closes_at).toLocaleDateString()}` : ''}`
                      : 'Ready stock'}
                    {' · '}
                    {variantCount} choice{variantCount === 1 ? '' : 's'}
                    {item.sale_mode === 'stock' ? ` · ${stockTotal} left` : ''}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button variant="secondary" size="sm" onClick={() => openEdit(item)}>
                    Edit
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => remove(item)}>
                    Delete
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <EmptyState
          icon="inventory"
          title="No merch items yet"
          description="Create the first drop. It stays a draft until you switch it to live."
        />
      )}
    </div>
  )
}
