# UI component inventory

`src/components/ui` — the primitives the rest of the app composes. Counts are `grep -rl 'ui/<Name>' src --include=*.jsx`
at the time of writing: a component with a count of 1 is either new or on its way out, and both are worth knowing.

| Component | What it is for | Files using it |
|---|---|---|
| `Button` | The only button in the design system; variants cover solid, outline and quiet | 95 |
| `ErrorState` | A failed read, with a retry action and a plain-language message | 70 |
| `Skeleton` | Loading placeholder that matches the shape of what is coming | 58 |
| `EmptyState` | "Nothing here" with an optional next action | 41 |
| `FormField` | Label, hint, error and the input, wired for screen readers | 37 |
| `Reveal` | Enter animation on scroll | 29 |
| `Badge` | Small status label | 25 |
| `Toggle` | Binary switch with a real label | 12 |
| `Table` | Admin data tables, including the empty and error states | 9 |
| `Card` | Generic surface. Most public cards now use `content/ContentCards` instead | 3 |
| `Toast` | Transient feedback, rendered by `ToastProvider` | 1 |
| `ImageReveal` | Photo that fades in once decoded | 1 |
| `Modal` | Dialog primitive with the focus trap. **No consumers yet** — the eight existing dialogs use `useDialogFocus` directly | 0 |

## Rules that are enforced by tests

- **Contrast**: `src/lib/tokens.test.js` reads `src/index.css` and asserts the foreground/background pairs the product
  uses, in both themes, at 4.5:1.
- **Icons**: `src/lib/iconFont.test.js` fails if a `material-symbols-outlined` name is not in the `icon_names=` list in
  `index.html`.
- **No raw colour**: `npm run drift` reports hex values outside `src/index.css`. It is a report, not a gate — 93 uses
  exist today, most of them in `src/lib/formTheme.js`, which validates a user-chosen palette.

## When to add a component here

When two screens need the same thing *and* it carries behaviour (focus management, an error contract, a loading shape).
A file that only re-arranges `div`s belongs in the screen that uses it.
