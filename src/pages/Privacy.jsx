import { useEffect } from 'react'
import { Link } from 'react-router-dom'

// The privacy notice. Plain English on purpose: a student looking for "what do you know about me" should not have to
// read a contract. The inventory behind it is docs/privacy/inventory.md, which lists every table, why it exists and how
// long it lives -- if the two disagree, this page is wrong.
const SECTIONS = [
  {
    heading: 'What we keep, and why',
    items: [
      'Your name, matric number and email, so you can sign in and so the department can reach you about your studies.',
      'Your CGPA entries, so the calculator can show your result and your record survives a new phone.',
      'Your quiz answers, battle results and CBT practice attempts, so scores and history are real rather than guessed.',
      'Award and Player-of-the-Match votes, stored against a hashed device and never against your name.',
      'Which pages are viewed, in aggregate, so we know what to build next. We never store who viewed what.',
      'Emails the Hub has queued for you, while they are waiting to be sent.',
    ],
  },
  {
    heading: 'What we do not keep',
    items: [
      'No passwords in readable form — they are hashed and we cannot see them.',
      'No payment details. Merch is paid by bank transfer, and the Hub never touches card or account numbers.',
      'No location, no contacts, no photos, and no advertising identifiers.',
    ],
  },
  {
    heading: 'How long',
    items: [
      'Your account data lives while you are a student here.',
      'Merch receipts are deleted 60 days after an order closes.',
      'Page-view statistics are kept in aggregate and daily rollups only.',
      'Error reports are scrubbed of your email, matric number and tokens before they leave the browser.',
    ],
  },
  {
    heading: 'Your rights',
    items: [
      'You can ask what we hold about you, in writing, and we will send it to you.',
      'You can ask us to correct something that is wrong.',
      'You can ask us to erase your personal details. Exam and CBT integrity records are kept in a form that no longer identifies you, because a score must remain auditable.',
      'Ask any current executive, or use the Contact page. We answer within 30 days.',
    ],
  },
]

export default function Privacy() {
  useEffect(() => {
    document.title = 'Privacy · NAMMES Hub'
  }, [])

  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="font-display text-3xl font-bold text-ink-900">Privacy notice</h1>
      <p className="mt-3 text-ink-muted">
        NAMMES Hub is run by the department’s student executives. This page says, in ordinary words, what the site knows
        about you, why, and how to have it removed.
      </p>

      <div className="mt-8 space-y-8">
        {SECTIONS.map((section) => (
          <section key={section.heading}>
            <h2 className="font-display text-xl font-semibold text-ink-900">{section.heading}</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-ink-muted">
              {section.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      <p className="mt-10 rounded-lg border border-hairline bg-surface-low p-4 text-sm text-ink-muted">
        This is an engineering description of what the system stores, not legal advice. For anything you are unsure
        about, ask the executives through the{' '}
        <Link to="/contact" className="font-semibold text-brand no-underline hover:underline">
          contact page
        </Link>
        .
      </p>
    </div>
  )
}
