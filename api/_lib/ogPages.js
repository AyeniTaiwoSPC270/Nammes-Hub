// The site-level Open Graph cards, in one list, because three things have to agree about them: the
// script that draws the cards, the page that names its own card, and index.html's default.
//
// Pure and dependency-free, like the other api/_lib modules the browser imports: `src/lib/useDocumentMeta.js`
// reads it, so nothing here may touch node: or a canvas.
//
// A detail page is deliberately absent. A news article, an event, an opportunity, a merch item and a quiz
// start a running game or draw a 1200x630 picture of their own subject, and a generic card here would be
// overwritten by the page anyway. This list is for the routes whose only subject is the route.

export const OG_CARD_WIDTH = 1200
export const OG_CARD_HEIGHT = 630

// `eyebrow` is the small orange line above the title: the section the page belongs to. It is what stops
// twelve cards reading as twelve copies of the same picture.
//
// A `title` that already contains "NAMMES Hub" keeps it and skips the " · NAMMES Hub" suffix the hook adds, which
// is what makes the home card's title the site's own name rather than a doubled one.
// `art: true` marks a route whose picture in scripts/og-photos/ is already composed on the card's green, with
// its own subject (products, a screenshot, a mockup) on the right. It is drawn unshaded and the words keep to the left.
export const OG_PAGES = [
  {
    slug: 'home',
    path: '/',
    eyebrow: 'The digital resource centre',
    title: 'NAMMES HUB',
    description: 'Course outlines, event records, resources, news, opportunities and live quizzes for NAMMES, University of Lagos.',
    subtitle: 'Course outlines, events, resources, news and live quizzes for NAMMES, University of Lagos.',
  },
  {
    slug: 'about',
    art: true,
    path: '/about',
    eyebrow: 'About',
    title: 'About NAMMES HUB',
    description: 'What the Hub is for, who builds it, and how the society and the department use it.',
    subtitle: 'What the Hub is for, who builds it, and how the society uses it.',
  },
  {
    slug: 'events',
    path: '/events',
    eyebrow: 'Community',
    title: 'Events',
    description: 'Departmental events, records of what already happened, and what is coming up next.',
    subtitle: 'Departmental events, records of what happened, and what is coming up.',
  },
  {
    slug: 'news',
    art: true,
    path: '/news',
    eyebrow: 'Community',
    title: 'News',
    description: 'Stories, announcements and records from the department, published as they happen.',
    subtitle: 'Stories, announcements and records from the department.',
  },
  {
    slug: 'opportunities',
    art: true,
    path: '/opportunities',
    eyebrow: 'Community',
    title: 'Opportunities',
    description: 'Scholarships, internships, fellowships and calls for applications, with their deadlines.',
    subtitle: 'Scholarships, internships, fellowships and calls for applications.',
  },
  {
    slug: 'awards',
    path: '/awards',
    eyebrow: 'Community',
    title: 'Awards',
    description: 'Nominees, categories, ballots and the final results of the departmental awards.',
    subtitle: 'Nominees, categories, ballots and the final results.',
  },
  {
    slug: 'calendar',
    art: true,
    path: '/calendar',
    eyebrow: 'Academics',
    title: 'Academic calendar',
    description: 'Senate dates, examinations, deadlines and the sessions around them, month by month.',
    subtitle: 'Senate dates, examinations and deadlines, month by month.',
  },
  {
    slug: 'outlines',
    art: true,
    path: '/outlines',
    eyebrow: 'Academics',
    title: 'Course outlines',
    description: 'Every course, every level: outlines, past questions and lecturer notes in one place.',
    subtitle: 'Every course, every level — outlines, past questions and lecturer notes.',
  },
  {
    slug: 'resources',
    art: true,
    path: '/resources',
    eyebrow: 'Academics',
    title: 'Resources',
    description: 'Lecture notes, slides and study material, organised by level and semester.',
    subtitle: 'Lecture notes, slides and study material, by level and semester.',
  },
  {
    slug: 'timetable',
    art: true,
    path: '/timetable',
    eyebrow: 'Academics',
    title: 'Timetable',
    description: 'Class timetables for every level, as a page and as a picture you can keep.',
    subtitle: 'Class timetables for every level, ready to read or keep.',
  },
  {
    slug: 'quiz',
    art: true,
    path: '/quiz',
    eyebrow: 'Quizzes',
    title: 'Live quizzes',
    description: 'Join a live quiz with the room, or practise on your own at your own pace.',
    subtitle: 'Join a live quiz with the room, or practise on your own.',
  },
  {
    slug: 'merch',
    art: true,
    path: '/merch',
    eyebrow: 'Store',
    title: 'Merch',
    description: 'The departmental store: what is available, what it costs, and how to collect it.',
    subtitle: 'What is available, what it costs, and how to collect it.',
  },
  {
    slug: 'hod-games',
    art: true,
    path: '/hod-games',
    eyebrow: 'HOD Games',
    title: 'HOD Games',
    description: 'Fixtures, results, standings, player-of-the-match voting and the hall of fame.',
    subtitle: 'Fixtures, results, standings and player-of-the-match voting.',
  },
  {
    slug: 'contact',
    art: true,
    path: '/contact',
    eyebrow: 'Support',
    title: 'Contact',
    description: 'Questions, feedback or ideas for the Hub and the society.',
    subtitle: 'Questions, feedback or ideas for the Hub and the society.',
  },
  {
    slug: 'excos',
    art: true,
    path: '/excos',
    eyebrow: 'The society',
    title: 'Meet the Excos',
    description: 'The students running the society this session.',
    subtitle: 'The students running the society this session.',
  },
  {
    slug: 'forms',
    art: true,
    path: '/forms',
    eyebrow: 'Community',
    title: 'Forms',
    description: 'Sign-ups, applications and surveys from the society.',
    subtitle: 'Sign-ups, applications and surveys from the society.',
  },
  {
    slug: 'cgpa',
    art: true,
    path: '/cgpa',
    eyebrow: 'Academics',
    title: 'CGPA calculator',
    description: 'Work out your GPA and CGPA from your course grades.',
    subtitle: 'Work out your GPA and CGPA from your course grades.',
  },
  {
    slug: 'curriculum',
    art: true,
    path: '/curriculum',
    eyebrow: 'Academics',
    title: 'Curriculum',
    description: 'The courses that make up the programme, level by level.',
    subtitle: 'The courses that make up the programme, level by level.',
  },
  {
    slug: 'privacy',
    art: true,
    path: '/privacy',
    eyebrow: 'General',
    title: 'Privacy',
    description: 'What the Hub knows about you, and what it does with it.',
    subtitle: 'What the Hub knows about you, and what it does with it.',
  },
  {
    slug: 'follow',
    art: true,
    path: '/follow',
    eyebrow: 'Community',
    title: 'Follow NAMMES',
    description: 'Where to find the society online.',
    subtitle: 'Where to find the society online.',
  },
  {
    slug: 'spotlight',
    path: '/spotlight',
    // Drawn by storyCardRender.js, so it has no photograph.
    drawn: true,
    eyebrow: 'Community',
    title: 'Spotlight',
    description: 'People in the department doing wonderful things.',
    subtitle: 'People in our family doing wonderful things.',
  },
  {
    slug: 'blog',
    path: '/blog',
    // Drawn by storyCardRender.js, so it has no photograph.
    drawn: true,
    eyebrow: 'Community',
    title: 'Blog',
    description: 'Stories, advice and reflections from the department.',
    subtitle: 'Stories, advice and reflections from the department.',
  },
  {
    slug: 'practice',
    art: true,
    path: '/practice',
    eyebrow: 'Quizzes',
    title: 'Practice',
    description: 'Go through a quiz at your own pace.',
    subtitle: 'Go through a quiz at your own pace.',
  },
  {
    slug: 'make',
    art: true,
    path: '/make',
    eyebrow: 'Quizzes',
    title: 'Make a quiz',
    description: 'Bring your own questions and get a private code.',
    subtitle: 'Bring your own questions and get a private code.',
  },
  {
    slug: 'play',
    art: true,
    path: '/play',
    eyebrow: 'Quizzes',
    title: 'Join a quiz',
    description: 'Enter the code from the big screen and play along.',
    subtitle: 'Enter the code from the big screen and play along.',
  },
  {
    slug: 'battle',
    art: true,
    path: '/battle',
    eyebrow: 'Quizzes',
    title: 'Quiz battle',
    description: 'Challenge a friend to the same questions.',
    subtitle: 'Challenge a friend to the same questions.',
  },
  {
    slug: 'set',
    art: true,
    path: '/set',
    eyebrow: 'Quizzes',
    title: 'A quiz for you',
    description: 'Someone made this quiz. Open it and have a go.',
    subtitle: 'Someone made this quiz. Open it and have a go.',
  },
  {
    slug: 'login',
    art: true,
    path: '/login',
    eyebrow: 'Account',
    title: 'Sign in',
    description: 'Sign in or create your NAMMES HUB account.',
    subtitle: 'Sign in or create your NAMMES HUB account.',
  },
]

// Home's title is the site's own name, and "NAMMES Hub · NAMMES Hub" is not a title. Both the browser hook and the
// server-rendered tags for a crawler read this, so the two cannot disagree about what a route is called.
export const SITE_TITLE_SUFFIX = ' · NAMMES HUB'

export function withSiteName(title) {
  if (!title) return null
  return title.includes('NAMMES HUB') ? title : `${title}${SITE_TITLE_SUFFIX}`
}

/** The `<title>`/og:title a registry row is shared as. */
export function ogPageTitle(page) {
  return withSiteName(page?.title)
}

/** The registry row for a route, or null. A page that names a slug that is not here is a bug, not a fallback. */
export function ogPage(slug) {
  return OG_PAGES.find((page) => page.slug === slug) ?? null
}

/** Where the drawn card lives. Relative, so a page can hand it straight to `og:image` and be made absolute once. */
export function ogCardPath(slug) {
  return `/og/${slug}.jpg`
}
