/* SITE CHROME — the one place the site menu and footer links are defined.
   Every public page has an empty <div id="menu-panel"> and an empty
   <div class="f-links" data-chrome-footer>; this file fills both and wires the menu.
   To add, rename or remove a link: edit MENU / FOOTER below. Nothing else to touch.
   Load at the end of <body>, after the page's own scripts. */
(function () {
  var MENU = [
    { href: '/', label: 'home' },
    { href: '/gallery.html', label: 'prints' },
    { href: '/originals.html', label: 'available originals' },
    { hr: true },
    { href: '/shipping.html', label: 'shipping & returns' },
    { action: 'contact', label: 'contact' },
    { hr: true },
    { href: '/study.html', label: 'study', section: '/study' }   // renders as the art history and technique groups (no "study" link)
    /* the color wheel bubble follows them (added below the menu loop); guest book removed Dec 3 2026 */
  ];
  /* Study courses under "study" in the menu, and the next-course chain. Generated from tools/study/courses.json
     by tools/study/build-registry.js (Nov 6 2026) — add a course to the registry, run the script, rebuild courses. */
  var STUDY = [
  /* STUDY:START */
    { group: 'art history', href: '/study.html' },
    { href: '/study/art-history/classical-myth.html', label: 'classical myth in art', section: '/study/art-history/classical-myth/' },
    { href: '/study/art-history/early-renaissance.html', label: 'early renaissance in italy', section: '/study/art-history/early-renaissance/' },
    { href: '/study/art-history/high-renaissance.html', label: 'high renaissance', section: '/study/art-history/high-renaissance/' },
    { href: '/study/art-history/northern-renaissance.html', label: 'northern renaissance', section: '/study/art-history/northern-renaissance/' },
    { href: '/study/art-history/mannerism.html', label: 'mannerism', section: '/study/art-history/mannerism/' },
    { href: '/study/art-history/baroque.html', label: 'baroque', section: '/study/art-history/baroque/' },
    { href: '/study/art-history/japanese-woodblock-prints.html', label: 'japanese woodblock prints', section: '/study/art-history/japanese-woodblock-prints/' },
    { href: '/study/art-history/rococo.html', label: 'rococo', section: '/study/art-history/rococo/' },
    { href: '/study/art-history/neoclassicism.html', label: 'neoclassicism', section: '/study/art-history/neoclassicism/' },
    { href: '/study/art-history/romanticism.html', label: 'romanticism', section: '/study/art-history/romanticism/' },
    { href: '/study/art-history/realism.html', label: 'realism', section: '/study/art-history/realism/' },
    { href: '/study/art-history/impressionism.html', label: 'impressionism', section: '/study/art-history/impressionism/' },
    { href: '/study/art-history/japonisme.html', label: 'japonisme', section: '/study/art-history/japonisme/' },
    { href: '/study/art-history/post-impressionism.html', label: 'post-impressionism', section: '/study/art-history/post-impressionism/' },
    { href: '/study/art-history/art-nouveau.html', label: 'art nouveau and the vienna secession', section: '/study/art-history/art-nouveau/' },
    { href: '/study/art-history/american-painting.html', label: 'american painting', section: '/study/art-history/american-painting/' },
    { href: '/study/art-history/fauvism-and-expressionism.html', label: 'fauvism and early expressionism', section: '/study/art-history/fauvism-and-expressionism/' },
    { href: '/study/art-history/birth-of-abstraction.html', label: 'the birth of abstraction', section: '/study/art-history/birth-of-abstraction/' },
    { href: '/study/art-history/american-scene.html', label: 'american scene, 1930s', section: '/study/art-history/american-scene/' },
    { group: 'technique', href: '/study.html#technique' },
    { href: '/study/color-theory.html', label: 'color theory', section: '/study/color-theory/' },
    { href: '/study/value-and-light.html', label: 'value and light', section: '/study/value-and-light/' },
    { href: '/study/composition.html', label: 'composition', section: '/study/composition/' },
    { href: '/study/pigments-and-materials.html', label: 'pigments and materials', section: '/study/pigments-and-materials/' },
    { href: '/study/oil-vs-acrylic.html', label: 'oil vs acrylic', section: '/study/oil-vs-acrylic/' }
  /* STUDY:END */
  ];
  var FOOTER = [
    { href: '/gallery.html', label: 'gallery' },
    { href: '/originals.html', label: 'available originals' },
    { href: '/shipping.html', label: 'shipping & returns' },
    { href: '/study.html', label: 'study' }
  ];

  var here = location.pathname.replace(/\/index\.html$/, '/');

  /* ---- end of a study course: on its last page (image credits), Next goes to the
     next course in the same STUDY group; the last course in a group keeps Next disabled ---- */
  var nx = document.getElementById('next');
  if (nx && nx.getAttribute('aria-disabled') === 'true') {
    var k = -1;
    STUDY.forEach(function (c, i) { if (c.section && (here === c.href || here.indexOf(c.section) === 0)) k = i; });
    var nc = k >= 0 ? STUDY[k + 1] : null;
    if (nc && nc.section) {
      nx.href = nc.href;
      nx.rel = 'next';
      nx.removeAttribute('aria-disabled');
      nx.title = 'Next course: ' + nc.label;
      nx.textContent = 'Next course →';
    }
  }
  /* ---- contact card (Dec 3 2026): menu and footer "contact" open a small card; its button emails
     David with the subject "Contact". Built on first use, closes with ✕, the scrim, Escape or Back. ---- */
  var contactCard = (function () {
    var ov = null;
    function make() {
      ov = document.createElement('div');
      ov.className = 'contact-ov';
      ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-labelledby', 'contact-head');
      ov.innerHTML = '<div class="contact-card"><button type="button" class="contact-x" aria-label="Close">\u2715</button>'
        + '<div class="contact-head" id="contact-head">contact</div>'
        + '<p class="contact-text">Please email me with any questions or concerns, or if you just want to chat.</p>'
        + '<a class="contact-btn" href="#">email david</a></div>';
      ov.querySelector('.contact-btn').href = 'mai' + 'lto:' + 'david@' + 'davidnicholsonart.com?subject=Contact';
      ov.querySelector('.contact-x').addEventListener('click', hide);
      ov.addEventListener('click', function (e) { if (e.target === ov) hide(); });
      document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && ov.classList.contains('on')) hide(); });
      document.body.appendChild(ov);
    }
    function show() { if (!ov) make(); ov.classList.add('on'); ov.querySelector('.contact-btn').focus(); }
    function hide() { if (ov) ov.classList.remove('on'); }
    return { show: show };
  })();
  function mail() { contactCard.show(); }
  function isCurrent(item) {
    if (item.href === here) return true;
    // a section match (study) gives way to an exact menu item for this page (color wheel)
    return !!(item.section && here.indexOf(item.section) === 0 && !MENU.some(function (m) { return m.href === here; }));
  }


  /* ---- color wheel pop-up (Oct 31 2026) ----
     Opened from the menu's color wheel bubble on every page. Loads /study/color-wheel.html?embed=1 (the quick
     tool: wheel and mixer) in a frame that drops down under the site bar: a card at the right on desktop, full
     width on phones with a grab handle (swipe up to close). Back, Escape, the scrim or the close button shut it.
     The frame is made on first open and never changes size — it slides in and out — because resizing an iframe
     on iOS eats the next tap inside it (Color-Wheel-App-Reference.md). The page behind is locked while it is
     open so iPhone Safari's toolbar (and with it the frame's height) can't change. */
  var wheel = (function () {
    var sheet = null, scrimW = null, open = false, opener = null;
    function make() {
      scrimW = document.createElement('div'); scrimW.className = 'wheel-scrim';
      sheet = document.createElement('div');
      sheet.className = 'wheel-sheet'; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-label', 'Color wheel');
      sheet.innerHTML = '<div class="wheel-move" title="Drag to move" aria-hidden="true"><span></span></div><button type="button" class="wheel-x" aria-label="Close color wheel">\u2715</button><iframe title="Color wheel" src="/study/color-wheel.html?embed=1"></iframe><span class="wheel-grab" aria-hidden="true"></span><span class="wheel-size" title="Drag to resize" aria-hidden="true"></span>';
      document.body.appendChild(scrimW); document.body.appendChild(sheet);
      sheet.querySelector('.wheel-x').onclick = function () { hide(true); };
      scrimW.onclick = function () { hide(true); };
      var grab = sheet.querySelector('.wheel-grab'), y0 = null;
      grab.addEventListener('touchstart', function (e) { y0 = e.touches[0].clientY; }, { passive: true });
      grab.addEventListener('touchend', function (e) { if (y0 != null && y0 - e.changedTouches[0].clientY > 40) hide(true); y0 = null; }, { passive: true });
      moveAndSize();
    }
    /* iPad and desktop (701 px and up, Oct 31 2026): drag the top strip to move the card, drag the
       bottom-right corner to resize it. Remembered in this browser. The frame changes size only while
       resizing (never while you use the wheel); on iPad the first tap right after a resize can be
       swallowed by Safari — the iframe quirk in Color-Wheel-App-Reference.md. */
    var POS_KEY = 'dna-wheel-pos', MINW = 320, MINH = 380;
    var wide = function () { return window.innerWidth > 700; };
    function clampBox(b) {
      var W = window.innerWidth, H = window.innerHeight;
      b.w = Math.max(MINW, Math.min(b.w, W - 16)); b.h = Math.max(MINH, Math.min(b.h, H - 16));
      b.x = Math.max(8, Math.min(b.x, W - b.w - 8)); b.y = Math.max(8, Math.min(b.y, H - b.h - 8));
      return b;
    }
    function applyBox(b) {
      if (!b || !wide()) { sheet.style.left = sheet.style.top = sheet.style.right = sheet.style.width = sheet.style.height = ''; return; }
      b = clampBox(b);
      sheet.style.right = 'auto'; sheet.style.left = b.x + 'px'; sheet.style.top = b.y + 'px';
      sheet.style.width = b.w + 'px'; sheet.style.height = b.h + 'px';
    }
    function savedBox() { try { return JSON.parse(localStorage.getItem(POS_KEY) || 'null'); } catch (e) { return null; } }
    function saveBox() { var r = sheet.getBoundingClientRect(); try { localStorage.setItem(POS_KEY, JSON.stringify({ x: r.left, y: r.top, w: r.width, h: r.height })); } catch (e) {} }
    function moveAndSize() {
      function drag(handle, onMove) {
        handle.addEventListener('pointerdown', function (e) {
          if (!wide()) return;
          e.preventDefault();
          var r = sheet.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY;
          var start = { x: r.left, y: r.top, w: r.width, h: r.height };
          sheet.classList.add('wheel-dragging');
          handle.setPointerCapture(e.pointerId);
          function mv(ev) { applyBox(onMove(start, ev.clientX - x0, ev.clientY - y0)); }
          function up() { handle.removeEventListener('pointermove', mv); handle.removeEventListener('pointerup', up); handle.removeEventListener('pointercancel', up); sheet.classList.remove('wheel-dragging'); saveBox(); }
          handle.addEventListener('pointermove', mv); handle.addEventListener('pointerup', up); handle.addEventListener('pointercancel', up);
        });
      }
      drag(sheet.querySelector('.wheel-move'), function (b, dx, dy) { return { x: b.x + dx, y: b.y + dy, w: b.w, h: b.h }; });
      drag(sheet.querySelector('.wheel-size'), function (b, dx, dy) { return { x: b.x, y: b.y, w: b.w + dx, h: b.h + dy }; });
      window.addEventListener('resize', function () { if (open) applyBox(wide() ? savedBox() : null); });
    }
    function show() {
      if (!sheet) make();
      if (open) return; open = true; opener = document.activeElement;
      applyBox(wide() ? savedBox() : null);
      document.documentElement.classList.add('wheel-open');
      try { history.pushState({ wheel: 1 }, ''); } catch (e) {}
      setTimeout(function () { sheet.querySelector('.wheel-x').focus(); }, 50);
    }
    function hide(fromUi) {
      if (!open) return; open = false;
      document.documentElement.classList.remove('wheel-open');
      if (opener && opener.focus) try { opener.focus(); } catch (e) {}
      if (fromUi && history.state && history.state.wheel) history.back();
    }
    window.addEventListener('popstate', function () { if (open) hide(false); });
    window.addEventListener('message', function (e) { if (e.origin === location.origin && e.data && e.data.dnaWheel === 'close' && open) hide(true); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && open) { e.stopPropagation(); hide(true); } }, true);
    return { show: show };
  })();

  /* ---- menu ---- */
  var btn = document.getElementById('menu-btn');
  var panel = document.getElementById('menu-panel');
  var scrim = document.getElementById('menu-scrim');
  if (btn && panel && scrim) {
    panel.innerHTML = '';
    MENU.forEach(function (item) {
      var el;
      if (item.hr) { el = document.createElement('hr'); }
      else if (item.href) {
        el = document.createElement('a');
        el.href = item.href;
        if (isCurrent(item)) el.className = 'current';
      } else {
        el = document.createElement('button');
        el.type = 'button';
        el.setAttribute('data-menu', item.action);
      }
      if (item.section === '/study') {
        /* Dec 3 2026: no "study" link; its two course groups, art history then technique, are menu items
           of their own. Each folds on its own chevron, and inside a course that course's group starts open. */
        addStudy();
        return;
      }
      if (item.label) el.textContent = item.label;
      panel.appendChild(el);
    });

    /* course list under "study" — the current course is marked, so you can see where you are */
    /* Oct 31 2026: art history first, then technique. Each group folds: its heading links to the study page,
       the chevron beside it opens its course list. Inside a course, that course's group starts open. */
    function addStudy() {
      var CHEV = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 4.5l3 3 3-3"/></svg>';
      var box = document.createElement('div');
      box.className = 'menu-sub menu-top';   // Dec 3 2026: the groups are top-level menu rows
      var items = null;
      STUDY.forEach(function (c) {
        if (c.group) {
          var row = document.createElement('div');
          row.className = 'menu-grow';
          var head = document.createElement('a');
          head.href = c.href; head.className = 'menu-group'; head.textContent = c.group;
          var tog = document.createElement('button');
          tog.type = 'button'; tog.className = 'menu-gtog'; tog.innerHTML = CHEV;
          tog.setAttribute('aria-label', 'show ' + c.group + ' courses');
          row.appendChild(head); row.appendChild(tog); box.appendChild(row);
          items = document.createElement('div'); items.className = 'menu-gitems'; box.appendChild(items);
          (function (list, t) {
            var set = function (o) { list.hidden = !o; t.setAttribute('aria-expanded', o ? 'true' : 'false'); };
            list._set = set; set(false);
            t.addEventListener('click', function () { set(list.hidden); });
          })(items, tog);
          return;
        }
        var a = document.createElement('a');
        a.href = c.href;
        a.textContent = c.label;
        if (here === c.href || (c.section && here.indexOf(c.section) === 0)) {
          a.className = 'current';
          a.setAttribute('aria-current', 'page');
          items._open = true;
        }
        items.appendChild(a);
      });
      [].forEach.call(box.querySelectorAll('.menu-gitems'), function (l) { if (l._open) l._set(true); });
      panel.appendChild(box);
      return box;
    }

    var setMenu = function (open) {
      if (open && window.innerWidth > 600) panel.style.left = Math.max(0, btn.getBoundingClientRect().left) + 'px';
      panel.classList.toggle('on', open);
      scrim.classList.toggle('on', open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    btn.addEventListener('click', function () { setMenu(!panel.classList.contains('on')); });
    scrim.addEventListener('click', function () { setMenu(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setMenu(false); });
    panel.querySelectorAll('a').forEach(function (a) {
      a.addEventListener('click', function () { setMenu(false); });
    });
    panel.querySelector('[data-menu="contact"]').addEventListener('click', function () {
      setMenu(false);
      mail();
    });

    /* color wheel bubble at the very bottom of the menu (Oct 31 2026): opens the wheel pop-up on any page */
    if (here !== '/study/color-wheel.html') {
      var wb = document.createElement('div');
      wb.className = 'menu-wheel';
      /* a real link (search engines follow it; Ctrl/Cmd-click opens the page), but a plain click opens the pop-up */
      wb.innerHTML = '<a class="wheel-bubble" href="/study/color-wheel.html" aria-haspopup="dialog"><img src="/color-wheel-mark-96.png" alt="" width="20" height="20">color wheel</a>';
      panel.appendChild(wb);
      wb.querySelector('a').addEventListener('click', function (e) { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); setMenu(false); wheel.show(); });
    }
  }

  /* ---- footer links: every FOOTER page except this one, then contact ---- */
  var fl = document.querySelector('[data-chrome-footer]');
  if (fl) {
    fl.innerHTML = '';
    FOOTER.forEach(function (item) {
      if (item.href === here) return;
      var a = document.createElement('a');
      a.href = item.href;
      a.textContent = item.label;
      fl.appendChild(a);
    });
    var c = document.createElement('button');
    c.type = 'button';
    c.textContent = 'contact';
    c.addEventListener('click', mail);
    fl.appendChild(c);
  }
})();
