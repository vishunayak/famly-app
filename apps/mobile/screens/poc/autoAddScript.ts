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
  bypassPriceGuard = false,
  desiredQty = 1
): string => {
  const safePlatform = JSON.stringify(platform);
  const safeExpected = Number(expectedPrice || 0);
  const safeDesiredQty = Math.max(1, Math.min(20, Math.round(Number(desiredQty || 1))));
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
    var desiredQty = ${safeDesiredQty};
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
    // Read ONLY the active visible buy-box selling price (skip strikethrough MRP, unit prices, banners & hidden rows).
    var isNodeVisible = function (node) {
      if (!node) return false;
      var st = window.getComputedStyle(node);
      if (!st || st.display === 'none' || st.visibility === 'hidden') return false;
      var r = node.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    };
    var parseRupee = function (raw, allowBareNumber) {
      var clean = String(raw || '').replace(/,/g, '').trim();
      var m = clean.match(/₹\\s*(\\d+(?:\\.\\d{1,2})?)/) || (allowBareNumber ? clean.match(/^(\\d+(?:\\.\\d{1,2})?)$/) : null);
      if (!m) return null;
      var val = parseFloat(m[1]);
      return Number.isFinite(val) && val > 0 ? val : null;
    };
    var detectPrice = function () {
      if (platform === 'amazon_pharmacy') {
        var boxSelectors = [
          '#newAccordionRow_0 #corePriceDisplay_mobile_feature_div',
          '#corePriceDisplay_mobile_feature_div',
          '#corePrice_mobile_feature_div',
          '#corePriceDisplay_desktop_feature_div',
          '#apex_offerDisplay_mobile_feature_div',
          '#buybox'
        ];
        var priceSelectors = [
          '.apexPriceToPay .a-offscreen',
          '.priceToPay .a-offscreen',
          '.a-price:not(.a-text-price) .a-offscreen',
          '.a-price:not(.a-text-price) .a-price-whole'
        ];
        for (var b = 0; b < boxSelectors.length; b++) {
          var box = document.querySelector(boxSelectors[b]);
          if (!box || !isNodeVisible(box)) continue;
          for (var p = 0; p < priceSelectors.length; p++) {
            var els = box.querySelectorAll(priceSelectors[p]);
            for (var e = 0; e < els.length; e++) {
              var el = els[e];
              if (el.closest && (el.closest('.a-text-price') || el.closest('.basisPrice') || el.closest('[data-a-strike="true"]'))) continue;
              var val = parseRupee(el.textContent || el.innerText, priceSelectors[p].indexOf('a-price-whole') !== -1);
              if (val !== null) return val;
            }
          }
        }
        return null;
      }
      var mgSelectors = [
        '[class*="PriceBox__price" i]',
        '[class*="priceBox__price" i]',
        '[class*="finalPrice" i]',
        '[class*="sellingPrice" i]'
      ];
      for (var s = 0; s < mgSelectors.length; s++) {
        var node = document.querySelector(mgSelectors[s]);
        if (!node || !isNodeVisible(node)) continue;
        if (node.closest && node.closest('del, s, [class*="mrp" i], [class*="strike" i]')) continue;
        var parsed = parseRupee(node.innerText || node.textContent, false);
        if (parsed !== null) return parsed;
      }
      return null;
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
        reasonParts.push('Price ₹' + detectedPrice + ' vs FamlyNest Est. ₹' + expectedPrice);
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

    var isBoxVisible = function (node) {
      if (!node) return false;
      var style = window.getComputedStyle(node);
      if (!style) return false;
      if (style.display === 'none' || style.visibility === 'hidden') return false;
      var rect = node.getBoundingClientRect();
      return rect.width > 18 && rect.height > 14;
    };

    // Amazon mobile web renders <input id="add-to-cart-button"> with opacity: 0 on top of a visible .a-button span!
    // Check the wrapper visibility instead of blindly rejecting opacity: 0 on submit inputs.
    var isVisible = function (el) {
      if (!el) return false;
      if (el.tagName === 'INPUT') {
        var wrapper = el.closest ? (el.closest('.a-button') || el.parentElement) : el.parentElement;
        if (wrapper && !isBoxVisible(wrapper)) return false;
        var rect = el.getBoundingClientRect();
        if (rect.width > 18 && rect.height > 14) return true;
        return Boolean(wrapper && isBoxVisible(wrapper));
      }
      var style = window.getComputedStyle(el);
      if (!style || style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity || '1') === 0) {
        return false;
      }
      var r = el.getBoundingClientRect();
      return r.width > 20 && r.height > 16;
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
        if (!t && el.parentElement) {
          t = el.parentElement.innerText || el.parentElement.textContent || '';
        }
      } else {
        t = el.innerText || el.textContent || el.getAttribute('aria-label') || el.getAttribute('title') || '';
      }
      return String(t).replace(/\\s+/g, ' ').trim();
    };

    var preferredSelectors = platform === 'amazon_pharmacy'
      ? [
          '#newAccordionRow_0 #add-to-cart-button',
          '#add-to-cart-button',
          '#freshAddToCartButton',
          '#freshAddToCartButton-announce',
          'input[name="submit.add-to-cart"]',
          'button[name="submit.addToCart"]',
          '#atc-declarative input[type="submit"]',
          '#atc-declarative button',
          'span[data-action="add-to-cart-button"] input',
          'span[data-action="add-to-cart-button"] button',
          '[id*="addToCart"] input[type="submit"]',
          '[id^="a-autoid-"][class*="add-to-cart"] button',
          'button[aria-label*="Add to cart" i]',
          'input[aria-label*="Add to cart" i]',
          'button[data-testid*="add" i]'
        ]
      : [
          'button[data-cy*="add" i]',
          'div[role="button"][class*="add" i]',
          'button[class*="style__add" i]',
          'button[class*="add-to-cart" i]',
          'a[class*="add-to-cart" i]',
          'button[class*="button-add" i]'
        ];

    var findTarget = function () {
      for (var i = 0; i < preferredSelectors.length; i++) {
        var sel = preferredSelectors[i];
        var nodes = document.querySelectorAll(sel);
        for (var j = 0; j < nodes.length; j++) {
          var el = nodes[j];
          if (isVisible(el) && !isDisabled(el)) {
            return { el: el, strategy: 'selector:' + sel };
          }
        }
      }
      var candidates = document.querySelectorAll('button, input[type="submit"], input[type="button"], a[role="button"], div[role="button"]');
      var patterns = [
        /^add to cart$/i,
        /^add to bag$/i,
        /^add to basket$/i,
        /^add item$/i,
        /^add$/i,
        /add to cart/i
      ];
      for (var p = 0; p < patterns.length; p++) {
        var rx = patterns[p];
        for (var k = 0; k < candidates.length; k++) {
          var cand = candidates[k];
          if (!isVisible(cand) || isDisabled(cand)) continue;
          var lbl = getLabel(cand);
          if (!lbl || lbl.length > 36) continue;
          if (/address|list|wishlist|compare|reminder|prescription|buy now|subscribe/i.test(lbl)) continue;
          if (rx.test(lbl)) {
            return { el: cand, strategy: 'text:' + rx.source };
          }
        }
      }
      return null;
    };

    var attempts = 0;
    var maxAttempts = 6;
    var runAttempt = function () {
      attempts++;
      var hit = findTarget();
      if (!hit) {
        if (attempts < maxAttempts) {
          setTimeout(runAttempt, 480);
          return;
        }
        post({
          type: 'AUTO_ADD_RESULT',
          matched: false,
          reason: 'Could not locate Add to Cart button — tap it manually above and we will move to the next item.',
          url: String(window.location.href || '')
        });
        return;
      }

      var target = hit.el;
      var matchStrategy = hit.strategy;

      try {
        var scrollNode = (target.closest && target.closest('.a-button')) || target;
        scrollNode.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } catch (e) {}

      var styleId = 'famly-copilot-pulse-style';
      if (!document.getElementById(styleId)) {
        var st = document.createElement('style');
        st.id = styleId;
        st.textContent = '@keyframes famlyPulse { 0% { box-shadow: 0 0 0 0 rgba(16,185,129,0.75); } 70% { box-shadow: 0 0 0 10px rgba(16,185,129,0); } 100% { box-shadow: 0 0 0 0 rgba(16,185,129,0); } } .famly-pulse-target { outline: 3px solid #10B981 !important; outline-offset: 2px !important; animation: famlyPulse 1.3s ease-out infinite !important; border-radius: 6px !important; }';
        (document.head || document.documentElement).appendChild(st);
      }

      var visualNode = (target.tagName === 'INPUT' && target.closest && target.closest('.a-button')) || target;
      visualNode.classList.add('famly-pulse-target');

      // Step 1: Set exact requested quantity BEFORE clicking Add to Cart (both <select> and hidden <input name="quantity"> inside target.form!)
      var trySetSelectQty = function () {
        if (desiredQty <= 1) return { handled: false, appliedQty: 1 };
        var formScope = target.form || (target.closest && target.closest('form')) || document;
        var qtySelectors = platform === 'amazon_pharmacy'
          ? [
              'select#quantity',
              'select#mobileQuantityDropDown',
              'select[name="quantity"]',
              '#newAccordionRow_0 select#quantity',
              '#newAccordionRow_0 select[name="quantity"]'
            ]
          : [
              'select[name*="qty" i]',
              'select[aria-label*="quantity" i]',
              'select[class*="qty" i]'
            ];
        var updatedSelect = false;
        var appliedQty = 1;
        var scopes = formScope === document ? [document] : [formScope, document];
        for (var si = 0; si < scopes.length && !updatedSelect; si++) {
          var scope = scopes[si];
          for (var q = 0; q < qtySelectors.length; q++) {
            var sel = scope.querySelector(qtySelectors[q]);
            if (!sel || !sel.options || sel.options.length === 0) continue;
            if (sel.disabled) continue;
            var bestVal = null;
            var maxVal = 0;
            for (var oi = 0; oi < sel.options.length; oi++) {
              var optVal = parseInt(String(sel.options[oi].value || sel.options[oi].text || '').trim(), 10);
              if (!Number.isFinite(optVal) || optVal <= 0) continue;
              if (optVal > maxVal) maxVal = optVal;
              if (optVal === desiredQty) {
                bestVal = String(sel.options[oi].value);
                break;
              }
            }
            var chosenNum = bestVal !== null ? desiredQty : (maxVal > 1 ? maxVal : 1);
            var chosenStr = bestVal !== null ? bestVal : String(chosenNum);
            if (chosenNum <= 1) continue;
            try {
              sel.value = chosenStr;
              sel.dispatchEvent(new Event('input', { bubbles: true }));
              sel.dispatchEvent(new Event('change', { bubbles: true }));
              var prompt = document.querySelector('#mobileQuantityDropDown_0 .a-dropdown-prompt, #a-autoid-0-announce .a-dropdown-prompt, .a-dropdown-prompt');
              if (prompt && /\\d/.test(String(prompt.textContent || ''))) {
                prompt.textContent = String(chosenNum);
              }
              updatedSelect = true;
              appliedQty = chosenNum;
              break;
            } catch (e) {}
          }
        }
        // Also mirror onto any hidden <input name="quantity"> inside the form (Amazon mobile web often submits this!)
        if (updatedSelect && formScope && formScope.querySelectorAll) {
          var hiddenQtys = formScope.querySelectorAll('input[type="hidden"][name="quantity"]');
          for (var hi = 0; hi < hiddenQtys.length; hi++) {
            try { hiddenQtys[hi].value = String(appliedQty); } catch (e) {}
          }
        }
        if (updatedSelect) return { handled: true, appliedQty: appliedQty };
        return { handled: false, appliedQty: 1 };
      };

      // Step 2: Fallback if store uses an inline "+" stepper AFTER first Add click (Amazon Fresh / Now / Tata 1mg)
      var findPlusButton = function () {
        var plusSels = [
          'button[aria-label*="increase quantity" i]',
          'button[aria-label*="add one more" i]',
          'button[data-action*="inc" i]',
          '[data-testid*="increment" i]',
          'button[class*="increment" i]',
          'button[class*="plus" i]'
        ];
        for (var ps = 0; ps < plusSels.length; ps++) {
          var node = document.querySelector(plusSels[ps]);
          if (node && isVisible(node) && !isDisabled(node)) return node;
        }
        var btns = document.querySelectorAll('button, div[role="button"]');
        for (var bi = 0; bi < btns.length; bi++) {
          var b = btns[bi];
          if (!isVisible(b) || isDisabled(b)) continue;
          var txt = getLabel(b);
          if (txt === '+') return b;
        }
        return null;
      };

      var selectRes = trySetSelectQty();
      var startDelay = selectRes.handled ? 420 : 260;

      setTimeout(function () {
        var clickedOk = false;
        try {
          target.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
          target.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true }));
          target.click();
          clickedOk = true;
        } catch (e) {
          try { target.click(); clickedOk = true; } catch (e2) {}
        }

        var finish = function (finalQty) {
          post({
            type: 'AUTO_ADD_RESULT',
            matched: clickedOk,
            appliedQty: finalQty,
            requestedQty: desiredQty,
            qtyStrategy: selectRes.handled ? 'select' : (finalQty > 1 ? 'stepper' : 'single'),
            label: getLabel(target).slice(0, 48) || 'Add to Cart',
            strategy: matchStrategy,
            matchScore: score,
            matchChecks: matchChecks,
            detectedPrice: detectedPrice,
            url: String(window.location.href || '')
          });
          setTimeout(function () {
            try {
              visualNode.classList.remove('famly-pulse-target');
            } catch (e) {}
          }, 2200);
        };

        if (clickedOk && !selectRes.handled && desiredQty > 1) {
          var addedSoFar = 1;
          var bumpOnce = function () {
            if (addedSoFar >= desiredQty) {
              finish(addedSoFar);
              return;
            }
            var plusBtn = findPlusButton();
            if (!plusBtn) {
              finish(addedSoFar);
              return;
            }
            try {
              plusBtn.click();
              addedSoFar++;
              setTimeout(bumpOnce, 650);
            } catch (e) {
              finish(addedSoFar);
            }
          };
          setTimeout(bumpOnce, 750);
          return;
        }

        finish(selectRes.appliedQty);
      }, startDelay);
    };

    runAttempt();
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
 * Passive observer injected on product pages so if the user manually taps the
 * store's own "Add to Cart" button (e.g., after a price check or variant pick),
 * we detect the cart badge increase or confirmation text and auto-advance to
 * the next item in the queue instead of getting stuck on Item 1.
 */
export const buildManualAddObserverScript = (): string => `
(function () {
  try {
    if (window.__famlyCartObserverActive) return true;
    window.__famlyCartObserverActive = true;

    var readCartCount = function () {
      var el = document.querySelector('#nav-cart-count, [data-testid="cart-count"], .nav-cart-count, [class*="cartCount" i], [class*="CartCount" i]');
      if (!el) return null;
      var n = parseInt(String(el.textContent || '').replace(/[^0-9]/g, ''), 10);
      return Number.isFinite(n) ? n : null;
    };

    var baselineCount = readCartCount();
    var hasAddedBanner = function () {
      var text = String((document.body && document.body.innerText) || '').toLowerCase();
      return (
        text.indexOf('added to cart') !== -1 ||
        text.indexOf('added to your cart') !== -1 ||
        text.indexOf('added to bag') !== -1 ||
        text.indexOf('1 item added') !== -1
      );
    };
    var startedWithBanner = hasAddedBanner();
    var posted = false;

    var check = function () {
      if (posted) return;
      var href = String(window.location.href || '').toLowerCase();
      var onInterstitial =
        href.indexOf('/huc/view') !== -1 ||
        href.indexOf('/smart-wagon') !== -1 ||
        href.indexOf('/handle-buy-box') !== -1 ||
        href.indexOf('/cart/add') !== -1;
      var currentCount = readCartCount();
      var countWentUp = baselineCount !== null && currentCount !== null && currentCount > baselineCount;
      var bannerAppeared = !startedWithBanner && hasAddedBanner();
      if (onInterstitial || countWentUp || bannerAppeared) {
        posted = true;
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(JSON.stringify({
            type: 'MANUAL_ADD_DETECTED',
            reason: onInterstitial ? 'interstitial' : (countWentUp ? 'cart_count' : 'banner'),
            url: String(window.location.href || '')
          }));
        }
        clearInterval(timer);
      }
    };

    var timer = setInterval(check, 600);
    setTimeout(function () {
      clearInterval(timer);
      window.__famlyCartObserverActive = false;
    }, 90000);
  } catch (e) {}
})();
true;
`;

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
