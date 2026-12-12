/* ART CARD — shared painting card for gallery.html and originals.html (Dec 5 2026). See site-card.css.
   ArtCard.init({ fillInfo(p, infoEl), mediaKind: 'print' | 'original', onOpen(p) })
   ArtCard.open(list, index)   ArtCard.close()   ArtCard.current()
   Media strip per painting: the painting, then (prints) the wall mockup or (originals) the framed photos,
   then the video. Extra media are found by file name from the Etsy assets already on the site
   (etsy-mockups/<slug>-crop.jpg: the 4:3 crop without the door, same as Etsy's first image; etsy-photos/<slug>-framed*.jpg; etsy-videos/); a missing file is simply left out. */
(function () {
  let opts = {}, list = [], idx = 0, built = false, openToken = 0;
  let curMedia = [], curPos = 0;   // this painting's pictures and video; swipes move through these only
  const probeCache = {};

  // Same file names as tools/etsy (originals.py slug): drop ' and :, then anything else non-alphanumeric → -.
  function slug(t) { return String(t || '').toLowerCase().replace(/[':]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }

  function exists(url) {
    if (!(url in probeCache)) {
      probeCache[url] = fetch(url, { method: 'HEAD' }).then(r => r.ok).catch(() => false);
    }
    return probeCache[url];
  }

  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function build() {
    if (built) return;
    built = true;
    const ov = el('div'); ov.id = 'ac-overlay';
    ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true');
    ov.innerHTML =
      '<div class="ac-stage">' +
        '<button class="ac-edge" type="button" data-nav="-1" aria-label="previous painting">‹</button>' +
        '<div class="ac-card">' +
          '<button class="ac-close" type="button" aria-label="close">✕</button>' +
          '<div class="ac-media"><div class="ac-main"></div><div class="ac-thumbs"></div></div>' +
          '<div class="ac-info"></div>' +
          '<div class="ac-pnav"><button type="button" data-nav="-1">‹ previous painting</button><button type="button" data-nav="1">next painting ›</button></div>' +
        '</div>' +
        '<button class="ac-edge" type="button" data-nav="1" aria-label="next painting">›</button>' +
      '</div>';
    document.body.appendChild(ov);
    // Full view (Dec 11 2026): its own previous/next buttons at every size, so a picture can be stepped without a
    // swipe; a click anywhere else closes it.
    const full = el('div'); full.id = 'ac-full';
    full.innerHTML = '<button class="ac-fnav" type="button" data-fnav="-1" aria-label="previous picture">‹</button>' +
      '<div class="ac-fmedia"></div>' +
      '<button class="ac-fnav" type="button" data-fnav="1" aria-label="next picture">›</button>';
    document.body.appendChild(full);

    ov.addEventListener('click', e => {
      const nav = e.target.closest('[data-nav]');
      if (nav) { step(parseInt(nav.dataset.nav, 10)); return; }
      if (e.target.closest('.ac-close') || e.target === ov) close();
    });
    full.addEventListener('click', e => {
      const fn = e.target.closest('[data-fnav]');
      if (fn) { goMedia(parseInt(fn.dataset.fnav, 10), true); return; }
      closeFull();
    });
    // Swipe left/right on the card's image or the full view: next/previous picture of this painting (Dec 5 2026)
    onSwipe(ov.querySelector('.ac-main'), d => goMedia(d, false));
    onSwipe(full, d => goMedia(d, true));
    document.addEventListener('keydown', e => {
      if (!ov.classList.contains('on')) return;
      if (full.classList.contains('on')) {
        if (e.key === 'Escape') closeFull();
        else if (e.key === 'ArrowLeft') goMedia(-1, true);
        else if (e.key === 'ArrowRight') goMedia(1, true);
        return;
      }
      if (e.key === 'Escape') close();
      else if (e.key === 'ArrowLeft' && !isTyping(e)) step(-1);
      else if (e.key === 'ArrowRight' && !isTyping(e)) step(1);
    });
  }
  function onSwipe(target, fn) {
    let x0 = 0, y0 = 0, moved = false;
    target.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; moved = false; }, { passive: true });
    target.addEventListener('touchend', e => {
      const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        moved = true;
        setTimeout(() => { moved = false; }, 400);   // only swallow the click that follows this swipe
        e.preventDefault();               // a swipe is not a tap: don't open/close the full view
        fn(dx < 0 ? 1 : -1);
      }
    }, { passive: false });
    target.addEventListener('click', e => { if (moved) { e.stopImmediatePropagation(); e.preventDefault(); moved = false; } }, true);
  }

  // Step through this painting's media (pictures and video), on the card or in the full view.
  function goMedia(d, inFull) {
    const p = list[idx];
    if (!p || curMedia.length < 2) return;
    const m = curMedia[(curPos + d + curMedia.length) % curMedia.length];
    showMedia(m, p);
    if (inFull) fillFull(m, p);
  }

  // Video: silent, looping, no browser controls (Safari's controls take over swipes); a tap pauses or resumes.
  function makeVideo(m, p) {
    const v = el('video');
    v.src = m.src; v.playsInline = true; v.autoplay = true; v.muted = true; v.loop = true;
    v.setAttribute('playsinline', ''); v.setAttribute('muted', '');
    v.setAttribute('aria-label', 'video of ' + p.title + ' (tap to pause)');
    v.addEventListener('click', e => { e.stopPropagation(); if (v.paused) v.play(); else v.pause(); });
    return v;
  }

  function closeFull() {
    const full = document.getElementById('ac-full');
    full.classList.remove('on');
    full.querySelector('.ac-fmedia').innerHTML = '';   // stops a playing video
  }

  // Full view shows whatever the card shows; tapping outside a video or the arrows closes it.
  function fillFull(m, p) {
    const full = document.getElementById('ac-full').querySelector('.ac-fmedia');
    full.innerHTML = '';
    document.getElementById('ac-full').classList.toggle('multi', curMedia.length > 1);
    if (m.type === 'video') full.appendChild(makeVideo(m, p));
    else {
      const im = el('img'); im.referrerPolicy = 'no-referrer'; im.alt = m.alt || ''; im.src = m.full || m.src;
      full.appendChild(im);
    }
  }

  function isTyping(e) { return /INPUT|TEXTAREA|SELECT/.test(e.target.tagName); }

  function showMedia(m, p) {
    const main = document.querySelector('#ac-overlay .ac-main');
    const at = curMedia.indexOf(m);
    if (at !== -1) curPos = at;
    const cur = main.firstElementChild;
    // Same kind as what's showing: swap in place (no rebuild, no reload flicker). Pictures are preloaded in loadMedia.
    if (m.type !== 'video' && cur && cur.tagName === 'IMG') {
      cur.src = m.src; cur.alt = m.alt || ''; cur._m = m;
    } else if (m.type === 'video') {
      main.innerHTML = '';
      main.appendChild(makeVideo(m, p));
    } else {
      main.innerHTML = '';
      const img = el('img');
      img.referrerPolicy = 'no-referrer';
      img.alt = m.alt || '';
      img.src = m.src;
      img._m = m;
      img.onclick = () => {                       // reads img._m: the picture now showing, after in-place swaps
        fillFull(img._m, p);
        document.getElementById('ac-full').classList.add('on');
      };
      main.appendChild(img);
    }
    document.querySelectorAll('#ac-overlay .ac-thumb').forEach(t => t.classList.toggle('on', t._m === m));
  }

  function addThumb(m, p) {
    const wrap = document.querySelector('#ac-overlay .ac-thumbs');
    const b = el('button', 'ac-thumb' + (m.type === 'video' ? ' video' : ''));
    b.type = 'button';
    b.setAttribute('aria-label', m.label);
    const im = el('img'); im.alt = ''; im.referrerPolicy = 'no-referrer'; im.src = m.thumb || m.src;
    b.appendChild(im);
    b._m = m;
    b.onclick = () => showMedia(m, p);
    wrap.appendChild(b);
    return b;
  }

  async function loadMedia(p, token) {
    const thumbs = document.querySelector('#ac-overlay .ac-thumbs');
    thumbs.innerHTML = '';
    document.querySelector('#ac-overlay .ac-main').innerHTML = '';
    const first = { type: 'img', src: p.img, alt: p.alt || p.title, label: 'the painting' };
    curMedia = p.img ? [first] : [];
    curPos = 0;
    if (p.img) showMedia(first, p);
    const s = slug(p.title);
    const extra = opts.mediaKind === 'original'
      ? [{ type: 'img', src: '/etsy-photos/' + s + '-framed.jpg', alt: p.title + ', framed', label: 'framed' },
         { type: 'img', src: '/etsy-photos/' + s + '-framed-corner.jpg', alt: p.title + ', frame corner', label: 'frame corner' }]
      : [{ type: 'img', src: '/etsy-mockups/' + s + '-crop.jpg', alt: 'a print of ' + p.title + ' in a frame on a wall (frame not included)', label: 'on a wall' }];
    extra.push({ type: 'video', src: '/etsy-videos/' + s + '.mp4', thumb: p.img, label: 'video' });
    const found = await Promise.all(extra.map(m => exists(m.src)));
    if (token !== openToken) return;               // another painting was opened meanwhile
    const media = extra.filter((m, i) => found[i]);
    if (!media.length) return;                     // just the painting: no strip
    curMedia = (p.img ? [first] : []).concat(media);
    media.forEach(m => { if (m.type !== 'video') { const pre = new Image(); pre.src = m.src; } });   // preload for smooth swipes
    const b = p.img ? addThumb(first, p) : null;
    if (b) b.classList.add('on');
    media.forEach(m => addThumb(m, p));
  }

  function render() {
    const p = list[idx];
    if (!p) return;
    const token = ++openToken;
    const info = document.querySelector('#ac-overlay .ac-info');
    info.innerHTML = '';
    info.scrollTop = 0;
    const card = document.querySelector('#ac-overlay .ac-card');
    card.scrollTop = 0;
    opts.fillInfo(p, info);
    const multi = list.length > 1;
    document.querySelectorAll('#ac-overlay [data-nav]').forEach(b => { b.style.visibility = multi ? '' : 'hidden'; });
    loadMedia(p, token);
    if (opts.onOpen) opts.onOpen(p);
  }

  function step(d) {
    if (list.length < 2) return;
    idx = (idx + d + list.length) % list.length;
    render();
  }

  function open(l, i) {
    build();
    list = l; idx = i || 0;
    render();
    document.getElementById('ac-overlay').classList.add('on');
    document.body.style.overflow = 'hidden';
  }

  function close() {
    const ov = document.getElementById('ac-overlay');
    if (!ov) return;
    ov.classList.remove('on');
    ov.querySelector('.ac-main').innerHTML = '';   // stops a playing video
    document.body.style.overflow = '';
    if (opts.onClose) opts.onClose();
  }

  // Share: the phone's own share sheet where there is one, otherwise Pinterest and Facebook links.
  function shareLink(p, url, footEl) {
    const b = el('button', null, 'share');
    b.type = 'button';
    b.onclick = () => {
      if (navigator.share) { navigator.share({ title: p.title + ' by David Nicholson', url }).catch(() => {}); return; }
      const u = encodeURIComponent(url);
      const pin = el('a', null, 'pinterest');
      pin.href = 'https://pinterest.com/pin/create/button/?url=' + u + '&media=' + encodeURIComponent(p.img || '') + '&description=' + encodeURIComponent(p.title + ' by David Nicholson');
      const fb = el('a', null, 'facebook');
      fb.href = 'https://www.facebook.com/sharer/sharer.php?u=' + u;
      [pin, fb].forEach(a => { a.target = '_blank'; a.rel = 'noopener'; });
      b.replaceWith(pin, fb);
    };
    footEl.appendChild(b);
  }

  // "Acrylic on Canvas" → "acrylic on canvas" (the site is lowercase, David Dec 5 2026)
  function medium(m) { return String(m || '').trim().toLowerCase(); }

  window.ArtCard = {
    init(o) { opts = o || {}; },
    open, close, slug, el, shareLink, medium,
    current() { return list[idx]; },
    rerender() { render(); },
  };
})();
