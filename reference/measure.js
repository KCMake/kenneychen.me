// Layout probe used for reference/live-layout.json. Run in the page (returns a JSON string).
async () => {
  const q = s => document.querySelector(s);
  const r = el => { if (!el) return null; const b = el.getBoundingClientRect(); if (!b.width && !b.height) return 'hidden'; return [b.x, b.y, b.width, b.height].map(v => Math.round(v * 10) / 10); };
  const op = el => el ? getComputedStyle(el).opacity : null;
  const out = {};
  for (const y of [0, 400]) {
    scrollTo(0, y); await new Promise(res => setTimeout(res, 120));
    out['y' + y] = { scrollY: Math.round(scrollY), header: r(q('.site-header')), masthead: r(q('.masthead')), fs: getComputedStyle(q('.masthead')).fontSize, domain: r(q('.masthead-domain')), utility: r(q('.header-utility')), utilOpacity: op(q('.header-utility')), utilVis: q('.header-utility') && getComputedStyle(q('.header-utility')).visibility, nav: r(q('.navbar')) };
  }
  scrollTo(0, 0); await new Promise(res => setTimeout(res, 120));
  Object.assign(out, { vw: innerWidth, vh: innerHeight, spacer: r(q('.site-header-spacer')), main: r(q('#main-content')), mainPad: getComputedStyle(q('#main-content')).paddingTop + ' / ' + getComputedStyle(q('#main-content')).paddingBottom, footer: r(q('.site-footer')), footerPad: ['padding-top','padding-bottom','padding-left','padding-right'].map(p => getComputedStyle(q('.site-footer')).getPropertyValue(p)).join(' '), shelf: r(q('.badge-shelf')), shelfVis: q('.badge-shelf') && getComputedStyle(q('.badge-shelf')).visibility, badgeOwn: r(q('.badge-own')), badgeControl: r(q('.badge-control')), themeBtn: r(q('.theme-toggle-btn')), footerBadgeToggle: r(q('.footer-badge-toggle')), domainText: r(q('.footer-meta p')), social: [...document.querySelectorAll('.footer-links a')].map(a => [a.textContent, r(a), op(a)]), headerH: getComputedStyle(document.documentElement).getPropertyValue('--site-header-height'), footerH: getComputedStyle(document.documentElement).getPropertyValue('--site-footer-height') });
  return JSON.stringify(out);
}
