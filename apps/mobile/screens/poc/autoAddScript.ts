import { PoCMatchSpec, PoCPlatformKey } from './types';

/**
 * Lightweight, non-destructive JS injected on demand when the tester taps
 * "Try Auto-Add" (or Auto-run on PDP load) inside the Co-Pilot WebView.
 *
 * Applies:
 * 1) Strict single-product-page (PDP) gate (never auto-clicks search pages)
 * 2) 4-Attribute Match Scoring (Brand/Variant, Form, Pack Size, Price ±25%)
 * 3) Hard Negative-Keyword Filter (blocks combo, pack of 2+, wrong flavor/variant)
 *
 * Strictly does NOT read cookies, storage, inputs, or payment credentials.
 */
export const buildAutoAddScript = (
  platform: PoCPlatformKey,
  expectedPrice?: number,
  matchSpec?: PoCMatchSpec,
  bypassPriceGuard = false
): string => {
  const safePlatform = JSON.stringify(platform);
  const safeExpected = Number(expectedPrice || 0);
  const safeSpec = JSON.stringify(
    matchSpec || {
      requiredGroups: [],
      formTerms: [],
      wrongFormTerms: [],
      packTerms: [],
      forbiddenTerms: [
        'combo',
        'assorted',
        'pack of 2',
        'pack of 3',
        'twin pack',
        'value pack',
        'buy 1 get 1',
      ],
    }
  );
  const safeBypass = Boolean(bypassPriceGuard);
  return `
(function () {
  try {
    var platform = ${safePlatform};
    var expectedPrice = ${safeExpected};
    var spec = ${safeSpec};
    var bypassPriceGuard = ${safeBypass};
    var post = function (payload) {
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(JSON.stringify(payload));
      }
    };

    // Safety gate: NEVER auto-click Add to Cart on search/listing/cart pages.
    // Only run on an unambiguous single product detail page (PDP).
    var href = String(window.location.href || '').toLowerCase();
    var isSinglePdp = platform === 'amazon_pharmacy'
      ? (href.indexOf('/dp/') !== -1 || href.indexOf('/gp/product/') !== -1) && href.indexOf('/s?') === -1
      : (href.indexOf('/drugs/') !== -1 || href.indexOf('/otc/') !== -1 || href.indexOf('/product/') !== -1) && href.indexOf('/search') === -1;

    if (!isSinglePdp) {
      post({
        type: 'AUTO_ADD_RESULT',
        matched: false,
        skippedSearchPage: true,
        reason: 'Search results page — tap the exact product first to avoid adding wrong/multiple items.',
        url: String(window.location.href || '')
      });
      return true;
    }

    // Read-only title, price & combo-pack check (display text only — zero cookies/inputs)
    var detectTitle = function () {
      var sels = [
        '#productTitle',
        '#title',
        'h1',
        '[class*="ProductTitle"]',
        '[data-testid*="title"]',
        'meta[property="og:title"]'
      ];
      for (var t = 0; t < sels.length; t++) {
        var el = document.querySelector(sels[t]);
        if (!el) continue;
        var val = el.tagName === 'META' ? el.getAttribute('content') : (el.innerText || el.textContent);
        val = String(val || '').replace(/\\s+/g, ' ').trim();
        if (val.length >= 4) return val.slice(0, 120);
      }
      return String(document.title || '').replace(/\\s+/g, ' ').trim().slice(0, 120);
    };
    var detectPrice = function () {
      var selectors = platform === 'amazon_pharmacy'
        ? ['.a-price .a-offscreen', '#priceblock_ourprice', '#priceblock_dealprice', '.apexPriceToPay .a-offscreen']
        : ['[class*="priceBox"]', '[class*="PriceBox"]', '[class*="finalPrice"]', '[class*="sellingPrice"]', '[class*="price"]'];
      for (var s = 0; s < selectors.length; s++) {
        var el = document.querySelector(selectors[s]);
        if (!el) continue;
        var raw = String(el.innerText || el.textContent || '').replace(/,/g, '');
        var m = raw.match(/₹\\s*(\\d+(?:\\.\\d{1,2})?)/);
        if (m) return parseFloat(m[1]);
      }
      var bodySample = String((document.body && document.body.innerText) || '').slice(0, 2000).replace(/,/g, '');
      var bm = bodySample.match(/₹\\s*(\\d+(?:\\.\\d{1,2})?)/);
      return bm ? parseFloat(bm[1]) : null;
    };

    var pageTitle = detectTitle();
    var titleLower = (pageTitle || '').toLowerCase();
    var detectedPrice = detectPrice();

    // Layer 2: Strict 4-Attribute Match Scoring (0–100)
    //   Brand/Variant (+35) • Form (+20) • Pack Size (+20) • Price ±25% (+25)
    var requiredGroups = spec.requiredGroups || [];
    var matchedGroups = 0;
    for (var rg = 0; rg < requiredGroups.length; rg++) {
      var group = requiredGroups[rg] || [];
      var hit = false;
      for (var t = 0; t < group.length; t++) {
        if (titleLower.indexOf(String(group[t]).toLowerCase()) !== -1) {
          hit = true;
          break;
        }
      }
      if (hit) matchedGroups++;
    }
    var brandOk = requiredGroups.length === 0 ? true : matchedGroups === requiredGroups.length;

    var formTerms = spec.formTerms || [];
    var wrongFormTerms = spec.wrongFormTerms || [];
    var hasWrongForm = false;
    for (var wf = 0; wf < wrongFormTerms.length; wf++) {
      if (titleLower.indexOf(String(wrongFormTerms[wf]).toLowerCase()) !== -1) {
        hasWrongForm = true;
        break;
      }
    }
    var formOk = !hasWrongForm && (formTerms.length === 0 || formTerms.some(function (ft) {
      return titleLower.indexOf(String(ft).toLowerCase()) !== -1;
    }));

    var packTerms = spec.packTerms || [];
    var packOk = packTerms.length === 0 || packTerms.some(function (pt) {
      var clean = String(pt).replace(/[^a-zA-Z0-9\\s]/g, '');
      return new RegExp('\\\\b' + clean + '\\\\b', 'i').test(titleLower);
    });

    var priceOk = expectedPrice <= 0 || detectedPrice === null || (Math.abs(detectedPrice - expectedPrice) / expectedPrice <= 0.25);

    var score = (brandOk ? 35 : 0) + (formOk ? 20 : 0) + (packOk ? 20 : 0) + (priceOk ? 25 : 0);

    // Layer 3: Hard Negative-Keyword Filter (combo, pack of 2+, wrong flavor/variant)
    var forbidden = spec.forbiddenTerms || [];
    var blockedKeywords = [];
    for (var fk = 0; fk < forbidden.length; fk++) {
      var kw = String(forbidden[fk]).toLowerCase();
      if (kw && titleLower.indexOf(kw) !== -1) {
        blockedKeywords.push(forbidden[fk]);
      }
    }

    var matchChecks = [
      { key: 'brand', label: 'Brand/Variant', ok: brandOk },
      { key: 'form', label: 'Form', ok: formOk },
      { key: 'pack', label: 'Pack Size', ok: packOk },
      { key: 'price', label: detectedPrice !== null ? '₹' + detectedPrice + ' vs ₹' + expectedPrice : 'Price Band', ok: priceOk }
    ];

    // FAIL CLOSED: block if title missing, any negative keyword hits, price out of band, or score < 70
    var shouldBlock = !pageTitle || blockedKeywords.length > 0 || !priceOk || score < 70;

    if (!bypassPriceGuard && shouldBlock) {
      var reasonParts = [];
      if (blockedKeywords.length > 0) {
        reasonParts.push('Blocked keyword: ' + blockedKeywords.join(', '));
      }
      if (!priceOk && detectedPrice !== null) {
        reasonParts.push('Price ₹' + detectedPrice + ' vs Famly Est. ₹' + expectedPrice);
      }
      if (score < 70 && pageTitle.length > 0) {
        reasonParts.push('Match score ' + score + '/100');
      }
      post({
        type: 'AUTO_ADD_RESULT',
        matched: false,
        priceGuardBlocked: true,
        detectedPrice: detectedPrice,
        expectedPrice: expectedPrice,
        pageTitle: pageTitle,
        matchScore: score,
        blockedKeywords: blockedKeywords,
        matchChecks: matchChecks,
        reason: reasonParts.join(' • ') || 'Product did not pass match guardrails.',
        url: String(window.location.href || '')
      });
      return true;
    }

    var isVisible = function (el) {
      if (!el) return false;
      var style = window.getComputedStyle(el);
      if (!style) return false;
      if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity || '1') === 0) {
        return false;
      }
      var rect = el.getBoundingClientRect();
      return rect.width > 20 && rect.height > 16;
    };

    var isDisabled = function (el) {
      if (!el) return true;
      if (el.disabled) return true;
      var aria = el.getAttribute && el.getAttribute('aria-disabled');
      if (aria === 'true') return true;
      return false;
    };

    var getLabel = function (el) {
      if (!el) return '';
      var t = '';
      if (el.tagName === 'INPUT') {
        t = el.value || el.getAttribute('aria-label') || '';
      } else {
        t = el.innerText || el.textContent || el.getAttribute('aria-label') || el.getAttribute('title') || '';
      }
      return String(t).replace(/\\s+/g, ' ').trim();
    };

    var preferredSelectors = platform === 'amazon_pharmacy'
      ? [
          '#add-to-cart-button',
          'input[name="submit.add-to-cart"]',
          'button[name="submit.addToCart"]',
          'span[data-action="add-to-cart-button"] button',
          '[id^="a-autoid-"][class*="add-to-cart"] button',
          'button[aria-label*="Add to cart" i]',
          'input[aria-label*="Add to cart" i]'
        ]
      : [
          'button[data-cy*="add" i]',
          'div[role="button"][class*="add" i]',
          'button[class*="style__add" i]',
          'button[class*="add-to-cart" i]',
          'a[class*="add-to-cart" i]',
          'button[class*="button-add" i]'
        ];

    var target = null;
    var matchStrategy = '';

    for (var i = 0; i < preferredSelectors.length; i++) {
      var sel = preferredSelectors[i];
      var nodes = document.querySelectorAll(sel);
      for (var j = 0; j < nodes.length; j++) {
        var el = nodes[j];
        if (isVisible(el) && !isDisabled(el)) {
          target = el;
          matchStrategy = 'selector:' + sel;
          break;
        }
      }
      if (target) break;
    }

    // Fallback: inspect visible buttons/links matching safe exact text
    if (!target) {
      var candidates = document.querySelectorAll('button, input[type="submit"], input[type="button"], a[role="button"], div[role="button"]');
      var patterns = [
        /^add to cart$/i,
        /^add to bag$/i,
        /^add item$/i,
        /^add$/i,
        /add to cart/i
      ];
      for (var p = 0; p < patterns.length && !target; p++) {
        var rx = patterns[p];
        for (var k = 0; k < candidates.length; k++) {
          var cand = candidates[k];
          if (!isVisible(cand) || isDisabled(cand)) continue;
          var lbl = getLabel(cand);
          if (!lbl || lbl.length > 36) continue;
          if (/address|list|wishlist|compare|reminder|prescription/i.test(lbl)) continue;
          if (rx.test(lbl)) {
            target = cand;
            matchStrategy = 'text:' + rx.source;
            break;
          }
        }
      }
    }

    if (!target) {
      post({
        type: 'AUTO_ADD_RESULT',
        matched: false,
        reason: 'No visible Add to Cart / ADD button found on current view',
        url: String(window.location.href || '')
      });
      return true;
    }

    try {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (e) {}

    // Inject lightweight pulsing ring CSS so even if a variant/address modal intercepts
    // the click, the user immediately sees the exact button (the Buyhatke highlight trick).
    var styleId = 'famly-copilot-pulse-style';
    if (!document.getElementById(styleId)) {
      var st = document.createElement('style');
      st.id = styleId;
      st.textContent = '@keyframes famlyPulse { 0% { box-shadow: 0 0 0 0 rgba(16,185,129,0.75); } 70% { box-shadow: 0 0 0 10px rgba(16,185,129,0); } 100% { box-shadow: 0 0 0 0 rgba(16,185,129,0); } } .famly-pulse-target { outline: 3px solid #10B981 !important; outline-offset: 2px !important; animation: famlyPulse 1.3s ease-out infinite !important; border-radius: 6px !important; }';
      (document.head || document.documentElement).appendChild(st);
    }

    target.classList.add('famly-pulse-target');

    setTimeout(function () {
      try {
        target.click();
      } catch (e) {}
      setTimeout(function () {
        try {
          target.classList.remove('famly-pulse-target');
        } catch (e) {}
      }, 2800);
    }, 220);

    post({
      type: 'AUTO_ADD_RESULT',
      matched: true,
      label: getLabel(target).slice(0, 48),
      strategy: matchStrategy,
      matchScore: score,
      matchChecks: matchChecks,
      detectedPrice: detectedPrice,
      url: String(window.location.href || '')
    });
  } catch (err) {
    if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
      window.ReactNativeWebView.postMessage(JSON.stringify({
        type: 'AUTO_ADD_RESULT',
        matched: false,
        reason: 'Script error: ' + String(err && err.message ? err.message : err),
        url: String((window.location && window.location.href) || '')
      }));
    }
  }
})();
true;
`;
};

/**
 * Tiny read-only script executed ONLY on matched merchant thank-you URLs.
 * Never reads cookies, storage, inputs, card numbers, or UPI IDs.
 * Only verifies confirmation phrasing and extracts an optional non-sensitive Order ID.
 */
export const buildOrderConfirmScript = (): string => `
(function () {
  try {
    var post = function (payload) {
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(JSON.stringify(payload));
      }
    };
    var text = String((document.body && document.body.innerText) || '').slice(0, 6000);
    var confirmed = /order\\s+placed|thank\\s+you\\s+for\\s+your\\s+order|order\\s+confirmed/i.test(text);
    // Amazon India format: 404-1234567-1234567; Tata 1mg format: PO.../ORD.../alphanumeric order id
    var amzMatch = text.match(/\\b(\\d{3}-\\d{7}-\\d{7})\\b/);
    var mgMatch = text.match(/order\\s*(?:id|no\\.?|number)?\\s*[:#-]?\\s*([A-Z0-9]{6,18})/i);
    var orderId = amzMatch ? amzMatch[1] : (mgMatch ? mgMatch[1] : '');
    post({
      type: 'ORDER_CONFIRM_RESULT',
      confirmed: confirmed,
      orderId: orderId,
      url: String((window.location && window.location.href) || '')
    });
  } catch (err) {
    // Fail silently — URL match already covers confirmation.
  }
})();
true;
`;
