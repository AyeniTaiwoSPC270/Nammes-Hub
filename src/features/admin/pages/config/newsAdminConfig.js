import { NEWS_CATEGORIES } from '../../../../data/news'

export const newsAdminConfig = {
  title: 'News',
  idField: 'title',
  reviewGated: true,
  listColumns: [
    { field: 'date', label: 'Date' },
    { field: 'category', label: 'Category' },
    { field: 'title', label: 'Title' },
  ],
  fields: [
    { field: 'title', label: 'Title', type: 'text' },
    { field: 'category', label: 'Category', type: 'select', options: NEWS_CATEGORIES },
    { field: 'tone', label: 'Card color', type: 'select', options: ['green', 'orange', 'neutral'] },
    { field: 'date', label: 'Date', type: 'date' },
    { field: 'author', label: 'Author', type: 'text' },
    // `coverField` lets the editor's Preview draw the real cover at the `[image]` placeholder, so an
    // admin sees where the photo lands before saving.
    { field: 'body', label: 'Body', type: 'richtext', coverField: 'image_url' },
    { field: 'badge_tone', label: 'Badge (optional)', type: 'select', options: ['', 'new', 'updated'], optional: true },
    { field: 'badge_label', label: 'Badge label', type: 'text', optional: true },
    { field: 'image_url', widthField: 'image_width_pct', label: 'Image', type: 'image' },
    // One field, seven columns: the URL, its kind, the card preview style, where it sits in the article,
    // the runtime badge, and the preview's length and repeat (NULL = inherit the site default).
    // `coverField` is the image above -- the "no cover" warning is only knowable
    // if this field can see it.
    {
      field: 'video_url',
      label: 'Video',
      type: 'video',
      kindField: 'video_kind',
      previewField: 'video_preview',
      positionField: 'video_position',
      durationField: 'video_duration',
      secondsField: 'video_preview_seconds',
      loopField: 'video_loop',
      coverField: 'image_url',
      optional: true,
    },
    {
      field: 'email_members',
      label: 'Email members about this',
      type: 'boolean',
      default: true,
      helper: 'Untick to publish the post without sending an alert email.',
    },
  ],
}
