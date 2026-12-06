import { z } from 'zod'

// A player answer. `token` is the one required field the handler also requires, and its message matches
// the handler's so the visible error does not change. Everything else is optional: which one is used
// depends on the question type, and gradeAnswer remains the judge of whether the answer is valid.
export const QuizAnswerSchema = z
  .object({
    token: z.string({ error: 'token is required' }).min(1, 'token is required').max(4000),
    chosenIndex: z.number().int().min(0).max(999).nullable().optional(),
    answerText: z.string().max(2000).nullable().optional(),
    order: z.array(z.number().int().min(0).max(999)).max(100).nullable().optional(),
    tap: z.unknown().optional(),
  })
  .loose()
