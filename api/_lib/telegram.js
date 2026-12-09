// Telegram is the ops channel: one private group, one bot. Server-only in the sense that matters — it reads
// secrets from the environment, so nothing under src/ may import it.
//
// Every failure here is swallowed on purpose. An alert that cannot be delivered must never turn into a second
// outage: the caller reports the boolean, the handler answers 502, and the site carries on.
const MAX_TEXT = 3500 // Telegram's ceiling is 4096; the margin keeps a long error message from being rejected whole.

const NOT_CONFIGURED = 'TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID are not set'

export async function sendTelegram(
  text,
  {
    fetchImpl = globalThis.fetch,
    token = process.env.TELEGRAM_BOT_TOKEN,
    chatId = process.env.TELEGRAM_CHAT_ID,
    timeoutMs = 5000,
  } = {},
) {
  if (!token || !chatId || typeof fetchImpl !== 'function') {
    console.warn(`[telegram] ${NOT_CONFIGURED}; alert not sent`)
    return false
  }
  try {
    const response = await fetchImpl(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: String(text ?? '').slice(0, MAX_TEXT),
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!response?.ok) {
      // The status only. Telegram's body can echo the chat id back, and this line lands in Vercel logs.
      console.warn(`[telegram] sendMessage answered ${response?.status ?? 'nothing'}`)
      return false
    }
    return true
  } catch (error) {
    console.error('[telegram] could not send the alert', error.message)
    return false
  }
}
