import { z } from 'zod'

// The join handler owns the join-code, nickname and avatar rules (isJoinCode/validateNickname/isAvatarId),
// including the messages a student sees. The schema only bounds the shape so a huge or wrongly typed value
// cannot travel into those checks.
export const QuizJoinSchema = z
  .object({
    code: z.string().max(32).optional(),
    nickname: z.string().max(200).optional(),
    avatarId: z.number().int().min(0).max(9999).optional(),
    teamId: z.union([z.string().max(64), z.number()]).nullable().optional(),
    token: z.string().max(4000).optional(),
  })
  .loose()
