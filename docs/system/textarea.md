# Textarea

## Description
Textarea takes free text that runs past one line, such as notes for the kitchen or a reason for cancelling, and grows with what is typed.

`import { Textarea } from "@/components/ui/textarea"`, source `components/ui/textarea.tsx`, status `ready-with-gaps`.
Foundation: `shadcn textarea (base-nova, base)`. Traps checked: `trap/color-only-status` (States: invalid shows the caller's error text, not only a red border), `trap/reduced-motion-ignored` n/a because only `transition-colors` runs, `trap/motion-layout-property` (Motion: colours only), `trap/loading-layout-shift` n/a because Textarea has no loading state, `trap/decor-pointer` n/a because Textarea draws no decoration.

### Foundation
| Given by the foundation | Added by the team |
|---|---|
| shadcn base-nova `textarea`: a native `textarea` with `data-slot="textarea"`, `field-sizing-content min-h-16`, forwarding every `textarea` prop | The field classes are copied from Input (`rounded-lg`, `px-2.5`, `py-2`, `text-base md:text-sm`, focus, disabled, invalid and dark styles) so a form's fields match |

## Examples
Default: `docs/system/examples/textarea/default.tsx`.

Real uses, 13 call sites: four in the flag and review forms (the flag details `components/credits/flag-credit-form.tsx:61` and `app/(app)/sales/flag-sale-form.tsx:72`, and the reviewer's notes `components/credits/credit-review-drawer.tsx:195` and `components/credits/credit-review-drawer.tsx:214`), the Ask question box `app/(app)/analytics/explore-ask.tsx:225`, which grows with the text, and Bola's question box `components/assistant/assistant.tsx:223`. The supplier forms add the notes of Receive from partner and Return to partner, `app/(app)/inventory/forms/partner-stock-form.tsx:101`, the note on a partner payment, `app/(app)/suppliers/statement-payment-form.tsx:79`, and the note for the supplier on an issue, `app/(app)/suppliers/issue-form.tsx:75` and `app/(app)/suppliers/supplier-issues-tab.tsx:93`, staff asking for changes to or rejecting an offered product, `app/(app)/suppliers/proposal-answer-form.tsx:54` and `app/(app)/suppliers/proposal-answer-form.tsx:87`, and a supplier's note on an offer, `app/portal/(app)/offer-form.tsx:161`, each a labelled field joined by `htmlFor`. Elsewhere the app draws 14 raw native textareas (`rg -n '<textarea' app components lib --glob '*.tsx'`), such as `app/(app)/kitchen/job-form-sections.tsx:168`, `app/(app)/engagement/enquiry-form.tsx:50` and `app/(app)/suppliers/supplier-form.tsx:225`. Each one rebuilds the field look from an input class plus its own height. Moving them onto Textarea is migration work, not part of this spec.

### Example files
| File | Covers | Caption |
|---|---|---|
| `docs/system/examples/textarea/default.tsx` | default | A textarea with a visible label joined by htmlFor and a placeholder hint, the way kitchen notes read |
| `docs/system/examples/textarea/states.tsx` | state:disabled | Disabled and invalid textareas, the invalid one tied to its error line by aria-describedby |
| `docs/system/examples/textarea/states.tsx` | state:invalid | The same file, the "Reason for cancelling" field |
| `docs/system/examples/textarea/default.tsx` | composition:Label | The Label joined by `htmlFor` above the field |

## Variants
Not applicable: Textarea has no variant props. Height grows with content from `min-h-16`.

## States
| State | Trigger | What the user can do | Shown by, besides color | Checked by |
|---|---|---|---|---|
| Empty | No value | Type | The placeholder, when the caller gives one | screenshot |
| Filled | A value | Edit the text | The text, and the field grows to fit it | screenshot |
| Focus visible | Focus | Type | A 3px ring round the field (`ring-3 ring-ring/50`) | screenshot |
| Invalid | `aria-invalid` from the caller | Fix the text | A red border and ring, and the caller's error text | screenshot |
| Disabled | `disabled` | Nothing, it ignores input | 50% opacity, a tinted fill and a not-allowed cursor | screenshot |

### State precedence
- Invalid and focus visible: both show. The ring is red.
- Disabled and filled: both show. The text stays readable at 50% opacity.
- Empty and filled: filled wins. The placeholder goes when text is typed.

### Motion
| Trigger | Kind | Preset | Properties | Reduced motion |
|---|---|---|---|---|
| Focus, blur or a change of invalid state | input | `transition-colors`, Tailwind's 150ms default, no named preset | background-color, border-color, color | Not handled, a 150ms colour fade only (NEEDS REVIEW) |

## Props
gen-docs writes the table from `React.ComponentProps<'textarea'>`. Textarea adds no props of its own.
- `className`: overrides the field classes, such as a taller `min-h-28` for a long message.

## Usage

### When to use
- Free text that may run past one line, such as notes, a reason, a description or a message.

### When not to use
- A single line of text, such as a name, or a date. Use DateField instead for a date, and the single-line `components/ui/input.tsx` field (not in the registry yet) for the rest.
- A fixed set of answers. Use Select instead.

### Rules
- Not applicable: Textarea has 13 call sites, in the flag and review forms, the two question boxes and the supplier forms, and none has been turned into a rule yet. The raw-textarea migration (G-04) brings more.

### Content
- Not applicable: Textarea renders no text of its own. The label and placeholder are the caller's, in sentence case, such as "Notes for the kitchen".

### Anti-slop
- Not applicable: no rule has app evidence yet. The 14 raw native textareas are counted under Examples.

### Limits
- Not applicable: no length limit is built in. Callers pass `maxLength`, 500 or 2000 at today's raw call sites.

## Accessibility
Rests on a native `textarea`, which takes focus, reads its value and joins forms with no extra work. It has no visible name of its own, so the caller joins a Label with `id` and `htmlFor`, or passes `aria-label`, and ties error text with `aria-describedby`.

### Keyboard
| Key | Where focus is | Effect | Focus after | Checked by |
|---|---|---|---|---|
| Tab | Before the textarea | Moves focus into it and draws the ring | The textarea | by hand |
| Enter | In the textarea | Adds a new line, never submits the form | The textarea | by hand |

### ARIA
| Part | Role | Accessible name from | States and properties | Announced | Checked by |
|---|---|---|---|---|---|
| Textarea | textbox (multi-line) | The joined Label, or `aria-label` | `aria-invalid`, `aria-describedby`, `required`, `disabled` | Name, role, value and the described error | by hand |

## Tokens
| Part | State | Token |
|---|---|---|
| Border | default | `border-input` (`--input`) |
| Placeholder | empty | `text-muted-foreground` (`--muted-foreground`) |
| Border and ring | focus visible | `border-ring`, `ring-ring/50` (`--ring`) |
| Border and ring | invalid | `border-destructive`, `ring-destructive/20` (`--destructive`) |
| Fill | disabled | `bg-input/50` (`--input` at 50%) |
| Radius | all | `rounded-lg` (`--radius-lg`) |

## Related
- Input: the single-line field whose styles Textarea copies.
- Label: names the textarea through `htmlFor`.
