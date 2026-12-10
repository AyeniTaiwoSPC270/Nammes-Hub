import { jsonLdString } from '../../lib/jsonLd'

// JSON-LD is a `<script>` with inert text: the browser never executes `application/ld+json`, and the payload is built
// from a database row rather than typed by an admin.
export default function JsonLd({ data }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(data) }} />
}
