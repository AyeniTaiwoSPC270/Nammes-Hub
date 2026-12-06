// Writes to the append-only audit_log ledger. The SQL triggers already cover table edits made through the
// normal policies (admins, broadcasts, profiles.is_disabled, content deletes); this module exists for the
// admin actions that happen in Auth or across several tables, where no trigger can see the whole change.

// Only the fields that actually changed are returned, in a before/after pair. Storing whole rows would copy
// personal data (a profile, an email) into a ledger the spec deliberately keeps to changed fields.
export function changedFields(before, after) {
  if (before == null && after == null) return null
  const oldRow = before ?? {}
  const newRow = after ?? {}
  const keys = new Set([...Object.keys(oldRow), ...Object.keys(newRow)])
  const oldChanged = {}
  const newChanged = {}
  for (const key of keys) {
    if (JSON.stringify(oldRow[key]) !== JSON.stringify(newRow[key])) {
      oldChanged[key] = oldRow[key] ?? null
      newChanged[key] = newRow[key] ?? null
    }
  }
  if (Object.keys(oldChanged).length === 0) return null
  return { before: oldChanged, after: newChanged }
}

// A failed ledger write must never fail the admin action that already happened: an account that was deleted
// stays deleted, and the failure is visible in the logs instead.
export async function writeAudit(supabaseAdmin, { actor = null, action, entity, entityId = null, before = null, after = null }) {
  try {
    const change = changedFields(before, after)
    const { error } = await supabaseAdmin.from('audit_log').insert({
      actor: actor ?? null,
      action,
      entity,
      entity_id: entityId == null ? null : String(entityId),
      before: change?.before ?? null,
      after: change?.after ?? null,
    })
    if (error) console.error('[audit] write failed', error.message)
  } catch (error) {
    console.error('[audit] write failed', error?.message ?? error)
  }
}

// The common call site: the caller comes from getCaller, never from the request body.
export const recordAdminAction = (supabaseAdmin, caller, entry) =>
  writeAudit(supabaseAdmin, { ...entry, actor: caller?.user?.id ?? null })
