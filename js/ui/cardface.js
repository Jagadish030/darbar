/* Card faces: SVG sprite, pip layouts, court art, joker */
(function () {
  const CR = window.CR;
  const SPRITE = `
<svg xmlns="http://www.w3.org/2000/svg" style="position:absolute;width:0;height:0" aria-hidden="true">
 <defs>
  <symbol id="s-H" viewBox="0 0 100 100"><path d="M50 92C47 88 6 62 6 33 6 16 18 6 31 6c9 0 15 5 19 12 4-7 10-12 19-12 13 0 25 10 25 27 0 29-41 55-44 59z"/></symbol>
  <symbol id="s-D" viewBox="0 0 100 100"><path d="M50 4C59 22 72 37 88 50 72 63 59 78 50 96 41 78 28 63 12 50 28 37 41 22 50 4z"/></symbol>
  <symbol id="s-S" viewBox="0 0 100 100"><path d="M50 4C56 18 94 36 94 61c0 15-11 24-23 24-8 0-14-4-18-9 1 9 5 15 13 20H34c8-5 12-11 13-20-4 5-10 9-18 9C17 85 6 76 6 61 6 36 44 18 50 4z"/></symbol>
  <symbol id="s-C" viewBox="0 0 100 100"><path d="M50 6c12 0 21 9 21 21 0 5-2 10-5 14 3-1 6-2 9-2 12 0 20 9 20 21s-9 21-21 21c-9 0-16-5-20-12 1 11 5 18 13 25H33c8-7 12-14 13-25-4 7-11 12-20 12C14 81 5 72 5 60s8-21 20-21c3 0 6 1 9 2-3-4-5-9-5-14C29 15 38 6 50 6z"/></symbol>
  <symbol id="s-J" viewBox="0 0 100 100"><path d="M50 3l11 30 32 1-25 20 9 31-27-18-27 18 9-31L7 34l32-1z"/></symbol>
  <symbol id="art-K" viewBox="0 0 80 56"><g fill="none" stroke="currentColor" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"><path d="M10 44 6 14l16 14 8-22 10 18 10-18 8 22 16-14-4 30z"/><path d="M10 50h60"/></g><g fill="currentColor"><circle cx="6" cy="12" r="3"/><circle cx="30" cy="5" r="3"/><circle cx="50" cy="5" r="3"/><circle cx="74" cy="12" r="3"/><circle cx="40" cy="22" r="3.2"/><circle cx="24" cy="38" r="2.2"/><circle cx="40" cy="38" r="2.6"/><circle cx="56" cy="38" r="2.2"/></g></symbol>
  <symbol id="art-Q" viewBox="0 0 80 56"><g fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M8 46c8-6 20-9 32-9s24 3 32 9"/><path d="M8 46 14 22c5 8 10 12 16 12M72 46l-6-24c-5 8-10 12-16 12M30 34c2-10 6-18 10-26 4 8 8 16 10 26"/></g><g fill="currentColor"><circle cx="40" cy="6" r="3.5"/><circle cx="14" cy="20" r="2.6"/><circle cx="66" cy="20" r="2.6"/><path d="M40 40l4 5-4 5-4-5z"/></g></symbol>
  <symbol id="art-J" viewBox="0 0 80 56"><g fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M40 4c-6 8-6 18 0 26 6-8 6-18 0-26z"/><path d="M40 30c-10-2-18 2-22 10 8 3 16 1 22-6M40 30c10-2 18 2 22 10-8 3-16 1-22-6"/><path d="M26 46h28M40 34v18"/></g><circle cx="40" cy="52" r="2.6" fill="currentColor"/></symbol>
  <symbol id="art-star" viewBox="0 0 100 100"><g fill="currentColor"><path d="M50 2l7 33 33-9-25 24 25 24-33-9-7 33-7-33-33 9 25-24L10 26l33 9z"/></g></symbol>
 </defs>
</svg>`;
  const PIPS = {
    2: [[50, 12], [50, 88]],
    3: [[50, 12], [50, 50], [50, 88]],
    4: [[24, 12], [76, 12], [24, 88], [76, 88]],
    5: [[24, 12], [76, 12], [50, 50], [24, 88], [76, 88]],
    6: [[24, 12], [76, 12], [24, 50], [76, 50], [24, 88], [76, 88]],
    7: [[24, 12], [76, 12], [50, 31], [24, 50], [76, 50], [24, 88], [76, 88]],
    8: [[24, 12], [76, 12], [50, 31], [24, 50], [76, 50], [50, 69], [24, 88], [76, 88]],
    9: [[24, 10], [76, 10], [24, 37], [76, 37], [50, 50], [24, 63], [76, 63], [24, 90], [76, 90]],
    10: [[24, 10], [76, 10], [50, 23.5], [24, 37], [76, 37], [24, 63], [76, 63], [50, 76.5], [24, 90], [76, 90]],
  };
  /* ---------- court portraits (King, Queen, Jack), drawn as double-headed figures ---------- */
  // robe colours per suit: [main, second]
  const SCHEME = { S: ['var(--k-blue)', 'var(--k-gold)'], H: ['var(--k-red)', 'var(--k-gold)'], D: ['var(--k-red)', 'var(--k-blue)'], C: ['var(--k-blue)', 'var(--k-red)'] };
  const PATTERN = { S: 'stripes', H: 'diamonds', D: 'dots', C: 'chevrons' };
  function robePattern(id, kind, col) {
    const p = {
      stripes: `<path d="M0 0v8M4 0v8" stroke="${col}" stroke-width="1.3" opacity=".55"/>`,
      diamonds: `<path d="M4 0L8 4 4 8 0 4z" fill="none" stroke="${col}" stroke-width="1" opacity=".6"/><circle cx="4" cy="4" r=".9" fill="${col}" opacity=".7"/>`,
      dots: `<circle cx="2" cy="2" r="1.1" fill="${col}" opacity=".7"/><circle cx="6" cy="6" r="1.1" fill="${col}" opacity=".7"/>`,
      chevrons: `<path d="M0 6l4-4 4 4" fill="none" stroke="${col}" stroke-width="1.2" opacity=".6"/>`,
    }[kind];
    return `<pattern id="${id}" width="8" height="8" patternUnits="userSpaceOnUse">${p}</pattern>`;
  }
  function courtArt(r, s) {
    const [main, sec] = SCHEME[s];
    const id = 'kp' + r + s;
    const ink = 'var(--k-ink)', gold = 'var(--k-gold)', skin = 'var(--k-skin)', white = 'var(--k-white)', red = 'var(--k-red)', blue = 'var(--k-blue)';
    const hair = r === 13 ? 'var(--k-beard)' : r === 12 ? 'var(--k-hair)' : 'var(--k-hair2)';
    const st = `stroke="${ink}" stroke-width=".9" stroke-linejoin="round"`;
    let g = `<defs>${robePattern(id, PATTERN[s], r === 11 ? white : gold)}</defs>`;
    // held item, behind the figure
    const item = {
      13: { S: `<g ${st}><rect x="77" y="6" width="4" height="62" fill="#d9dde3"/><path d="M79 2l3 5h-6z" fill="#d9dde3"/><rect x="70" y="62" width="18" height="4" rx="1" fill="${gold}"/><rect x="77.5" y="66" width="3" height="12" fill="${ink}"/></g>`,
        H: `<g ${st} transform="rotate(-28 50 40)"><rect x="48.5" y="-6" width="3.5" height="44" fill="#d9dde3"/><rect x="42" y="36" width="16" height="3.5" rx="1" fill="${gold}"/><rect x="48.8" y="39.5" width="3" height="10" fill="${ink}"/></g>`,
        D: `<g ${st}><rect x="79" y="10" width="3" height="78" fill="#8a5a2b"/><path d="M82 12c10 2 12 14 6 22-2-6-5-8-6-8z" fill="#d9dde3"/></g>`,
        C: `<g ${st}><rect x="18" y="20" width="3" height="70" fill="${gold}"/><circle cx="19.5" cy="16" r="6" fill="${gold}"/><path d="M19.5 9v-5M16.5 6.5h6" stroke="${gold}" stroke-width="2"/></g>` },
      12: { S: `<g ${st}><rect x="78" y="14" width="3" height="74" fill="${gold}"/><path d="M79.5 4l4 6-4 6-4-6z" fill="${blue}"/></g>`,
        H: '', D: '', C: '' },
      11: { S: `<g ${st}><rect x="80" y="6" width="2.6" height="84" fill="#8a5a2b"/><path d="M81 4l6 10-6 4-6-4z" fill="#d9dde3"/><path d="M83 12c7 0 9 6 8 10-3-3-6-4-8-4z" fill="#d9dde3"/></g>`,
        C: `<g ${st}><rect x="18" y="8" width="2.6" height="82" fill="#8a5a2b"/><path d="M19 4l5 9h-10z" fill="#d9dde3"/></g>`, H: '', D: '' },
    }[r][s];
    g += item;
    // robe + shoulders
    g += `<path d="M0 100V82C5 70 22 63 37 61h26c15 2 32 9 37 21v18z" fill="${main}" ${st}/>`;
    g += `<path d="M0 100V82C5 70 22 63 37 61h26c15 2 32 9 37 21v18z" fill="url(#${id})"/>`;
    // centre panel / sash
    if (r === 13) g += `<path d="M40 61h20l4 39H36z" fill="${sec}" ${st}/><path d="M40 61h20l4 39H36z" fill="url(#${id})" opacity=".6"/><path d="M22 72l58 22" stroke="${gold}" stroke-width="4"/><path d="M22 72l58 22" stroke="${ink}" stroke-width=".6" stroke-dasharray="2 2"/>`;
    else if (r === 12) g += `<path d="M42 61h16l6 39H36z" fill="${sec}" ${st}/><path d="M36 74h28M37 84h26M36 94h28" stroke="${gold}" stroke-width="1.6"/>`;
    else g += `<path d="M44 61h12v39H44z" fill="${sec}" ${st}/><path d="M44 70h12M44 80h12M44 90h12" stroke="${gold}" stroke-width="1.4"/>`;
    // collar
    if (r === 13) g += `<path d="M28 66c8 9 36 9 44 0l-6-7c-6 6-26 6-32 0z" fill="${white}" ${st}/><g fill="${ink}"><circle cx="34" cy="65" r=".9"/><circle cx="42" cy="68" r=".9"/><circle cx="50" cy="69" r=".9"/><circle cx="58" cy="68" r=".9"/><circle cx="66" cy="65" r=".9"/></g>`;
    else if (r === 12) g += `<path d="M30 62q4 6 8 2q4 6 8 2q4 6 8 0q4 6 8-2q4 6 8-2l-4-6H34z" fill="${white}" ${st}/>`;
    else g += `<path d="M34 60h32l-3 6H37z" fill="${gold}" ${st}/>`;
    // neck + head
    g += `<rect x="45" y="49" width="10" height="12" fill="${skin}" ${st}/>`;
    if (r === 12) g += `<path d="M38 34c-3 14-4 22-9 30l10-1c0-9 1-17 2-24zM62 34c3 14 4 22 9 30l-10-1c0-9-1-17-2-24z" fill="${hair}" ${st}/>`;
    g += `<ellipse cx="50" cy="39" rx="11.5" ry="13.5" fill="${skin}" ${st}/>`;
    // face
    g += `<g fill="${ink}"><ellipse cx="45.6" cy="38" rx="1.2" ry="1"/><ellipse cx="54.4" cy="38" rx="1.2" ry="1"/></g><path d="M43 35.2q2.6-1.4 5 0M52 35.2q2.6-1.4 5 0" stroke="${ink}" stroke-width=".8" fill="none"/><path d="M50 39.5l-1.6 4.6h2.4" stroke="${ink}" stroke-width=".7" fill="none"/>`;
    g += r === 12 ? `<circle cx="44" cy="43.5" r="2.2" fill="${red}" opacity=".25"/><circle cx="56" cy="43.5" r="2.2" fill="${red}" opacity=".25"/><path d="M47.3 47.6q2.7 1.8 5.4 0" stroke="${red}" stroke-width="1.2" fill="none"/>` : `<path d="M47.5 48q2.5 1 5 0" stroke="${red}" stroke-width="1" fill="none"/>`;
    // hair, beard
    if (r === 13) g += `<path d="M38.6 41c0 12 5 19 11.4 19s11.4-7 11.4-19c-3 6-7 7.6-11.4 7.6S41.6 47 38.6 41z" fill="${hair}" ${st}/><path d="M44 46.4q6-3 12 0q-6-1.2-12 0z" fill="${hair}" ${st}/><path d="M38.5 30c-2 4-2 9 .3 12M61.5 30c2 4 2 9-.3 12" stroke="${hair}" stroke-width="3" fill="none"/>`;
    else if (r === 12) g += `<path d="M38.5 36c0-9 5-13 11.5-13s11.5 4 11.5 13c-4-4-7-7-11.5-7S42.5 32 38.5 36z" fill="${hair}" ${st}/>`;
    else g += `<path d="M38.5 38c-1-8 4-13 11.5-13s12.5 5 11.5 13c-2-3-4-5-6-5-3 2-7 2-11 0-2 1-4 3-6 5z" fill="${hair}" ${st}/><path d="M38.6 38q-2.4 4 .4 8M61.4 38q2.4 4-.4 8" stroke="${hair}" stroke-width="2.6" fill="none"/>`;
    // headwear
    if (r === 13) g += `<path d="M37 27V14l5.5 6 4-10 3.5 9 3.5-9 4 10 5.5-6v13z" fill="${gold}" ${st}/><rect x="36.5" y="24" width="27" height="5.5" rx="1" fill="${gold}" ${st}/><g fill="${red}" ${st}><circle cx="43" cy="26.7" r="1.4"/><circle cx="50" cy="26.7" r="1.6" fill="${blue}"/><circle cx="57" cy="26.7" r="1.4"/></g><g fill="${gold}" ${st}><circle cx="37" cy="13.5" r="1.6"/><circle cx="46.5" cy="9.5" r="1.6"/><circle cx="53.5" cy="9.5" r="1.6"/><circle cx="63" cy="13.5" r="1.6"/></g>`;
    else if (r === 12) g += `<path d="M39.5 26l2-8 4 5 4.5-8 4.5 8 4-5 2 8z" fill="${gold}" ${st}/><rect x="39" y="24.5" width="22" height="4" rx="1" fill="${gold}" ${st}/><circle cx="50" cy="17" r="2" fill="${red}" ${st}/><circle cx="50" cy="26.5" r="1.3" fill="${blue}" ${st}/>`;
    else g += `<path d="M35 31c1-10 7-15 16-15 9 0 15 4 15 12-8-4-21-4-31 3z" fill="${main}" ${st}/><path d="M35 31c10-7 23-7 31-3" stroke="${gold}" stroke-width="2.2" fill="none"/><path d="M62 21c8-8 16-8 20-3-6-1-12 1-18 6z" fill="${white}" ${st}/>`;
    // queen's flower / knave's leaf held in front
    if (r === 12 && s !== 'S') g += `<g ${st}><path d="M60 98c2-10 4-20 6-28" stroke="#2f7a3f" stroke-width="2" fill="none"/><path d="M63 84c5-3 8-2 9 1-4 1-6 1-9-1z" fill="#2f7a3f"/>${[0, 72, 144, 216, 288].map((a) => `<ellipse cx="66" cy="66" rx="3" ry="5.2" transform="rotate(${a} 66 70)" fill="${s === 'C' ? white : red}"/>`).join('')}<circle cx="66" cy="70" r="2.4" fill="${gold}"/></g>`;
    if (r === 11 && (s === 'H' || s === 'D')) g += `<g ${st}><path d="M64 98c1-9 3-17 8-24" stroke="#2f7a3f" stroke-width="2" fill="none"/><path d="M72 74c-6-4-6-12 2-16 4 6 3 12-2 16z" fill="#3c8d4f"/></g>`;
    return `<svg class="fig" viewBox="0 0 100 100" preserveAspectRatio="xMidYMax slice">${g}</svg>`;
  }
  const use = (id, cls) => `<svg class="${cls || ''}" viewBox="0 0 100 100"><use href="#${id}"/></svg>`;
  const rankTxt = (r) => (r === 0 ? '' : CR.rankCh(r));
  function face(c) {
    if (c.s === 'J') {
      return `<div class="cf jk"><div class="ix tl"><b class="jkw">JOKER</b></div><div class="ix br"><b class="jkw">JOKER</b></div><div class="jkart">${use('art-star', 'jstar')}<span>JOKER</span></div></div>`;
    }
    const col = CR.isRed(c.s) ? 'red' : 'blk';
    const idx = `<b class="rk${c.r === 10 ? ' ten' : ''}">${rankTxt(c.r)}</b>${use('s-' + c.s, 'is')}`;
    let mid = '';
    if (c.r >= 2 && c.r <= 10) {
      mid = '<div class="pips">' + PIPS[c.r].map(([x, y]) => `<i style="left:${x}%;top:${y}%"${y > 52 ? ' class="dn"' : ''}>${use('s-' + c.s)}</i>`).join('') + '</div>';
    } else if (c.r === 1) {
      mid = `<div class="ace${c.s === 'S' ? ' grand' : ''}">${use('s-' + c.s)}</div>`;
    } else {
      const L = rankTxt(c.r);
      const half = `<div class="half">${courtArt(c.r, c.s)}<svg class="emb" viewBox="0 0 80 56"><use href="#art-${L}"/></svg><b>${L}</b>${use('s-' + c.s, 'cs')}</div>`;
      mid = `<div class="court c${L}">${half}<div class="flipH">${half}</div></div>`;
    }
    return `<div class="cf s${c.s} ${col} r${c.r}"><div class="ix tl">${idx}</div><div class="ix br">${idx}</div>${mid}</div>`;
  }
  const cache = new Map();
  CR.cardFace = function (c) {
    const k = c.s + c.r;
    let h = cache.get(k);
    if (!h) { h = face(c); cache.set(k, h); }
    return h;
  };
  CR.cardHTML = function (c, faceUp) {
    return `<div class="ci${faceUp ? ' up' : ''}"><div class="cb"></div>${c && c.r != null ? CR.cardFace(c) : '<div class="cf blank"></div>'}</div>`;
  };
  CR.miniCard = function (id) {
    // id like "13S" or "0J"
    const s = id.slice(-1), r = +id.slice(0, -1);
    return `<div class="card mini"><div class="ci up"><div class="cb"></div>${CR.cardFace({ r, s })}</div></div>`;
  };
  CR.installSprite = function () {
    if (document.getElementById('cr-sprite')) return;
    const d = document.createElement('div');
    d.id = 'cr-sprite';
    d.innerHTML = SPRITE;
    document.body.prepend(d);
  };
  CR.THEMES = {
    table: [
      ['emerald', 'Emerald felt'], ['navy', 'Royal velvet'], ['bordeaux', 'Bordeaux'], ['walnut', 'Walnut'], ['marble', 'Black marble'], ['graphite', 'Graphite'],
    ],
    face: [['classic', 'Classic'], ['four', 'Four colour'], ['noir', 'Noir & gold'], ['modern', 'Modern']],
    back: [['royal', 'Royal crimson'], ['noir', 'Noir deco'], ['emerald', 'Emerald guilloché'], ['ivory', 'Ivory monogram'], ['midnight', 'Midnight stars'], ['copper', 'Copper sunburst']],
  };
})();
