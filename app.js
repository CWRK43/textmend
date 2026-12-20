'use strict';

/* TextMend — offline repair of broken RTL text, wrong-keyboard-layout
   text, and Finglish. Vanilla JS, zero external requests.
   Pure logic first (unit-tested in Node), DOM wiring at the bottom. */

var ZWNJ = '\u200C';

/* ------------------------------------------------------------------ */
/* Arabic-script normalization                                        */
/* ------------------------------------------------------------------ */

var TO_PERSIAN = {
  '\u064A': '\u06CC', // ي -> ی
  '\u0643': '\u06A9', // ك -> ک
  '\u0629': '\u0647', // ة -> ه
  '\u0649': '\u06CC', // ى -> ی
  '\u0671': '\u0627', // ٱ -> ا
  '\u06BE': '\u0647', // ھ -> ه
  '\u06C1': '\u0647', // ہ -> ه
  '\u06D2': '\u06CC'  // ے -> ی
};

var TO_ARABIC = {
  '\u06CC': '\u064A', // ی -> ي
  '\u06A9': '\u0643'  // ک -> ك  (ه -> ة is ambiguous, deliberately skipped)
};

var LATIN_DIGITS = '0123456789';
var PERSIAN_DIGITS = '\u06F0\u06F1\u06F2\u06F3\u06F4\u06F5\u06F6\u06F7\u06F8\u06F9';
var ARABIC_DIGITS = '\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669';

function convertDigits(text, target) {
  if (!target || target === 'keep') return text;
  var sets = { latin: LATIN_DIGITS, persian: PERSIAN_DIGITS, arabic: ARABIC_DIGITS };
  var dest = sets[target];
  if (!dest) return text;
  return text.replace(/[0-9\u06F0-\u06F9\u0660-\u0669]/g, function (ch) {
    var idx = LATIN_DIGITS.indexOf(ch);
    if (idx < 0) idx = PERSIAN_DIGITS.indexOf(ch);
    if (idx < 0) idx = ARABIC_DIGITS.indexOf(ch);
    return idx < 0 ? ch : dest[idx];
  });
}

/* Conservative ZWNJ rules: only well-known Persian prefixes/suffixes
   separated by a plain space. Anything ambiguous is left alone. */
function fixZwnj(text) {
  var out = text;
  // Remove stray spaces (including NBSP / narrow NBSP, common in
  // pasted Persian) around an existing ZWNJ.
  out = out.replace(/[ \t\u00A0\u202F]*\u200C[ \t\u00A0\u202F]*/g, ZWNJ);
  // Prefixes: می خواهم -> می‌خواهم, نمی دانم -> نمی‌دانم
  out = out.replace(/(^|[\s(«"'])(نمی|می)[ \t\u00A0\u202F]+(?=[\u0600-\u06FF])/gm,
    function (m, pre, prefix) { return pre + prefix + ZWNJ; });
  // Suffixes: کتاب ها -> کتاب‌ها, بزرگ ترین -> بزرگ‌ترین.
  // Two passes so a chained suffix (بزرگ تر ها) joins both times.
  for (var pass = 0; pass < 2; pass++) {
    out = out.replace(/([\u0600-\u06FF])[ \t\u00A0\u202F]+(های|ها|ترین|تر)(?=$|[\s.,،؛:!?؟»)\]"'])/gm,
      function (m, before, suffix) { return before + ZWNJ + suffix; });
  }
  return out;
}

function fixPunctuationSpacingPart(text) {
  var out = text;
  // No space before closing punctuation.
  out = out.replace(/[ \t]+([.,،؛:!?؟%٪»)\]])/g, '$1');
  // No space after opening punctuation.
  out = out.replace(/([(«\[])[ \t]+/g, '$1');
  // One space after , ، ؛ when glued to the next word (not in numbers).
  out = out.replace(/([,،؛])(?=[^\s\d])/g, '$1 ');
  // Colon glued to an Arabic-script word, or after one. Latin a:b,
  // times (12:30) and ratios are left alone.
  out = out.replace(/([\u0600-\u06FF]):(?=[A-Za-z\u0600-\u06FF])/g, '$1: ');
  out = out.replace(/:(?=[\u0600-\u06FF])/g, ': ');
  // Sentence end glued to the next sentence. A Latin full stop glued
  // to a Latin word is usually a domain/file name (example.com,
  // file.txt), so only ! ? ؟ get a space before Latin text.
  out = out.replace(/([.!?؟])(?=[\u0600-\u06FF])/g, '$1 ');
  out = out.replace(/([!?؟])(?=[A-Za-z])/g, '$1 ');
  out = out.replace(/([\u0600-\u06FF])\.(?=[A-Za-z])/g, '$1. ');
  return out;
}

function fixPunctuationSpacing(text) {
  // URLs and e-mail addresses are protected verbatim: spacing rules
  // must not turn https://example.com/path?x=1 into prose.
  return String(text).split(
    /((?:https?:\/\/|www\.)[^\s]+|[^\s@]+@[^\s@]+\.[^\s@]+)/g
  ).map(function (part, i) {
    return i % 2 === 1 ? part : fixPunctuationSpacingPart(part);
  }).join('');
}

function normalizeArabicScript(text, options) {
  var opts = options || {};
  var target = opts.target || 'persian';
  var out = String(text == null ? '' : text).replace(/\r\n?/g, '\n');

  if (opts.removeTatweel !== false) out = out.replace(/\u0640/g, '');
  if (opts.removeDiacritics) {
    out = out.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '');
  }
  if (target === 'persian' || target === 'arabic') {
    var map = target === 'persian' ? TO_PERSIAN : TO_ARABIC;
    out = out.replace(/[\u0627-\u06FF]/g, function (ch) { return map[ch] || ch; });
  }
  if (opts.fixZwnj !== false) out = fixZwnj(out);
  if (opts.fixPunctuation !== false) out = fixPunctuationSpacing(out);
  out = convertDigits(out, opts.digits || 'keep');
  if (opts.collapseSpaces) {
    out = out.replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+$/gm, '');
  }
  if (opts.collapseNewlines) {
    // Blank lines that contain spaces/tabs still count as blank.
    out = out.replace(/\n(?:[ \t]*\n){2,}/g, '\n\n');
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Reversed RTL lines (common PDF/OCR extraction damage)              */
/* ------------------------------------------------------------------ */

var COMMON_FA_WORDS = [
  'سلام', 'دنیا', 'من', 'تو', 'او', 'ما', 'شما', 'این', 'آن', 'است', 'بود',
  'می', 'نمی', 'که', 'به', 'از', 'در', 'برای', 'با', 'را', 'و', 'کتاب',
  'خانه', 'امروز', 'فردا', 'خوب', 'نیست', 'هست', 'شد', 'می‌شود', 'نمی‌شود',
  'هم', 'دیگر', 'باید', 'اگر', 'اما', 'ولی', 'چون', 'تا', 'بر', 'پس',
  'هر', 'چه', 'چرا', 'کجا', 'وقتی', 'خیلی', 'بیشتر', 'مردم', 'ایران',
  'زندگی', 'کار', 'سال', 'روز', 'شب', 'دوست', 'خدا', 'بزرگ', 'کوچک'
];
var COMMON_FA_SET = {};
COMMON_FA_WORDS.forEach(function (w) { COMMON_FA_SET[w] = true; });

function graphemes(str) {
  if (typeof Intl !== 'undefined' && Intl.Segmenter) {
    var seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    return Array.from(seg.segment(str), function (s) { return s.segment; });
  }
  return Array.from(str);
}

function reverseLine(line) {
  // Plain character-order reversal: extraction reversed the logical
  // order, so brackets and punctuation land back where they belong
  // without swapping (")مالس(" -> "(سلام)").
  return graphemes(String(line)).reverse().join('');
}

function stripTokenPunct(token) {
  return token.replace(/^[.,،؛:!?؟()\[\]{}«»"'']+|[.,،؛:!?؟()\[\]{}«»"'']+$/g, '');
}

/* Heuristic, deliberately conservative: a line is "likely reversed"
   only when reversing its words produces recognizably more common
   Persian words (or reversed affixes / leading sentence punctuation)
   than reading it as-is. Unknown vocabulary => no claim. */
function detectReversedLine(line) {
  var text = String(line || '').trim();
  var result = { likely: false, score: 0, forwardHits: 0, reversedHits: 0, reason: '' };
  if (!text || !/[\u0600-\u06FF]/.test(text)) return result;

  var tokens = text.split(/\s+/).map(stripTokenPunct).filter(Boolean);
  tokens.forEach(function (token) {
    var bare = token.replace(/\u200C/g, '');
    if (COMMON_FA_SET[token] || COMMON_FA_SET[bare]) result.forwardHits += 1;
    var rev = reverseLine(bare);
    if (COMMON_FA_SET[rev]) result.reversedHits += 1;
    // Forward affixes vs. their mirror images.
    if (/(ها|های|تر|ترین)$/.test(bare) || /^(می|نمی)\u200C/.test(token)) result.forwardHits += 1;
    if (/^(یاه|اه|رت|نیرت)/.test(bare) || /(یم|یمن)$/.test(bare)) result.reversedHits += 1;
  });

  var score = result.reversedHits - result.forwardHits;
  var reasons = [];
  if (/^[.،؛؟!]/.test(text)) { score += 1; reasons.push('sentence punctuation at line start'); }
  if (result.reversedHits > 0) reasons.push('reversed words match common Persian');
  result.score = score;
  result.likely = result.reversedHits > result.forwardHits && score >= 1;
  result.reason = result.likely ? reasons.join('; ') : '';
  return result;
}

function reverseRtlLines(text, options) {
  var opts = options || {};
  return String(text == null ? '' : text).replace(/\r\n?/g, '\n')
    .split('\n').map(function (line) {
      if (!line.trim() || !/[\u0600-\u06FF]/.test(line)) return line;
      if (opts.onlyLikely && !detectReversedLine(line).likely) return line;
      return reverseLine(line);
    }).join('\n');
}

/* Auto selection for reversed mode: onlyLikely ticks the detected
   lines, otherwise every non-empty line is ticked. */
function autoSelectedReversedLines(text, onlyLikely) {
  return String(text == null ? '' : text).replace(/\r\n?/g, '\n')
    .split('\n').map(function (line, i) {
      if (!line.trim()) return -1;
      return !onlyLikely || detectReversedLine(line).likely ? i : -1;
    }).filter(function (i) { return i >= 0; });
}

function reverseSelectedLines(text, indexes) {
  var chosen = {};
  (indexes || []).forEach(function (i) { chosen[i] = true; });
  return String(text == null ? '' : text).replace(/\r\n?/g, '\n')
    .split('\n').map(function (line, i) {
      return chosen[i] && line.trim() ? reverseLine(line) : line;
    }).join('\n');
}

/* ------------------------------------------------------------------ */
/* Wrong keyboard layout                                              */
/* ------------------------------------------------------------------ */

/* Standard Persian keyboard, base layer (ISIRI / Windows Persian).
   Uppercase letters map like lowercase except a lone/mixed-case
   H -> آ and C -> ژ (the two shift-layer letters); ALL-CAPS words
   are treated as Caps Lock (H -> ا, C -> ز).
   Shift-layer diacritics are intentionally not guessed. */
var EN_TO_FA = {
  q: 'ض', w: 'ص', e: 'ث', r: 'ق', t: 'ف', y: 'غ', u: 'ع', i: 'ه',
  o: 'خ', p: 'ح', '[': 'ج', ']': 'چ',
  a: 'ش', s: 'س', d: 'ی', f: 'ب', g: 'ل', h: 'ا', j: 'ت', k: 'ن',
  l: 'م', ';': 'ک', "'": 'گ',
  z: 'ظ', x: 'ط', c: 'ز', v: 'ر', b: 'ذ', n: 'د', m: 'پ', ',': 'و',
  '.': '.', '/': '/', H: 'آ', C: 'ژ',
  '?': '؟', ':': ':', '"': '"', '<': '«', '>': '»',
  '1': '۱', '2': '۲', '3': '۳', '4': '۴', '5': '۵',
  '6': '۶', '7': '۷', '8': '۸', '9': '۹', '0': '۰'
};

var FA_TO_EN = {};
Object.keys(EN_TO_FA).forEach(function (key) {
  var fa = EN_TO_FA[key];
  if (!(fa in FA_TO_EN)) FA_TO_EN[fa] = key;
});
/* Arabic-script variants of the same keys. (ژ -> C comes from the
   C: 'ژ' entry above: Shift+C is ژ on the Persian layout.) */
FA_TO_EN['ي'] = 'd';
FA_TO_EN['ك'] = ';';
FA_TO_EN['ة'] = 'i';
FA_TO_EN['ى'] = 'd';

function mapEnChar(ch) {
  if (ch in EN_TO_FA) return EN_TO_FA[ch];
  var lower = ch.toLowerCase();
  if (lower !== ch && lower in EN_TO_FA) return EN_TO_FA[lower];
  return ch;
}

function englishLayoutToPersian(text) {
  // A multi-letter ALL-CAPS word was almost certainly typed with Caps
  // Lock, so its H is ا, not آ. A lone H or mixed case keeps آ.
  return String(text == null ? '' : text).replace(/[A-Za-z]+|[^A-Za-z]+/g,
    function (chunk) {
      var capsLock = chunk.length > 1 && /^[A-Z]+$/.test(chunk);
      return Array.from(chunk).map(function (ch) {
        return mapEnChar(capsLock ? ch.toLowerCase() : ch);
      }).join('');
    });
}

function persianLayoutToEnglish(text) {
  return Array.from(String(text == null ? '' : text)).map(function (ch) {
    if (ch in FA_TO_EN) return FA_TO_EN[ch];
    var d = PERSIAN_DIGITS.indexOf(ch);
    if (d >= 0) return LATIN_DIGITS[d];
    var a = ARABIC_DIGITS.indexOf(ch);
    if (a >= 0) return LATIN_DIGITS[a];
    return ch;
  }).join('');
}

/* ------------------------------------------------------------------ */
/* Finglish (Persian in Latin letters) -> Persian                     */
/* Dictionary first, rule-based transliteration as fallback.          */
/* This is approximate by nature: short vowels are usually unwritten  */
/* in Persian, and one Latin spelling can mean several words.         */
/* ------------------------------------------------------------------ */

var FINGLISH_DICT = {
  salam: 'سلام', khodahafez: 'خداحافظ', chetori: 'چطوری', chetor: 'چطور',
  khubi: 'خوبی', khub: 'خوب', khoob: 'خوب', bad: 'بد', man: 'من', to: 'تو',
  oo: 'او', ou: 'او', ma: 'ما', shoma: 'شما', in: 'این', aan: 'آن', an: 'آن',
  ast: 'است', bud: 'بود', hastam: 'هستم', hasti: 'هستی', hast: 'هست',
  hastim: 'هستیم', hastid: 'هستید', hastand: 'هستند', nist: 'نیست',
  nistam: 'نیستم', mikham: 'می‌خوام', mikhaham: 'می‌خواهم',
  nemikham: 'نمی‌خوام', midunam: 'می‌دونم', midoonam: 'می‌دونم',
  nemidunam: 'نمی‌دونم', midanam: 'می‌دانم', nemidanam: 'نمی‌دانم',
  emruz: 'امروز', emrooz: 'امروز', farda: 'فردا', diruz: 'دیروز',
  dirooz: 'دیروز', alan: 'الان', hala: 'حالا', koja: 'کجا', key: 'کی',
  chera: 'چرا', che: 'چه', chi: 'چی', ki: 'کی', chand: 'چند',
  cheghadr: 'چقدر', kheili: 'خیلی', kheyli: 'خیلی', ziyad: 'زیاد',
  kam: 'کم', bishtar: 'بیشتر', kamtar: 'کمتر', bozorg: 'بزرگ',
  kuchik: 'کوچک', koochik: 'کوچک', jadid: 'جدید', ghadimi: 'قدیمی',
  ziba: 'زیبا', ghashang: 'قشنگ', dust: 'دوست', doost: 'دوست',
  dustam: 'دوستم', khane: 'خانه', khune: 'خونه', khoone: 'خونه',
  ketab: 'کتاب', madrese: 'مدرسه', daneshgah: 'دانشگاه', kar: 'کار',
  zendegi: 'زندگی', donya: 'دنیا', iran: 'ایران', tehran: 'تهران',
  farsi: 'فارسی', zaban: 'زبان', esm: 'اسم', esmam: 'اسمم',
  chist: 'چیست', lotfan: 'لطفاً', mamnun: 'ممنون', merci: 'مرسی',
  tashakor: 'تشکر', bebakhshid: 'ببخشید', bale: 'بله', are: 'آره',
  na: 'نه', shayad: 'شاید', hatman: 'حتماً', albate: 'البته',
  vali: 'ولی', ama: 'اما', agar: 'اگر', chon: 'چون', baraye: 'برای',
  ba: 'با', be: 'به', az: 'از', dar: 'در', ta: 'تا', ra: 'را', ro: 'رو',
  o: 'و', va: 'و', ham: 'هم', dige: 'دیگه', digar: 'دیگر', hame: 'همه',
  hich: 'هیچ', kas: 'کسی', kasi: 'کسی', chizi: 'چیزی', vaghti: 'وقتی',
  vaght: 'وقت', sal: 'سال', mah: 'ماه', hafte: 'هفته', ruz: 'روز',
  rooz: 'روز', shab: 'شب', sobh: 'صبح', zohr: 'ظهر', asr: 'عصر',
  ghaza: 'غذا', ab: 'آب', chai: 'چای', chay: 'چای', nan: 'نان',
  mive: 'میوه', sib: 'سیب', pesar: 'پسر', dokhtar: 'دختر', mard: 'مرد',
  zan: 'زن', bache: 'بچه', pedar: 'پدر', madar: 'مادر',
  baradar: 'برادر', khahar: 'خواهر', khanevade: 'خانواده',
  dustan: 'دوستان', doostan: 'دوستان', khoda: 'خدا', eshgh: 'عشق',
  del: 'دل', ghalb: 'قلب', cheshm: 'چشم', dast: 'دست', pa: 'پا',
  sar: 'سر', surat: 'صورت', soorat: 'صورت', mu: 'مو', moo: 'مو',
  raftan: 'رفتن', raft: 'رفت', miravam: 'می‌روم', miram: 'می‌رم',
  miam: 'میام', miyam: 'میام', amad: 'آمد', umad: 'اومد', oomad: 'اومد',
  goft: 'گفت', migam: 'می‌گم', goftam: 'گفتم', didam: 'دیدم',
  mibinam: 'می‌بینم', mikhoram: 'می‌خورم', mikhabam: 'می‌خوابم',
  khab: 'خواب', bidar: 'بیدار', khaste: 'خسته', khoshhal: 'خوشحال',
  narahat: 'ناراحت', asabani: 'عصبانی', dustdaram: 'دوست دارم',
  doostdaram: 'دوست دارم', ashegham: 'عاشقم', tavalod: 'تولد',
  mobarak: 'مبارک', tabrik: 'تبریک', movafagh: 'موفق',
  salamat: 'سلامت', salamati: 'سلامتی', khodaya: 'خدایا',
  inshallah: 'ان‌شاءالله', mashallah: 'ماشاءالله',
  alhamdulillah: 'الحمدلله', yek: 'یک', do: 'دو', se: 'سه',
  chahar: 'چهار', panj: 'پنج', shesh: 'شش', haft: 'هفت', hasht: 'هشت',
  noh: 'نه', dah: 'ده', bist: 'بیست', si: 'سی', chehel: 'چهل',
  panjah: 'پنجاه', sad: 'صد', hezar: 'هزار', shahr: 'شهر',
  keshvar: 'کشور', mardom: 'مردم', ensan: 'انسان', zendegim: 'زندگیم',
  omid: 'امید', omidvaram: 'امیدوارم', fekr: 'فکر', fekrkonam: 'فکر کنم',
  bayad: 'باید', nabayad: 'نباید', mitunam: 'می‌تونم',
  nemitunam: 'نمی‌تونم', mitavanam: 'می‌توانم', khastam: 'خواستم',
  mikhastam: 'می‌خواستم', raftim: 'رفتیم', amadim: 'آمدیم',
  khandid: 'خندید', khande: 'خنده', gerye: 'گریه', shadi: 'شادی',
  gham: 'غم', dard: 'درد', mariz: 'مریض', doktor: 'دکتر',
  bimarestan: 'بیمارستان', daru: 'دارو', varzesh: 'ورزش',
  futbol: 'فوتبال', musiqi: 'موسیقی', film: 'فیلم', aks: 'عکس',
  telefon: 'تلفن', mashin: 'ماشین', pul: 'پول', pool: 'پول',
  gheymat: 'قیمت', bazar: 'بازار', forushgah: 'فروشگاه',
  kharid: 'خرید', kharidam: 'خریدم', forukht: 'فروخت',
  daneshju: 'دانشجو', ostad: 'استاد', moalem: 'معلم', shagerd: 'شاگرد',
  kelas: 'کلاس', dars: 'درس', emtehan: 'امتحان', soal: 'سؤال',
  javab: 'جواب', dorost: 'درست', ghalat: 'غلط', sakht: 'سخت',
  asan: 'آسان', asoon: 'آسون', sari: 'سریع', aheste: 'آهسته',
  nazdik: 'نزدیک', dur: 'دور', door: 'دور', bala: 'بالا',
  payin: 'پایین', jelo: 'جلو', aghab: 'عقب', chap: 'چپ', rast: 'راست',
  sefid: 'سفید', siah: 'سیاه', ghermez: 'قرمز', abi: 'آبی',
  sabz: 'سبز', zard: 'زرد', surati: 'صورتی', banafsh: 'بنفش',
  mikhunam: 'می‌خونم', mikhanam: 'می‌خوانم', tanha: 'تنها',
  daram: 'دارم', dari: 'داری', dare: 'داره', darim: 'داریم',
  khubam: 'خوبم', khoobam: 'خوبم',
  behtar: 'بهتر', khabar: 'خبر', safar: 'سفر', baz: 'باز',
  anha: 'آن‌ها', inha: 'این‌ها', beram: 'برم', berim: 'بریم',
  biam: 'بیام', hava: 'هوا', daneshjoo: 'دانشجو'
};

var TRANSLIT_DIGRAPHS = {
  kh: 'خ', gh: 'غ', ch: 'چ', sh: 'ش', zh: 'ژ', ee: 'ی',
  ey: 'ای', ay: 'ای', ai: 'ای'
};

/* Vowel digraphs are position-sensitive: initial aa/oo need the
   alef (آب، او), medial ones usually do not (سلام، دانشجو). */
function transliterateDigraph(pair, isFirst) {
  if (pair === 'aa') return isFirst ? 'آ' : 'ا';
  if (pair === 'oo' || pair === 'ou' || pair === 'ow') {
    return isFirst ? 'او' : 'و';
  }
  return TRANSLIT_DIGRAPHS[pair] || null;
}

var TRANSLIT_SINGLE = {
  b: 'ب', p: 'پ', t: 'ت', s: 'س', j: 'ج', d: 'د', r: 'ر', z: 'ز',
  f: 'ف', q: 'ق', k: 'ک', g: 'گ', l: 'ل', m: 'م', n: 'ن', v: 'و',
  w: 'و', h: 'ه', x: 'خ', c: 'ک', y: 'ی'
};

/* Rule-based fallback for a word that is not in the dictionary.
   Short vowels e/o are mostly unwritten in Persian script, so a
   medial e is dropped and a final e becomes ه; a/i/u become ا/ی/و.
   This will be wrong for some words — that is expected and stated. */
function transliterateWord(word) {
  var w = String(word).toLowerCase().replace(/'/g, '');
  var out = '';
  var i = 0;
  while (i < w.length) {
    var pair = w.slice(i, i + 2);
    var digraph = transliterateDigraph(pair, i === 0);
    if (digraph) { out += digraph; i += 2; continue; }
    var ch = w[i];
    var isFirst = i === 0;
    var isLast = i === w.length - 1;
    if (ch === 'a') out += 'ا';
    else if (ch === 'e') out += isLast ? 'ه' : '';
    else if (ch === 'i') out += 'ی';
    else if (ch === 'o') out += isFirst ? 'او' : 'و';
    else if (ch === 'u') out += isFirst ? 'او' : 'و';
    else if (TRANSLIT_SINGLE[ch]) out += TRANSLIT_SINGLE[ch];
    else out += ch;
    i += 1;
  }
  return out;
}

function convertFinglishWord(word) {
  var lower = String(word).toLowerCase();
  if (FINGLISH_DICT[lower]) return FINGLISH_DICT[lower];

  // Verb prefixes: mikhoram-style words not in the dictionary.
  var prefixMatch = lower.match(/^(nemi|mi)([a-z]{3,})$/);
  if (prefixMatch) {
    var rest = prefixMatch[2];
    var restFa = FINGLISH_DICT[rest] || transliterateWord(rest);
    return (prefixMatch[1] === 'nemi' ? 'نمی' : 'می') + ZWNJ + restFa;
  }
  // Plural / comparative suffixes glued to a stem: ketabha, bozorgtar.
  var suffixRules = [
    [/^(.{3,})haye$/, 'های'], [/^(.{3,})ha$/, 'ها'],
    [/^(.{3,})tarin$/, 'ترین'], [/^(.{3,})tar$/, 'تر']
  ];
  for (var s = 0; s < suffixRules.length; s++) {
    var m = lower.match(suffixRules[s][0]);
    if (m && !FINGLISH_DICT[lower]) {
      var stemFa = FINGLISH_DICT[m[1]] || transliterateWord(m[1]);
      return stemFa + ZWNJ + suffixRules[s][1];
    }
  }
  return transliterateWord(lower);
}

function finglishToPersian(text) {
  return String(text == null ? '' : text)
    .replace(/\?/g, '؟')
    // Commas/semicolons become Persian punctuation, except inside
    // numbers (1,000 stays 1,000).
    .replace(/[,;]/g, function (mark, offset, whole) {
      var before = whole[offset - 1] || '';
      var after = whole[offset + 1] || '';
      if (/\d/.test(before) && /\d/.test(after)) return mark;
      return mark === ',' ? '،' : '؛';
    })
    .replace(/[A-Za-z]+(?:'[A-Za-z]+)?/g,
      function (word) { return convertFinglishWord(word); })
    // No space before sentence punctuation: chetori ? -> چطوری؟
    .replace(/[ \t]+([؟،؛.!])/g, '$1')
    // One space after ، ؛ glued to the next word (not in numbers).
    .replace(/[،؛]/g, function (mark, offset, whole) {
      var after = whole[offset + 1] || '';
      return after && !/\s/.test(after) && !/\d/.test(after)
        ? mark + ' ' : mark;
    });
}

/* ------------------------------------------------------------------ */
/* Mode detection (suggestion only — the user always chooses)         */
/* ------------------------------------------------------------------ */

var COMMON_EN_WORDS = { the: 1, hello: 1, hi: 1, thanks: 1, thank: 1,
  please: 1, yes: 1, no: 1, good: 1, morning: 1, night: 1, how: 1,
  are: 1, you: 1, i: 1, am: 1, is: 1, this: 1, that: 1, what: 1,
  where: 1, when: 1, my: 1, name: 1, love: 1, book: 1, home: 1,
  work: 1, today: 1, world: 1, and: 1, to: 1, of: 1, in: 1, a: 1,
  it: 1, for: 1, on: 1, with: 1, as: 1, at: 1, by: 1, an: 1, be: 1,
  have: 1, has: 1, not: 1, but: 1, we: 1, they: 1, he: 1, she: 1,
  from: 1, or: 1, will: 1, would: 1, can: 1, all: 1, there: 1,
  their: 1, been: 1, if: 1, more: 1, happy: 1, very: 1, much: 1 };

function detectMode(text) {
  var value = String(text == null ? '' : text);
  // Arabic-script *letters* only: Persian/Arabic digits and
  // punctuation alone are not evidence of Persian text.
  var arabic = (value.match(/[\u0620-\u064A\u066E-\u06D5\u06FA-\u06FC\u06FF]/g) || []).length;
  var latin = (value.match(/[A-Za-z]/g) || []).length;
  if (!arabic && !latin) {
    return { mode: 'normalize', confidence: 'low', reason: 'No letters yet; normalization is the safe default.' };
  }

  if (arabic >= latin) {
    var lines = value.split('\n').filter(function (l) { return l.trim(); });
    var likely = lines.filter(function (l) { return detectReversedLine(l).likely; }).length;
    if (likely > 0) {
      return { mode: 'reversed', confidence: 'high',
        reason: likely + ' line(s) read as character-reversed Persian, typical of PDF copy-paste.' };
    }
    // English typed on a Persian layout (hello -> اثممخ): converting
    // back yields recognizable English, or the text is dense in
    // letters that are rare in Persian words with none recognized.
    var tokens = value.split(/\s+/).map(stripTokenPunct).filter(Boolean);
    var known = tokens.filter(function (t) { return COMMON_FA_SET[t.replace(/\u200C/g, '')]; }).length;
    var converted = persianLayoutToEnglish(value).toLowerCase().match(/[a-z]+/g) || [];
    var enHits = converted.filter(function (w) { return COMMON_EN_WORDS[w]; }).length;
    var rare = (value.match(/[ضصثقفغعهخحظطذ]/g) || []).length;
    if (known === 0 && enHits >= 1 && enHits / Math.max(converted.length, 1) >= 0.5) {
      return { mode: 'keyboard-fa-en', confidence: 'high',
        reason: 'Converting from a Persian keyboard layout yields recognizable English words.' };
    }
    if (tokens.length >= 2 && known === 0 && arabic >= 8 && rare / arabic >= 0.5) {
      return { mode: 'keyboard-fa-en', confidence: 'medium',
        reason: 'Arabic-script text dense in letters that are rare in Persian words — possibly English typed on a Persian keyboard.' };
    }
    return { mode: 'normalize', confidence: 'high',
      reason: 'Arabic-script text that reads in the right direction; normalization is the likely fix.' };
  }

  var words = value.toLowerCase().match(/[a-z]+/g) || [];
  var dictHits = words.filter(function (w) { return FINGLISH_DICT[w]; }).length;
  var vowelless = words.filter(function (w) { return w.length >= 3 && !/[aeiou]/.test(w); }).length;
  var layoutPunct = /[A-Za-z][;'\[\],][A-Za-z]|[;'\[\]][A-Za-z]/.test(value);

  if (words.length && dictHits / words.length >= 0.3) {
    return { mode: 'finglish', confidence: 'high',
      reason: 'Several words match common Finglish spellings.' };
  }
  // Plain English is not broken text: do not suggest converting it.
  var englishHits = words.filter(function (w) { return COMMON_EN_WORDS[w]; }).length;
  if (words.length && englishHits / words.length >= 0.5) {
    return { mode: 'normalize', confidence: 'medium',
      reason: 'This looks like ordinary English; normalization leaves it essentially unchanged.' };
  }
  if (layoutPunct || (words.length && vowelless / words.length >= 0.5)) {
    return { mode: 'keyboard-en-fa', confidence: 'high',
      reason: 'Latin text with few vowels / layout punctuation looks like Persian typed on an English keyboard.' };
  }
  return { mode: 'finglish', confidence: 'medium',
    reason: 'Pronounceable Latin text; Finglish conversion is the likely fix.' };
}

/* ------------------------------------------------------------------ */
/* Personal dictionary                                                */
/* ------------------------------------------------------------------ */

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/* Whole-word replacements, longest source first, in a single pass
   so a replacement is never re-matched by a later entry
   (a->b, b->c turns "a b" into "b c", not "c c").
   ZWNJ/ZWJ and combining marks count as word-internal, so an entry
   for کتاب does not fire inside کتاب‌ها. Applied after repair. */
function applyPersonalDictionary(text, entries) {
  var input = String(text == null ? '' : text);
  var byKey = {};
  var order = [];
  (entries || []).forEach(function (e) {
    if (!e || typeof e.from !== 'string' || !e.from.trim() ||
        typeof e.to !== 'string') return;
    var from = e.from.trim();
    var key = from.toLowerCase();
    if (!byKey[key]) order.push(key);
    byKey[key] = { from: from, to: e.to }; // last duplicate wins
  });
  var clean = order.map(function (key) { return byKey[key]; })
    .sort(function (a, b) { return b.from.length - a.from.length; });
  if (!clean.length) return { text: input, replacements: 0 };

  var replacements = 0;
  // Boundary captured instead of lookbehind for older Safari.
  var pattern = new RegExp(
    '(^|[^\\p{L}\\p{N}\\p{M}\\u200C\\u200D_])(' +
    clean.map(function (e) { return escapeRegExp(e.from); }).join('|') +
    ')(?![\\p{L}\\p{N}\\p{M}\\u200C\\u200D_])', 'giu');
  var out = input.replace(pattern, function (match, prefix, word) {
    replacements += 1;
    return prefix + byKey[word.toLowerCase()].to;
  });
  return { text: out, replacements: replacements };
}

/* Control characters and bidi override/isolate controls are rejected
   in dictionary entries: an imported file must not be able to plant
   invisible direction-spoofing characters into repaired output. */
var DICTIONARY_FORBIDDEN = /[\u0000-\u0008\u000A-\u001F\u007F\u202A-\u202E\u2066-\u2069\uFEFF]/;

function validateDictionaryImport(data) {
  if (!Array.isArray(data)) throw new Error('Expected a JSON array of {from, to} entries.');
  if (data.length > 500) throw new Error('Too many entries (maximum 500).');
  var byKey = {};
  var order = [];
  data.forEach(function (entry, i) {
    if (!entry || typeof entry.from !== 'string' || typeof entry.to !== 'string' ||
        !entry.from.trim() || entry.from.trim().length > 100 ||
        entry.to.length > 200 ||
        DICTIONARY_FORBIDDEN.test(entry.from) ||
        DICTIONARY_FORBIDDEN.test(entry.to)) {
      throw new Error('Entry ' + (i + 1) + ' is not a valid {from, to} pair.');
    }
    // Tabs / NBSP in a phrase are normalized to plain spaces so the
    // entry can actually match repaired text.
    var from = entry.from.trim().replace(/[\t\u00A0\u202F]+/g, ' ');
    var key = from.toLowerCase();
    if (byKey[key]) order.splice(order.indexOf(key), 1);
    order.push(key);
    byKey[key] = { from: from, to: entry.to };
  });
  return order.map(function (key) { return byKey[key]; });
}

/* Salvage valid entries from stored data: one bad entry must not
   silently wipe the whole dictionary. */
function salvageDictionaryEntries(data) {
  if (!Array.isArray(data)) return [];
  var valid = [];
  data.forEach(function (entry) {
    try { valid.push(validateDictionaryImport([entry])[0]); }
    catch (err) { /* skip the invalid entry only */ }
  });
  try {
    return validateDictionaryImport(valid.slice(0, 500));
  } catch (err) { return []; }
}

/* ------------------------------------------------------------------ */
/* Repair dispatcher                                                  */
/* ------------------------------------------------------------------ */

var MODES = ['normalize', 'reversed', 'keyboard-en-fa', 'keyboard-fa-en', 'finglish'];

function repair(text, mode, options) {
  var opts = options || {};
  var input = String(text == null ? '' : text).replace(/\r\n?/g, '\n');
  var out;

  switch (mode) {
    case 'reversed':
      out = Array.isArray(opts.selectedLines)
        ? reverseSelectedLines(input, opts.selectedLines)
        : reverseRtlLines(input, { onlyLikely: opts.onlyLikely !== false });
      break;
    case 'keyboard-en-fa':
      out = englishLayoutToPersian(input);
      break;
    case 'keyboard-fa-en':
      out = persianLayoutToEnglish(input);
      break;
    case 'finglish':
      out = finglishToPersian(input);
      break;
    case 'normalize':
    default:
      out = normalizeArabicScript(input, opts);
      break;
  }

  var normalized = mode === 'normalize';
  if (!normalized && mode !== 'keyboard-fa-en' && opts.normalizeAfter) {
    out = normalizeArabicScript(out, opts);
    normalized = true;
  }
  // The collapse options apply in every mode, even when the full
  // normalization pass above is switched off.
  if (!normalized && (opts.collapseSpaces || opts.collapseNewlines)) {
    if (opts.collapseSpaces) out = out.replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+$/gm, '');
    if (opts.collapseNewlines) out = out.replace(/\n(?:[ \t]*\n){2,}/g, '\n\n');
  }

  if (opts.dictionary && opts.dictionary.length) {
    out = applyPersonalDictionary(out, opts.dictionary).text;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Word-level diff                                                    */
/* ------------------------------------------------------------------ */

function tokenizeWords(text) {
  return String(text == null ? '' : text).match(/\s+|[^\s]+/g) || [];
}

function diffWords(before, after) {
  var a = tokenizeWords(before);
  var b = tokenizeWords(after);
  var segments = [];
  var changeCount = 0;

  function push(type, text) {
    if (!text) return;
    var last = segments[segments.length - 1];
    if (last && last.type === type) last.text += text;
    else segments.push({ type: type, text: text });
    if (type !== 'same' && /\S/.test(text)) changeCount += 1;
  }

  // Trim the common prefix/suffix first: a localized repair in a
  // long text then diffs exactly, however long the text is.
  var start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start += 1;
  var aEnd = a.length;
  var bEnd = b.length;
  while (aEnd > start && bEnd > start && a[aEnd - 1] === b[bEnd - 1]) {
    aEnd -= 1; bEnd -= 1;
  }
  push('same', a.slice(0, start).join(''));
  var aMid = a.slice(start, aEnd);
  var bMid = b.slice(start, bEnd);

  // Guard the O(n*m) table: a huge changed region gets a coarse
  // whole-region fallback instead of a misleading word alignment.
  if (aMid.length * bMid.length > 4000000) {
    aMid.forEach(function (t) { push('removed', t); });
    bMid.forEach(function (t) { push('added', t); });
    push('same', a.slice(aEnd).join(''));
    return { segments: segments, changeCount: changeCount, truncated: true };
  }

  var cols = bMid.length + 1;
  var dp = new Uint32Array((aMid.length + 1) * cols);
  for (var i = aMid.length - 1; i >= 0; i--) {
    for (var j = bMid.length - 1; j >= 0; j--) {
      dp[i * cols + j] = aMid[i] === bMid[j]
        ? dp[(i + 1) * cols + j + 1] + 1
        : Math.max(dp[(i + 1) * cols + j], dp[i * cols + j + 1]);
    }
  }
  var x = 0;
  var y = 0;
  while (x < aMid.length && y < bMid.length) {
    if (aMid[x] === bMid[y]) { push('same', aMid[x]); x += 1; y += 1; }
    else if (dp[(x + 1) * cols + y] >= dp[x * cols + y + 1]) { push('removed', aMid[x]); x += 1; }
    else { push('added', bMid[y]); y += 1; }
  }
  while (x < aMid.length) { push('removed', aMid[x]); x += 1; }
  while (y < bMid.length) { push('added', bMid[y]); y += 1; }
  push('same', a.slice(aEnd).join(''));

  return { segments: segments, changeCount: changeCount, truncated: false };
}

function countText(text) {
  var value = String(text == null ? '' : text);
  var words = value.trim() ? value.trim().split(/\s+/).length : 0;
  return {
    characters: Array.from(value).length,
    words: words,
    lines: value === '' ? 0 : value.split('\n').length
  };
}

var TextMend = {
  ZWNJ: ZWNJ,
  MODES: MODES,
  FINGLISH_DICT: FINGLISH_DICT,
  normalizeArabicScript: normalizeArabicScript,
  fixZwnj: fixZwnj,
  fixPunctuationSpacing: fixPunctuationSpacing,
  convertDigits: convertDigits,
  detectReversedLine: detectReversedLine,
  reverseLine: reverseLine,
  reverseRtlLines: reverseRtlLines,
  reverseSelectedLines: reverseSelectedLines,
  autoSelectedReversedLines: autoSelectedReversedLines,
  englishLayoutToPersian: englishLayoutToPersian,
  persianLayoutToEnglish: persianLayoutToEnglish,
  finglishToPersian: finglishToPersian,
  transliterateWord: transliterateWord,
  detectMode: detectMode,
  applyPersonalDictionary: applyPersonalDictionary,
  validateDictionaryImport: validateDictionaryImport,
  salvageDictionaryEntries: salvageDictionaryEntries,
  repair: repair,
  diffWords: diffWords,
  countText: countText
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = TextMend;
}

/* ------------------------------------------------------------------ */
/* Browser UI (skipped under Node)                                    */
/* ------------------------------------------------------------------ */

if (typeof document !== 'undefined') {
  (function initUi() {
    var SETTINGS_KEY = 'textmend.settings.v1';
    var DICTIONARY_KEY = 'textmend.dictionary.v1';

    var SAMPLES = {
      'normalize': 'سلام دنيا ! من مي خواهم كتاب ها را بخوانم . اين كتاب بزرگ تر است و قيمت آن 123 تومان است .',
      'reversed': 'ایند مالس\n.تسا بوخ باتک نیا',
      'keyboard-en-fa': 'sghl nkdh ]x,vd?',
      'keyboard-fa-en': 'اثممخ',
      'finglish': 'salam chetori? man emruz khane miram va ketabha ro mikhunam'
    };
    var MODE_LABELS = {
      'normalize': 'Normalize Arabic-script text',
      'reversed': 'Fix reversed RTL lines',
      'keyboard-en-fa': 'English keyboard → Persian',
      'keyboard-fa-en': 'Persian keyboard → English',
      'finglish': 'Finglish → Persian'
    };

    function $(id) { return document.getElementById(id); }
    var els = {
      input: $('input-text'), output: $('output-text'),
      inputCounts: $('input-counts'), outputCounts: $('output-counts'),
      suggestion: $('suggestion'), suggestionText: $('suggestion-text'),
      applySuggestion: $('apply-suggestion'),
      reversedPanel: $('reversed-panel'), reversedLines: $('reversed-lines'),
      diff: $('diff-view'), diffSummary: $('diff-summary'),
      status: $('status'), installBtn: $('install-btn'),
      installHint: $('install-hint'), offlineBadge: $('offline-badge'),
      dictList: $('dictionary-list'), dictEmpty: $('dictionary-empty'),
      dictFrom: $('dict-from'), dictTo: $('dict-to'),
      importFile: $('import-file')
    };

    var state = {
      mode: 'normalize',
      suggestedMode: null,
      selectedLines: null, // null = auto (per the only-likely option)
      dictionary: [],
      deferredInstall: null,
      offlineReady: false,
      offlineUnavailable: false
    };

    /* ---------- storage (dictionary + settings only, never text) --- */
    function loadJson(key, fallback) {
      try {
        var raw = window.localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch (err) { return fallback; }
    }
    function saveJson(key, value) {
      try {
        window.localStorage.setItem(key, JSON.stringify(value));
        return true;
      } catch (err) { return false; /* private mode / quota */ }
    }
    function saveDictionary() {
      return saveJson(DICTIONARY_KEY, state.dictionary);
    }
    var SAVE_FAILED = ' (Warning: this browser refused local storage, so it will not survive a reload.)';

    function currentOptions() {
      return {
        target: $('opt-target').value,
        digits: $('opt-digits').value,
        removeTatweel: $('opt-tatweel').checked,
        removeDiacritics: $('opt-diacritics').checked,
        fixZwnj: $('opt-zwnj').checked,
        fixPunctuation: $('opt-punctuation').checked,
        collapseSpaces: $('opt-collapse-spaces').checked,
        collapseNewlines: $('opt-collapse-newlines').checked,
        normalizeAfter: $('opt-normalize-after').checked,
        onlyLikely: $('opt-only-likely').checked,
        live: $('opt-live').checked,
        selectedLines: state.mode === 'reversed' ? state.selectedLines : null,
        dictionary: state.dictionary
      };
    }

    function persistSettings() {
      var opts = currentOptions();
      delete opts.selectedLines;
      delete opts.dictionary;
      opts.mode = state.mode;
      saveJson(SETTINGS_KEY, opts);
    }

    function restoreSettings() {
      var saved = loadJson(SETTINGS_KEY, null);
      if (!saved) return;
      if (MODES.indexOf(saved.mode) >= 0) state.mode = saved.mode;
      if (['persian', 'arabic', 'keep'].indexOf(saved.target) >= 0) {
        $('opt-target').value = saved.target;
      }
      if (['keep', 'latin', 'persian', 'arabic'].indexOf(saved.digits) >= 0) {
        $('opt-digits').value = saved.digits;
      }
      var checks = {
        'opt-tatweel': saved.removeTatweel, 'opt-diacritics': saved.removeDiacritics,
        'opt-zwnj': saved.fixZwnj, 'opt-punctuation': saved.fixPunctuation,
        'opt-collapse-spaces': saved.collapseSpaces,
        'opt-collapse-newlines': saved.collapseNewlines,
        'opt-normalize-after': saved.normalizeAfter,
        'opt-only-likely': saved.onlyLikely,
        'opt-live': saved.live
      };
      Object.keys(checks).forEach(function (id) {
        if (typeof checks[id] === 'boolean') $(id).checked = checks[id];
      });
    }

    /* ---------- rendering ------------------------------------------ */
    function setStatus(message) { els.status.textContent = message; }

    function countsLabel(text) {
      var c = countText(text);
      return c.characters + ' characters · ' + c.words + ' words · ' + c.lines + ' lines';
    }

    function renderDiff() {
      var result = diffWords(els.input.value, els.output.value);
      els.diff.textContent = '';
      if (!els.input.value && !els.output.value) {
        var empty = document.createElement('span');
        empty.className = 'diff-empty';
        empty.textContent = 'Changes will be highlighted here.';
        els.diff.appendChild(empty);
      } else {
        result.segments.forEach(function (segment) {
          var span = document.createElement('span');
          span.className = 'diff-' + segment.type;
          span.textContent = segment.text;
          if (segment.type === 'removed') span.title = 'Removed / replaced';
          if (segment.type === 'added') span.title = 'Added / replacement';
          els.diff.appendChild(span);
        });
      }
      els.diffSummary.textContent = result.changeCount === 0
        ? 'No changes.'
        : result.changeCount + ' changed segment(s), added + removed' +
          (result.truncated ? ' (very large changed region: coarse diff)' : '') + '.';
    }

    function renderReversedPanel() {
      var show = state.mode === 'reversed';
      els.reversedPanel.hidden = !show;
      if (!show) return;
      var lines = els.input.value.split('\n');
      if (state.selectedLines === null) {
        // Auto selection follows the only-likely option: ticked means
        // likely-reversed lines only, unticked means every line.
        state.selectedLines = autoSelectedReversedLines(
          els.input.value, $('opt-only-likely').checked);
      }
      els.reversedLines.textContent = '';
      var any = false;
      lines.forEach(function (line, i) {
        if (!line.trim()) return;
        any = true;
        var detection = detectReversedLine(line);
        var row = document.createElement('label');
        row.className = 'line-row';
        var checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.checked = state.selectedLines.indexOf(i) >= 0;
        checkbox.addEventListener('change', function () {
          var set = state.selectedLines.filter(function (x) { return x !== i; });
          if (checkbox.checked) set.push(i);
          state.selectedLines = set.sort(function (a, b) { return a - b; });
          runRepair();
        });
        var text = document.createElement('span');
        text.className = 'line-text';
        text.dir = 'auto';
        text.textContent = line;
        var badge = document.createElement('span');
        badge.className = 'badge' + (detection.likely ? ' badge-warn' : '');
        badge.textContent = detection.likely ? 'likely reversed' : 'not detected';
        row.appendChild(checkbox);
        row.appendChild(text);
        row.appendChild(badge);
        els.reversedLines.appendChild(row);
      });
      if (!any) {
        var p = document.createElement('p');
        p.className = 'hint';
        p.textContent = 'Paste text above; each line can then be reversed individually, or use “Reverse all lines”.';
        els.reversedLines.appendChild(p);
      }
    }

    function renderSuggestion() {
      if (!els.input.value.trim()) { els.suggestion.hidden = true; return; }
      var detection = detectMode(els.input.value);
      state.suggestedMode = detection.mode;
      if (detection.mode === state.mode) { els.suggestion.hidden = true; return; }
      els.suggestion.hidden = false;
      els.suggestionText.textContent =
        'Suggested: ' + MODE_LABELS[detection.mode] + ' — ' + detection.reason;
    }

    function runRepair() {
      renderReversedPanel();
      els.output.value = els.input.value
        ? repair(els.input.value, state.mode, currentOptions())
        : '';
      // Direction follows the mode so punctuation lands correctly;
      // normalize/reversed keep dir=auto for mixed text.
      var dir = state.mode === 'keyboard-fa-en' ? 'ltr'
        : (state.mode === 'normalize' || state.mode === 'reversed')
          ? 'auto' : 'rtl';
      els.output.dir = dir;
      els.diff.dir = dir;
      els.inputCounts.textContent = countsLabel(els.input.value);
      els.outputCounts.textContent = countsLabel(els.output.value);
      renderDiff();
      renderSuggestion();
      persistSettings();
    }

    function renderDictionary() {
      els.dictList.textContent = '';
      els.dictEmpty.hidden = state.dictionary.length > 0;
      state.dictionary.forEach(function (entry, index) {
        var li = document.createElement('li');
        var label = document.createElement('span');
        label.dir = 'auto';
        label.textContent = entry.from + ' → ' + entry.to;
        var remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'btn btn-small btn-ghost';
        remove.textContent = 'Remove';
        remove.setAttribute('aria-label', 'Remove dictionary entry ' + entry.from);
        remove.addEventListener('click', function () {
          state.dictionary.splice(index, 1);
          var saved = saveDictionary();
          renderDictionary();
          runRepair();
          setStatus('Dictionary entry removed.' + (saved ? '' : SAVE_FAILED));
        });
        li.appendChild(label);
        li.appendChild(remove);
        els.dictList.appendChild(li);
      });
    }

    /* ---------- events ---------------------------------------------- */
    document.querySelectorAll('input[name="mode"]').forEach(function (radio) {
      radio.addEventListener('change', function () {
        if (radio.checked) {
          state.mode = radio.value;
          state.selectedLines = null;
          runRepair();
        }
      });
    });

    els.input.addEventListener('input', function () {
      state.selectedLines = null;
      if ($('opt-live').checked) runRepair();
      else {
        els.inputCounts.textContent = countsLabel(els.input.value);
        renderSuggestion();
        renderReversedPanel();
      }
    });
    els.output.addEventListener('input', function () {
      els.outputCounts.textContent = countsLabel(els.output.value);
      renderDiff();
    });

    ['opt-target', 'opt-digits', 'opt-tatweel', 'opt-diacritics', 'opt-zwnj',
     'opt-punctuation', 'opt-collapse-spaces', 'opt-collapse-newlines',
     'opt-normalize-after', 'opt-live'].forEach(function (id) {
      $(id).addEventListener('change', runRepair);
    });
    $('opt-only-likely').addEventListener('change', function () {
      state.selectedLines = null; // re-derive the auto selection
      runRepair();
    });

    $('repair-btn').addEventListener('click', function () {
      runRepair();
      setStatus('Repaired with mode: ' + MODE_LABELS[state.mode] + '. Review before use.');
    });
    $('sample-btn').addEventListener('click', function () {
      els.input.value = SAMPLES[state.mode];
      state.selectedLines = null;
      runRepair();
      setStatus('Sample loaded for ' + MODE_LABELS[state.mode] + '.');
    });
    els.applySuggestion.addEventListener('click', function () {
      if (!state.suggestedMode) return;
      state.mode = state.suggestedMode;
      state.selectedLines = null;
      document.querySelectorAll('input[name="mode"]').forEach(function (radio) {
        radio.checked = radio.value === state.mode;
      });
      runRepair();
    });
    $('reverse-all-btn').addEventListener('click', function () {
      state.selectedLines = autoSelectedReversedLines(els.input.value, false);
      runRepair();
    });
    $('reverse-likely-btn').addEventListener('click', function () {
      state.selectedLines = autoSelectedReversedLines(els.input.value, true);
      runRepair();
    });

    $('copy-btn').addEventListener('click', function () {
      if (!els.output.value) { setStatus('Nothing to copy yet.'); return; }
      function done() { setStatus('Output copied to clipboard.'); }
      function fallback() {
        els.output.select();
        var ok = false;
        try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
        if (ok) done();
        else setStatus('Copy failed; select the output and copy manually.');
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(els.output.value).then(done, fallback);
      } else fallback();
    });

    function download(filename, content, type) {
      var blob = new Blob([content], { type: type });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    }

    $('download-btn').addEventListener('click', function () {
      if (!els.output.value) { setStatus('Nothing to download yet.'); return; }
      download('textmend-output.txt', els.output.value, 'text/plain;charset=utf-8');
      setStatus('Downloaded textmend-output.txt.');
    });
    $('clear-btn').addEventListener('click', function () {
      els.input.value = '';
      els.output.value = '';
      state.selectedLines = null;
      runRepair();
      els.input.focus();
      setStatus('Cleared. Nothing was stored.');
    });
    $('swap-btn').addEventListener('click', function () {
      if (!els.output.value) { setStatus('Nothing to move yet.'); return; }
      els.input.value = els.output.value;
      state.selectedLines = null;
      runRepair();
      setStatus('Output moved to input for another pass.');
    });

    function addDictionaryEntry() {
      var entry;
      try {
        // Same validation as JSON import, so an added entry always
        // survives export/import and a reload.
        entry = validateDictionaryImport(
          [{ from: els.dictFrom.value, to: els.dictTo.value }])[0];
      } catch (err) {
        setStatus('Entry not added: ' + err.message +
          ' (from: 1–100 characters, to: up to 200, no control characters).');
        els.dictFrom.focus();
        return;
      }
      var existing = state.dictionary.some(function (e) {
        return e.from.toLowerCase() === entry.from.toLowerCase();
      });
      if (!existing && state.dictionary.length >= 500) {
        setStatus('Dictionary is full (500 entries).');
        return;
      }
      state.dictionary = state.dictionary.filter(function (e) {
        return e.from.toLowerCase() !== entry.from.toLowerCase();
      });
      state.dictionary.push(entry);
      var saved = saveDictionary();
      els.dictFrom.value = '';
      els.dictTo.value = '';
      renderDictionary();
      runRepair();
      setStatus('Dictionary entry saved on this device only.' +
        (saved ? '' : SAVE_FAILED));
      els.dictFrom.focus();
    }
    $('dict-add-btn').addEventListener('click', addDictionaryEntry);
    [els.dictFrom, els.dictTo].forEach(function (field) {
      field.addEventListener('keydown', function (event) {
        if (event.key === 'Enter') { event.preventDefault(); addDictionaryEntry(); }
      });
    });
    $('dict-export-btn').addEventListener('click', function () {
      download('textmend-dictionary.json',
        JSON.stringify(state.dictionary, null, 2), 'application/json');
      setStatus('Dictionary exported as JSON.');
    });
    $('dict-import-btn').addEventListener('click', function () { els.importFile.click(); });
    els.importFile.addEventListener('change', function () {
      var file = els.importFile.files && els.importFile.files[0];
      if (!file) return;
      function finish() { els.importFile.value = ''; }
      // A valid dictionary (500 short entries) is well under 1 MB;
      // refuse anything larger instead of parsing it into memory.
      if (file.size > 1048576) {
        setStatus('Import failed: file is larger than 1 MB.');
        finish();
        return;
      }
      if (state.dictionary.length &&
          !window.confirm('Importing replaces your current dictionary (' +
            state.dictionary.length + ' entries). Continue?')) {
        setStatus('Import cancelled; dictionary unchanged.');
        finish();
        return;
      }
      var read = file.text ? file.text() : new Promise(function (resolve, reject) {
        var reader = new FileReader();
        reader.onload = function () { resolve(String(reader.result)); };
        reader.onerror = reject;
        reader.readAsText(file);
      });
      read.then(function (raw) {
        try {
          state.dictionary = validateDictionaryImport(JSON.parse(raw));
          var saved = saveDictionary();
          renderDictionary();
          runRepair();
          setStatus('Imported ' + state.dictionary.length +
            ' dictionary entries.' + (saved ? '' : SAVE_FAILED));
        } catch (err) {
          setStatus('Import failed: ' + err.message);
        }
        finish();
      }, function () {
        setStatus('Import failed: the file could not be read.');
        finish();
      });
    });
    $('dict-clear-btn').addEventListener('click', function () {
      if (!state.dictionary.length) {
        setStatus('Dictionary is already empty.');
        return;
      }
      if (!window.confirm('Clear all ' + state.dictionary.length +
          ' dictionary entries from this device?')) return;
      state.dictionary = [];
      var saved = saveDictionary();
      renderDictionary();
      runRepair();
      setStatus('Dictionary cleared from this device.' +
        (saved ? '' : SAVE_FAILED));
    });

    /* ---------- install + offline ----------------------------------- */
    window.addEventListener('beforeinstallprompt', function (event) {
      event.preventDefault();
      state.deferredInstall = event;
      els.installBtn.hidden = false;
      els.installHint.textContent = 'Install TextMend for offline, app-like use.';
    });
    els.installBtn.addEventListener('click', function () {
      if (!state.deferredInstall) return;
      state.deferredInstall.prompt();
      state.deferredInstall.userChoice.then(function (choice) {
        state.deferredInstall = null;
        els.installBtn.hidden = true;
        if (!choice || choice.outcome !== 'accepted') {
          els.installHint.textContent =
            'No install button now — you can still install later from ' +
            'your browser menu (“Install app” / “Add to Home Screen”). ' +
            'After the first load TextMend works fully offline.';
        }
      });
    });
    window.addEventListener('appinstalled', function () {
      els.installBtn.hidden = true;
      els.installHint.textContent = 'Installed. TextMend now works fully offline.';
    });

    function renderOnline() {
      if (state.offlineUnavailable) {
        els.offlineBadge.textContent = 'Offline shell unavailable here';
      } else if (!state.offlineReady) {
        els.offlineBadge.textContent = navigator.onLine
          ? 'Preparing offline use…' : 'Offline · app already loaded';
      } else {
        els.offlineBadge.textContent = navigator.onLine
          ? 'Online · works offline too' : 'Offline · fully functional';
      }
    }
    window.addEventListener('online', renderOnline);
    window.addEventListener('offline', renderOnline);

    if ('serviceWorker' in navigator) {
      // Register immediately (not on window load) so the offline
      // shell is cached as early as possible. The relative path
      // keeps the scope correct under a subpath such as /textmend/.
      navigator.serviceWorker.register('sw.js').then(function () {
        return navigator.serviceWorker.ready;
      }).then(function () {
        state.offlineReady = true;
        renderOnline();
      }).catch(function () {
        state.offlineUnavailable = true;
        els.installHint.textContent =
          'Offline/install needs a secure context (https:// or ' +
          'localhost) in a browser with service-worker support. ' +
          'The repair tools above still work in this tab.';
        renderOnline();
      });
    } else {
      state.offlineUnavailable = true;
    }

    /* ---------- boot ------------------------------------------------- */
    restoreSettings();
    document.querySelectorAll('input[name="mode"]').forEach(function (radio) {
      radio.checked = radio.value === state.mode;
    });
    state.dictionary = salvageDictionaryEntries(loadJson(DICTIONARY_KEY, []));
    renderDictionary();
    renderOnline();
    runRepair();
  })();
}
