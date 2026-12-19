/* ==========================================================================
   Novus landing page — interactions and lead forms (vanilla JS)
   ========================================================================== */
(function () {
  'use strict';

  var CONFIG = window.NOVUS_CONFIG || {};
  var Tracking = window.NovusTracking || { getAttribution: function () { return {}; }, trackLead: function () {}, trackCta: function () {}, attributionKeys: [] };
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }
  function isShown(el) { return !!el && el.offsetParent !== null; }

  /* ---------------- Headline A/B ---------------- */
  var headlineVariant = (function () {
    var q = new URLSearchParams(window.location.search).get('hv');
    var v = (q || CONFIG.headlineVariant || 'A').toUpperCase();
    return v === 'B' ? 'B' : 'A';
  })();

  function initHeadline() {
    var h1 = $('#hero-title');
    if (!h1 || headlineVariant !== 'B') return;
    var target = $('.js-headline', h1);
    target.textContent = h1.getAttribute('data-headline-alt');
    h1.classList.add('is-alt');
  }

  /* ---------------- Header shadow ---------------- */
  function initHeader() {
    var header = $('.site-header');
    if (!header) return;
    var onScroll = function () { header.classList.toggle('is-scrolled', window.scrollY > 8); };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  /* ---------------- Animated section titles (split into words) ---------------- */
  function initTitles() {
    if (reduceMotion) return;
    $$('.section-title').forEach(function (h) {
      if (h.children.length) return;           // plain-text titles only
      var words = h.textContent.trim().split(/\s+/);
      h.setAttribute('aria-label', words.join(' '));
      h.textContent = '';
      words.forEach(function (w, i) {
        var s = document.createElement('span');
        s.className = 'w'; s.setAttribute('aria-hidden', 'true');
        s.style.setProperty('--i', i);
        s.textContent = w;
        h.appendChild(s);
        if (i < words.length - 1) h.appendChild(document.createTextNode(' '));
      });
    });
  }

  /* ---------------- Scroll reveal ---------------- */
  function initReveal() {
    var items = $$('.reveal');
    if (reduceMotion || !('IntersectionObserver' in window)) {
      items.forEach(function (el) { el.classList.add('is-visible'); });
      return;
    }
    // Small stagger for siblings in grids
    items.forEach(function (el) {
      var host = el.parentElement.tagName === 'LI' ? el.parentElement : el;   // cards wrapped in <li> stagger by column
      var siblings = el.parentElement.tagName === 'LI'
        ? Array.prototype.slice.call(host.parentElement.children)
        : Array.prototype.filter.call(el.parentElement.children, function (c) { return c.classList.contains('reveal'); });
      var i = siblings.indexOf(host);
      if (i > 0) {
        el.style.transitionDelay = Math.min(i, 5) * 90 + 'ms';
        // drop the delay once shown so hover effects stay snappy
        el.addEventListener('transitionend', function () { el.style.transitionDelay = ''; }, { once: true });
      }
    });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('is-visible'); io.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    items.forEach(function (el) { io.observe(el); });
  }

  /* ---------------- CTA → form ---------------- */
  function fullyInView(el) {
    var r = el.getBoundingClientRect();
    var headerH = ($('.site-header') || { offsetHeight: 0 }).offsetHeight;
    return r.top >= headerH - 4 && r.bottom <= window.innerHeight + 4;
  }

  function focusFirstField(form) {
    var field = $$('input:not([type=hidden]):not([tabindex="-1"]), select', form).filter(function (f) { return !f.value; })[0] || $('input', form);
    if (field) field.focus({ preventScroll: true });
  }

  function highlight(wrap) {
    wrap.classList.remove('is-highlight');
    void wrap.offsetWidth;
    wrap.classList.add('is-highlight');
  }

  function goToForm(evt) {
    var link = evt.currentTarget;
    evt.preventDefault();
    Tracking.trackCta(link.getAttribute('data-cta') || 'cta');

    var wraps = $$('[data-form-wrap]').filter(isShown);
    var visible = wraps.filter(fullyInView)[0];
    if (visible) { highlight(visible); focusFirstField($('form', visible)); return; }

    var target = $('#enquire [data-form-wrap]') || wraps[0];
    if (!target) return;
    target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
    var done = false;
    var finish = function () { if (done) return; done = true; highlight(target); focusFirstField($('form', target)); };
    if ('onscrollend' in window) window.addEventListener('scrollend', finish, { once: true });
    setTimeout(finish, reduceMotion ? 50 : 900);
  }

  function initCtas() {
    $$('[data-scroll-to-form]').forEach(function (a) { a.addEventListener('click', goToForm); });
  }

  /* ---------------- Sticky mobile CTA ---------------- */
  function initStickyCta() {
    var bar = $('[data-sticky-cta]');
    if (!bar || !('IntersectionObserver' in window)) return;
    var heroCtas = $('.hero__ctas');
    var state = { heroVisible: true, formsVisible: new Set() };
    var update = function () {
      var show = !state.heroVisible && state.formsVisible.size === 0;
      bar.classList.toggle('is-visible', show);
      bar.setAttribute('aria-hidden', show ? 'false' : 'true');
      $('a', bar).tabIndex = show ? 0 : -1;
    };
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.target === heroCtas) state.heroVisible = e.isIntersecting;
        else if (e.isIntersecting) state.formsVisible.add(e.target);
        else state.formsVisible.delete(e.target);
      });
      update();
    }, { threshold: 0 });
    if (heroCtas) io.observe(heroCtas);
    $$('[data-form-wrap]').forEach(function (w) { io.observe(w); });
    update();
  }

  /* ---------------- Lead forms ---------------- */
  var submitting = false;
  var submitted = false;

  var validators = {
    parent_name: function (v) {
      v = v.trim();
      if (!v) return "Please enter the parent's name.";
      if (v.length < 2 || !/^[\p{L}][\p{L} .'-]*$/u.test(v)) return 'Please enter a valid name (letters only).';
      return '';
    },
    mobile: function (v) {
      if (!v.trim()) return 'Please enter your mobile number.';
      if (!normaliseMobile(v)) return 'Please enter a valid 10-digit Indian mobile number.';
      return '';
    },
    child_age: function (v) {
      v = v.trim();
      if (!v) return "Please enter your child's age.";
      if (!/\d/.test(v)) return "Please enter your child's age in numbers, e.g. 3 years.";
      return '';
    },
    programme: function (v) {
      return v ? '' : 'Please select a programme.';
    }
  };

  /* Accepts 98765 43210, +91 98765-43210, 09876543210, 919876543210 → '9876543210' */
  function normaliseMobile(v) {
    var d = String(v).replace(/\D/g, '');
    if (d.length === 12 && d.indexOf('91') === 0) d = d.slice(2);
    else if (d.length === 11 && d.charAt(0) === '0') d = d.slice(1);
    return /^[6-9]\d{9}$/.test(d) ? d : '';
  }

  function setFieldError(input, msg) {
    var field = input.closest('.field');
    var err = document.getElementById(input.getAttribute('aria-describedby'));
    if (field) field.classList.toggle('has-error', !!msg);
    if (err) err.textContent = msg;
    input.setAttribute('aria-invalid', msg ? 'true' : 'false');
  }

  function validateField(input) {
    var fn = validators[input.name];
    if (!fn) return true;
    var msg = fn(input.value || '');
    setFieldError(input, msg);
    return !msg;
  }

  function setStatus(form, type, html) {
    var s = $('.form-status', form);
    s.className = 'form-status' + (type ? ' is-' + type : '');
    s.innerHTML = html || '';
  }

  function setLoading(form, on) {
    var btn = $('button[type=submit]', form);
    form.classList.toggle('is-loading', on);
    btn.disabled = on;
    btn.setAttribute('aria-busy', on ? 'true' : 'false');
  }

  function fillAttribution(form) {
    var box = $('[data-attribution]', form);
    if (!box) return;
    var attr = Tracking.getAttribution();
    box.innerHTML = '';
    Tracking.attributionKeys.forEach(function (k) {
      var i = document.createElement('input');
      i.type = 'hidden'; i.name = k; i.value = attr[k] || '';
      box.appendChild(i);
    });
  }

  /* Keep both form instances showing the same values */
  function syncFrom(source) {
    $$('[data-lead-form]').forEach(function (form) {
      if (form.contains(source)) return;
      var twin = form.elements[source.name];
      if (twin && twin.value !== source.value) twin.value = source.value;
    });
  }

  function postLead(payload) {
    if (!CONFIG.leadEndpoint) {
      return Promise.reject(new Error('not_configured'));
    }
    var ctrl = 'AbortController' in window ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, CONFIG.requestTimeoutMs || 15000) : null;
    return fetch(CONFIG.leadEndpoint, {
      method: 'POST',
      // text/plain keeps this a "simple" request so Google Apps Script accepts it (no CORS preflight).
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (res) {
      if (timer) clearTimeout(timer);
      return res.json().catch(function () { return {}; }).then(function (body) {
        // Success only on a 2xx AND the server not reporting failure.
        if (res.ok && body && body.success === true) return body;
        var err = new Error(body && body.error ? body.error : 'http_' + res.status);
        throw err;
      });
    }, function (e) {
      if (timer) clearTimeout(timer);
      throw e;
    });
  }

  /* Sheet 2 copy: after Sheet 1 has confirmed the lead, the same lead is also sent to the
     private Sheet 2 script (separate Google account). It never changes what the visitor sees.
     A retry reuses the same submission_id, so Sheet 2 never gets a duplicate row. */
  function sendSheet2Copy(payload) {
    if (!CONFIG.sheet2Endpoint) return Promise.resolve();
    var send = function () {
      return fetch(CONFIG.sheet2Endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(payload)
      }).then(function (res) { return res.json(); }).then(function (body) {
        if (!body || body.success !== true) throw new Error('sheet2_' + (body && body.error ? body.error : 'failed'));
      });
    };
    return send().catch(function () {
      return new Promise(function (r) { setTimeout(r, 1200); }).then(send);   // one retry
    }).catch(function (e) {
      if (window.console) console.warn('[Novus] Sheet 2 copy failed', e);
    });
  }

  function makeSubmissionId() {
    try { if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID(); } catch (e) {}
    return Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
  }

  function errorMessage(err) {
    var call = ' Please try again in a moment.';
    if (err && err.message === 'not_configured') {
      if (window.console) console.warn('[Novus] NOVUS_CONFIG.leadEndpoint is empty — form submissions are not connected yet.');
      return 'Online enquiries are not available right now. Please try again later.';
    }
    if (err && err.name === 'AbortError') return 'The request took too long.' + call;
    if (!navigator.onLine) return 'You appear to be offline.' + call;
    return 'Sorry, we could not send your details.' + call;
  }

  function onSubmit(evt) {
    var form = evt.currentTarget;
    evt.preventDefault();
    if (submitting || submitted) return;

    setStatus(form, '', '');
    var fields = ['parent_name', 'mobile', 'child_age', 'programme'].map(function (n) { return form.elements[n]; });
    var firstBad = null;
    fields.forEach(function (f) { if (!validateField(f) && !firstBad) firstBad = f; });
    if (firstBad) { firstBad.focus(); return; }

    // Honeypot: silently drop bots
    if (form.elements.website && form.elements.website.value) return;

    fillAttribution(form);
    var payload = {
      parent_name: form.elements.parent_name.value.trim(),
      mobile: '+91' + normaliseMobile(form.elements.mobile.value),
      child_age: form.elements.child_age.value.trim(),
      programme: form.elements.programme.value,
      form_location: form.getAttribute('data-lead-form'),
      headline_variant: headlineVariant,
      page_url: window.location.href.split('#')[0],
      submitted_at: new Date().toISOString(),
      submission_id: makeSubmissionId()
    };
    Tracking.attributionKeys.forEach(function (k) { payload[k] = form.elements[k] ? form.elements[k].value : ''; });

    submitting = true;
    $$('[data-lead-form]').forEach(function (f) { setLoading(f, f === form); $('button[type=submit]', f).disabled = true; });

    postLead(payload).then(function () {
      submitted = true;
      Tracking.trackLead(payload);
      $$('[data-lead-form]').forEach(function (f) {
        setLoading(f, false);
        $('button[type=submit]', f).disabled = true;
        $$('input, select', f).forEach(function (i) { i.disabled = true; });
      });
      setStatus(form, 'success', '<svg class="ico" aria-hidden="true"><use href="#i-check"/></svg><span>Thank you! Your details have been received.</span>');
      var copy = sendSheet2Copy(payload);
      if (CONFIG.thankYouUrl) {
        // Open the thank-you page once the Sheet 2 copy is done (never wait more than 4 seconds)
        Promise.race([copy, new Promise(function (r) { setTimeout(r, 4000); })]).then(function () {
          setTimeout(function () { window.location.href = CONFIG.thankYouUrl; }, 300);
        });
      }
    }).catch(function (err) {
      $$('[data-lead-form]').forEach(function (f) { setLoading(f, false); });
      setStatus(form, 'error', '<svg class="ico" aria-hidden="true"><use href="#i-alert"/></svg><span>' + errorMessage(err) + '</span>');
    }).then(function () { submitting = false; });
  }

  function initForms() {
    $$('[data-lead-form]').forEach(function (form) {
      fillAttribution(form);
      form.addEventListener('submit', onSubmit);
      $$('input, select', form).forEach(function (input) {
        if (!validators[input.name]) return;
        var touched = false;
        input.addEventListener('blur', function () { if (input.value) { touched = true; validateField(input); } });
        input.addEventListener('input', function () { syncFrom(input); if (touched) validateField(input); });
        input.addEventListener('change', function () { syncFrom(input); touched = true; validateField(input); });
      });
      // Mobile: digits, spaces, + and - only
      var mobile = form.elements.mobile;
      if (mobile) mobile.addEventListener('input', function () {
        var clean = mobile.value.replace(/[^\d+\-\s]/g, '');
        if (clean !== mobile.value) mobile.value = clean;
      });
    });
  }

  /* ---------------- Testimonials carousel ---------------- */
  function initCarousel() {
    var section = $('[data-testimonials]');
    if (!section) return;
    var track = $('[data-carousel-track]', section);
    var slides = $$('.quote', track);
    if (!slides.length) return;          // stays hidden until genuine testimonials are added
    section.hidden = false;

    var dotsBox = $('[data-carousel-dots]', section);
    var index = 0;
    slides.forEach(function (s, i) {
      s.setAttribute('role', 'group');
      s.setAttribute('aria-roledescription', 'slide');
      s.setAttribute('aria-label', (i + 1) + ' of ' + slides.length);
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', 'Show testimonial ' + (i + 1));
      b.addEventListener('click', function () { go(i); });
      dotsBox.appendChild(b);
    });
    function go(i) {
      index = (i + slides.length) % slides.length;
      track.style.transform = 'translateX(' + (-100 * index) + '%)';
      slides.forEach(function (s, n) { s.setAttribute('aria-hidden', n === index ? 'false' : 'true'); });
      $$('button', dotsBox).forEach(function (b, n) { b.setAttribute('aria-current', n === index ? 'true' : 'false'); });
    }
    $('[data-carousel-prev]', section).addEventListener('click', function () { go(index - 1); });
    $('[data-carousel-next]', section).addEventListener('click', function () { go(index + 1); });
    section.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') go(index - 1);
      if (e.key === 'ArrowRight') go(index + 1);
    });
    var startX = null;
    track.addEventListener('pointerdown', function (e) { startX = e.clientX; });
    track.addEventListener('pointerup', function (e) {
      if (startX === null) return;
      var dx = e.clientX - startX; startX = null;
      if (Math.abs(dx) > 40) go(index + (dx < 0 ? 1 : -1));
    });
    if (slides.length < 2) $('.quote-nav', section).hidden = true;
    go(0);

    /* Auto-advance every 5s; pauses on hover/focus/touch, when off-screen, and for reduced-motion users */
    if (slides.length > 1 && !reduceMotion) {
      var timer = null, onScreen = false, held = false;
      var stop = function () { if (timer) { clearInterval(timer); timer = null; } };
      var sync = function () {
        stop();
        if (onScreen && !held && !document.hidden) timer = setInterval(function () { go(index + 1); }, 5000);
      };
      section.addEventListener('mouseenter', function () { held = true; sync(); });
      section.addEventListener('mouseleave', function () { held = false; sync(); });
      section.addEventListener('focusin', function () { held = true; sync(); });
      section.addEventListener('focusout', function () { held = false; sync(); });
      track.addEventListener('pointerdown', function () { held = true; sync(); });
      track.addEventListener('pointerup', function () { setTimeout(function () { held = false; sync(); }, 4000); });
      document.addEventListener('visibilitychange', sync);
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (en) { onScreen = en[0].isIntersecting; sync(); }, { threshold: 0.35 }).observe(section);
      } else { onScreen = true; sync(); }
    }
  }

  /* ---------------- Videos: load the YouTube player only on click ---------------- */
  function initVideos() {
    $$('[data-yt]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var f = document.createElement('iframe');
        f.src = 'https://www.youtube-nocookie.com/embed/' + btn.getAttribute('data-yt') + '?autoplay=1&rel=0';
        f.title = btn.getAttribute('data-title') || 'Video';
        f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
        f.allowFullscreen = true;
        f.className = 'yt__frame';
        btn.replaceWith(f);
        f.focus();
      });
    });
  }

  /* ---------------- Misc ---------------- */
  function initYear() {
    $$('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });
  }

  initHeadline();
  initHeader();
  initTitles();
  initReveal();
  initCtas();
  initStickyCta();
  initVideos();
  initForms();
  initCarousel();
  initYear();
})();
