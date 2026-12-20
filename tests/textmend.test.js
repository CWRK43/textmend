'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const T = require('../app.js');

const ROOT = path.join(__dirname, '..');
const read = (name) => fs.readFileSync(path.join(ROOT, name), 'utf8');

const ZWNJ = '\u200C';

/* ---------------- normalization ---------------- */

test('Arabic letters normalize to Persian by default', () => {
  // دنيا / كتاب / مدرسة written with Arabic ي ك ة
  assert.equal(T.normalizeArabicScript('سلام دنيا، اين كتاب در مدرسة است'),
    'سلام دنیا، این کتاب در مدرسه است');
});

test('letter target can be Arabic or keep', () => {
  assert.equal(T.normalizeArabicScript('دنیا کتاب', { target: 'arabic' }), 'دنيا كتاب');
  assert.equal(T.normalizeArabicScript('دنيا كتاب', { target: 'keep' }), 'دنيا كتاب');
});

test('tatweel is removed, diacritics only on request', () => {
  assert.equal(T.normalizeArabicScript('سلـــام'), 'سلام');
  const vocalized = 'سَلَام'; // with fatha diacritics
  assert.equal(T.normalizeArabicScript(vocalized), vocalized);
  assert.equal(T.normalizeArabicScript(vocalized, { removeDiacritics: true }), 'سلام');
});

test('ZWNJ: prefixes می / نمی join the next word', () => {
  assert.equal(T.fixZwnj('من می خواهم بروم'), 'من می' + ZWNJ + 'خواهم بروم');
  assert.equal(T.fixZwnj('او نمی داند'), 'او نمی' + ZWNJ + 'داند');
});

test('ZWNJ: suffixes ها های تر ترین join the previous word', () => {
  assert.equal(T.fixZwnj('کتاب ها'), 'کتاب' + ZWNJ + 'ها');
  assert.equal(T.fixZwnj('کتاب های من'), 'کتاب' + ZWNJ + 'های من');
  assert.equal(T.fixZwnj('بزرگ تر'), 'بزرگ' + ZWNJ + 'تر');
  assert.equal(T.fixZwnj('بزرگ ترین خانه'), 'بزرگ' + ZWNJ + 'ترین خانه');
});

test('ZWNJ: stray spaces around an existing ZWNJ are removed', () => {
  assert.equal(T.fixZwnj('می ' + ZWNJ + ' خواهم'), 'می' + ZWNJ + 'خواهم');
});

test('ZWNJ rules stay conservative for ordinary words', () => {
  assert.equal(T.fixZwnj('سلام دنیا'), 'سلام دنیا');
});

test('punctuation spacing is repaired without breaking numbers', () => {
  assert.equal(T.fixPunctuationSpacing('سلام ، دنیا .'), 'سلام، دنیا.');
  assert.equal(T.fixPunctuationSpacing('ساعت 12:30 است'), 'ساعت 12:30 است');
  assert.equal(T.fixPunctuationSpacing('عدد 3.14 است'), 'عدد 3.14 است');
  assert.equal(T.fixPunctuationSpacing('سلام.دنیا'), 'سلام. دنیا');
});

test('digit conversion between Latin, Persian, and Arabic sets', () => {
  assert.equal(T.convertDigits('سال 2026', 'persian'), 'سال ۲۰۲۶');
  assert.equal(T.convertDigits('سال ۲۰۲۶', 'latin'), 'سال 2026');
  assert.equal(T.convertDigits('عام ٢٠٢٦', 'persian'), 'عام ۲۰۲۶');
  assert.equal(T.convertDigits('2026', 'arabic'), '٢٠٢٦');
  assert.equal(T.convertDigits('2026', 'keep'), '2026');
});

test('collapse options squeeze spaces and blank lines', () => {
  assert.equal(
    T.normalizeArabicScript('سلام    دنیا\n\n\n\nخوبی', {
      collapseSpaces: true, collapseNewlines: true
    }),
    'سلام دنیا\n\nخوبی');
});

/* ---------------- reversed RTL lines ---------------- */

test('reversed-line detection flags PDF-style damage', () => {
  assert.equal(T.detectReversedLine('ایند مالس').likely, true); // سلام دنیا reversed
  assert.equal(T.detectReversedLine('.تسا بوخ باتک نیا').likely, true);
});

test('reversed-line detection leaves normal Persian alone', () => {
  assert.equal(T.detectReversedLine('سلام دنیا این کتاب خوب است').likely, false);
  assert.equal(T.detectReversedLine('hello world').likely, false);
  assert.equal(T.detectReversedLine('').likely, false);
});

test('reverseLine restores the original line and swaps brackets', () => {
  assert.equal(T.reverseLine('ایند مالس'), 'سلام دنیا');
  assert.equal(T.reverseLine('.تسا بوخ باتک نیا'), 'این کتاب خوب است.');
  assert.equal(T.reverseLine(')مالس('), '(سلام)');
});

test('reverseRtlLines only touches likely lines by default', () => {
  const input = 'ایند مالس\nاین خط سالم است';
  assert.equal(T.reverseRtlLines(input, { onlyLikely: true }),
    'سلام دنیا\nاین خط سالم است');
});

test('reverseSelectedLines reverses exactly the chosen lines', () => {
  assert.equal(T.reverseSelectedLines('ایند مالس\nتسا بوخ', [1]),
    'ایند مالس\nخوب است');
});

/* ---------------- keyboard layout ---------------- */

test('English-layout gibberish becomes Persian', () => {
  assert.equal(T.englishLayoutToPersian('sghl'), 'سلام');
  assert.equal(T.englishLayoutToPersian('sghl nkdh'), 'سلام دنیا');
  assert.equal(T.englishLayoutToPersian(']x,vd?'), 'چطوری؟');
  assert.equal(T.englishLayoutToPersian(';jhf'), 'کتاب');
});

test('Caps-Lock gibberish still converts, H gives آ', () => {
  assert.equal(T.englishLayoutToPersian('SGHL'), 'سلام');
  assert.equal(T.englishLayoutToPersian('H'), 'آ');
});

test('Persian-layout gibberish becomes English', () => {
  assert.equal(T.persianLayoutToEnglish('اثممخ'), 'hello');
  assert.equal(T.persianLayoutToEnglish('سلام'), 'sghl');
  assert.equal(T.persianLayoutToEnglish('چطوری'), ']x,vd');
});

test('keyboard conversion round-trips the base layer', () => {
  const persian = 'سلام دنیا چطوری کتاب خانه';
  assert.equal(
    T.englishLayoutToPersian(T.persianLayoutToEnglish(persian)), persian);
});

/* ---------------- Finglish ---------------- */

test('Finglish dictionary words convert', () => {
  assert.equal(T.finglishToPersian('salam donya'), 'سلام دنیا');
  assert.equal(T.finglishToPersian('chetori? khubi?'), 'چطوری؟ خوبی؟');
  assert.equal(T.finglishToPersian('man emruz khane miram'),
    'من امروز خانه می‌رم');
});

test('Finglish glued suffixes get a ZWNJ', () => {
  assert.equal(T.finglishToPersian('ketabha'), 'کتاب' + ZWNJ + 'ها');
  assert.equal(T.finglishToPersian('bozorgtar'), 'بزرگ' + ZWNJ + 'تر');
});

test('Finglish fallback transliterates unknown words approximately', () => {
  assert.equal(T.finglishToPersian('baba'), 'بابا');
  assert.equal(T.transliterateWord('khosh'), 'خوش'); // digraph kh + sh
});

test('Finglish keeps digits and converts sentence punctuation', () => {
  assert.equal(T.finglishToPersian('salam, man 2 ketab daram'),
    'سلام، من 2 کتاب دارم');
});

/* ---------------- mode detection ---------------- */

test('detectMode suggests the right mode for each damage type', () => {
  assert.equal(T.detectMode('سلام دنيا اين كتاب است').mode, 'normalize');
  assert.equal(T.detectMode('ایند مالس\n.تسا بوخ باتک نیا').mode, 'reversed');
  assert.equal(T.detectMode('sghl nkdh ]x,vd?').mode, 'keyboard-en-fa');
  assert.equal(T.detectMode('اثممخ').mode, 'keyboard-fa-en');
  assert.equal(T.detectMode('salam chetori man khubam').mode, 'finglish');
});

/* ---------------- repair dispatcher + dictionary ---------------- */

test('repair runs a full normalize pass', () => {
  const out = T.repair(
    'سلام دنيا ! من مي خواهم كتاب ها را بخوانم . قيمت 123 تومان است .',
    'normalize', { digits: 'persian', collapseSpaces: true });
  assert.equal(out,
    'سلام دنیا! من می‌خواهم کتاب‌ها را بخوانم. قیمت ۱۲۳ تومان است.');
});

test('repair can normalize after keyboard conversion', () => {
  assert.equal(
    T.repair('sghl nkdh', 'keyboard-en-fa', { normalizeAfter: true }),
    'سلام دنیا');
});

test('personal dictionary replaces whole words only, longest first', () => {
  const result = T.applyPersonalDictionary('سلام تهرانی و تهران', [
    { from: 'تهران', to: 'Tehran' }
  ]);
  assert.equal(result.text, 'سلام تهرانی و Tehran');
  assert.equal(result.replacements, 1);
});

test('personal dictionary handles consecutive and punctuated matches', () => {
  const result = T.applyPersonalDictionary('تهران تهران،تهران', [
    { from: 'تهران', to: 'Tehran' }
  ]);
  assert.equal(result.text, 'Tehran Tehran،Tehran');
  assert.equal(result.replacements, 3);
});

test('personal dictionary applies after repair', () => {
  assert.equal(
    T.repair('salam tehran', 'finglish', {
      dictionary: [{ from: 'تهران', to: 'Tehran' }]
    }),
    'سلام Tehran');
});

test('dictionary import validation rejects bad payloads', () => {
  assert.deepEqual(T.validateDictionaryImport([{ from: ' a ', to: 'ب' }]),
    [{ from: 'a', to: 'ب' }]);
  assert.throws(() => T.validateDictionaryImport({ from: 'a' }));
  assert.throws(() => T.validateDictionaryImport([{ from: '', to: 'x' }]));
  assert.throws(() => T.validateDictionaryImport([{ from: 'a' }]));
});

/* ---------------- diff + counts ---------------- */

test('diffWords highlights added and removed words', () => {
  const diff = T.diffWords('سلام دنیا', 'سلام زیبا دنیا');
  assert.equal(diff.changeCount, 1);
  assert.ok(diff.segments.some(s => s.type === 'added' && s.text.includes('زیبا')));
  assert.ok(diff.segments.some(s => s.type === 'same' && s.text.includes('سلام')));
});

test('diffWords reports replacements as remove + add', () => {
  const diff = T.diffWords('sghl', 'سلام');
  assert.equal(diff.changeCount, 2);
  assert.deepEqual(diff.segments.map(s => s.type), ['removed', 'added']);
});

test('diffWords of identical text has no changes', () => {
  const diff = T.diffWords('سلام دنیا', 'سلام دنیا');
  assert.equal(diff.changeCount, 0);
});

test('countText counts characters, words, and lines', () => {
  assert.deepEqual(T.countText('سلام دنیا\nخوبی'),
    { characters: 14, words: 3, lines: 2 });
  assert.deepEqual(T.countText(''), { characters: 0, words: 0, lines: 0 });
});

/* ---------------- audit regressions: normalization ---------------- */

test('ZWNJ repair treats NBSP and narrow NBSP as separators', () => {
  assert.equal(T.fixZwnj('می\u00A0خواهم'), 'می' + ZWNJ + 'خواهم');
  assert.equal(T.fixZwnj('کتاب\u202Fها'), 'کتاب' + ZWNJ + 'ها');
  assert.equal(T.fixZwnj('بزرگ تر ها'), 'بزرگ' + ZWNJ + 'تر' + ZWNJ + 'ها');
});

test('punctuation repair leaves URLs, e-mail and file names intact', () => {
  assert.equal(
    T.fixPunctuationSpacing('به https://example.com/path?a=1,2 برو'),
    'به https://example.com/path?a=1,2 برو');
  assert.equal(T.fixPunctuationSpacing('ایمیل a.b@example.com است'),
    'ایمیل a.b@example.com است');
  assert.equal(T.fixPunctuationSpacing('فایل file.txt و example.com'),
    'فایل file.txt و example.com');
  // …while real sentence glue is still repaired.
  assert.equal(T.fixPunctuationSpacing('سلام.Hello'), 'سلام. Hello');
  assert.equal(T.fixPunctuationSpacing('توجه:سلام'), 'توجه: سلام');
  assert.equal(T.fixPunctuationSpacing('ساعت 12:30 و نسبت a:b'),
    'ساعت 12:30 و نسبت a:b');
});

test('collapseNewlines treats whitespace-only lines as blank', () => {
  assert.equal(
    T.normalizeArabicScript('a\n  \n\t\n  \nb', { collapseNewlines: true }),
    'a\n\nb');
});

test('collapse options apply even when normalize-after is off', () => {
  assert.equal(
    T.repair('salam    chetori\n\n\nkhubi', 'finglish', {
      normalizeAfter: false, collapseSpaces: true, collapseNewlines: true
    }),
    'سلام چطوری\n\nخوبی');
  assert.equal(
    T.repair('sghl    nkdh', 'keyboard-en-fa', {
      normalizeAfter: false, collapseSpaces: true
    }),
    'سلام دنیا');
});

/* ---------------- audit regressions: keyboard / finglish ---------------- */

test('shift-layer letters H and C convert both ways', () => {
  assert.equal(T.englishLayoutToPersian('C'), 'ژ');
  assert.equal(T.englishLayoutToPersian('Chgi'), 'ژاله');
  assert.equal(T.persianLayoutToEnglish('ژاله'), 'Chgi');
  // Caps-Lock words still map C/H as their base letters.
  assert.equal(T.englishLayoutToPersian('SGHL'), 'سلام');
});

test('Finglish punctuation is converted and spaced, numbers kept', () => {
  assert.equal(T.finglishToPersian('salam,chetori?'), 'سلام، چطوری؟');
  assert.equal(T.finglishToPersian('salam ; chetori ?'), 'سلام؛ چطوری؟');
  assert.equal(T.finglishToPersian('man 1,000 toman daram'),
    'من 1,000 تومان دارم');
});

test('Finglish vowel digraphs are position-sensitive', () => {
  assert.equal(T.transliterateWord('daneshjoo'), 'دانشجو');
  assert.equal(T.transliterateWord('salaam'), 'سالام');
  assert.equal(T.transliterateWord('khoosh'), 'خوش');
  assert.equal(T.finglishToPersian('anha inha'), 'آن‌ها این‌ها');
});

test('detectMode does not suggest converting plain English or digits', () => {
  assert.equal(T.detectMode('hello world').mode, 'normalize');
  assert.equal(T.detectMode('the book is good').mode, 'normalize');
  assert.equal(T.detectMode('۱۲۳۴').confidence, 'low');
  assert.equal(T.detectMode('salam chetori').mode, 'finglish');
});

/* ---------------- audit regressions: dictionary ---------------- */

test('dictionary replacement is single-pass, never cascading', () => {
  const result = T.applyPersonalDictionary('a b', [
    { from: 'a', to: 'b' }, { from: 'b', to: 'c' }
  ]);
  assert.equal(result.text, 'b c');
  assert.equal(result.replacements, 2);
});

test('dictionary whole-word boundary respects ZWNJ compounds', () => {
  const result = T.applyPersonalDictionary('کتاب‌ها و کتاب', [
    { from: 'کتاب', to: 'book' }
  ]);
  assert.equal(result.text, 'کتاب‌ها و book');
  assert.equal(result.replacements, 1);
});

test('dictionary import dedupes case-insensitively, last wins', () => {
  assert.deepEqual(
    T.validateDictionaryImport([{ from: 'a', to: '1' }, { from: 'A', to: '2' }]),
    [{ from: 'A', to: '2' }]);
});

test('dictionary import rejects control and bidi-override characters', () => {
  assert.throws(() => T.validateDictionaryImport([{ from: 'a\u202E', to: 'b' }]));
  assert.throws(() => T.validateDictionaryImport([{ from: 'a', to: 'b\u2066' }]));
  assert.throws(() => T.validateDictionaryImport([{ from: 'a\nb', to: 'c' }]));
  assert.throws(() =>
    T.validateDictionaryImport([{ from: 'a', to: 'x'.repeat(201) }]));
});

/* ---------------- audit regressions: diff ---------------- */

test('diff stays exact for a localized change in a long text', () => {
  const before = Array(3000).fill('سلام').join(' ');
  const after = before.replace(/سلام$/, 'دنیا');
  const diff = T.diffWords(before, after);
  assert.equal(diff.truncated, false);
  assert.equal(diff.changeCount, 2);
  assert.equal(diff.segments[diff.segments.length - 1].text, 'دنیا');
});

test('diff coarse fallback marks the whole changed region', () => {
  const before = Array(3000).fill('سلام').join(' ');
  const after = Array(3000).fill('دنیا').join(' ');
  const diff = T.diffWords(before, after);
  assert.equal(diff.truncated, true);
  assert.deepEqual(diff.segments.map((s) => s.type), ['removed', 'added']);
});

/* ---------------- static checks: PWA / subpath ---------------- */

test('manifest is installable and subpath-relative', () => {
  const manifest = JSON.parse(read('manifest.webmanifest'));
  assert.equal(manifest.start_url, '.');
  assert.equal(manifest.scope, '.');
  assert.equal(manifest.display, 'standalone');
  const byPurpose = (purpose) =>
    manifest.icons.filter((i) => (i.purpose || 'any').includes(purpose));
  assert.ok(byPurpose('any').some((i) => i.sizes === '192x192' && i.type === 'image/png'));
  assert.ok(byPurpose('any').some((i) => i.sizes === '512x512' && i.type === 'image/png'));
  assert.ok(byPurpose('maskable').some((i) => i.sizes === '512x512'));
  for (const icon of manifest.icons) {
    assert.ok(!icon.src.startsWith('/'), 'icon src must be relative: ' + icon.src);
    assert.ok(fs.existsSync(path.join(ROOT, icon.src)), 'missing icon ' + icon.src);
  }
});

test('PNG icons really are PNGs of the declared size', () => {
  const expected = {
    'icon-192.png': 192, 'icon-512.png': 512,
    'icon-maskable-512.png': 512, 'apple-touch-icon.png': 180
  };
  for (const [file, size] of Object.entries(expected)) {
    const buf = fs.readFileSync(path.join(ROOT, file));
    assert.deepEqual([...buf.subarray(0, 8)],
      [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], file + ' signature');
    assert.equal(buf.readUInt32BE(16), size, file + ' width');
    assert.equal(buf.readUInt32BE(20), size, file + ' height');
  }
});

test('no absolute asset paths anywhere (GitHub Pages subpath safe)', () => {
  for (const file of ['index.html', 'app.js', 'sw.js', 'styles.css']) {
    const src = read(file);
    assert.ok(!/(?:src|href)="\//.test(src), file + ' has absolute src/href');
    assert.ok(!/url\(\s*\//.test(src), file + ' has absolute CSS url');
    assert.ok(!/register\(\s*'\//.test(src), file + ' registers SW absolutely');
  }
  assert.ok(read('app.js').includes("register('sw.js')"));
});

test('service worker only deletes its own caches and is network-first', () => {
  const sw = read('sw.js');
  assert.ok(sw.includes("key.indexOf('textmend-') === 0"));
  assert.ok(!/caches\.delete\(key\)\s*:/.test(sw.replace(/stale \? caches\.delete\(key\)/, '')));
  const fetchAt = sw.indexOf('fetch(request)');
  const matchAt = sw.indexOf('caches.match(request');
  assert.ok(fetchAt >= 0 && matchAt > fetchAt, 'network first, cache fallback');
  for (const shellFile of ['index.html', 'styles.css', 'app.js',
    'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
    'icon-maskable-512.png', 'apple-touch-icon.png']) {
    assert.ok(sw.includes("'./" + shellFile + "'"), 'SW shell missing ' + shellFile);
    assert.ok(fs.existsSync(path.join(ROOT, shellFile)), 'missing ' + shellFile);
  }
});

/* ---------------- static checks: security / privacy ---------------- */

test('app renders user text without innerHTML and loads nothing external', () => {
  const app = read('app.js');
  const html = read('index.html');
  const css = read('styles.css');
  for (const [name, src] of [['app.js', app], ['index.html', html], ['styles.css', css]]) {
    assert.ok(!/\.(?:innerHTML|outerHTML)\s*=|insertAdjacentHTML|document\.write|eval\(/.test(src),
      name + ' must not inject HTML');
    // No external resource references (a bare "https://" inside a
    // user-facing sentence or a URL-matching regex is not a request).
    assert.ok(!/(?:src|href)\s*=\s*["']https?:\/\//.test(src),
      name + ' must not load external resources');
    assert.ok(!/url\(\s*["']?https?:\/\//.test(src),
      name + ' must not load external CSS resources');
    assert.ok(!/fetch\(\s*["']https?:\/\//.test(src),
      name + ' must not fetch external URLs');
  }
  assert.ok(!/@import/.test(css));
  assert.ok(html.includes('Content-Security-Policy'));
  assert.ok(html.includes("default-src 'self'"));
  // Text is never persisted: storage keys are settings + dictionary only.
  const storageKeys = [...app.matchAll(/'(textmend\.[a-z]+\.v1)'/g)].map((m) => m[1]);
  assert.deepEqual([...new Set(storageKeys)].sort(),
    ['textmend.dictionary.v1', 'textmend.settings.v1']);
});

test('no secret or personal-data patterns in the repository files', () => {
  const files = ['index.html', 'app.js', 'styles.css', 'sw.js',
    'manifest.webmanifest', 'README.md', 'LICENSE', '.gitignore',
    '.github/workflows/pages.yml', 'tests/textmend.test.js'];
  const patterns = [
    /ghp_[A-Za-z0-9]{20,}/, /github_pat_[A-Za-z0-9_]{20,}/,
    /BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY/,
    /sk-[A-Za-z0-9]{20,}/, /AKIA[0-9A-Z]{16}/,
    /\/home\/[a-z]+\//, /[A-Za-z0-9._%+-]+@gmail\.com/
  ];
  for (const file of files) {
    const src = read(file);
    for (const pattern of patterns) {
      assert.ok(!pattern.test(src), file + ' matches ' + pattern);
    }
  }
});

/* ---------------- static checks: accessibility / dead controls ---------------- */

test('hidden attribute cannot be overridden by author display rules', () => {
  assert.ok(/\[hidden\]\s*\{\s*display:\s*none\s*!important/.test(read('styles.css')));
});

test('every button and input in the HTML is wired in app.js', () => {
  const html = read('index.html');
  const app = read('app.js');
  const ids = [...html.matchAll(/<(?:button|input|select|textarea)[^>]*\bid="([^"]+)"/g)]
    .map((m) => m[1]);
  assert.ok(ids.length >= 25);
  for (const id of ids) {
    assert.ok(app.includes("'" + id + "'"), id + ' is not referenced in app.js');
  }
  // No duplicate ids.
  const allIds = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(allIds).size, allIds.length);
});

function luminance(hex) {
  const rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}
function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

test('text contrast meets WCAG AA in light and dark themes', () => {
  const css = read('styles.css');
  const vars = (block) => Object.fromEntries(
    [...block.matchAll(/(--[\w-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1], m[2]]));
  const light = vars(css.split('@media (prefers-color-scheme: dark)')[0]);
  const dark = { ...light, ...vars(css.split('@media (prefers-color-scheme: dark)')[1]) };
  for (const [name, v] of [['light', light], ['dark', dark]]) {
    for (const [fg, bg] of [
      ['--text', '--surface'], ['--muted', '--surface'],
      ['--muted', '--surface-muted'], ['--on-accent', '--accent'],
      ['--added-text', '--added-bg'], ['--removed-text', '--removed-bg'],
      ['--text', '--warn-bg']
    ]) {
      assert.ok(contrast(v[fg], v[bg]) >= 4.5,
        `${name} ${fg} on ${bg} = ${contrast(v[fg], v[bg]).toFixed(2)}`);
    }
    // Input/button boundaries need 3:1 against the surface.
    assert.ok(contrast(v['--border'], v['--surface']) >= 3,
      `${name} border contrast`);
  }
});

/* ---------------- static checks: workflow / README ---------------- */

test('Pages workflow tests first and publishes only the app shell', () => {
  const workflow = read('.github/workflows/pages.yml');
  assert.ok(workflow.includes('node --test tests/textmend.test.js'));
  assert.ok(workflow.includes('path: _site'));
  assert.ok(!/path:\s*\.\s*$/m.test(workflow), 'must not upload the whole repo');
  for (const shellFile of ['index.html', 'styles.css', 'app.js',
    'manifest.webmanifest', 'sw.js', 'icon-192.png', 'icon-512.png',
    'icon-maskable-512.png', 'apple-touch-icon.png']) {
    assert.ok(workflow.includes(shellFile), 'workflow staging missing ' + shellFile);
  }
  assert.ok(workflow.includes('pages: write'));
  assert.ok(workflow.includes('id-token: write'));
});

test('README links and claims match the shipped files', () => {
  const readme = read('README.md');
  for (const link of [...readme.matchAll(/\]\(([^)]+)\)/g)].map((m) => m[1])) {
    if (/^https?:/.test(link)) continue;
    assert.ok(fs.existsSync(path.join(ROOT, link)), 'broken README link ' + link);
  }
  assert.ok(readme.includes('approximate'), 'Finglish must be labelled approximate');
  assert.ok(read('index.html').includes('(approximate)'));
  assert.ok(read('LICENSE').startsWith('MIT License'));
});

test('auto reversed-line selection follows the only-likely option', () => {
  const text = 'ایند مالس\nاین خط سالم است\n\nتسا بوخ';
  assert.deepEqual(T.autoSelectedReversedLines(text, true), [0, 3]);
  assert.deepEqual(T.autoSelectedReversedLines(text, false), [0, 1, 3]);
  // The UI must re-derive the selection when the option toggles,
  // otherwise the checkbox is a dead control.
  const app = read('app.js');
  assert.ok(/opt-only-likely'\)\.addEventListener\('change', function \(\) \{\s*state\.selectedLines = null;/.test(app));
});

test('stored dictionary salvage keeps valid entries, drops bad ones', () => {
  assert.deepEqual(
    T.salvageDictionaryEntries([
      { from: 'tehran', to: 'تهران' },
      { from: '', to: 'x' },
      { from: 'bad\u202E', to: 'y' },
      'nonsense',
      { from: 'salam', to: 'سلام' }
    ]),
    [{ from: 'tehran', to: 'تهران' }, { from: 'salam', to: 'سلام' }]);
  assert.deepEqual(T.salvageDictionaryEntries('not an array'), []);
  assert.deepEqual(T.salvageDictionaryEntries(null), []);
});

test('dictionary import in the UI is size-capped and confirm-gated', () => {
  const app = read('app.js');
  assert.ok(app.includes('file.size > 1048576'));
  assert.ok(app.includes('window.confirm'));
});
