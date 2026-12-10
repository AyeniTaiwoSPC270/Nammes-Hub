// Serialising is separate from the component so the .jsx file exports nothing but a component — a mixed export is
// what makes Fast Refresh reload the whole module instead of the component.
//
// `JSON.stringify` escapes quotes; `<` is escaped separately because a headline containing `</script>` would otherwise
// close the element it is inside.
export function jsonLdString(data) {
  return JSON.stringify(data).replace(/</g, '\\u003c')
}
