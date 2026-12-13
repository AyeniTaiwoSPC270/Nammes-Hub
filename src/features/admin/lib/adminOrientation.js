// The "First time here?" card on /admin. The steps are data so the test can hold the copy to the facts it states
// (only the owner can send a broadcast; the owner is who a new admin asks) rather than to a screenshot.
const GUIDE = 'https://github.com/AyeniTaiwoSPC270/Nammes-Hub/blob/master/ADMIN.md'

export const ORIENTATION_KEY = 'admin_onboarded_v1'

export function orientationSteps({ isOwner }) {
  return [
    {
      id: 'guide',
      text: 'Read "Start here" in the Admin Guide. It takes about ten minutes and covers who can do what.',
      href: `${GUIDE}#start-here`,
      external: true,
    },
    {
      id: 'two-factor',
      text: 'Turn on two-factor login for your own account.',
      href: '/admin/security',
    },
    {
      id: 'role',
      text: 'Check your role. The Users page shows who the owner is.',
      href: '/admin/users',
    },
    isOwner
      ? {
          id: 'broadcast',
          text: 'Send a test broadcast to yourself before you send a real one. A broadcast cannot be recalled.',
          href: '/admin/broadcasts',
        }
      : {
          id: 'broadcast',
          text: 'Only the owner can send a broadcast. Ask them to walk you through one before you need to.',
        },
    {
      id: 'staging',
      text: 'Practise on staging, where nothing you do reaches students.',
      href: 'https://nammes-hub-staging.vercel.app',
      external: true,
    },
    {
      id: 'emergency',
      text: 'Know the emergency path, and save the owner\'s number now.',
      href: `${GUIDE}#emergency`,
      external: true,
    },
  ]
}

// Storage can throw (private windows, blocked site data), and a card that cannot be remembered as dismissed should
// still show and still close for the session. Both helpers fail soft for that reason.
export function isOrientationDismissed(storage = globalThis.localStorage) {
  try {
    return storage?.getItem(ORIENTATION_KEY) === '1'
  } catch {
    return false
  }
}

export function dismissOrientation(storage = globalThis.localStorage) {
  try {
    storage?.setItem(ORIENTATION_KEY, '1')
  } catch {
    // Dismissed for this visit only.
  }
}
