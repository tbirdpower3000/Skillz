#!/usr/bin/env node
'use strict';
// slop-scan: scores prose 0-100 (100 = reads plainly) by counting stock patterns.
// Usage: node slop-scan.cjs <file|-> [--json] [--min N]
// Exit: 0 ok, 1 score below --min, 2 usage/read error. No dependencies.
const fs = require('fs');

// ---------- args ----------
const args = process.argv.slice(2);
let file = null, asJson = false, minScore = null;
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--json') asJson = true;
  else if (a === '--min') { minScore = Number(args[++i]); if (!Number.isFinite(minScore)) usage(); }
  else if (a === '-h' || a === '--help') usage(0);
  else if (file === null) file = a;
  else usage();
}
if (file === null) usage();
function usage(code = 2) {
  (code ? process.stderr : process.stdout).write('usage: node slop-scan.cjs <file|-> [--json] [--min N]\n  Scores text/Markdown/HTML 0-100 (100 = plain). Exit 1 if score < N.\n');
  process.exit(code);
}
let raw;
try { raw = fs.readFileSync(file === '-' ? 0 : file, 'utf8'); }
catch (e) { process.stderr.write('slop-scan: cannot read ' + file + ': ' + e.message + '\n'); process.exit(2); }
raw = raw.replace(/\r\n?/g, '\n');

// ---------- masking (keeps length and newlines so offsets map to lines) ----------
const blank = s => s.replace(/[^\n]/g, ' ');
function maskRe(t, re) { return t.replace(re, m => blank(m)); }
const isHtml = /\.html?$/i.test(file) || /^\s*(<!doctype html|<html)/i.test(raw);
let t = raw;
if (isHtml) {
  t = maskRe(t, /<(script|style|pre|code|svg|head)\b[\s\S]*?<\/\1\s*>/gi);
  t = maskRe(t, /<!--[\s\S]*?-->/g);
  t = t.replace(/<h([1-6])\b[^>]*>/gi, (m, n) => ('#'.repeat(+n) + ' ').padEnd(m.length));
  t = t.replace(/<li\b[^>]*>/gi, m => '- '.padEnd(m.length));
  t = t.replace(/<\/?(b|strong)\b[^>]*>/gi, m => '**'.padEnd(m.length));
  t = t.replace(/<(?:p|div|td|th|br|section|article|blockquote|figcaption|dd|dt|tr)\b[^>]*>/gi, m => '. '.padEnd(m.length)); // block boundary acts like a sentence start
  t = t.replace(/<[^>]+>/g, m => blank(m));
  const ent = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', mdash: '—', ndash: '–' };
  t = t.replace(/&(#?\w+);/g, (m, n) => { const r = ent[n] || (/^#\d+$/.test(n) ? String.fromCharCode(+n.slice(1)) : ' '); return r.padEnd(m.length); });
} else {
  t = maskRe(t, /^---\n[\s\S]*?\n---(?=\n|$)/);                    // front matter
  t = maskRe(t, /^(```|~~~)[^\n]*\n[\s\S]*?(\n\1[^\n]*(?=\n|$)|$)/gm); // fenced code
  t = maskRe(t, /<!--[\s\S]*?-->/g);
  t = maskRe(t, /!\[[^\]]*\]\([^)]*\)/g);                           // images
  t = t.replace(/\]\(([^)]*)\)/g, (m) => ']' + blank(m.slice(1))); // link targets
  t = maskRe(t, /`[^`\n]+`/g);                                      // inline code
  t = maskRe(t, /<https?:[^>]+>/g);
  t = maskRe(t, /\bhttps?:\/\/\S+/g);
  t = maskRe(t, /<\/?[a-z][^>]*>/gi);                               // inline HTML
}
// quoted text is somebody's words or a literal example: do not judge it
t = t.split('\n').map(line => {
  const q = (line.match(/"/g) || []).length;
  if (q && q % 2 === 0) line = line.replace(/"[^"]{3,160}"/g, m => blank(m));
  return line.replace(/“[^”]{3,160}”/g, m => blank(m));
}).join('\n');

const lineStarts = [0];
for (let i = 0; i < t.length; i++) if (t[i] === '\n') lineStarts.push(i + 1);
function pos(off) { let lo = 0, hi = lineStarts.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (lineStarts[mid] <= off) lo = mid; else hi = mid - 1; } return { line: lo + 1, col: off - lineStarts[lo] + 1 }; }
const lines = t.split('\n');
const wordRe = /[A-Za-z0-9][A-Za-z0-9'’-]*/g;
const words = (t.replace(/^\s*\|?[\s:|-]+\|?\s*$/gm, '').match(wordRe) || []).length;

// ---------- findings ----------
const findings = [];
function add(off, len, id, family, weight, fix) {
  const p = pos(off);
  findings.push({ line: p.line, col: p.col, pattern: id, family, weight, text: t.substr(off, len).replace(/\s+/g, ' ').trim().slice(0, 80), fix });
}
function scan(id, family, weight, re, fix, test) {
  re.lastIndex = 0; let m;
  while ((m = re.exec(t))) {
    if (m[0].length === 0) { re.lastIndex++; continue; }
    if (test && !test(m, m.index)) continue;
    const f = typeof fix === 'function' ? fix(m) : fix;
    add(m.index, m[0].length, id, family, weight, f);
  }
}
const near = (off, len, re, span = 70) => re.test(t.slice(Math.max(0, off - span), off + len + span));

// 1. stock vocabulary (context-aware: skips legitimate technical senses)
const vocabFix = {
  delve: 'Say "look at" or just name the topic.', tapestry: 'Name the actual mix of things.', testament: 'Say "shows" and give the evidence, or cut.',
  seamless: 'Say what actually happens: "no sign-in", "one tap".', robust: 'Say what it handles: "keeps running if X fails".',
  leverage: 'Use "use".', elevate: 'Say how it improves, with a number or example.', unlock: 'Say "get", "allow", or name the feature.',
  realm: 'Say "area" or name the field.', crucial: 'Say "needed" or explain why it matters, or cut.', pivotal: 'Say what changed because of it.',
  foster: 'Say "build" or "encourage".', embark: 'Say "start".', bustling: 'Describe it with a fact, or cut.', vibrant: 'Name the concrete thing (colours, people, count).',
  intricate: 'Say "detailed" or show the detail.', meticulous: 'Show the care (what was checked, how many times).', groundbreaking: 'Say what is new, specifically.',
  transformative: 'Say what changes, specifically.', revolutionize: 'Say what it does differently.', holistic: 'Say what is covered.', synergy: 'Say how the parts work together.',
  empower: 'Say what the reader can now do.', streamline: 'Say which steps were removed.', harness: 'Say "use".', showcase: 'Say "show".', underscore: 'Say "shows" or cut.',
  'cutting-edge': 'Say what is new, or cut.', 'state-of-the-art': 'Say what is new, or cut.', 'game-changer': 'Say what changes, or cut.', 'game-changing': 'Say what changes, or cut.',
  cornerstone: 'Say "main part" or name it.', beacon: 'Cut the metaphor.', symphony: 'Cut the metaphor.', 'treasure trove': 'Say what is in it.', 'ever-evolving': 'Name what changed and when, or cut.',
  'ever-changing': 'Name what changed and when, or cut.', 'rich tapestry': 'Name the actual mix of things.', 'navigate the complexities': 'Say what is hard and how you handle it.',
  'navigate the landscape': 'Say what is hard and how you handle it.', 'digital landscape': 'Say "online" or name the area.', 'evolving landscape': 'Name what changed, or cut.',
  'competitive landscape': 'Name the competitors, or cut.', 'modern landscape': 'Cut.', 'world of': 'Name the specific things.', 'plethora': 'Say "many" or give the count.',
  'myriad': 'Say "many" or give the count.', 'multifaceted': 'Say what the facets are.', 'nuanced': 'Say what the nuance is.', 'spearhead': 'Say "lead".', 'pave the way': 'Say what it makes possible.',
  'shed light': 'Say "explain" or "show".', 'paradigm shift': 'Say what changed.', 'deep dive': 'Say "close look" or just do it.', 'in the heart of': 'Say where.', 'testament to': 'Say "shows".'
};
const vocabRe = /\b(delv(?:e|es|ed|ing)|tapestry|testaments?|seamless(?:ly)?|robust(?:ness)?|leverag(?:e|es|ed|ing)|elevat(?:e|es|ed|ing)|unlock(?:s|ed|ing)?|realms?|crucial(?:ly)?|pivotal|foster(?:s|ed|ing)?|embark(?:s|ed|ing)?|bustling|vibrant|intricate|meticulous(?:ly)?|groundbreaking|transformative|revolutioniz(?:e|es|ed|ing)|holistic|synerg(?:y|ies)|empower(?:s|ed|ing)?|streamlin(?:e|es|ed|ing)|harness(?:es|ed|ing)?|showcas(?:e|es|ed|ing)|underscor(?:e|es|ed|ing)|cutting-edge|state-of-the-art|game-chang(?:er|ing)|cornerstone|beacon|symphony|treasure trove|ever-(?:evolving|changing)|rich tapestry|navigat(?:e|es|ed|ing) (?:the )?(?:complexit(?:y|ies)|landscape|challenges|intricacies|waters)|(?:digital|evolving|changing|competitive|modern|technological) landscape|plethora|myriad|multifaceted|nuanced|spearhead(?:s|ed|ing)?|pav(?:e|es|ed|ing) the way|shed(?:s|ding)? light|paradigm shift|deep dive|in the heart of)\b/gi;
function vocabKey(w) {
  w = w.toLowerCase().replace(/\s+/g, ' ');
  for (const k of Object.keys(vocabFix)) if (w === k) return k;
  const stems = [['delv', 'delve'], ['testament', 'testament'], ['seamless', 'seamless'], ['robust', 'robust'], ['leverag', 'leverage'], ['elevat', 'elevate'], ['unlock', 'unlock'], ['realm', 'realm'], ['crucial', 'crucial'], ['foster', 'foster'], ['embark', 'embark'], ['meticulous', 'meticulous'], ['revolutioniz', 'revolutionize'], ['synerg', 'synergy'], ['empower', 'empower'], ['streamlin', 'streamline'], ['harness', 'harness'], ['showcas', 'showcase'], ['underscor', 'underscore'], ['spearhead', 'spearhead'], ['pav', 'pave the way'], ['shed', 'shed light'], ['navigat', 'navigate the complexities'], ['game-chang', 'game-changer'], ['ever-', 'ever-evolving']];
  for (const [s, k] of stems) if (w.startsWith(s)) return k;
  if (/landscape$/.test(w)) return 'digital landscape';
  return w;
}
scan('stock-vocab', 'vocabulary', 2, vocabRe, m => vocabFix[vocabKey(m[0])] || 'Use a plainer, more specific word.', (m, o) => {
  const w = m[0].toLowerCase(), L = m[0].length;
  if (/^robust/.test(w) && near(o, L, /\b(statistic\w*|regression|estimat\w*|standard errors?|outliers?|variance|covariance|heteroske\w*|bootstrap\w*)\b/i)) return false;
  if (/^leverag/.test(w) && near(o, L, /\b(financial|debt|equity|regression|statistic\w*|lever arm|margin|buyout|ratio)\b/i)) return false;
  if (/^foster/.test(w) && /^\s*(care|parent|child|home|famil|kid)/i.test(t.slice(o + L, o + L + 12))) return false;
  if (/^realm/.test(w) && /[A-Z]/.test(t[o]) && o > 0 && !/[.!?]\s*$|\n\s*$|^[#>*\-\s]*$/.test(t.slice(Math.max(0, o - 3), o))) return false; // proper noun
  if (/^unlock/.test(w) && !/^\s+(the\s+)?(full\s+|true\s+|hidden\s+|new\s+|your\s+|its\s+|their\s+)?(potential|power|possibilit|secrets?|magic|creativity|insights?|value|world|future|door to|full)/i.test(t.slice(o + L, o + L + 40))) return false; // keep "unlock the bootloader/phone/achievement"
  if (/^elevat/.test(w) && !/^\s+(your|the|their|its|user|customer|everyday|every)/i.test(t.slice(o + L, o + L + 20))) return false;
  if (/^harness/.test(w) && !/^\s+(the\s+)?(power|potential|energy|strength)/i.test(t.slice(o + L, o + L + 20))) return false;
  if (/^vibrant/.test(w) && !/^\s+(community|ecosystem|world|city|culture|scene|atmosphere|tapestry|energy|landscape|array|mix)/i.test(t.slice(o + L, o + L + 20))) return false;
  if (/^(nuanced|intricate)/.test(w) && near(o, L, /\b(shading|geometry|mesh|texture|circuit|wiring)\b/i, 30)) return false;
  if (/^showcas/.test(w) && /^\s+(page|scene|build|room|mode)\b/i.test(t.slice(o + L, o + L + 10))) return false;
  if (/^foster|^embark/.test(w) && /^embark/.test(w) && !/^\s+(on|upon)\b/i.test(t.slice(o + L, o + L + 8))) return false;
  if (/^deep dive/.test(w) && near(o, L, /\b(docs?|reference|\/)/i, 15)) return false;
  return true;
});

// 2. stock openers, 3. closers, 10. sycophancy
scan('stock-opener', 'openers-closers', 3, /(?:^|[.!?]\s+|\n\s*(?:[-*>]\s+)?)(in today['’]s [\w -]{0,30}?(?:world|age|era|landscape)|in (?:an|the) (?:ever|rapidly|fast)[\w -]{0,30}?(?:world|landscape|era)|in the (?:world|realm|age) of|welcome to the (?:world|future)|look no further|imagine (?:a|an|being|walking|stepping|if)\b|picture this|ever wondered|have you ever|are you (?:looking|tired|ready)\b|let['’]s (?:dive|delve|explore|embark|unpack)\b|dive (?:in|into|right in)\b|whether you['’]re an? [\w -]{2,40}? or an? )/gi,
  'Start with the thing itself: what it is or what happened, in the first sentence.');
scan('stock-closer', 'openers-closers', 2.5, /(?:^|[.!?]\s+|\n\s*)(in conclusion|in summary|to sum up|to summari[sz]e|in essence|all in all|at the end of the day|ultimately|overall|in the end|when all is said and done)\b\s*,?/gi,
  'End when the content ends. If a last line is needed, give the next step or the open question.');
scan('stock-closer', 'openers-closers', 2.5, /\b(i hope this (?:helps|clarifies|answers)|hope that helps|let me know if (?:you|there)|feel free to (?:reach out|ask|contact)|don['’]t hesitate to|happy (?:coding|building|exploring|gaming)\b|stay tuned|the possibilities are (?:endless|limitless)|the sky['’]s the limit)/gi,
  'Cut it, or replace with a concrete next step (a link, a command, an address).');
scan('sycophancy', 'sycophancy', 3, /\b(great|excellent|fantastic|wonderful|good|fascinating|insightful|interesting) (question|point|catch|idea|observation)\b|\byou['’]re (absolutely|totally|completely|quite) (right|correct)\b|\bi['’]d be (happy|glad|delighted) to\b|\b(happy|glad) to help\b|\bwhat a (great|fascinating|wonderful|brilliant)\b|(?:^|[.!?]\s+)(certainly|absolutely|of course|sure thing)[!,.]/gi,
  'Answer directly; drop the praise or agreement.');

// 4. "not X, it's Y"
scan('not-x-but-y', 'contrast-frame', 3.5, /\b(?:it|this|that|these|they)(?:['’]s|\s+(?:is|are|isn['’]t|aren['’]t|is not|are not))?\s*(?:not|n['’]t)\s+(?:just|only|merely|simply|about)?\s*[^.!?\n;]{2,80}?[,;:—.]\s*(?:it|this|that|they)['’]?s?\s+(?:is|are)?\s*\w+/gi,
  'State the real claim once: "It is Y", with the evidence. Drop the strawman.');
scan('not-x-but-y', 'contrast-frame', 3, /\b(?:more than (?:just|simply|merely) (?:an?|the)\b|not (?:just|only|merely|simply) [^.!?\n]{2,60}?,? but (?:also )?|(?:isn['’]t|aren['’]t|wasn['’]t) (?:just|only|merely|simply) )/gi,
  'Say what it is, and add the second thing as its own plain sentence if it matters.');
scan('drumroll-fragments', 'contrast-frame', 3, /\bNo [a-z]+(?: [a-z]+)?\.\s+No [a-z]+(?: [a-z]+)?\.\s+(?:Just|Only|Simply)\b[^.!?\n]*[.!]/g,
  'Merge into one sentence: "There is no X or Y; it just does Z."');

// 5. reflexive triplets of abstract words
const abstractTail = /(?:ive|ous|ful|ible|able|ity|ness|ency|ance|ic)$/i;
const abstractSet = new Set('fast robust accessible affordable reliable scalable efficient powerful simple intuitive flexible secure smart modern clean easy fun engaging exciting stunning beautiful innovative creative dynamic seamless effortless speed power quality performance security growth innovation creativity productivity collaboration connection community trust clarity focus balance'.split(' '));
scan('triplet', 'rhythm', 1.5, /\b([A-Za-z]{3,16}), ([A-Za-z]{3,16}),? (?:and|or|&) ([A-Za-z]{3,16})\b/g,
  'Keep the one or two items you can back with a fact; drop the filler third.', m => {
    const ws = [m[1], m[2], m[3]].map(w => w.toLowerCase());
    return ws.filter(w => abstractSet.has(w) || abstractTail.test(w)).length >= 3 || (ws.filter(w => abstractSet.has(w)).length >= 2 && ws.every(w => w.length <= 12));
  });

// 6. em dashes (small allowance)
{
  const allow = 1 + Math.floor(words / 400);
  let n = 0;
  const re = /—|(?<=\w) -- (?=\w)/g; let m;
  while ((m = re.exec(t))) { if (/`\s*$/.test(raw.slice(Math.max(0, m.index - 6), m.index))) continue; /* "`file` - what it is" glossary style */ n++; if (n > allow) add(m.index, 1, 'em-dash', 'punctuation', 1.5, 'Use a full stop, comma, colon or brackets. Keep at most ' + allow + ' per ' + Math.max(400, words) + ' words.'); }
}
scan('exclamation', 'punctuation', 1, /[^.!?\n]{0,50}!(?=\s|$)/g, 'Use a full stop; let the facts carry the excitement.', (m, o) => {
  const upto = t.slice(0, o).match(/!/g); return (upto ? upto.length : 0) >= Math.max(1, Math.floor(words / 200));
});

// 7. hedging and filler
const hedgeStrong = /\b(it['’]?s|it is|this is|that['’]?s) (?:important|worth|crucial|essential|vital) (?:to )?(?:note|noting|mention|mentioning|remember|remembering|highlight|emphasi[sz]e)(?: that)?|it should be (?:noted|mentioned|emphasi[sz]ed)(?: that)?|needless to say|it goes without saying|as (?:previously )?(?:mentioned|noted)|when it comes to|at its core|at the heart of|plays? an? (?:crucial|key|vital|pivotal|important|significant|essential) role|serves? as an? |stands? as an? |a (?:wide|broad|diverse) (?:range|array|variety|spectrum) of|a variety of|due to the fact that|in order to|has the ability to|is able to|the fact that/gi;
scan('hedge-filler', 'hedging-filler', 2, hedgeStrong, m => {
  const w = m[0].toLowerCase();
  if (/in order to/.test(w)) return 'Say "to".';
  if (/due to the fact/.test(w)) return 'Say "because".';
  if (/has the ability|is able to/.test(w)) return 'Say "can".';
  if (/when it comes to/.test(w)) return 'Say "for" or "with".';
  if (/serves? as|stands? as/.test(w)) return 'Say "is".';
  if (/plays? an?/.test(w)) return 'Say what it does, directly.';
  if (/the fact that/.test(w)) return 'Cut "the fact that".';
  if (/variety|array|range|spectrum/.test(w)) return 'Name two or three of them, or give the number.';
  return 'Cut the phrase; state the point.';
}, (m, o) => !(/in order to/i.test(m[0]) && false));
scan('hedge-filler', 'hedging-filler', 1, /\b(arguably|essentially|basically|fundamentally|ultimately|inherently|generally speaking|more or less|somewhat|to some extent|in some ways|it could be said|one might argue|perhaps|tends to|sort of|kind of)\b/gi,
  'Commit to the claim or give the condition under which it holds.', (m, o) => !(/^(tends to|kind of|sort of)$/i.test(m[0]) && near(o, m[0].length, /\b(wind|rain|test|data|battery|phone)\b/i, 20)) && !(/^perhaps$/i.test(m[0]) && false));

// 8. empty summaries (restating)
scan('empty-summary', 'summaries', 2.5, /(?:^|[.!?]\s+)(together,|in short,|simply put,|put simply,|in other words,|this ensures that|this means that|this allows (?:you|users|players) to|by (?:combining|doing so|leveraging|using)\b[^.]{0,40},|with this (?:approach|combination)|all of this|these (?:features|elements|tools) (?:work together|combine)|the result\??:?\s)/gi,
  'If the sentence only repeats the paragraph above, delete it.');
// restating last sentence: high overlap with earlier sentences in the same paragraph
const stop = new Set('the a an and or of to in on for with is are was be it this that these those you your we our they their as at by from can will not but so if then than into over more most just also have has had do does its it\'s'.split(' '));
const paras = []; { let start = 0; const re = /\n\s*\n/g; let m; while ((m = re.exec(t))) { paras.push([start, m.index]); start = m.index + m[0].length; } paras.push([start, t.length]); }
function splitSentences(s, base) {
  const prot = s.replace(/\b(e\.g|i\.e|etc|vs|approx|Mr|Mrs|Dr|No|Fig|v\d+(?:\.\d+)*)\./gi, m => m.replace('.', '\u0001')).replace(/(\d)\.(\d)/g, '$1\u0001$2');
  const out = []; const re = /[^.!?\n]+(?:[.!?]+["')\]*_]*|(?=\n)|$)/g; let m;
  while ((m = re.exec(prot))) { const txt = m[0].trim(); if (txt) out.push({ off: base + m.index + (m[0].length - m[0].trimStart().length), text: txt.replace(/\u0001/g, '.') }); }
  return out;
}
const isListLine = l => /^\s*(?:[-*+]|\d+[.)])\s+/.test(l);
const isHead = l => /^\s{0,3}#{1,6}\s+\S/.test(l);
const isTable = l => /^\s*\|/.test(l) || /^\s*[:|-]{3,}\s*$/.test(l);
const sentences = []; // prose sentences only
for (const [a, b] of paras) {
  const block = t.slice(a, b);
  const blines = block.split('\n');
  if (blines.every(l => !l.trim() || isHead(l) || isTable(l) || isListLine(l))) continue;
  // collect prose lines of the block
  let off = a; const proseSentences = [];
  let acc = '', accStart = -1;
  const flush = () => { if (acc.trim()) { for (const s of splitSentences(acc, accStart)) proseSentences.push(s); } acc = ''; accStart = -1; };
  for (const l of blines) {
    if (!l.trim() || isHead(l) || isTable(l) || isListLine(l)) { flush(); }
    else { if (accStart < 0) accStart = off; acc += l + '\n'; }
    off += l.length + 1;
  }
  flush();
  for (const s of proseSentences) sentences.push(s);
  if (proseSentences.length >= 3) {
    const cw = s => new Set((s.toLowerCase().match(/[a-z][a-z'-]+/g) || []).filter(w => !stop.has(w) && w.length > 2));
    const last = proseSentences[proseSentences.length - 1], lw = cw(last.text);
    if (lw.size >= 6) {
      const prev = new Set(); proseSentences.slice(0, -1).forEach(s => cw(s.text).forEach(w => prev.add(w)));
      let hit = 0; lw.forEach(w => { if (prev.has(w)) hit++; });
      if (hit / lw.size >= 0.75) add(last.off, last.text.length, 'empty-summary', 'summaries', 2.5, 'Last sentence repeats the paragraph; delete it.');
    }
  }
}

// 9. intensifiers
scan('intensifier', 'intensifiers', 1, /\b(incredibly|extremely|truly|remarkably|absolutely|genuinely|literally|utterly|tremendous(?:ly)?|immensely|exceptionally|highly (?:\w+ive|\w+ed|\w+able|efficient|effective|scalable|customi[sz]able|intuitive)|significantly (?:more|less|better|faster|improv\w+|enhanc\w+)|really (?:\w+)|very (?:\w+))\b/gi,
  'Cut the intensifier; use a stronger word or a number.', (m, o) => {
    if (/^(very|really)/i.test(m[0]) && /^(very|really)\s+(few|little|much|many|first|last|same|end|top|beginning|bottom|least|best|worst|own)\b/i.test(m[0])) return false;
    if (/^significantly/i.test(m[0]) && near(o, m[0].length, /statistic\w*|p\s*[<=]/i, 40)) return false;
    return true;
  });

// 11. over-formatting
{
  const boldRe = /\*\*[^*\n]{1,80}\*\*|__[^_\n]{1,80}__/g; const spans = []; let m;
  while ((m = boldRe.exec(t))) spans.push(m);
  const allow = Math.max(3, Math.floor(words / 60));
  spans.filter(s => !/^\*\*v?\d/.test(s[0])).slice(allow).forEach(s => add(s.index, s[0].length, 'bold-overuse', 'over-formatting', 0.8, 'Unbold it. Keep bold for UI labels or one warning per page.'));
  const boldLead = /^\s*(?:[-*+]|\d+[.)])\s+(?:\*\*|__)[^*_\n]{2,60}?[.:]?(?:\*\*|__)\s*[:.—-]?\s/gm;
  const bl = []; while ((m = boldLead.exec(t))) bl.push(m);
  const bl2 = bl.filter(s => !/^\s*(?:[-*+]|\d+[.)])\s+(?:\*\*|__)v?\d/.test(s[0]));  // version labels in changelogs are fine
  const nList = lines.filter(isListLine).length;
  if (bl2.length >= 4 && bl2.length / Math.max(1, nList) >= 0.6) bl2.forEach(s => add(s.index, s[0].length, 'bold-lead-bullets', 'over-formatting', 0.4, 'Turn the bold lead-in into a plain sentence, or drop the bullet.'));
  const heads = []; lines.forEach((l, i) => { if (isHead(l)) heads.push(i); });
  if (words < 300 && heads.length >= 3) heads.slice(1).forEach(i => add(lineStarts[i], lines[i].length, 'short-text-headings', 'over-formatting', 1.5, 'Too many headings for ' + words + ' words. Merge the sections; keep at most the title.'));
  const bulletLines = lines.filter(isListLine).length;
  const proseLines = lines.filter(l => l.trim() && !isListLine(l) && !isHead(l) && !isTable(l)).length;
  if (bulletLines >= 5 && bulletLines / (bulletLines + proseLines) >= 0.7) {
    const first = lines.findIndex(isListLine);
    add(lineStarts[first], lines[first].length, 'bullet-wall', 'over-formatting', 4, 'Most of the text is bullets. Write the connected points as sentences; keep lists for steps or true parallel items.');
  }
  const emo = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{2B06}\u{2705}\u{274C}\u{FE0F}]/u;
  let ecount = 0;
  lines.forEach((l, i) => {
    if (!emo.test(l)) return;
    const lead = /^\s*(?:(?:[-*+]|\d+[.)]|#{1,6})\s+)?(?:\*\*)?[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{2705}\u{274C}]/u.test(l);
    if (lead) add(lineStarts[i], l.length, 'emoji-bullet', 'over-formatting', 2, 'Remove the emoji marker; plain bullets or headings are enough.');
    else { ecount++; if (ecount > 2) add(lineStarts[i], l.length, 'emoji-bullet', 'over-formatting', 1, 'Drop decorative emoji in prose.'); }
  });
}

// 12. uniform sentence length (low burstiness)
{
  const lens = sentences.map(s => (s.text.match(wordRe) || []).length).filter(n => n > 0);
  if (lens.length >= 8) {
    const mean = lens.reduce((a, b) => a + b, 0) / lens.length;
    const sd = Math.sqrt(lens.reduce((a, b) => a + (b - mean) ** 2, 0) / lens.length);
    const cv = sd / mean;
    const o = sentences[0].off;
    if (cv < 0.30) add(o, 1, 'uniform-sentences', 'rhythm', 8, 'Sentence lengths barely vary (CV ' + cv.toFixed(2) + '). Let length follow the content: merge sentences that belong together, split ones that carry two ideas. Do not vary length for its own sake.');
    else if (cv < 0.40) add(o, 1, 'uniform-sentences', 'rhythm', 4, 'Sentence lengths are fairly even (CV ' + cv.toFixed(2) + '). Vary them: one short sentence, one long.');
  }
  // repeated openers: 3 in a row starting with the same word
  for (let i = 2; i < sentences.length; i++) {
    const f = s => (s.text.match(/[A-Za-z']+/) || [''])[0].toLowerCase();
    if (f(sentences[i]) && f(sentences[i]) === f(sentences[i - 1]) && f(sentences[i]) === f(sentences[i - 2]) && !/^(a|\d)/.test(f(sentences[i])) && f(sentences[i]) !== 'the')
      add(sentences[i].off, sentences[i].text.length, 'repeated-openers', 'rhythm', 2, 'Three sentences in a row start with "' + f(sentences[i]) + '". Reorder one or join two.');
  }
  scan('transition-filler', 'hedging-filler', 1.5, /(?:^|[.!?]\s+|\n\s*)(moreover|furthermore|additionally|consequently|notably|importantly|interestingly|indeed|in addition|what['’]s more|not to mention)\b,?/gi, 'Cut the connector or use "and", "so", "but".');
}

// 13/14. headings: title case, colon reveal
{
  const small = new Set('a an the and or but of in on to for with at by from vs via as is are'.split(' '));
  const heads = []; lines.forEach((l, i) => { const m = l.match(/^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$/); if (m) heads.push({ i, text: m[1].replace(/[*_]/g, '') }); });
  const tc = heads.filter(h => { const w = h.text.split(/\s+/).filter(x => /^[A-Za-z]/.test(x)); if (w.length < 3) return false; const sig = w.filter(x => !small.has(x.toLowerCase())); return sig.length >= 2 && sig.every(x => /^[A-Z]/.test(x)); });
  if (tc.length >= 3 && tc.length / heads.length >= 0.6) tc.forEach(h => add(lineStarts[h.i], lines[h.i].length, 'title-case-headings', 'headings', 1, 'Use sentence case: capitalise only the first word and proper names.'));
  const okPre = /^(note|warning|example|examples|usage|install|installation|tip|status|step \d+|option \d+|q|a|todo|caveat|license|version|v\d.*|bug|fix|feature|release|changelog)$/i;
  heads.forEach(h => {
    const m = h.text.match(/^([^:]{4,50}):\s+(\S.*)$/);
    if (m && !okPre.test(m[1].trim()) && m[1].trim().split(/\s+/).length >= 2) add(lineStarts[h.i], lines[h.i].length, 'colon-reveal', 'headings', 2, 'Drop the "Catchy: Subtitle" form; name the thing plainly.');
  });
  scan('colon-reveal', 'headings', 2, /^\s*(?:\*\*|__)[A-Z][^:\n*_]{4,50}:\s*[^\n*_]{3,}(?:\*\*|__)\s*$/gm, 'Drop the "Catchy: Subtitle" form; name the thing plainly.');
}

// 15. unearned "Here's the thing" and reveal frames
scan('heres-the-thing', 'rhetoric', 2.5, /\b(here['’]s the (?:thing|kicker|catch|deal|truth|secret|best part|real question)|here['’]s (?:what|why|how) [^.!?\n]{0,30}[:?]|let['’]s (?:be honest|face it|get real|talk about)|the (?:truth|reality|bottom line|kicker|catch|secret) is(?: simple)?(?: this)?[:,]|spoiler(?: alert)?:|plot twist|(?:the|and the) (?:result|catch|kicker|best part|bottom line|upside|payoff)\?|think of it as|here['’]s where it gets)/gi,
  'Make the point directly. If there is a catch, state it in a plain sentence.');
scan('rhetorical-question', 'rhetoric', 2, /(?:^|[.!?]\s+|\n\s*)(?:what if (?:you|i|we|there|your)\b[^?\n]*\?|why (?:settle|wait|struggle)\b[^?\n]*\?|ready to (?:take|elevate|transform|level|unlock|dive|get started)\b[^?\n]*\?|want to (?:take|elevate|transform|level|unlock)\b[^?\n]*\?|tired of [^?\n]*\?|looking for [^?\n]*\?)/gi,
  'Answer instead of asking; say what it is and who it is for.');

// 16. fake specificity, puffery
scan('fake-specificity', 'vagueness', 3, /\b(studies (?:show|have shown|suggest|indicate)|research (?:shows|has shown|suggests|indicates)|experts (?:agree|say|believe|recommend)|according to (?:experts|studies|research)|(?:many|most|countless|thousands of|millions of) (?:users|people|players|gamers|developers|experts|customers) (?:love|report|say|agree|swear|enjoy|rely)|everyone (?:knows|loves|agrees)|it is (?:widely|well) (?:known|accepted|recognized)|a growing number of|more and more people|countless (?:hours|users|people|ways)|numerous (?:users|studies|ways|benefits)|industry-leading|world-class|best-in-class|second to none|unparalleled|unmatched|unrivaled|like never before|trusted by)\b/gi,
  'Give the source, number or name, or cut the claim. Do not invent one.');
scan('fake-specificity', 'vagueness', 1.5, /\b(?:up to )?\d{2,3}% (?:faster|better|more|less|improvement|increase|boost|reduction|higher|lower)\b/gi,
  'Unsourced percentage: keep only if it comes from a measurement you can cite.', (m, o) => !near(o, m[0].length, /\b(measured|benchmark|tested|fps|frame|source|\bfrom\b|vs\.?|compared)/i, 80));
scan('puffery', 'vagueness', 2, /\b(perfect for|ideal for|designed to|everything you need|take [\w ]{1,25}to the next level|next[- ]level|at your fingertips|world of (?:possibilities|fun|adventure|wonder)|endless (?:possibilities|fun|hours|opportunities)|a whole new (?:world|way|level)|your (?:ultimate|go-to|one-stop)|one-stop (?:shop|solution)|journey|jaw-dropping|breathtaking|mind-blowing|stunning(?:ly)?|immersive experience|unforgettable|like no other|second to none|cutting edge|redefin(?:e|es|ing)|reimagin(?:e|es|ed|ing)|transform(?:s|ing)? (?:the way|your|how))\b/gi,
  m => /journey/i.test(m[0]) ? 'Say "trip", "process" or the specific steps.' : 'Replace the sales claim with one checkable fact: what it does, how many, how fast.',
  (m, o) => !(/designed to/i.test(m[0]) && !near(o, 11, /\b(perfect|ideal|best|everyone|anyone)\b/i, 0) && false));

// 19. participial tail clauses
scan('participle-tail', 'rhythm', 1.2, /, (?:ensuring|enabling|allowing|providing|offering|creating|delivering|fostering|enhancing|empowering|highlighting|showcasing|reflecting|underscoring|contributing|promoting|making (?:it|them|this|sure)|helping (?:to|you|users|players)|giving (?:you|users|players)|resulting in|paving)\b/gi,
  'Split into two sentences or drop the "-ing" tail if it only restates the benefit.');

// 23. assistant leftovers
scan('ai-leftover', 'leftovers', 6, /\b(as an ai(?: language model)?|as a large language model|i (?:cannot|can['’]t) (?:browse|access|provide)|as of my (?:last|knowledge)|here(?:['’]s| is) (?:a |the |your )?(?:revised|rewritten|updated|improved|polished) (?:version|draft|text|copy)|\[(?:insert|your|company|name|link)[^\]]{0,30}\]|lorem ipsum)/gi,
  'Remove the assistant leftover or fill in the placeholder.');

// ---------- score ----------
findings.sort((a, b) => a.line - b.line || a.col - b.col);
const total = findings.reduce((s, f) => s + f.weight, 0);
const K = 3;
const density = words ? (total / words) * 100 : 0;
const score = Math.max(0, Math.min(100, Math.round(100 - K * density)));
const families = {};
findings.forEach(f => { const x = families[f.family] || (families[f.family] = { hits: 0, weight: 0 }); x.hits++; x.weight = +(x.weight + f.weight).toFixed(2); });
const patternsHit = [...new Set(findings.map(f => f.pattern))];
const notes = [];
if (words < 40) notes.push('Very short text (' + words + ' words): the score is not reliable.');

if (asJson) {
  process.stdout.write(JSON.stringify({ file: file === '-' ? '<stdin>' : file, score, words, weightedHits: +total.toFixed(2), densityPer100Words: +density.toFixed(2), distinctPatterns: patternsHit.length, patterns: patternsHit, families, notes, findings }, null, 2) + '\n');
} else {
  const out = [];
  out.push('slop-scan ' + (file === '-' ? '<stdin>' : file) + ': score ' + score + '/100  (' + words + ' words, ' + findings.length + ' findings, ' + patternsHit.length + ' pattern types, weighted density ' + density.toFixed(1) + ' per 100 words)');
  notes.forEach(n => out.push('  note: ' + n));
  findings.forEach(f => out.push('  L' + String(f.line).padEnd(4) + ' ' + f.pattern.padEnd(20) + ' "' + f.text.slice(0, 50) + '"  ->  ' + f.fix));
  if (findings.length) { out.push('by family: ' + Object.entries(families).sort((a, b) => b[1].weight - a[1].weight).map(([k, v]) => k + ' ' + v.hits).join(', ')); }
  process.stdout.write(out.join('\n') + '\n');
}
if (minScore !== null && score < minScore) process.exit(1);
