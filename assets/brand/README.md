# Brand artwork

The füdfarmer GO lockup, as supplied.

| file | mark | block | GO |
|---|---|---|---|
| `wordmark-green.svg` | `#0E713A` | `#0E713A` | white |
| `wordmark-black.svg` | `#000000` | `#000000` | white |

These are the **source of truth**. `src/components/wordmark.tsx` holds the
same paths inline, because the project has `react-native-svg` but no
svg-transformer, and adding a Metro loader for two assets is more machinery
than the assets are worth. That component is generated from these files —
regenerate it rather than editing its coordinates by hand.

There is no supplied **reversed** variant (white mark on a coloured ground).
The app needs one for the brand-green header, so `wordmark.tsx` derives it.
If an official reversed lockup exists, it should replace that.

Note: the logo green `#0E713A` and the app's brand token `#007f30` are not
the same green. Neither has been changed to match the other. See the header
comment in `wordmark.tsx`.
