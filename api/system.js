import adminIssues from './_lib/handlers/admin-issues.js'
import systemTest from './_lib/handlers/system-test.js'
import emailWorker from './_lib/handlers/email-worker.js'
import handbookBuild from './_lib/handlers/handbook-build.js'
import calendarReminders from './_lib/handlers/calendar-reminders.js'
import calendarIcs from './_lib/handlers/calendar-ics.js'
import hodNotify from './_lib/handlers/hod-notify.js'
// The named export, not the default: og.js's default is the already-built handler, so importing it and calling it
// would fire the handler with no request.
import { createOgHandler } from './_lib/handlers/og.js'
import { createPagePreviewHandler } from './_lib/handlers/pagePreview.js'
import { createNewsPreviewHandler, createNewsImageHandler } from './_lib/handlers/newsPreview.js'
import {
  createOpportunityPreviewHandler,
  createOpportunityImageHandler,
} from './_lib/handlers/opportunityPreview.js'
// Named exports for the same reason og.js's are: the default is an already-built handler.
import { createMerchShareHandler, createMerchCardHandler } from './_lib/handlers/merchShare.js'
import {
  createItemPreviewHandler,
  createItemImageHandler,
} from './_lib/handlers/itemPreview.js'
import merchNotify from './_lib/handlers/merch-notify.js'
import merchExpire from './_lib/handlers/merch-expire.js'
import merchReceipt from './_lib/handlers/merch-receipt.js'
import merchPurge from './_lib/handlers/merch-purge.js'
import { createStoryPreviewHandler, createStoryImageHandler } from './_lib/handlers/storyPreview.js'
import { createStorySocialHandler } from './_lib/handlers/story-social.js'
import storyNotify from './_lib/handlers/story-notify.js'
import adminSearch from './_lib/handlers/admin-search.js'
import search from './_lib/handlers/search.js'
import alertTest from './_lib/handlers/alert-test.js'

// One function for the System page routes, the email worker, the calendar reminder worker, the handbook PDF
// builder (see api/account.js for why routes share functions) and the Open Graph previews.
//
// The OG tags ride along here because a function slot is not free: the Hobby plan allows twelve and all twelve are
// taken, so an OG endpoint of its own would have to displace a working one. Moving it later is a one-entry change
// should previews turn out to cold-start slowly, and nothing else depends on it being here.
const ACTIONS = {
  // A single event or form, shared as itself.
  'item-preview': createItemPreviewHandler(),
  'item-image': createItemImageHandler(),
  'admin-issues': adminIssues,
  'admin-search': adminSearch,
  // The public palette. Same function: the twelve-slot budget again, and the two searches never run
  // together from one screen.
  search,
  'system-test': systemTest,
  'alert-test': alertTest,
  'email-worker': emailWorker,
  'handbook-build': handbookBuild,
  'calendar-reminders': calendarReminders,
  'calendar-ics': calendarIcs,
  'hod-notify': hodNotify,
  og: createOgHandler(),
  // A top-level route's own card, for the crawlers `vercel.json` sends here instead of to the shell. Same
  // twelve-slot reason, and the same one-URL-two-audiences trick as the news preview.
  'page-preview': createPagePreviewHandler(),
  'news-preview': createNewsPreviewHandler(),
  'news-image': createNewsImageHandler(),
  // Opportunities ride along for the same twelve-slot reason as news and merch.
  'opportunity-preview': createOpportunityPreviewHandler(),
  'opportunity-image': createOpportunityImageHandler(),
  // Merch shares this function for the same reason the calendar does: a signed cron call and two
  // admin-only calls, none of which justifies one of the twelve slots.
  'merch-notify': merchNotify,
  'merch-expire': merchExpire,
  'merch-receipt': merchReceipt,
  'merch-purge': merchPurge,
  // The share preview a student's WhatsApp reads, and the card itself. Same twelve-slot reason.
  'merch-share': createMerchShareHandler(),
  'merch-share-card': createMerchCardHandler(),
  // Spotlight and Blog: the publish alert, and one story shared as itself.
  'story-notify': storyNotify,
  'story-preview': createStoryPreviewHandler(),
  'story-image': createStoryImageHandler(),
  'story-social': createStorySocialHandler(),
}

export default function handler(req, res) {
  const name = req.query?.action
  const action = typeof name === 'string' && Object.hasOwn(ACTIONS, name) ? ACTIONS[name] : null
  if (!action) {
    res.status(404).json({ error: 'Not found' })
    return
  }
  return action(req, res)
}
