# Deprecations

A component or token is deprecated in writing **before** it is deleted, so a screen that was missed shows up as a
console-free, type-free surprise in review rather than at runtime.

## Format

```
- <Component or token> — deprecated <YYYY-MM-DD> — replacement <Component or token> — removal after <YYYY-MM-DD> — codemod: <command>
```

- **Removal after** is a date, not a sprint. It has to be far enough away that an admin who has not touched that screen
  sees the note first.
- **Codemod** is a command that can be run, or `none`. A deprecation with no replacement and no codemod is a rename
  somebody will do by hand at 11pm.

## Registered

_None yet._

`ui/Modal` is not deprecated — it is new and simply has no consumers; the existing dialogs use `useDialogFocus` directly.
If that is still true after the next two screens, it is a candidate for removal rather than adoption, and goes in the
table above.
