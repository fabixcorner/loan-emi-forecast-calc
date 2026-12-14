# Project Architecture Rules

- Keep authentication dialogs controlled by page-level state when launched from dropdowns, since dropdown content unmounts after selection.
- Keep daily reducing-balance calculations separate from the existing monthly calculation so monthly results remain unchanged.
