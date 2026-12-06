import { z } from 'zod'

// `roster` is a public read and `cast` is the admin write; both go through the same handler. The schema
// bounds the payload, and the handler still decides which operation is valid and sanitises the cast.
export const QuizCastSchema = z
  .object({
    op: z.string().max(20).optional(),
    code: z.string().max(32).optional(),
    quizId: z.string().max(64).optional(),
    mode: z.string().max(40).optional(),
    characters: z.array(z.unknown()).max(64).optional(),
  })
  .loose()
