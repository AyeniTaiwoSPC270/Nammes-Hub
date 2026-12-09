import { afterEach, describe, expect, it, vi } from 'vitest'
import { sendTelegram } from './telegram.js'

function recorder({ ok = true, status = 200, throws = null } = {}) {
  const calls = []
  const fetchImpl = async (url, init) => {
    calls.push({ url, init })
    if (throws) throw new Error(throws)
    return { ok, status }
  }
  return { calls, fetchImpl }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('sendTelegram', () => {
  it('posts the message to the bot named by the token, addressed to the chat', async () => {
    const { calls, fetchImpl } = recorder()
    const sent = await sendTelegram('hello ops', { fetchImpl, token: 'bot-token', chatId: '-100123' })

    expect(sent).toBe(true)
    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe('https://api.telegram.org/botbot-token/sendMessage')
    expect(JSON.parse(calls[0].init.body)).toEqual({
      chat_id: '-100123',
      text: 'hello ops',
      disable_web_page_preview: true,
    })
  })

  it('does nothing, and says why, when the environment has no bot', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { calls, fetchImpl } = recorder()

    expect(await sendTelegram('x', { fetchImpl, token: '', chatId: '' })).toBe(false)
    expect(calls).toEqual([])
    // The reason has to name the variables, because this is the only place that knows them.
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('TELEGRAM_BOT_TOKEN'))
  })

  it('truncates to the API ceiling instead of letting Telegram reject the whole alert', async () => {
    const { calls, fetchImpl } = recorder()
    await sendTelegram('x'.repeat(5000), { fetchImpl, token: 't', chatId: 'c' })

    expect(JSON.parse(calls[0].init.body).text).toHaveLength(3500)
  })

  it('reports a rejected send without throwing', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { fetchImpl } = recorder({ ok: false, status: 400 })

    expect(await sendTelegram('x', { fetchImpl, token: 't', chatId: 'c' })).toBe(false)
  })

  it('survives an unreachable Telegram, because an alert must not become a second outage', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { fetchImpl } = recorder({ throws: 'ETIMEDOUT' })

    expect(await sendTelegram('x', { fetchImpl, token: 't', chatId: 'c' })).toBe(false)
  })
})
