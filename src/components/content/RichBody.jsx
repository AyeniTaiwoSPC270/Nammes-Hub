// The formatted body of a News post or an Event description, rendered the same way in both detail
// pages so the two cannot drift the way their text used to (news collapsed every newline, events kept
// them but never spaced paragraphs apart).
//
// The cover photo is placed by an `[image]` line in the body, which is how an admin gets text above
// AND below a picture -- the ULES-news layout. With no marker the photo goes at the top, which is what
// every post did before this existed, so old rows look unchanged.
import { Fragment, useState } from 'react'
import { bodyFontOf, parseRichText } from '../../lib/richText'
import { linkifyText } from '../../lib/linkify'
import { parseYouTubeId, youtubeEmbedUrl, youtubeThumbUrl } from '../../lib/newsVideo'

// Sizes are relative, so the same `[size=lg]` step reads right in a paragraph and in a heading.
const SIZE_CLASS = { sm: 'text-[0.85em]', base: '', lg: 'text-[1.2em]', xl: 'text-[1.45em]' }
const COLOR_CLASS = { muted: 'text-ink-muted', brand: 'text-brand', orange: 'text-brand-orange', red: 'text-danger' }
const FONT_CLASS = { serif: 'font-article-serif', mono: 'font-article-mono' }
// A chosen shape crops; the default leaves the picture in its own proportions.
const SHAPE_CLASS = {
  '16:9': 'aspect-[16/9]',
  '4:3': 'aspect-[4/3]',
  '1:1': 'aspect-square',
  '3:4': 'aspect-[3/4]',
}

function Inline({ segments }) {
  return segments.map((segment, index) => {
    let content = segment.href ? (
      <a
        href={segment.href}
        target="_blank"
        rel="noopener noreferrer"
        className="text-brand underline underline-offset-2 hover:opacity-80"
      >
        {segment.text}
      </a>
    ) : (
      linkifyText(segment.text)
    )

    // Every marker is a separate wrapper, so they compose rather than replace one another. Bold is
    // applied last (outermost) because its colour rule must not swallow a segment's own colour.
    const look = [SIZE_CLASS[segment.size], COLOR_CLASS[segment.color], FONT_CLASS[segment.font]]
      .filter(Boolean)
      .join(' ')
    if (look) content = <span className={look}>{content}</span>
    if (segment.underline) content = <u>{content}</u>
    if (segment.italic) content = <em>{content}</em>
    if (segment.bold) content = <strong className="font-bold text-ink-900">{content}</strong>

    return <Fragment key={index}>{content}</Fragment>
  })
}

/**
 * The cover photo.
 *
 * It keeps its own proportions: the article's own measure is what stops a wide desktop photo from
 * filling the screen, so cropping to a fixed ratio would only cut the top and bottom off a poster an
 * admin uploaded whole. `image_width_pct` still narrows it (the News editor's drag handle writes it).
 *
 * A natural-shape picture is also capped by height and centred, not cropped: a portrait poster at the
 * column's full width would be taller than the screen on desktop, so the cap shrinks it and leaves the
 * whole picture showing. The frame keeps the column's width and paints no background in that case, as a
 * `w-fit` frame measured the photo's untrimmed width and left a grey slab beside the capped picture.
 */
function CoverImage({ src, widthPct, ratio = 'natural' }) {
  if (!src) return null
  const width = Number(widthPct)
  const shape = SHAPE_CLASS[ratio]
  return (
    <figure
      className={['content-radius overflow-hidden', shape ? `bg-surface-low ${shape}` : 'mx-auto max-w-full']
        .filter(Boolean)
        .join(' ')}
      style={width >= 30 && width <= 100 ? { width: `${width}%` } : undefined}
    >
      <img
        src={src}
        decoding="async"
        alt=""
        className={
          shape
            ? 'h-full w-full object-cover'
            : 'mx-auto block h-auto max-h-[68vh] w-auto max-w-full'
        }
      />
    </figure>
  )
}

// An inline picture is drawn only when it is a public object in this project's own storage, so a pasted
// third-party URL cannot make every reader's browser call somewhere else.
const PHOTO_BASE = `${import.meta.env.VITE_SUPABASE_URL ?? ''}/storage/v1/object/public/`

// Click to load, like a News video: no third-party request until somebody asks for one.
function YouTubeBlock({ url }) {
  const [playing, setPlaying] = useState(false)
  const id = parseYouTubeId(url)
  if (!id) return null
  if (playing) {
    return (
      <div className="content-radius relative aspect-video w-full overflow-hidden bg-black">
        <iframe
          src={youtubeEmbedUrl(id)}
          title="Video"
          allow="autoplay; encrypted-media; picture-in-picture"
          allowFullScreen
          className="absolute inset-0 h-full w-full border-0"
        />
      </div>
    )
  }
  return (
    <button type="button" onClick={() => setPlaying(true)} className="content-radius relative block w-full overflow-hidden bg-ink-900">
      <img src={youtubeThumbUrl(id)} alt="" className="aspect-video w-full object-cover" loading="lazy" decoding="async" />
      <span className="absolute inset-0 flex items-center justify-center">
        <span className="material-symbols-outlined rounded-full bg-white/90 p-3 text-3xl text-ink" aria-hidden="true">
          play_arrow
        </span>
      </span>
      <span className="sr-only">Play video</span>
    </button>
  )
}

// `flow` lays the blocks out as ordinary block flow so text can wrap a floated picture, which a flex column
// cannot do. `boxedQuotes` sets a quote as a colour box of running text instead of a large pull quote.
export default function RichBody({ text, cover = null, imageWidthPct = 100, className = '', flow = false, boxedQuotes = false }) {
  const blocks = parseRichText(text)
  const hasMarker = blocks.some((block) => block.type === 'image')
  // A serif body is the per-post choice; headings stay Public Sans so the two faces contrast the way
  // an editorial page expects instead of turning the whole article into a book page.
  const serif = bodyFontOf(text) === 'serif'
  const marker = blocks.find((block) => block.type === 'image')
  const coverRatio = marker?.ratio ?? 'natural'
  let imageDrawn = false

  return (
    <div
      className={[
        flow ? 'space-y-4 leading-[1.75] text-ink' : 'flex flex-col gap-4 leading-[1.75] text-ink',
        serif ? 'font-article-serif text-[18.5px]' : 'text-[18px]',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {cover && !hasMarker && <CoverImage src={cover} widthPct={imageWidthPct} ratio={coverRatio} />}

      {blocks.map((block, index) => {
        if (block.type === 'image') {
          // Only the first marker is filled: the photo is the post's one cover, so repeating it down
          // the page would be a mistake the admin can see straight away rather than a second image.
          if (!cover || imageDrawn) return null
          imageDrawn = true
          return (
            <CoverImage key={index} src={cover} widthPct={imageWidthPct} ratio={block.ratio} />
          )
        }

        if (block.type === 'photo') {
          if (!block.url.startsWith(PHOTO_BASE)) return null
          return <img key={index} src={encodeURI(block.url)} alt="" loading="lazy" decoding="async" className="content-radius mx-auto h-auto max-w-full" />
        }

        if (block.type === 'youtube') return <YouTubeBlock key={index} url={block.url} />

        if (block.type === 'heading') {
          const Tag = block.level === 1 ? 'h2' : block.level === 2 ? 'h2' : 'h3'
          return (
            <Tag
              key={index}
              className={
                block.level === 1 || block.level === 2
                  ? 'mt-2 w-full font-display text-2xl font-bold leading-snug text-ink-900'
                  : 'mt-1 w-full font-display text-xl font-bold leading-snug text-ink-900'
              }
            >
              <Inline segments={block.segments} />
            </Tag>
          )
        }

        if (block.type === 'quote') {
          if (boxedQuotes) {
            return (
              // `flow-root` keeps the fill beside a floated picture instead of running underneath it.
              <blockquote key={index} className="flow-root whitespace-pre-line rounded-lg bg-green-900 px-6 py-5 text-white dark:bg-surface-low sm:px-8 [&_a]:text-white [&_strong]:text-white">
                <Inline segments={block.segments} />
              </blockquote>
            )
          }
          return (
            // A pull quote is set as a statement, not as an aside: large, upright and dark, with the
            // accent rule doing the attribution work.
            <blockquote
              key={index}
              className="my-2 w-full border-l-4 border-brand-orange pl-5 font-display text-[1.45em] font-bold leading-snug text-ink-900"
            >
              <Inline segments={block.segments} />
            </blockquote>
          )
        }

        if (block.type === 'list') {
          const Tag = block.ordered ? 'ol' : 'ul'
          return (
            <Tag
              key={index}
              className={[
                flow ? 'flow-root space-y-2 pl-5' : 'w-full space-y-2 pl-5',
                block.ordered ? 'list-decimal' : 'list-disc',
              ].join(' ')}
            >
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>
                  <Inline segments={item.segments} />
                </li>
              ))}
            </Tag>
          )
        }

        return (
          <p key={index} className="w-full whitespace-pre-line">
            <Inline segments={block.segments} />
          </p>
        )
      })}
    </div>
  )
}
