// Moves an email's <style> rules onto its elements, because several mail clients drop the stylesheet.
// Server only: the inliner is a native module.
import { inline } from '@css-inline/css-inline'

const OPTIONS = {
  // Media queries, :hover and the like cannot live in a style attribute, so they stay in the <style> tag.
  keepUninlinedCss: 'all',
  // Width, align and bgcolor attributes, which Outlook reads and CSS does not reach.
  cssToAttributes: true,
  // Never fetch a stylesheet a template links to: admin-written HTML must not make the server call out.
  linkTags: 'keep',
}

export const inlineCss = (html) => inline(html, OPTIONS)
