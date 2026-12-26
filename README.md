<div align="center">

<img src="preview.svg" alt="TextMend preview: broken text repaired into Persian" width="760">

# TextMend

**Repair broken RTL text, wrong-keyboard-layout text, and Finglish — entirely offline, in your browser.**

![PWA](https://img.shields.io/badge/PWA-installable-0b1020?style=flat-square)
![Offline](https://img.shields.io/badge/offline-after_first_load-067647?style=flat-square)
![EN / فارسی](https://img.shields.io/badge/EN_%2F_%D9%81%D8%A7%D8%B1%D8%B3%DB%8C-bilingual-b45309?style=flat-square)
![MIT](https://img.shields.io/badge/license-MIT-475467?style=flat-square)

[Live app](https://cwrk43.github.io/textmend/) · [All tools & guides](https://cwrk43.github.io/) · [فارسی](README.fa.md)

</div>

Persian and Arabic-script text breaks in predictable ways: PDFs and OCR
hand you character-reversed lines, documents mix Arabic ي/ك with Persian
ی/ک, the ZWNJ in می‌خواهم and کتاب‌ها goes missing, someone types Persian
on an English keyboard (`sghl` instead of سلام), or a whole message
arrives in Finglish (`salam chetori?`). TextMend fixes that mechanical
damage with transparent rules, shows you exactly what changed, and never
sends your text anywhere.

## Features

- **Bilingual interface (English / فارسی)** — switch with the EN/فارسی
  control in the header. The page direction follows the interface
  language (right-to-left in Persian, left-to-right in English), while
  the input/output areas keep the direction their content needs.
  Displayed numbers use Persian digits in the Persian interface. Your
  choice is remembered on this device under its own storage key,
  separate from your settings and personal dictionary; on first visit
  a Persian browser language starts the app in Persian.

- **Normalize Arabic-script text**
  - Arabic ي ك ة ى → Persian ی ک ه ی (the reverse direction converts
    ی ک → ي ك only — ه is not turned back into ة, since that choice is
    ambiguous — or keep letters as-is)
  - Optional tatweel (ـ) and diacritic removal
  - Conservative ZWNJ repair for common Persian prefixes/suffixes:
    می‌، نمی‌، ها، های، تر، ترین
  - Punctuation-spacing repair (URLs, e-mail addresses and file
    names such as `example.com` / `file.txt` are left intact), digit conversion
    (Latin 123 / Persian ۱۲۳ / Arabic ١٢٣), extra space and blank-line
    collapsing
- **Fix reversed RTL lines** — the classic PDF copy-paste injury.
  Detection is heuristic (reversed words matching common Persian,
  mirrored affixes, leading sentence punctuation); you can reverse
  likely lines automatically, tick individual lines, or reverse all.
- **Wrong keyboard layout, both ways** — standard Persian keyboard map:
  `sghl nkdh` → سلام دنیا and اثممخ → `hello`. Caps-Lock gibberish,
  layout punctuation (`]x,vd` → چطوری) and the two shift-layer
  letters (Shift+H → آ, Shift+C → ژ) are handled.
- **Finglish → Persian** — a dictionary of common words and spellings
  (`chetori`, `emruz`, `ketabha` → کتاب‌ها) plus a rule-based
  transliteration fallback for everything else.
- **Auto-detect suggestion** — TextMend guesses the mode from the text
  and explains why; you always make the final choice.
- **Diff view** — word-level highlighting of what was added/replaced and
  removed, with a change count (added + removed segments), so you can
  audit every repair.
- **Personal dictionary** — whole-word replacements applied after repair
  in a single pass (perfect for names; an entry for کتاب does not fire
  inside کتاب‌ها), saved locally, exportable/importable as JSON
  (import is capped at 500 entries / 1 MB and asks before replacing
  your current dictionary).
- Copy output, download as `.txt`, character/word/line counts, editable
  output, one-click samples for every mode.
- **Installable PWA** — mobile-first, accessible, dark-mode aware,
  works fully offline after first load.

## Honest limits

TextMend is rule-based, not a language model:

- Reversed-line detection needs recognizable vocabulary; a line of rare
  words may not be flagged (you can still reverse it manually).
- ZWNJ repair only covers the well-known prefixes/suffixes above; it
  will not insert every missing ZWNJ in a long text.
- Finglish conversion is **approximate**. Short vowels are usually
  unwritten in Persian script and one Latin spelling can map to several
  words, so some conversions will be wrong. The personal dictionary
  exists to pin down the words you use most.
- Keyboard conversion covers the base layer of the standard Persian
  layout (plus آ and ژ); shift-layer diacritics are not guessed. A
  word typed entirely in capitals is read as Caps Lock, so آ/ژ inside
  such a word come out as ا/ز.
- The diff is exact for ordinary texts and for localized repairs in
  long ones; if a single changed region is enormous (millions of
  word pairs), it falls back to marking the whole region, and says so.

Always review the output — the diff view is there to make that fast.

## Privacy

- Zero external requests: no CDN, no fonts, no analytics, no account.
  A restrictive Content-Security-Policy is set in the page, and all
  user text is rendered with `textContent`, never `innerHTML`.
- Your text is processed in the page and is **never stored or uploaded**.
- Only your settings, personal dictionary and interface-language
  choice are kept, in your browser's `localStorage` on your device. Export the dictionary as
  JSON if you want a backup; clear it any time from the app.

## Install

Open the app in a modern browser and choose **Install app** /
**Add to Home Screen** from the browser menu (an install button appears
in the app when the browser offers one; PNG icons at 192/512 px, a
maskable icon and an Apple touch icon are included). After the first
load over https:// (or localhost), TextMend runs fully offline on
phone and desktop; the badge in the header tells you when the offline
shell is ready. Updates are picked up on the next online visit.

## Run locally

No build step and no dependencies — vanilla HTML/CSS/JS.

```bash
# any static server works, e.g.:
python3 -m http.server 8000
# then open http://localhost:8000
```

Opening `index.html` directly from disk also works for the repair
tools, but service workers (offline/install) require `http(s)://`.

Run the tests with Node 18+ (no packages to install). They cover the
repair logic plus static checks on the manifest, service worker,
workflow, accessibility basics and secret patterns:

```bash
node --test tests/textmend.test.js
```

## Deploying with GitHub Pages

This repository includes `.github/workflows/pages.yml`, which runs
the tests, stages only the app shell (tests and docs are not
published), and deploys it with `actions/upload-pages-artifact` and
`actions/deploy-pages`. All asset paths are relative, so the app
works from a project subpath such as `/textmend/`. To use it: push
to `main`, then in the repository settings set **Pages → Build and
deployment → Source** to **GitHub Actions**.

## Project layout

| File | Purpose |
| --- | --- |
| `index.html` | App shell and accessible UI |
| `styles.css` | Mobile-first styling, RTL-aware, dark mode |
| `app.js` | Pure repair logic (Node-testable) + UI wiring |
| `manifest.webmanifest` | PWA manifest |
| `sw.js` | Versioned network-first service worker (cache fallback offline) |
| `icon.svg`, `icon-*.png`, `apple-touch-icon.png` | App icons (any / maskable / Apple) |
| `preview.svg` | Preview illustration for this README |
| `tests/` | Node tests: repair logic + static PWA/security checks |
| `README.fa.md` | Persian documentation |

## Roadmap

- Arabic and Urdu normalization presets (the letter-target option is
  the first step)
- Larger Finglish dictionary, contributed as data
- Optional ZWNJ suggestions for additional suffixes, behind a toggle
- Share-target support so text can be sent straight into TextMend
  from other apps

## License

[MIT](LICENSE) © CWRK43
