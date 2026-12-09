#!/usr/bin/env node
// Generates the age keypair the nightly backup is encrypted with, in the encodings `age` itself uses:
// a bech32 `AGE-SECRET-KEY-1...` identity and its `age1...` recipient, both over a raw X25519 key.
//
// This exists because the drill machine has no `age` binary and npm must not be asked for one: the encodings are
// 60 lines of BIP-173, and getting them wrong is caught immediately by `age -e -r <recipient>` refusing the key
// (the backup workflow checks exactly that before it trusts a dump).
//
// The private key is written to a file the owner keeps offline. It is never printed, never committed and never
// placed in a GitHub secret -- that is the whole point of encrypting to a public recipient.
//
// Usage: node scripts/backup/age-keygen.mjs [--out backup-key.txt]

import { writeFileSync } from 'node:fs'
import { createPrivateKey, createPublicKey, generateKeyPairSync } from 'node:crypto'

const CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l'
const GENERATOR = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3]

function polymod(values) {
  let chk = 1
  for (const value of values) {
    const top = chk >>> 25
    chk = ((chk & 0x1ffffff) << 5) ^ value
    for (let i = 0; i < 5; i += 1) if ((top >>> i) & 1) chk ^= GENERATOR[i]
  }
  return chk
}

function hrpExpand(hrp) {
  const out = []
  for (const char of hrp) out.push(char.charCodeAt(0) >> 5)
  out.push(0)
  for (const char of hrp) out.push(char.charCodeAt(0) & 31)
  return out
}

function toWords(bytes) {
  const words = []
  let bits = 0
  let value = 0
  for (const byte of bytes) {
    value = (value << 8) | byte
    bits += 8
    while (bits >= 5) {
      words.push((value >>> (bits - 5)) & 31)
      bits -= 5
    }
  }
  if (bits > 0) words.push((value << (5 - bits)) & 31)
  return words
}

function fromWords(words) {
  const bytes = []
  let bits = 0
  let value = 0
  for (const word of words) {
    value = (value << 5) | word
    bits += 5
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255)
      bits -= 8
    }
  }
  return Uint8Array.from(bytes)
}

// Bech32 defines the checksum over the lowercase form, so an all-caps identity is the same string uppercased. Age's
// identities are uppercase by convention; computing over the uppercase HRP instead produces a key it refuses.
function encode(hrp, bytes, uppercase = false) {
  hrp = hrp.toLowerCase()
  const words = toWords(bytes)
  const checksumInput = [...hrpExpand(hrp), ...words, 0, 0, 0, 0, 0, 0]
  const mod = polymod(checksumInput) ^ 1
  const checksum = []
  for (let i = 0; i < 6; i += 1) checksum.push((mod >>> (5 * (5 - i))) & 31)
  const encoded = `${hrp}1${[...words, ...checksum].map((w) => CHARSET[w]).join('')}`
  return uppercase ? encoded.toUpperCase() : encoded
}

// BIP-173 decode, kept so the script can prove its own encoding rather than trusting it.
function decode(bech32) {
  const lower = bech32.toLowerCase()
  const split = lower.lastIndexOf('1')
  const hrp = lower.slice(0, split)
  const data = [...lower.slice(split + 1)].map((c) => CHARSET.indexOf(c))
  if (data.some((d) => d === -1)) throw new Error('bad bech32 character')
  const words = data.slice(0, -6)
  const checksum = data.slice(-6)
  if (polymod([...hrpExpand(hrp), ...words, ...checksum]) !== 1) throw new Error('bad bech32 checksum')
  return { hrp, bytes: fromWords(words) }
}

// PKCS#8 wrapping for a raw X25519 private key, and the SPKI prefix Node adds to its public half.
const PKCS8_PREFIX = Buffer.from('302e020100300506032b656e04220420', 'hex')
const SPKI_PREFIX = Buffer.from('302a300506032b656e032100', 'hex')

const outIndex = process.argv.indexOf('--out')
const outPath = outIndex === -1 ? 'backup-key.txt' : process.argv[outIndex + 1]
if (!outPath) throw new Error('--out needs a path')

const { privateKey } = generateKeyPairSync('x25519')
const privateRaw = Buffer.from(privateKey.export({ format: 'der', type: 'pkcs8' }).subarray(PKCS8_PREFIX.length))
const publicRaw = Buffer.from(
  createPublicKey(createPrivateKey({ key: privateKey.export({ format: 'der', type: 'pkcs8' }), format: 'der', type: 'pkcs8' }))
    .export({ format: 'der', type: 'spki' })
    .subarray(SPKI_PREFIX.length),
)

const identity = encode('age-secret-key-', privateRaw, true)
const recipient = encode('age', publicRaw)

// Round-trip both encodings before writing anything: a checksum bug here would produce an unreadable backup.
if (Buffer.compare(Buffer.from(decode(identity).bytes), privateRaw) !== 0) throw new Error('identity round-trip failed')
if (Buffer.compare(Buffer.from(decode(recipient).bytes), publicRaw) !== 0) throw new Error('recipient round-trip failed')

// `wx` refuses an existing file atomically. A check-then-write would race, and the file it races over is the only
// copy of a key that decrypts every backup.
writeFileSync(
  outPath,
  `# created: ${new Date().toISOString()}\n# public key: ${recipient}\n${identity}\n`,
  { mode: 0o600, flag: 'wx' },
)
console.log(`private key written to ${outPath} (keep it offline, never commit it)`)
console.log(`recipient (safe to share): ${recipient}`)
