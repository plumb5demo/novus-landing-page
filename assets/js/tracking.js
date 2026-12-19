/* ==========================================================================
   Novus landing page — configuration, consent, attribution and tracking
   Loaded in <head> (not deferred) so attribution is captured on first paint.

   NOTHING IS ENABLED BY DEFAULT. Fill in the IDs below with values confirmed
   by the Novus / Plumb5 team. Do not put secret API keys in this file — it is
   public.
   ========================================================================== */
(function (window, document) {
  'use strict';

  document.documentElement.classList.add('js');

  var CONFIG = window.NOVUS_CONFIG = Object.assign({
    /* Where the lead form POSTs (JSON). Leave empty until a real endpoint exists.
       Use a server-side endpoint so no API keys are exposed in the browser. */
    leadEndpoint: 'https://script.google.com/macros/s/AKfycbyGUNOWTlyhApes873sGgClSDXWPixCY3K1nq5icZPJ5XQs0WeiYq20ac-RcCm7CBQx/exec',
    /* Sheet 2 (private copy, novuselc2026@gmail.com): every confirmed lead is also sent here.
       Leave '' to switch the copy off. */
    sheet2Endpoint: 'https://script.google.com/macros/s/AKfycbxJTAtRtQHtFCyYicjzAZ92-J8l2h6IG6wlTqPnmGhXpN9DGukZy1dxvoVnzCNi1zqY/exec',
    requestTimeoutMs: 15000,

    /* Redirect after a confirmed successful submission. Set '' to stay on the page. */
    thankYouUrl: 'thank-you.html',

    /* Headline A/B test: 'A' = primary, 'B' = alternative.
       URL override for testing/ads: ?hv=a or ?hv=b */
    headlineVariant: 'A',

    /* Consent. If required, tracking + attribution storage wait for
       NovusTracking.setConsent(true) (call it from your consent banner). */
    consent: { required: false, storageKey: 'novus_consent' },

    /* Plumb5 tracking script URL for this site (from the Plumb5 account). */
    plumb5: {
      scriptSrc: '',
      /* Optional hook called after a confirmed lead: function (lead) {} */
      onLead: null
    },

    /* Meta Pixel ID (numbers only). */
    metaPixel: { pixelId: '' },

    /* GA4 Measurement ID, e.g. 'G-XXXXXXX'. */
    ga4: { measurementId: '' }
  }, window.NOVUS_CONFIG || {});

  var ATTR_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'utm_id', 'fbclid', 'gclid'];
  var ATTR_STORE = 'novus_attribution';

  /* ---------------- Consent ---------------- */
  function hasConsent() {
    if (!CONFIG.consent || !CONFIG.consent.required) return true;
    try { return window.localStorage.getItem(CONFIG.consent.storageKey) === 'granted'; } catch (e) { return false; }
  }

  function setConsent(granted) {
    try { window.localStorage.setItem(CONFIG.consent.storageKey, granted ? 'granted' : 'denied'); } catch (e) {}
    if (granted) { persistAttribution(); loadTrackers(); }
  }

  /* ---------------- Attribution ---------------- */
  var attribution = (function captureAttribution() {
    var params = new URLSearchParams(window.location.search);
    var fresh = {};
    var hasCampaign = false;
    ATTR_KEYS.forEach(function (k) {
      var v = params.get(k);
      if (v) { fresh[k] = v.slice(0, 200); hasCampaign = true; }
    });

    var stored = {};
    try { stored = JSON.parse(window.sessionStorage.getItem(ATTR_STORE) || '{}') || {}; } catch (e) { stored = {}; }

    // A new campaign click replaces earlier campaign values for this session.
    var result = hasCampaign ? Object.assign({}, fresh) : Object.assign({}, stored);
    ATTR_KEYS.forEach(function (k) { if (!(k in result)) result[k] = ''; });

    // Landing page + referrer describe the first page of the session (or of the new campaign click).
    result.landing_page = (!hasCampaign && stored.landing_page) ? stored.landing_page : window.location.href.split('#')[0];
    result.referrer = (!hasCampaign && stored.referrer !== undefined) ? stored.referrer : (document.referrer || '');
    return result;
  })();

  function persistAttribution() {
    if (!hasConsent()) return;
    try { window.sessionStorage.setItem(ATTR_STORE, JSON.stringify(attribution)); } catch (e) {}
  }
  persistAttribution();

  function getAttribution() { return Object.assign({}, attribution); }

  /* ---------------- Tracker loaders ---------------- */
  var loaded = { plumb5: false, pixel: false, ga4: false };

  function injectScript(src) {
    var s = document.createElement('script');
    s.async = true; s.src = src;
    var first = document.getElementsByTagName('script')[0];
    first.parentNode.insertBefore(s, first);
  }

  function loadPlumb5() {
    if (loaded.plumb5 || !CONFIG.plumb5.scriptSrc) return;
    loaded.plumb5 = true;
    injectScript(CONFIG.plumb5.scriptSrc);
  }

  function loadMetaPixel() {
    if (loaded.pixel || !/^\d+$/.test(CONFIG.metaPixel.pixelId || '')) return;
    loaded.pixel = true;
    /* Standard Meta Pixel base code */
    !function (f, b, e, v, n, t, s) {
      if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
      if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = [];
      t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
    }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
    window.fbq('init', CONFIG.metaPixel.pixelId);
    window.fbq('track', 'PageView');
  }

  function loadGA4() {
    var id = CONFIG.ga4.measurementId || '';
    if (loaded.ga4 || !/^G-[A-Z0-9]+$/i.test(id)) return;
    loaded.ga4 = true;
    injectScript('https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(id));
    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', id);
  }

  function loadTrackers() {
    if (!hasConsent()) return;
    loadPlumb5(); loadMetaPixel(); loadGA4();
  }

  /* ---------------- Events ---------------- */
  function pushDataLayer(obj) {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push(obj);
  }

  /* Call ONLY after the backend confirms the lead was stored. */
  function trackLead(lead) {
    pushDataLayer({ event: 'novus_lead_submitted', programme: lead.programme, form_location: lead.form_location, headline_variant: lead.headline_variant });
    if (!hasConsent()) return;
    try { if (window.fbq) window.fbq('track', 'Lead', { content_name: lead.programme }); } catch (e) {}
    try { if (window.gtag && loaded.ga4) window.gtag('event', 'generate_lead', { programme: lead.programme, form_location: lead.form_location }); } catch (e) {}
    try { if (typeof CONFIG.plumb5.onLead === 'function') CONFIG.plumb5.onLead(lead); } catch (e) {}
  }

  function trackCta(name) {
    pushDataLayer({ event: 'novus_cta_click', cta: name });
  }

  window.NovusTracking = {
    hasConsent: hasConsent,
    setConsent: setConsent,
    getAttribution: getAttribution,
    trackLead: trackLead,
    trackCta: trackCta,
    attributionKeys: ATTR_KEYS.concat(['landing_page', 'referrer'])
  };

  loadTrackers();
})(window, document);
