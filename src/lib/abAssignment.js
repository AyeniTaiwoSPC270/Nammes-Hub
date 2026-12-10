// Variant assignment without a service, a cookie or a network call.
//
// A flag is a two-way experiment only if the same person keeps the same bucket: the assignment is a
// hash of `flagKey:userId`, so it is stable across devices and sessions, and no identifier is ever
// sent anywhere. FNV-1a rather than sha256 because this must be synchronous in a render path and
// nothing here is a secret -- a client hashing its own id cannot be made tamper-proof anyway, and the
// alternative is an async digest that every call site has to await for a position in a list.
const FNV_OFFSET = 0x811c9dc5
const FNV_PRIME = 0x01000193

export function stableHash(value) {
  let hash = FNV_OFFSET
  const text = String(value ?? '')
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index)
    hash = Math.imul(hash, FNV_PRIME)
  }
  // >>> 0 because Math.imul returns a signed 32-bit int.
  return hash >>> 0
}

/**
 * 'control' or 'treatment' for this person on this flag.
 *
 * No user means no experiment: an anonymous visitor must not see a treatment on one page and the
 * control on the next because a random id changed, so the default is the control.
 */
export function assignVariant(userId, flagKey) {
  if (!userId || !flagKey) return 'control'
  return stableHash(`${flagKey}:${userId}`) % 2 === 0 ? 'control' : 'treatment'
}
