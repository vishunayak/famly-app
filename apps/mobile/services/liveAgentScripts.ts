import type { CatalogPlatformKey } from './catalogApi';
import type { AmazonSubStoreScope } from './storeSession';

/**
 * Step 1: Checks login state + active delivery PIN on the store page,
 * and on Amazon automatically attempts to open the location picker, select a
 * matching saved address for `targetPin`, or enter `targetPin` & tap Apply.
 *
 * Strictly read/navigation only inside the user's own session:
 *  - Never bypasses login, OTP, or CAPTCHA (pauses politely for the user).
 *  - Never reads passwords, payment fields, or cookies.
 */
export function buildAgentSessionPinScript(
  platform: CatalogPlatformKey,
  targetPin: string
): string {
  const safePlatform = JSON.stringify(platform);
  const safePin = JSON.stringify(String(targetPin || '').trim());

  return `
  (function() {
    try {
      var platform = ${safePlatform};
      var targetPin = ${safePin};
      var url = String(window.location.href || '');
      var lowerUrl = url.toLowerCase();
      var rawText = (document.body && document.body.innerText ? document.body.innerText : '');
      var lowerText = rawText.toLowerCase();

      function send(payload) {
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(JSON.stringify(payload));
        }
      }

      // 1. Polite pause on CAPTCHA / OTP / Sign-In screens
      var hasCaptcha = /enter the characters you see|verify you are human|security check|robot check|captcha/i.test(rawText);
      if (hasCaptcha) {
        send({ type: 'AGENT_NEEDS_USER', reason: 'captcha', message: 'Security check required — complete it to continue.', url: url });
        return;
      }

      var isSignInPage = /\\/ap\\/signin|\\/login|\\/signin/.test(lowerUrl) ||
        (/sign in to your account|enter mobile number to continue|enter otp/.test(lowerText) && rawText.length < 1800);
      if (isSignInPage) {
        send({ type: 'AGENT_NEEDS_USER', reason: 'login', message: 'Sign in once so your saved addresses & prices load smoothly.', url: url });
        return;
      }

      if (platform === 'amazon_now' || platform === 'amazon_pharmacy') {
        var greetingEl = document.querySelector('#nav-greeting-name, #nav-link-accountList-nav-line-1, .nav-greeting');
        var greetingTxt = greetingEl ? (greetingEl.innerText || '').trim().toLowerCase() : '';
        var loggedIn = greetingTxt.length > 0 && greetingTxt.indexOf('sign in') === -1 && greetingTxt.indexOf('hello, sign') === -1;

        function readActivePin() {
          var locEls = document.querySelectorAll('#glow-ingress-line2, #glow-ingress-block, .nav-location-slot, #contextualIngressPtLabel_deliveryShortLine, [data-action="glow-contextual-ingress"]');
          for (var i = 0; i < locEls.length; i++) {
            var t = (locEls[i].innerText || '').trim();
            var m = t.match(/\\b([1-9]\\d{5})\\b/);
            if (m) return { pin: m[1], label: t.replace(/\\s+/g, ' ').slice(0, 60) };
          }
          return { pin: null, label: null };
        }

        function setNativeValue(el, value) {
          var setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value');
          if (setter && setter.set) setter.set.call(el, value);
          else el.value = value;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
        }

        var current = readActivePin();
        if (current.pin === targetPin) {
          send({ type: 'AGENT_LOCATION_READY', loggedIn: loggedIn, activePin: current.pin, label: current.label, url: url });
          return;
        }

        // Attempt automated switch inside Amazon's location popover/modal
        function trySelectInsideModal() {
          // A. Saved address card containing target PIN
          var rows = document.querySelectorAll('#GLUXAddressList li, #GLUXAddressList [role="button"], .a-popover-content label, .a-popover-content [data-action*="select-address"], .glow-toaster-address-item, #glow-destination-type-list li, [id*="address-list"] li, [id*="address-list"] a');
          for (var r = 0; r < rows.length; r++) {
            var rowTxt = (rows[r].innerText || '');
            if (rowTxt.indexOf(targetPin) !== -1) {
              rows[r].click();
              send({ type: 'AGENT_STATUS', message: 'Selected saved address for PIN ' + targetPin + '…' });
              setTimeout(function() {
                var doneBtn = document.querySelector('button[name="glowDoneButton"], #GLUXConfirmClose, .a-popover-footer .a-button-input, input[aria-labelledby*="GLUXConfirmClose"]');
                if (doneBtn) doneBtn.click();
              }, 600);
              return true;
            }
          }

          // B. Postal / PIN input box inside popover
          var pinInput = document.querySelector('#GLUXZipUpdateInput, input[name="zipCode"], input[id*="ZipUpdate"], input[placeholder*="pincode" i], input[aria-label*="pincode" i]');
          if (pinInput) {
            setNativeValue(pinInput, targetPin);
            var applyBtn = document.querySelector('#GLUXZipUpdate input, #GLUXZipUpdate button, #GLUXZipUpdate, [data-action="GLUXPostalUpdateAction"] input, [data-action="GLUXPostalUpdateAction"] button');
            if (!applyBtn) {
              var allBtns = document.querySelectorAll('button, input[type="submit"], span.a-button-text');
              for (var b = 0; b < allBtns.length; b++) {
                var bt = (allBtns[b].innerText || allBtns[b].value || '').trim().toLowerCase();
                if (bt === 'apply' || bt === 'done' || bt === 'submit') {
                  applyBtn = allBtns[b];
                  break;
                }
              }
            }
            if (applyBtn) {
              send({ type: 'AGENT_STATUS', message: 'Applying PIN ' + targetPin + ' on Amazon…' });
              applyBtn.click();
              setTimeout(function() {
                var confirmBtn = document.querySelector('#GLUXConfirmClose, button[name="glowDoneButton"], .a-popover-footer .a-button-input');
                if (confirmBtn) confirmBtn.click();
                setTimeout(function() {
                  var updated = readActivePin();
                  if (updated.pin === targetPin) {
                    send({ type: 'AGENT_LOCATION_READY', loggedIn: loggedIn, activePin: updated.pin, label: updated.label, url: window.location.href });
                  } else {
                    send({
                      type: 'AGENT_NEEDS_USER',
                      reason: 'address',
                      loggedIn: loggedIn,
                      activePin: updated.pin,
                      message: 'Confirm delivery address ' + targetPin + ' on Amazon, then tap Resume.',
                      url: window.location.href
                    });
                  }
                }, 1400);
              }, 800);
              return true;
            }
          }
          return false;
        }

        // First check if popover is already open
        if (trySelectInsideModal()) return;

        // Otherwise click location trigger to open address sheet
        var trigger = document.querySelector('#glow-ingress-block, #nav-global-location-popover-link, #nav-global-location-slot a, [data-action="glow-contextual-ingress"], #contextualIngressPtPin');
        if (trigger) {
          send({ type: 'AGENT_STATUS', message: 'Opening Amazon address switcher for PIN ' + targetPin + '…' });
          trigger.click();
          var tries = 0;
          var timer = setInterval(function() {
            tries++;
            if (trySelectInsideModal()) {
              clearInterval(timer);
              return;
            }
            if (tries >= 8) {
              clearInterval(timer);
              var updated = readActivePin();
              if (updated.pin === targetPin) {
                send({ type: 'AGENT_LOCATION_READY', loggedIn: loggedIn, activePin: updated.pin, label: updated.label, url: window.location.href });
              } else {
                send({
                  type: 'AGENT_NEEDS_USER',
                  reason: 'address',
                  loggedIn: loggedIn,
                  activePin: updated.pin,
                  message: 'Pick your saved address for PIN ' + targetPin + ' in Amazon below, then tap Resume.',
                  url: window.location.href
                });
              }
            }
          }, 500);
          return;
        }

        // No location trigger rendered on this mobile web page — let agent still search
        send({ type: 'AGENT_LOCATION_READY', loggedIn: loggedIn, activePin: current.pin, label: current.label, skippedPinSwitch: true, url: url });
        return;
      }

      // Tata 1mg: detect active city/PIN and proceed calmly
      var mgLoc = document.querySelector('[class*="city" i], [class*="location" i], [data-testid*="location" i]');
      var mgText = mgLoc ? (mgLoc.innerText || '').trim().replace(/\\s+/g, ' ').slice(0, 50) : null;
      var mgPinMatch = (mgText || '').match(/\\b([1-9]\\d{5})\\b/);
      send({
        type: 'AGENT_LOCATION_READY',
        loggedIn: !/login|sign up/.test(lowerText.slice(0, 400)),
        activePin: mgPinMatch ? mgPinMatch[1] : null,
        label: mgText,
        url: url
      });
    } catch (e) {
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'AGENT_LOCATION_READY', loggedIn: false, activePin: null, url: String(window.location.href || '') }));
      }
    }
  })();
  true;
  `;
}

/**
 * Step 2: Patient polling search reader (polls every 500ms up to 6s so SPA/AJAX cards settle).
 * Never uses a blind full-page ₹ fallback, skips sponsored ads, filters non-produce junk and
 * single-salt combo drugs, and emits `TRY_FALLBACK_SCOPE` when Amazon Now mobile web lacks items
 * so the Agent smoothly tries Amazon Fresh -> Standard Amazon instead of wrongly saying "not available".
 */
export function buildAgentSearchReaderScript(params: {
  platform: CatalogPlatformKey;
  query: string;
  expectedSalt?: string | null;
  amazonScope?: AmazonSubStoreScope;
}): string {
  const safePlatform = JSON.stringify(params.platform);
  const safeQuery = JSON.stringify(params.query.toLowerCase());
  const safeSalt = JSON.stringify((params.expectedSalt || '').toLowerCase());
  const safeScope = JSON.stringify(params.amazonScope || 'nowstore');

  return `
  (function() {
    var platform = ${safePlatform};
    var query = ${safeQuery};
    var expectedSalt = ${safeSalt};
    var amazonScope = ${safeScope};
    var attempts = 0;
    var maxAttempts = 12; // 12 * 500ms = 6s patient wait

    function send(payload) {
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(JSON.stringify(payload));
      }
    }

    function parsePriceNum(txt) {
      if (!txt) return null;
      var m = String(txt).match(/₹\\s?(\\d{1,5}(?:,\\d{3})*(?:\\.\\d{1,2})?)/);
      if (!m) return null;
      var n = Math.round(Number(m[1].replace(/,/g, '')));
      return n > 0 ? n : null;
    }

    function extractPack(title, containerText) {
      var sources = [String(title || ''), String(containerText || '')];
      // 1. Explicit container counts FIRST ("strip of 15", "pack of 2", "box of 50") — avoids matching "Telma 40 Tablet" as "40 Tablet"!
      for (var s = 0; s < sources.length; s++) {
        var explicit = sources[s].match(/\\b((?:strip|pack|box|jar|cup|tub|pouch|bottle|sachet)\\s+of\\s+\\d+(?:\\s*(?:tablets?|tabs?|capsules?|caps?|strips?|g|gm|gms|kg|ml|l|ltr))?)\\b/i);
        if (explicit) return explicit[1].trim();
      }
      // 2. Weight/volume packs (e.g. "250g", "400 g", "1 kg", "500ml", "1 L")
      for (var s2 = 0; s2 < sources.length; s2++) {
        var w = sources[s2].match(/\\b(\\d+(?:\\.\\d+)?\\s*(?:kg|g|gm|gms|ml|l|ltr|litres?|liters?|bunch))\\b/i);
        if (w) return w[1].trim();
      }
      // 3. Fallback pack count (only if NOT matching a single-salt strength like "40" in "Telmisartan 40mg")
      var saltNums = (expectedSalt.match(/\\d+/g) || []);
      for (var s3 = 0; s3 < sources.length; s3++) {
        var cnt = sources[s3].match(/\\b(\\d+)\\s*(?:strips?|tablets?|tabs?|capsules?|caps?)\\b/i);
        if (cnt && saltNums.indexOf(cnt[1]) === -1) {
          return cnt[0].trim();
        }
      }
      return null;
    }

    function isAbsurdBulkPack(packLabel) {
      if (!packLabel) return false;
      var m = String(packLabel).toLowerCase().match(/(\\d+(?:\\.\\d+)?)\\s*(kg|l|ltr|litres?|liters?)\\b/);
      if (!m) return false;
      var val = Number(m[1]);
      var unit = m[2];
      // Skip commercial/catering packs (> 10kg atta or > 5L dairy/liquid) unless query asks for bulk
      if (unit === 'kg' && val > 10 && !/\\b(15|20|25|50)\\s*kg\\b/.test(query)) return true;
      if (unit !== 'kg' && val > 5 && !/\\b(10|15|20|25)\\s*l\\b/.test(query)) return true;
      return false;
    }

    var STOP_TOKENS = {
      normal: 1, regular: 1, fresh: 1, plain: 1, simple: 1, good: 1, best: 1,
      small: 1, big: 1, pack: 1, pure: 1, desi: 1, wali: 1, wala: 1, the: 1, and: 1, aur: 1, for: 1
    };
    var queryTokens = query
      .replace(/[()]/g, ' ')
      .split(/\\s+/)
      .filter(function(t) { return t.length >= 2 && !STOP_TOKENS[t]; });
    var isFreshProduce = /\\b(palak|spinach|methi|coriander|dhaniya|pudina|lettuce|mint)\\b/.test(query);
    var isDairy = /\\b(dahi|curd|milk|doodh|paneer)\\b/.test(query);
    var isSingleSaltMed = expectedSalt.length > 0 && expectedSalt.indexOf('+') === -1;

    function scoreTitleMatch(title) {
      var tl = (title || '').toLowerCase();
      if (!tl) return 0;
      if (isSingleSaltMed && /\\b(plus|amlo|hct|ch|mt|h|combo)\\b/.test(tl) && query.indexOf('plus') === -1) {
        return 0;
      }
      if (isFreshProduce && /\\b(seed|seeds|powder|capsule|tablet|juice|soup|pasta|noodle|chips|masala|pickle|oil|tea|flour|atta|mix|frozen|dried|extract|canned|sauce)\\b/.test(tl)) {
        return 0;
      }
      if (isDairy && /\\b(masala|raita|chips|powder|starter|culture|maker|pot|matka|bowl|spoon|mix|body|face|soap|cream)\\b/.test(tl)) {
        return 0;
      }
      if (queryTokens.length === 0) return 100;
      var hits = 0;
      for (var k = 0; k < queryTokens.length; k++) {
        var tok = queryTokens[k];
        if (tl.indexOf(tok) !== -1) hits++;
        else if (tok === 'dahi' && tl.indexOf('curd') !== -1) hits++;
        else if (tok === 'curd' && tl.indexOf('dahi') !== -1) hits++;
        else if (tok === 'palak' && tl.indexOf('spinach') !== -1) hits++;
        else if (tok === 'spinach' && tl.indexOf('palak') !== -1) hits++;
        else if (tok === 'aata' && tl.indexOf('atta') !== -1) hits++;
        else if (tok === 'atta' && tl.indexOf('aata') !== -1) hits++;
      }
      // Require meaningful coverage — never match generic "atta" while dropping "khapli"/"multigrain"!
      var minHits = queryTokens.length === 1 ? 1 : (queryTokens.length === 2 ? 2 : Math.ceil(queryTokens.length * 0.6));
      if (hits < minHits) {
        // Soft fallback: still allow 1-token match for pure 2-token Hindi/English queries only if no stronger hit exists
        if (queryTokens.length === 2 && hits === 1) return 35;
        return 0;
      }
      return Math.round((hits / queryTokens.length) * 100);
    }

    function titleMatches(title) {
      return scoreTitleMatch(title) >= 50;
    }

    function isComboText(txt) {
      return /\\b(combo|pack of [2-9]|pack of \\d{2}|twin pack|value pack|buy 1 get 1|assorted)\\b/i.test(String(txt || ''));
    }

    function isOversizedPack(packLabel) {
      if (!packLabel) return false;
      var queryHasBulk = /\\b([3-9]|1[0-9]|2[0-9]|50)\\s*(?:kg|l|ltr|litres?|liters?)\\b/i.test(query);
      if (queryHasBulk) return false;
      var m = String(packLabel).toLowerCase().match(/(\\d+(?:\\.\\d+)?)\\s*(kg|l|ltr|litres?|liters?)\\b/);
      if (!m) return false;
      var val = Number(m[1]);
      return val >= 4;
    }

    function readActiveAmazonPin() {
      var el = document.querySelector('#glow-ingress-line2, #glow-ingress-block');
      if (!el) return null;
      var m = (el.innerText || '').match(/\\b([1-9]\\d{5})\\b/);
      return m ? m[1] : null;
    }

    function scanOnce() {
      try {
        var url = String(window.location.href || '');
        var rawText = (document.body && document.body.innerText ? document.body.innerText : '');
        var lower = rawText.toLowerCase();

        if (/enter the characters you see|verify you are human|security check|robot check|captcha/i.test(rawText)) {
          send({ type: 'AGENT_NEEDS_USER', reason: 'captcha', message: 'Complete the security check to continue.', url: url });
          return true;
        }
        if (/\\/ap\\/signin|\\/login/.test(url.toLowerCase()) || (/sign in to continue|enter mobile number|enter otp/.test(lower) && rawText.length < 1800)) {
          send({ type: 'AGENT_NEEDS_USER', reason: 'login', message: 'Sign in once to read live prices.', url: url });
          return true;
        }

        // Amazon search cards (skip Sponsored ads, score & compare up to 12 matches instead of picking card #1!)
        if (platform === 'amazon_now' || platform === 'amazon_pharmacy') {
          var cards = document.querySelectorAll('[data-component-type="s-search-result"], .s-result-item[data-asin]');
          var bestCandidates = [];
          var userWantsCombo = isComboText(query);

          for (var c = 0; c < cards.length; c++) {
            var card = cards[c];
            var asin = card.getAttribute('data-asin') || '';
            if (!asin || /AdHolder|sp-sponsored/i.test(card.className || '')) continue;
            var cardText = (card.innerText || '');
            if (/^\\s*sponsored\\b/i.test(cardText)) continue;
            var h2 = card.querySelector('h2, .s-title-instructions-style span');
            var cTitle = h2 ? h2.innerText.trim() : '';
            var matchScore = scoreTitleMatch(cTitle);
            if (matchScore <= 0) continue;

            // Read ONLY structured selling-price nodes (never blind full-card regex that hits cashback/delivery text)
            var pOffscreen = card.querySelector('.a-price:not(.a-text-price) .a-offscreen');
            var pWhole = card.querySelector('.a-price:not(.a-text-price) .a-price-whole');
            var mrpEl = card.querySelector('.a-text-price .a-offscreen');
            var cPrice = pOffscreen ? parsePriceNum(pOffscreen.textContent || pOffscreen.innerText) : null;
            if (!cPrice && pWhole) {
              var cPriceRaw = String(pWhole.innerText || pWhole.textContent || '').replace(/[^0-9]/g, '');
              cPrice = cPriceRaw ? Number(cPriceRaw) : null;
            }
            if (!cPrice || cPrice <= 0) continue;

            var cPack = extractPack(cTitle, cardText);
            if (isAbsurdBulkPack(cPack)) continue;

            var cLower = cardText.toLowerCase();
            var oos = /currently unavailable|out of stock/.test(cLower);
            var onlyMatch = cLower.match(/only\\s+(\\d{1,2})\\s+left/);
            var maxMatch = cLower.match(/limit(?:ed)?\\s+(?:to\\s+)?(\\d{1,2})/);
            var linkEl = card.querySelector('h2 a, a.a-link-normal[href*="/dp/"], a.a-link-normal');
            var href = linkEl && linkEl.getAttribute('href') ? linkEl.getAttribute('href') : '';
            var fullUrl = href.indexOf('http') === 0 ? href : (href ? 'https://www.amazon.in' + href : url);

            var rank =
              matchScore +
              (oos ? -40 : 20) +
              (!userWantsCombo && isComboText(cTitle) ? -30 : 0) +
              (isOversizedPack(cPack) ? -25 : 10);

            bestCandidates.push({
              rank: rank,
              matchScore: matchScore,
              price: Math.round(cPrice),
              mrpPrice: parsePriceNum(mrpEl ? (mrpEl.textContent || mrpEl.innerText) : '') || Math.round(cPrice),
              title: cTitle.slice(0, 90),
              pack: cPack,
              oos: oos,
              availableQty: oos ? 0 : (onlyMatch ? Number(onlyMatch[1]) : null),
              maxOrderQty: maxMatch ? Number(maxMatch[1]) : null,
              url: fullUrl
            });
          }

          if (bestCandidates.length > 0) {
            // Prefer strong variant matches (>= 50) over weak 1-token matches
            var strong = bestCandidates.filter(function(item) { return item.matchScore >= 50; });
            var pool = strong.length > 0 ? strong : bestCandidates;
            pool.sort(function(a, b) {
              // 1) Higher rank tier (in-stock + standard pack + exact tokens)
              if (Math.abs(b.rank - a.rank) >= 15) return b.rank - a.rank;
              // 2) Lowest real price within comparable matches!
              return a.price - b.price;
            });
            var winner = pool[0];
            send({
              type: 'AGENT_RESULT',
              status: winner.oos ? 'out_of_stock' : 'captured',
              matchedTitle: winner.title,
              matchedPack: winner.pack,
              price: winner.price,
              mrpPrice: winner.mrpPrice,
              inStock: !winner.oos,
              availableQty: winner.availableQty,
              maxOrderQty: winner.maxOrderQty,
              amazonScope: amazonScope,
              activePin: readActiveAmazonPin(),
              url: winner.url
            });
            return true;
          }

          // If Amazon Now mobile web shows unavailable/empty after brief wait, try Fresh -> Standard!
          var saysNoNow = /not available at your location|we don't deliver|no results for|0 results|currently unavailable in your area/.test(lower);
          if ((saysNoNow && attempts >= 2) || attempts >= maxAttempts) {
            if (platform === 'amazon_now' && amazonScope !== 'standard') {
              send({
                type: 'AGENT_TRY_FALLBACK_SCOPE',
                fromScope: amazonScope,
                activePin: readActiveAmazonPin(),
                url: url
              });
              return true;
            }
          }
        }

        // Tata 1mg JSON-LD + drug/OTC card extraction
        if (platform === 'tata1mg') {
          var ldScripts = document.querySelectorAll('script[type="application/ld+json"]');
          for (var i = 0; i < ldScripts.length; i++) {
            try {
              var parsed = JSON.parse(ldScripts[i].textContent || '{}');
              var arr = Array.isArray(parsed) ? parsed : (parsed['@graph'] || [parsed]);
              for (var j = 0; j < arr.length; j++) {
                var node = arr[j];
                if (!node || !node.name || !titleMatches(node.name)) continue;
                var offers = node.offers;
                var priceVal = offers ? Number(Array.isArray(offers) ? offers[0].price : offers.price) : NaN;
                if (!isNaN(priceVal) && priceVal > 0) {
                  var availStr = offers ? String(Array.isArray(offers) ? offers[0].availability : offers.availability || '') : '';
                  send({
                    type: 'AGENT_RESULT',
                    status: /outofstock/i.test(availStr) ? 'out_of_stock' : 'captured',
                    matchedTitle: String(node.name).slice(0, 90),
                    matchedPack: extractPack(node.name, ''),
                    price: Math.round(priceVal),
                    mrpPrice: Math.round(priceVal),
                    inStock: !/outofstock/i.test(availStr),
                    availableQty: null,
                    maxOrderQty: null,
                    url: (offers && offers.url && /^https:/i.test(offers.url)) ? offers.url : url
                  });
                  return true;
                }
              }
            } catch (e) {}
          }

          var links = document.querySelectorAll('a[href*="/drugs/"], a[href*="/otc/"]');
          for (var l = 0; l < links.length; l++) {
            var a = links[l];
            var txt = (a.innerText || '').trim();
            if (txt.length < 4) continue;
            var firstLine = txt.split('\\n')[0].trim();
            if (!titleMatches(firstLine)) continue;
            var containerTxt = a.parentElement ? a.parentElement.innerText : txt;
            var priceFound = parsePriceNum(txt) || parsePriceNum(containerTxt);
            if (!priceFound) continue;
            var cLow = containerTxt.toLowerCase();
            var oos1 = /out of stock|sold out|currently unavailable/.test(cLow);
            var href1 = a.getAttribute('href') || '';
            var full1 = href1.indexOf('http') === 0 ? href1 : (href1 ? 'https://www.1mg.com' + href1 : url);
            send({
              type: 'AGENT_RESULT',
              status: oos1 ? 'out_of_stock' : 'captured',
              matchedTitle: firstLine.slice(0, 90),
              matchedPack: extractPack(firstLine, containerTxt),
              price: priceFound,
              mrpPrice: priceFound,
              inStock: !oos1,
              availableQty: oos1 ? 0 : null,
              maxOrderQty: null,
              url: full1
            });
            return true;
          }
        }

        if (attempts >= maxAttempts) {
          send({ type: 'AGENT_NO_MATCH', url: url });
          return true;
        }
        return false;
      } catch (e) {
        return false;
      }
    }

    if (scanOnce()) return;
    var pollTimer = setInterval(function() {
      attempts++;
      if (scanOnce() || attempts > maxAttempts) {
        clearInterval(pollTimer);
      }
    }, 500);
  })();
  true;
  `;
}
