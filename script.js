/* HeaVit marketing site — interactions
   ------------------------------------------------------------------
   Everything animated here is opacity/transform only, driven by
   IntersectionObserver or a single rAF-throttled scroll handler, and
   every module short-circuits when the visitor asks for reduced motion.
   ------------------------------------------------------------------ */
(function () {
  'use strict';

  var motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  var calm = motionQuery.matches;
  motionQuery.addEventListener('change', function (e) { calm = e.matches; });

  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');

  // One rAF-throttled scroll loop for everything that tracks scroll position.
  var scrollJobs = [];
  var ticking = false;
  function onScrollFrame() {
    ticking = false;
    for (var i = 0; i < scrollJobs.length; i++) scrollJobs[i]();
  }
  function requestScroll() {
    if (!ticking) { ticking = true; requestAnimationFrame(onScrollFrame); }
  }
  window.addEventListener('scroll', requestScroll, { passive: true });
  window.addEventListener('resize', requestScroll, { passive: true });

  // Each module runs isolated: a failure in one must never leave the page
  // half-revealed, because scroll-reveal hides content until JS un-hides it.
  function safe(name, fn) {
    try { fn(); }
    catch (err) {
      if (window.console) console.error('[heavit] ' + name + ' failed', err);
      document.querySelectorAll('.reveal, [data-stagger]').forEach(function (el) {
        el.classList.add('in');
      });
    }
  }

  // Shared "is this on screen yet" helper.
  function whenInView(el, fn, opts) {
    if (!el) return;
    if (!('IntersectionObserver' in window)) { fn(el); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        fn(e.target);
      });
    }, opts || { threshold: 0.18, rootMargin: '0px 0px -6% 0px' });
    io.observe(el);
  }

  safe('reveal', function () {
  // ───────────────────────────────────────────────────────────
  // Scroll reveal, with per-child stagger on grids
  // ───────────────────────────────────────────────────────────
  Array.prototype.forEach.call(document.querySelectorAll('[data-stagger]'), function (group) {
    var n = 0;
    Array.prototype.forEach.call(group.children, function (child) {
      if (child.classList.contains('steps__rail')) return;
      child.style.setProperty('--i', n++);
    });
  });

  var pending = Array.prototype.slice.call(document.querySelectorAll('.reveal, [data-stagger]'));

  function show(el) {
    el.classList.add('in');
    var i = pending.indexOf(el);
    if (i !== -1) pending.splice(i, 1);
  }

  if ('IntersectionObserver' in window) {
    var revealIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        revealIO.unobserve(e.target);
        show(e.target);
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -7% 0px' });
    pending.forEach(function (el) { revealIO.observe(el); });

    // Catch-up pass. IntersectionObserver is not guaranteed to report every
    // transient intersection: fling past a section (End key, fast swipe) and
    // it can be skipped, which would leave that content invisible for good.
    // Anything already above the fold is revealed here regardless.
    scrollJobs.push(function () {
      if (!pending.length) return;
      for (var i = pending.length - 1; i >= 0; i--) {
        var el = pending[i];
        if (el.getBoundingClientRect().top < window.innerHeight * 0.92) {
          revealIO.unobserve(el);
          show(el);
        }
      }
    });
  } else {
    pending.slice().forEach(show);
  }

  });

  safe('nav', function () {
  // ───────────────────────────────────────────────────────────
  // Nav: shadow, scroll progress, active-section indicator
  // ───────────────────────────────────────────────────────────
  var nav = document.getElementById('nav');
  var progress = document.getElementById('navProgress');
  var navLinksWrap = document.getElementById('navLinks');
  var navLinks = navLinksWrap ? Array.prototype.slice.call(navLinksWrap.querySelectorAll('a')) : [];
  var currentLink = null;

  function movePill(link) {
    if (!navLinksWrap || !link) return;
    navLinksWrap.style.setProperty('--x', link.offsetLeft + 'px');
    navLinksWrap.style.setProperty('--w', link.offsetWidth + 'px');
    navLinksWrap.classList.add('has-active');
  }

  function updateNav() {
    if (nav) nav.classList.toggle('scrolled', window.scrollY > 8);

    if (progress) {
      var max = document.documentElement.scrollHeight - window.innerHeight;
      progress.style.setProperty('--p', max > 0 ? Math.min(1, window.scrollY / max) : 0);
    }

    if (!navLinks.length) return;
    // The link whose section most recently passed under the nav wins.
    var line = window.scrollY + (nav ? nav.offsetHeight : 70) + 90;
    var active = null;
    navLinks.forEach(function (a) {
      var target = document.querySelector(a.getAttribute('href'));
      if (target && target.getBoundingClientRect().top + window.scrollY <= line) active = a;
    });
    if (active === currentLink) return;
    if (currentLink) currentLink.classList.remove('is-current');
    currentLink = active;
    if (active) { active.classList.add('is-current'); movePill(active); }
    else if (navLinksWrap) navLinksWrap.classList.remove('has-active');
  }
  scrollJobs.push(updateNav);
  updateNav();
  // Web fonts change link widths, so re-measure once they land.
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () { if (currentLink) movePill(currentLink); });
  }

  // ───────────────────────────────────────────────────────────
  // Mobile menu
  // ───────────────────────────────────────────────────────────
  var toggle = document.getElementById('navToggle');
  var mobile = document.getElementById('navMobile');
  var scrim = document.getElementById('navScrim');

  if (toggle && mobile) {
    Array.prototype.forEach.call(mobile.querySelectorAll('a'), function (a, i) {
      a.style.setProperty('--i', i);
    });
    // backdrop-filter on the sticky header makes it a containing block for
    // fixed-position children, which pinned the scrim inside the 70px nav.
    // Re-parent it to <body> so `inset: 0` means the viewport.
    if (scrim) { document.body.appendChild(scrim); scrim.hidden = false; }

    var scrimTimer;
    function setMenu(open) {
      toggle.classList.toggle('open', open);
      mobile.classList.toggle('open', open);
      toggle.setAttribute('aria-expanded', String(open));
      toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      document.body.classList.toggle('nav-open', open);
      if (!scrim) return;
      clearTimeout(scrimTimer);
      if (open) {
        scrim.hidden = false;
        requestAnimationFrame(function () { scrim.classList.add('is-on'); });
      } else {
        scrim.classList.remove('is-on');
        scrimTimer = setTimeout(function () { scrim.hidden = true; }, 340);
      }
    }
    setMenu(false);

    toggle.addEventListener('click', function () { setMenu(!mobile.classList.contains('open')); });
    if (scrim) scrim.addEventListener('click', function () { setMenu(false); });
    mobile.querySelectorAll('a').forEach(function (a) {
      a.addEventListener('click', function () { setMenu(false); });
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && mobile.classList.contains('open')) setMenu(false);
    });
    window.addEventListener('resize', function () {
      if (window.innerWidth > 900 && mobile.classList.contains('open')) setMenu(false);
    }, { passive: true });
  }

  });

  safe('motion', function () {
  // ───────────────────────────────────────────────────────────
  // Count-up numbers
  // ───────────────────────────────────────────────────────────
  Array.prototype.forEach.call(document.querySelectorAll('[data-count]'), function (el) {
    var target = parseFloat(el.getAttribute('data-count'));
    if (isNaN(target)) return;
    var suffix = el.getAttribute('data-suffix') || '';

    whenInView(el, function () {
      if (calm) { el.textContent = target + suffix; return; }
      var duration = 1000 + Math.min(target, 100) * 4;
      var start = 0;
      function step(now) {
        if (!start) start = now;
        var t = Math.min(1, (now - start) / duration);
        var eased = 1 - Math.pow(1 - t, 3);
        el.textContent = Math.round(target * eased) + suffix;
        if (t < 1) requestAnimationFrame(step);
      }
      el.textContent = '0' + suffix;
      requestAnimationFrame(step);
    }, { threshold: 0.6 });
  });

  // ───────────────────────────────────────────────────────────
  // Progress bars + the health-score ring
  // ───────────────────────────────────────────────────────────
  Array.prototype.forEach.call(document.querySelectorAll('[data-bars]'), function (group) {
    Array.prototype.forEach.call(group.querySelectorAll('i'), function (bar, i) {
      bar.style.setProperty('--bd', (i * 110) + 'ms');
    });
    whenInView(group, function () { group.classList.add('is-filled'); }, { threshold: 0.45 });
  });

  Array.prototype.forEach.call(document.querySelectorAll('[data-ring]'), function (ring) {
    whenInView(ring.closest('.app-score') || ring, function () {
      ring.style.strokeDashoffset = ring.getAttribute('data-ring');
    }, { threshold: 0.5 });
  });

  // ───────────────────────────────────────────────────────────
  // Phone parallax (desktop pointers only)
  // ───────────────────────────────────────────────────────────
  var heroArt = document.getElementById('heroArt');
  var heroPhone = document.getElementById('heroPhone');
  if (heroArt && heroPhone && finePointer.matches) {
    var hero = heroArt.closest('.hero');
    (hero || heroArt).addEventListener('pointermove', function (e) {
      if (calm) return;
      var r = heroPhone.getBoundingClientRect();
      var px = (e.clientX - (r.left + r.width / 2)) / (window.innerWidth / 2);
      var py = (e.clientY - (r.top + r.height / 2)) / (window.innerHeight / 2);
      heroPhone.style.setProperty('--px', Math.max(-1, Math.min(1, px)).toFixed(3));
      heroPhone.style.setProperty('--py', Math.max(-1, Math.min(1, py)).toFixed(3));
    }, { passive: true });
    (hero || heroArt).addEventListener('pointerleave', function () {
      heroPhone.style.setProperty('--px', 0);
      heroPhone.style.setProperty('--py', 0);
    }, { passive: true });
  }

  // ───────────────────────────────────────────────────────────
  // Chat demo: user message → typing → reply
  // ───────────────────────────────────────────────────────────
  var chat = document.getElementById('chatDemo');
  if (chat) {
    var userBubble = chat.querySelector('.bubble--user');
    var typing = chat.querySelector('.bubble--typing');
    var reply = chat.querySelector('.bubble--ai');

    whenInView(chat, function () {
      if (calm) {
        [userBubble, reply].forEach(function (b) { if (b) b.classList.add('is-on'); });
        return;
      }
      if (userBubble) userBubble.classList.add('is-on');
      setTimeout(function () { if (typing) typing.classList.add('is-on'); }, 520);
      setTimeout(function () {
        if (typing) typing.classList.remove('is-on');
        if (reply) reply.classList.add('is-on');
      }, 1950);
    }, { threshold: 0.4 });
  }

  // ───────────────────────────────────────────────────────────
  // Feature artwork drifts a little against the scroll
  // ───────────────────────────────────────────────────────────
  var parallaxArt = Array.prototype.slice.call(document.querySelectorAll('.feature__art > *'));
  if (parallaxArt.length) {
    scrollJobs.push(function () {
      if (calm || window.innerWidth <= 900) return;
      var vh = window.innerHeight;
      parallaxArt.forEach(function (el) {
        var r = el.getBoundingClientRect();
        if (r.bottom < -200 || r.top > vh + 200) return;
        // -1 (entering from the bottom) → 1 (leaving at the top)
        var p = 1 - ((r.top + r.height / 2) / (vh / 2));
        el.style.setProperty('--shift', (Math.max(-1, Math.min(1, p)) * 18).toFixed(1) + 'px');
      });
    });
  }

  // ───────────────────────────────────────────────────────────
  // FAQ: single-open accordion with animated height
  // ───────────────────────────────────────────────────────────
  var faqItems = Array.prototype.slice.call(document.querySelectorAll('.faq__item'));
  faqItems.forEach(function (item) {
    var summary = item.querySelector('summary');
    var body = item.querySelector('.faq__body');
    if (!summary || !body) return;

    function collapse(el) {
      var panel = el.querySelector('.faq__body');
      if (!panel) { el.open = false; return; }
      if (calm || !panel.animate) { el.open = false; return; }
      var anim = panel.animate(
        [{ height: panel.scrollHeight + 'px', opacity: 1 }, { height: '0px', opacity: 0 }],
        { duration: 240, easing: 'cubic-bezier(.4,0,.2,1)' }
      );
      anim.onfinish = function () { el.open = false; };
    }

    summary.addEventListener('click', function (e) {
      e.preventDefault();
      if (item.open) { collapse(item); return; }

      faqItems.forEach(function (other) { if (other !== item && other.open) collapse(other); });

      item.open = true;
      if (calm || !body.animate) return;
      body.animate(
        [{ height: '0px', opacity: 0 }, { height: body.scrollHeight + 'px', opacity: 1 }],
        { duration: 300, easing: 'cubic-bezier(.22,1,.36,1)' }
      );
    });
  });

  // ───────────────────────────────────────────────────────────
  // Pointer spotlight on cards
  // ───────────────────────────────────────────────────────────
  if (finePointer.matches) {
    Array.prototype.forEach.call(document.querySelectorAll('[data-spotlight]'), function (group) {
      group.addEventListener('pointermove', function (e) {
        var card = e.target.closest('.bcard, .scard, .step, .quote, .price');
        if (!card || !group.contains(card)) return;
        var r = card.getBoundingClientRect();
        card.style.setProperty('--mx', (e.clientX - r.left) + 'px');
        card.style.setProperty('--my', (e.clientY - r.top) + 'px');
      }, { passive: true });
    });
  }

  });

  safe('chrome', function () {
  // ───────────────────────────────────────────────────────────
  // Current year in footer
  // ───────────────────────────────────────────────────────────
  var year = document.getElementById('year');
  if (year) year.textContent = new Date().getFullYear();

  // ───────────────────────────────────────────────────────────
  // Region-aware pricing (timezone guess → IP geolocation → manual)
  // ───────────────────────────────────────────────────────────
  (function initPricing() {
    var billingSeg   = document.getElementById('billingSeg');
    var regionToggle = document.querySelector('[data-region-toggle]');
    var regionLabel  = document.querySelector('[data-region-label]');
    var basicCard    = document.querySelector('[data-plan="basic"]');
    var proCard      = document.querySelector('[data-plan="pro"]');
    if (!billingSeg || !basicCard || !proCard) return;

    var pill = billingSeg.querySelector('.seg__pill');

    // India gets a quarterly option alongside annual; everywhere else is
    // annual only. The quarterly price is set so paying annually is
    // visibly the better deal — 46% cheaper on Basic, 48% on Pro.
    var PRICING = {
      IN: {
        cur: '₹', allowQuarterly: true,
        annual:    { basic: '1,499', pro: '2,499' },
        quarterly: { basic: '699',   pro: '1,199' },
        label: 'Showing ₹ pricing for India.',
        switchTo: 'View international ($) pricing',
        other: 'INTL'
      },
      INTL: {
        cur: '$', allowQuarterly: false,
        annual:    { basic: '29.99', pro: '49.99' },
        label: 'Showing $ pricing for your region.',
        switchTo: 'View ₹ India pricing',
        other: 'IN'
      }
    };

    var region = 'IN';       // sensible default; refined below
    var billing = 'annual';  // default to the better-value option
    var userPicked = false;  // a manual region choice wins over geolocation
    var first = true;        // no swap animation on the very first paint

    function setAmt(card, value, per, note) {
      card.querySelector('[data-amt]').textContent = value;
      card.querySelector('[data-per]').textContent = per;
      var n = card.querySelector('[data-billnote]');
      if (n) n.textContent = note;
    }

    // Nudge the price out, swap the text, let it settle back in.
    function writeAmounts(cards) {
      if (first || calm) { cards.forEach(function (c) { c.write(); }); return; }
      cards.forEach(function (c) { c.card.classList.add('is-swapping'); });
      setTimeout(function () {
        cards.forEach(function (c) { c.write(); c.card.classList.remove('is-swapping'); });
      }, 190);
    }

    function movePillTo(btn) {
      if (!pill || !btn) return;
      pill.style.setProperty('--x', btn.offsetLeft + 'px');
      pill.style.setProperty('--w', btn.offsetWidth + 'px');
      billingSeg.classList.add('has-pill');
    }

    function render() {
      var p = PRICING[region];
      var effective = p.allowQuarterly ? billing : 'annual';
      var amts = p[effective];
      var per  = effective === 'annual' ? '/year' : '/3 months';
      var note = effective === 'annual' ? 'Billed annually' : 'Billed every 3 months';

      writeAmounts([
        { card: basicCard, write: function () { setAmt(basicCard, p.cur + amts.basic, per, note); } },
        { card: proCard,   write: function () { setAmt(proCard,   p.cur + amts.pro,   per, note); } }
      ]);

      billingSeg.classList.toggle('is-hidden', !p.allowQuarterly);
      var active = null;
      billingSeg.querySelectorAll('.seg__btn').forEach(function (b) {
        var on = b.dataset.billing === effective;
        b.classList.toggle('is-active', on);
        if (on) active = b;
      });
      if (p.allowQuarterly) movePillTo(active);
      else billingSeg.classList.remove('has-pill');

      if (regionLabel)  regionLabel.textContent  = p.label;
      if (regionToggle) regionToggle.textContent = p.switchTo;
      first = false;
    }

    billingSeg.querySelectorAll('.seg__btn').forEach(function (b) {
      b.addEventListener('click', function () { billing = b.dataset.billing; render(); });
    });
    if (regionToggle) {
      regionToggle.addEventListener('click', function () {
        userPicked = true;
        region = PRICING[region].other;
        render();
      });
    }

    // 1) Instant best-guess from timezone (no network, not blockable)
    try {
      var tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
      region = /Asia\/(Kolkata|Calcutta)/.test(tz) ? 'IN' : 'INTL';
    } catch (e) { /* keep default */ }
    render();

    // The pill is measured from layout, so re-place it once fonts settle
    // and whenever the control reflows.
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () {
        movePillTo(billingSeg.querySelector('.seg__btn.is-active'));
      });
    }
    window.addEventListener('resize', function () {
      if (billingSeg.classList.contains('has-pill')) {
        movePillTo(billingSeg.querySelector('.seg__btn.is-active'));
      }
    }, { passive: true });

    // 2) Refine via IP geolocation (authoritative); ignore failures
    fetch('https://ipwho.is/?fields=country_code', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (userPicked || !d || !d.country_code) return;
        region = d.country_code === 'IN' ? 'IN' : 'INTL';
        render();
      })
      .catch(function () { /* timezone default stands */ });
  })();

  });

})();
