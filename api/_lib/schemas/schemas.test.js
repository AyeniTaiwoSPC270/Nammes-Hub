import { describe, it, expect } from 'vitest'
import { SubmitPublicSchema } from './submit-public.js'
import { QuizJoinSchema } from './quiz-join.js'
import { QuizAnswerSchema } from './quiz-answer.js'
import { QuizCastSchema } from './quiz-cast.js'

// Each schema gets a happy path and one shape it must refuse, so a schema that quietly stops rejecting
// oversized payloads fails here rather than in production.
describe('public submission envelope', () => {
  it('accepts a contact message', () => {
    expect(SubmitPublicSchema.safeParse({ type: 'contact', name: 'Ada', email: 'a@b.co', message: 'Hello there' }).success).toBe(true)
  })

  it('rejects an oversized message', () => {
    expect(SubmitPublicSchema.safeParse({ type: 'contact', message: 'x'.repeat(6001) }).success).toBe(false)
  })
})

describe('quiz join', () => {
  it('accepts a code, nickname and avatar', () => {
    expect(QuizJoinSchema.safeParse({ code: '123456', nickname: 'Ada', avatarId: 3 }).success).toBe(true)
  })

  it('rejects a non-numeric avatar id', () => {
    expect(QuizJoinSchema.safeParse({ code: '123456', nickname: 'Ada', avatarId: 'three' }).success).toBe(false)
  })
})

describe('quiz answer', () => {
  it('accepts a choice answer', () => {
    expect(QuizAnswerSchema.safeParse({ token: 'abc', chosenIndex: 2 }).success).toBe(true)
  })

  it('requires a token', () => {
    expect(QuizAnswerSchema.safeParse({ chosenIndex: 2 }).success).toBe(false)
  })

  it('rejects an oversized typed answer', () => {
    expect(QuizAnswerSchema.safeParse({ token: 'abc', answerText: 'x'.repeat(2001) }).success).toBe(false)
  })
})

describe('quiz cast', () => {
  it('accepts a roster read by code', () => {
    expect(QuizCastSchema.safeParse({ op: 'roster', code: '123456' }).success).toBe(true)
  })

  it('rejects an oversized cast list', () => {
    expect(QuizCastSchema.safeParse({ op: 'cast', quizId: 'x', characters: Array(65).fill({}) }).success).toBe(false)
  })
})
