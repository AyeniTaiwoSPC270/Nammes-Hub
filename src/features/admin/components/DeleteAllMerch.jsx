import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { invalidateMerch, purgeAllMerch } from '../../../data/merch'
import { MERCH_PURGE_CONFIRMATION } from '../../../../api/_lib/merchRules'
import { useToast } from '../../../lib/ToastContext'
import Button from '../../../components/ui/Button'
import FormField from '../../../components/ui/FormField'

/**
 * The one destructive control in the merch admin.
 *
 * A typed phrase, not a click-through dialog: this deletes every item and order, so the admin has to
 * read the words and type them. The button stays disabled until the phrase matches exactly, and the
 * server checks the same constant again in case the request did not come from this page.
 */
export default function DeleteAllMerch() {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [armed, setArmed] = useState(false)
  const [phrase, setPhrase] = useState('')

  const matches = phrase.trim() === MERCH_PURGE_CONFIRMATION

  const purge = useMutation({
    mutationFn: () => purgeAllMerch(phrase.trim()),
    onSuccess: (result) => {
      invalidateMerch(queryClient)
      // The nav link and the public route read the flag, not the item list.
      queryClient.invalidateQueries({ queryKey: ['feature_flags', 'merch'] })
      setArmed(false)
      setPhrase('')
      const orders = Number(result?.orders ?? 0)
      const items = Number(result?.items ?? 0)
      const files = Number(result?.files ?? 0)
      toast.success(
        `Merch deleted: ${items} item${items === 1 ? '' : 's'}, ${orders} order${orders === 1 ? '' : 's'} and ${files} file${files === 1 ? '' : 's'}. The merch flag is off.`,
      )
      if (Number(result?.filesFailed ?? 0) > 0) {
        toast.error(
          `${result.filesFailed} file(s) could not be removed. Empty the merch-images and merch-receipts buckets in Supabase Storage.`,
        )
      }
    },
    onError: (error) => toast.error(error.message),
  })

  return (
    <section className="mt-12 rounded-lg border border-danger bg-danger-bg p-5 dark:bg-danger/15">
      <h2 className="text-lg font-bold text-danger">Danger zone</h2>
      <p className="mt-1 max-w-3xl text-sm text-ink-900">
        Deleting all merch removes every item, choice and order, every queued merch email, the merch
        audit rows, every uploaded photo and receipt, and switches the <code>merch</code> flag off so
        the public page and nav link disappear. The tables and settings stay, so you can set up the
        next drop straight away. <strong>This cannot be undone.</strong>
      </p>

      {!armed ? (
        <Button variant="destructive" size="sm" className="mt-4" onClick={() => setArmed(true)}>
          <span className="material-symbols-outlined text-base" aria-hidden="true">
            delete_sweep
          </span>
          Delete all merch…
        </Button>
      ) : (
        <form
          className="mt-4 flex max-w-xl flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault()
            if (matches && !purge.isPending) purge.mutate()
          }}
        >
          <FormField
            label={`Type ${MERCH_PURGE_CONFIRMATION} to confirm`}
            value={phrase}
            onChange={(event) => setPhrase(event.target.value)}
            placeholder={MERCH_PURGE_CONFIRMATION}
            autoComplete="off"
          />
          <div className="flex flex-wrap gap-3">
            <Button
              type="submit"
              variant="destructive"
              size="sm"
              disabled={!matches}
              loading={purge.isPending}
            >
              Delete everything
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setArmed(false)
                setPhrase('')
              }}
              disabled={purge.isPending}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}
    </section>
  )
}
