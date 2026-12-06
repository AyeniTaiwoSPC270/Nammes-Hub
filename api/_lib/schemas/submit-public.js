import { z } from 'zod'

// Public submissions are a tagged union, so the wrapper checks the envelope's types and sizes and the
// per-type validators in publicSubmission.js/hodFan.js keep deciding what each type means. Every field is
// optional here: a missing field is answered by the existing validator with the message the UI already
// shows, and this schema must not replace it with a generic zod message.
export const SubmitPublicSchema = z
  .object({
    type: z.string().max(40).optional(),
    token: z.string().max(4000).optional(),
    accessToken: z.string().max(4000).optional(),
    device: z.string().max(200).optional(),
    name: z.string().max(200).optional(),
    email: z.string().max(300).optional(),
    message: z.string().max(6000).optional(),
  })
  .loose()
