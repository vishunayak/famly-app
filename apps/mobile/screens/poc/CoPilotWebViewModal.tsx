import React, { useEffect, useRef, useState } from 'react';
import { APP_CONFIG } from '../../services/apiClient';
import {
  ActivityIndicator,
  Animated,
  AppState,
  Linking,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { PlatformWebView, WebView } from './PlatformWebView';
import type {
  WebViewMessageEvent,
  ShouldStartLoadRequest,
} from 'react-native-webview/lib/WebViewTypes';
import { COLORS, RADIUS, SHADOWS, SPACING } from '../../theme/colors';
import {
  buildAutoAddScript,
  buildManualAddObserverScript,
  buildOrderConfirmScript,
} from './autoAddScript';
import {
  AMAZON_PHARMACY_STOREFRONT_URL,
  CoPilotStatus,
  extractAmazonAsin,
  isOrderThankYouUrl,
  isSingleProductUrl,
  openLiveUrl,
  OrderConfirmSource,
  PoCFixtureItem,
  PoCPlatformConfig,
  PoCPlatformKey,
  UPI_INTENT_SCHEMES,
} from './types';

interface LinkedRxInfo {
  title: string;
  doctor: string;
  fileName: string;
  date: string;
}

interface CoPilotWebViewModalProps {
  visible: boolean;
  platformConfig: PoCPlatformConfig;
  selectedItems: PoCFixtureItem[];
  quantities: Record<string, number>;
  itemUrls: Record<string, string>;
  cartUrl: string;
  pinCode: string;
  linkedRx?: LinkedRxInfo | null;
  onUpdateItemUrl: (itemId: string, newUrl: string) => void;
  onClose: () => void;
  onSwitchPlatform: (next: PoCPlatformKey) => void;
  onUrlLoaded: (platform: PoCPlatformKey, url: string) => void;
  onAutoAddAttempt: (
    platform: PoCPlatformKey,
    matched: boolean,
    detail: string
  ) => void;
  onManualMarkAdded: (platform: PoCPlatformKey, itemLabel: string) => void;
  onUpiIntent: (platform: PoCPlatformKey, schemePrefix: string) => void;
  onGoToCart: (platform: PoCPlatformKey, elapsedSeconds: number) => void;
  onOrderConfirmed: (
    platform: PoCPlatformKey,
    source: OrderConfirmSource,
    orderId: string | null,
    elapsedSeconds: number
  ) => void;
}

const formatElapsed = (sec: number): string => {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

const extractUpiScheme = (url: string): string | null => {
  const lower = (url || '').trim().toLowerCase();
  for (const scheme of UPI_INTENT_SCHEMES) {
    if (lower.startsWith(scheme)) {
      return scheme;
    }
  }
  return null;
};

export const CoPilotWebViewModal: React.FC<CoPilotWebViewModalProps> = ({
  visible,
  platformConfig,
  selectedItems,
  quantities,
  itemUrls,
  cartUrl,
  pinCode,
  linkedRx,
  onUpdateItemUrl,
  onClose,
  onSwitchPlatform,
  onUrlLoaded,
  onAutoAddAttempt,
  onManualMarkAdded,
  onUpiIntent,
  onGoToCart,
  onOrderConfirmed,
}) => {
  const webViewRef = useRef<WebView | null>(null);
  const autoAddTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoAddStartedAtRef = useRef<number>(0);
  const redirectTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const awaitingUpiReturnRef = useRef(false);
  const appStateRef = useRef(AppState.currentState);
  const progressAnim = useRef(new Animated.Value(0)).current;

  const [itemIndex, setItemIndex] = useState(0);
  const [addedIds, setAddedIds] = useState<string[]>([]);
  const [inCartView, setInCartView] = useState(false);
  const [currentUrl, setCurrentUrl] = useState('');
  const [status, setStatus] = useState<CoPilotStatus>('Loading');
  const [lastLog, setLastLog] = useState<string>('Ready to load live product page.');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [isAutoAdding, setIsAutoAdding] = useState(false);
  const [priceMismatch, setPriceMismatch] = useState<{
    detectedPrice: number | null;
    expectedPrice: number;
    reason: string;
    pageTitle?: string;
    matchScore?: number;
    blockedKeywords?: string[];
    matchChecks?: Array<{ key: string; label: string; ok: boolean }>;
  } | null>(null);
  const [guardNotice, setGuardNotice] = useState<{
    tone: 'amber' | 'info' | 'coral';
    icon: keyof typeof Ionicons.glyphMap;
    title: string;
    body: string;
  } | null>(null);
  const [showUpiReturnPrompt, setShowUpiReturnPrompt] = useState(false);
  const [orderConfirmedState, setOrderConfirmedState] = useState<{
    orderId: string | null;
    source: OrderConfirmSource;
    countdown: number | null;
  } | null>(null);

  const items = selectedItems.length > 0 ? selectedItems : platformConfig.items;
  const activeItem = items[Math.min(itemIndex, items.length - 1)];
  const isAmazon = platformConfig.key === 'amazon_pharmacy';
  const otherPlatform: PoCPlatformKey = isAmazon ? 'tata_1mg' : 'amazon_pharmacy';
  const otherPlatformLabel = otherPlatform === 'tata_1mg' ? 'Tata 1mg' : 'Amazon';
  const allItemsAdded =
    items.length > 0 && items.every((item) => addedIds.includes(item.id));
  const isActiveAdded = addedIds.includes(activeItem.id);
  const basketProgressPct =
    items.length > 0 ? Math.round((addedIds.length / items.length) * 100) : 0;
  const [autoRunOnLoad, setAutoRunOnLoad] = useState(true);
  const autoAdvanceTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoTriggeredForUrlRef = useRef<string | null>(null);
  const autoAddedItemIdsRef = useRef<Set<string>>(new Set());
  const isAutoAddingRef = useRef(false);
  const unitsAddedByItemRef = useRef<Record<string, number>>({});
  const confirmCheckedForUrlRef = useRef<string | null>(null);
  const [webViewNonce, setWebViewNonce] = useState(0);

  const clearRedirectTimer = () => {
    if (redirectTimerRef.current) {
      clearInterval(redirectTimerRef.current);
      redirectTimerRef.current = null;
    }
  };

  const triggerOrderConfirmed = (
    source: OrderConfirmSource,
    orderId: string | null = null
  ) => {
    setShowUpiReturnPrompt(false);
    awaitingUpiReturnRef.current = false;
    setIsAutoAdding(false);
    setStatus('Added');
    onOrderConfirmed(platformConfig.key, source, orderId, elapsedSec);

    clearRedirectTimer();
    setOrderConfirmedState({ orderId, source, countdown: 3 });
    redirectTimerRef.current = setInterval(() => {
      setOrderConfirmedState((prev) => {
        if (!prev || prev.countdown === null) return prev;
        if (prev.countdown <= 1) {
          clearRedirectTimer();
          setTimeout(() => onClose(), 0);
          return { ...prev, countdown: 0 };
        }
        return { ...prev, countdown: prev.countdown - 1 };
      });
    }, 1000);
  };

  // Animate progress shimmer while auto-adding to visually lock user from double-tapping
  useEffect(() => {
    if (!isAutoAdding) {
      progressAnim.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(progressAnim, {
          toValue: 1,
          duration: 1100,
          useNativeDriver: false,
        }),
        Animated.timing(progressAnim, {
          toValue: 0.15,
          duration: 450,
          useNativeDriver: false,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [isAutoAdding, progressAnim]);

  // Layer 3: Detect return from external UPI app (GPay / PhonePe / Paytm)
  useEffect(() => {
    if (!visible) return;
    const sub = AppState.addEventListener('change', (nextState) => {
      const wasAway =
        appStateRef.current === 'background' ||
        appStateRef.current === 'inactive';
      appStateRef.current = nextState;
      if (wasAway && nextState === 'active' && awaitingUpiReturnRef.current) {
        setShowUpiReturnPrompt(true);
        setLastLog('Returned from UPI app — confirm if your payment succeeded.');
      }
    });
    return () => sub.remove();
  }, [visible]);

  // Reset per launch / platform switch
  useEffect(() => {
    if (!visible) {
      if (autoAddTimeoutRef.current) {
        clearTimeout(autoAddTimeoutRef.current);
        autoAddTimeoutRef.current = null;
      }
      if (autoAdvanceTimeoutRef.current) {
        clearTimeout(autoAdvanceTimeoutRef.current);
        autoAdvanceTimeoutRef.current = null;
      }
      clearRedirectTimer();
      awaitingUpiReturnRef.current = false;
      return;
    }
    const firstUrl = itemUrls[items[0].id] || items[0].defaultUrl;
    setItemIndex(0);
    setAddedIds([]);
    setInCartView(false);
    setIsAutoAdding(false);
    setPriceMismatch(null);
    setGuardNotice(null);
    setShowUpiReturnPrompt(false);
    setOrderConfirmedState(null);
    autoTriggeredForUrlRef.current = null;
    autoAddedItemIdsRef.current = new Set();
    isAutoAddingRef.current = false;
    unitsAddedByItemRef.current = {};
    setWebViewNonce(0);
    confirmCheckedForUrlRef.current = null;
    awaitingUpiReturnRef.current = false;
    clearRedirectTimer();
    setCurrentUrl(firstUrl);
    setStatus(Platform.OS === 'web' ? 'Ready to Add' : 'Loading');
    setSwitcherOpen(false);
    setLastLog(
      Platform.OS === 'web'
        ? isAmazon
          ? 'Open each product page below, tap Amazon\'s real Add to cart, then Mark Added.'
          : 'Open each medicine below, tap Tata 1mg\'s Add to Cart, then Mark Added.'
        : `Loading Item 1 of ${items.length}...`
    );
    setElapsedSec(0);
    onUrlLoaded(platformConfig.key, firstUrl);
  }, [visible, platformConfig.key]);

  // Live timer for totalSecondsToCart
  useEffect(() => {
    if (!visible) return;
    const timer = setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [visible, platformConfig.key]);

  const navigateToItem = (idx: number, openWindowOnWeb = false) => {
    const safeIdx = Math.max(0, Math.min(items.length - 1, idx));
    const item = items[safeIdx];
    const targetUrl = itemUrls[item.id] || item.defaultUrl;
    setItemIndex(safeIdx);
    setInCartView(false);
    setPriceMismatch(null);
    setGuardNotice(null);
    setCurrentUrl(targetUrl);
    setStatus(
      addedIds.includes(item.id)
        ? 'Added'
        : Platform.OS === 'web'
        ? 'Ready to Add'
        : 'Loading'
    );
    setLastLog(`Active: Item ${safeIdx + 1} (${item.shortLabel})`);
    onUrlLoaded(platformConfig.key, targetUrl);
    if (Platform.OS === 'web' && openWindowOnWeb) {
      openLiveUrl(targetUrl, platformConfig.windowName);
    }
  };

  const handleGoToCart = () => {
    setInCartView(true);
    setCurrentUrl(cartUrl);
    setStatus(Platform.OS === 'web' ? 'Ready to Add' : 'Loading');
    setLastLog(`Opened cart (${elapsedSec}s elapsed).`);
    onUrlLoaded(platformConfig.key, cartUrl);
    onGoToCart(platformConfig.key, elapsedSec);
    if (Platform.OS === 'web') {
      openLiveUrl(cartUrl, platformConfig.windowName);
    }
  };

  const handleTryAutoAdd = (overrideUrl?: string, bypassPriceGuard = false) => {
    if (isAutoAdding) return;

    // Strict anti-multi-add guard: never auto-add an item already auto-added once
    if (autoAddedItemIdsRef.current.has(activeItem.id) || addedIds.includes(activeItem.id)) {
      setStatus('Added');
      setGuardNotice({
        tone: 'info',
        icon: 'shield-checkmark',
        title: 'Already Added — Duplicate Blocked',
        body: `${activeItem.shortLabel} was already added once in this session. Tap Next or Go to Cart.`,
      });
      setLastLog(`${activeItem.shortLabel} already added — tap Next instead of adding again.`);
      return;
    }

    if (Platform.OS === 'web') {
      const targetUrl = itemUrls[activeItem.id] || activeItem.defaultUrl;
      openLiveUrl(targetUrl, platformConfig.windowName);
      setStatus('Manual Tap Needed');
      setGuardNotice({
        tone: 'info',
        icon: 'open-outline',
        title: 'Opened in Browser Tab',
        body: `Tap the store's own "Add to cart" button in that tab, then tap Mark Added & Next here.`,
      });
      setLastLog(
        `Opened ${activeItem.shortLabel}. Tap the store's own "Add to cart" button in that tab, then Mark Added & Next.`
      );
      onAutoAddAttempt(platformConfig.key, false, 'web_companion_window');
      return;
    }

    // Strict PDP gate on native: refuse to auto-click on search results pages
    const checkUrl = overrideUrl || currentUrl;
    if (!isSingleProductUrl(platformConfig.key, checkUrl)) {
      setStatus('Manual Tap Needed');
      setGuardNotice({
        tone: 'amber',
        icon: 'hand-left',
        title: 'Auto-Add Paused (Search Page)',
        body: `Tap the exact single product you want above so ${APP_CONFIG.appName} does not add wrong or multiple items.`,
      });
      setLastLog(
        `Search results open — tap the exact product you want first, then ${APP_CONFIG.appName} will highlight/add just that 1 item.`
      );
      return;
    }

    if (!webViewRef.current) return;
    if (autoAddTimeoutRef.current) clearTimeout(autoAddTimeoutRef.current);

    setPriceMismatch(null);
    setGuardNotice(null);
    isAutoAddingRef.current = true;
    setIsAutoAdding(true);
    autoAddStartedAtRef.current = Date.now();
    const targetQty = Math.max(1, quantities[activeItem.id] || 1);
    const alreadyUnits = unitsAddedByItemRef.current[activeItem.id] || 0;
    const remainingQty = Math.max(1, targetQty - alreadyUnits);
    setStatus('Adding...');
    setLastLog(
      remainingQty > 1
        ? `Checking price & adding ${remainingQty}× ${activeItem.shortLabel} — please wait...`
        : alreadyUnits > 0
        ? `Adding unit ${alreadyUnits + 1} of ${targetQty} (${activeItem.shortLabel})…`
        : `Checking price & adding ${activeItem.shortLabel} — please wait...`
    );
    const script = buildAutoAddScript(
      platformConfig.key,
      activeItem.expectedPrice,
      activeItem.matchSpec,
      bypassPriceGuard,
      remainingQty
    );
    webViewRef.current.injectJavaScript(script);

    autoAddTimeoutRef.current = setTimeout(() => {
      isAutoAddingRef.current = false;
      setIsAutoAdding(false);
      setStatus('Manual Tap Needed');
      setGuardNotice({
        tone: 'coral',
        icon: 'alert-circle',
        title: 'Could Not Auto-Detect Add Button',
        body: 'Tap the store\'s Add to Cart button manually above, then press Mark Added & Next.',
      });
      setLastLog('No response from page script — tap Add manually or Mark Added.');
      onAutoAddAttempt(platformConfig.key, false, 'timeout_no_postmessage');
    }, 4500 + Math.max(0, remainingQty - 1) * 900);
  };

  const handleAdvanceToNextItem = () => {
    if (itemIndex < items.length - 1) {
      navigateToItem(itemIndex + 1, Platform.OS === 'web');
    } else {
      handleGoToCart();
    }
  };

  const handleWebViewMessage = (event: WebViewMessageEvent) => {
    try {
      const payload = JSON.parse(event.nativeEvent.data || '{}') as {
        type?: string;
        matched?: boolean;
        priceGuardBlocked?: boolean;
        detectedPrice?: number | null;
        expectedPrice?: number;
        pageTitle?: string;
        matchScore?: number;
        appliedQty?: number;
        requestedQty?: number;
        qtyStrategy?: 'select' | 'stepper' | 'single';
        blockedKeywords?: string[];
        matchChecks?: Array<{ key: string; label: string; ok: boolean }>;
        confirmed?: boolean;
        orderId?: string;
        label?: string;
        strategy?: string;
        reason?: string;
        url?: string;
      };

      if (payload.type === 'MANUAL_ADD_DETECTED') {
        // Never race with active auto-add (e.g., while clicking '+' stepper for qty > 1!)
        if (isAutoAddingRef.current || inCartView || autoAddedItemIdsRef.current.has(activeItem.id) || addedIds.includes(activeItem.id)) {
          return;
        }
        if (autoAddTimeoutRef.current) {
          clearTimeout(autoAddTimeoutRef.current);
          autoAddTimeoutRef.current = null;
        }
        setIsAutoAdding(false);
        setPriceMismatch(null);
        setGuardNotice(null);
        autoAddedItemIdsRef.current.add(activeItem.id);
        setStatus('Added');
        setAddedIds((prev) => (prev.includes(activeItem.id) ? prev : [...prev, activeItem.id]));
        onManualMarkAdded(platformConfig.key, activeItem.shortLabel);
        const isLastItem = itemIndex >= items.length - 1;
        setLastLog(
          `Detected "${activeItem.shortLabel}" in cart${isLastItem ? ' — opening cart…' : ` — moving to item ${itemIndex + 2}…`}`
        );
        if (autoAdvanceTimeoutRef.current) clearTimeout(autoAdvanceTimeoutRef.current);
        autoAdvanceTimeoutRef.current = setTimeout(() => {
          if (isLastItem) {
            handleGoToCart();
          } else {
            navigateToItem(itemIndex + 1, Platform.OS === 'web');
          }
        }, 1200);
        return;
      }

      if (payload.type === 'ORDER_CONFIRM_RESULT') {
        const cleanId = payload.orderId ? String(payload.orderId).trim() : null;
        triggerOrderConfirmed('thankyou_url', cleanId || null);
        return;
      }

      if (payload.type !== 'AUTO_ADD_RESULT') return;

      if (autoAddTimeoutRef.current) {
        clearTimeout(autoAddTimeoutRef.current);
        autoAddTimeoutRef.current = null;
      }
      if (autoAdvanceTimeoutRef.current) {
        clearTimeout(autoAdvanceTimeoutRef.current);
        autoAdvanceTimeoutRef.current = null;
      }

      // Ensure the calming Auto-Add loader/progress bar stays visible at least ~950ms
      // so the user always sees it working instead of a jarring instant flicker.
      const elapsedSinceStart = Date.now() - autoAddStartedAtRef.current;
      const waitMs = Math.max(0, 950 - elapsedSinceStart);

      const applyResult = () => {
        isAutoAddingRef.current = false;
        setIsAutoAdding(false);

        if (payload.url) {
          onUrlLoaded(platformConfig.key, payload.url);
        }

        if (payload.priceGuardBlocked) {
          setGuardNotice(null);
          setPriceMismatch({
            detectedPrice:
              typeof payload.detectedPrice === 'number'
                ? payload.detectedPrice
                : null,
            expectedPrice: payload.expectedPrice ?? activeItem.expectedPrice,
            reason:
              payload.reason ||
              `Price or pack size does not match ${APP_CONFIG.appName} estimate.`,
            pageTitle: payload.pageTitle,
            matchScore: payload.matchScore,
            blockedKeywords: payload.blockedKeywords,
            matchChecks: payload.matchChecks,
          });
          setStatus('Manual Tap Needed');
          setLastLog(payload.reason || 'Price/pack mismatch — review before adding.');
          return;
        }

        if (payload.matched) {
          setPriceMismatch(null);
          setGuardNotice(null);
          const targetQty = Math.max(1, quantities[activeItem.id] || 1);
          const appliedQty =
            typeof payload.appliedQty === 'number' && payload.appliedQty > 0
              ? payload.appliedQty
              : 1;
          const prevUnits = unitsAddedByItemRef.current[activeItem.id] || 0;
          const nextUnits = Math.min(targetQty, prevUnits + appliedQty);
          unitsAddedByItemRef.current[activeItem.id] = nextUnits;

          // If store had NO qty dropdown/stepper (qtyStrategy === 'single') and we still need more units,
          // safely reload this PDP once more so Amazon/store adds the remaining unit additively (capped at targetQty!).
          const needsExtraPass =
            autoRunOnLoad &&
            !inCartView &&
            nextUnits < targetQty &&
            payload.qtyStrategy === 'single' &&
            targetQty <= 5;

          if (needsExtraPass) {
            setStatus('Adding...');
            setLastLog(
              `Added ${nextUnits}/${targetQty}× "${activeItem.shortLabel}" — adding unit ${nextUnits + 1}…`
            );
            if (autoAdvanceTimeoutRef.current) clearTimeout(autoAdvanceTimeoutRef.current);
            autoAdvanceTimeoutRef.current = setTimeout(() => {
              autoTriggeredForUrlRef.current = null;
              setWebViewNonce((n) => n + 1);
            }, 1600);
            return;
          }

          autoAddedItemIdsRef.current.add(activeItem.id);
          setStatus('Added');
          setAddedIds((prev) =>
            prev.includes(activeItem.id) ? prev : [...prev, activeItem.id]
          );
          const scoreTag =
            typeof payload.matchScore === 'number'
              ? ` • Match ${payload.matchScore}/100`
              : '';
          const qtyNote =
            targetQty > 1 && nextUnits < targetQty
              ? ` (added ${nextUnits} of ${targetQty} — adjust in cart)`
              : '';
          const qtyPrefix = nextUnits > 1 ? `${nextUnits}× ` : '';
          const isLastItem = itemIndex >= items.length - 1;
          const detail = `Added ${qtyPrefix}"${activeItem.shortLabel}"${qtyNote}${scoreTag}${
            autoRunOnLoad ? (isLastItem ? ' — opening cart…' : ' — next item…') : ''
          }`;
          setLastLog(detail);
          onAutoAddAttempt(platformConfig.key, true, detail);
          if (autoRunOnLoad && !inCartView) {
            if (autoAdvanceTimeoutRef.current) clearTimeout(autoAdvanceTimeoutRef.current);
            // Wait ~1.8s so the store's real Add-to-Cart request finishes before navigating
            autoAdvanceTimeoutRef.current = setTimeout(() => {
              if (isLastItem) {
                handleGoToCart();
              } else {
                navigateToItem(itemIndex + 1, Platform.OS === 'web');
              }
            }, 1800);
          }
        } else {
          setStatus('Manual Tap Needed');
          const detail = payload.reason || 'Button not matched — tap manually.';
          setGuardNotice({
            tone: (payload as { skippedSearchPage?: boolean }).skippedSearchPage
              ? 'amber'
              : 'coral',
            icon: (payload as { skippedSearchPage?: boolean }).skippedSearchPage
              ? 'hand-left'
              : 'alert-circle',
            title: (payload as { skippedSearchPage?: boolean }).skippedSearchPage
              ? 'Auto-Add Paused (Search Page)'
              : 'Manual Tap Needed',
            body: detail,
          });
          setLastLog(detail);
          onAutoAddAttempt(platformConfig.key, false, detail);
        }
      };

      if (waitMs > 0) {
        setTimeout(applyResult, waitMs);
      } else {
        applyResult();
      }
    } catch {
      if (autoAddTimeoutRef.current) {
        clearTimeout(autoAddTimeoutRef.current);
        autoAddTimeoutRef.current = null;
      }
      if (autoAdvanceTimeoutRef.current) {
        clearTimeout(autoAdvanceTimeoutRef.current);
        autoAdvanceTimeoutRef.current = null;
      }
      setIsAutoAdding(false);
      setStatus('Manual Tap Needed');
      setLastLog('Could not parse Auto-Add telemetry message.');
      onAutoAddAttempt(platformConfig.key, false, 'parse_error');
    }
  };

  const handleMarkAddedAndNext = () => {
    const item = activeItem;
    setAddedIds((prev) => (prev.includes(item.id) ? prev : [...prev, item.id]));
    onManualMarkAdded(platformConfig.key, item.shortLabel);

    if (itemIndex < items.length - 1) {
      const nextIdx = itemIndex + 1;
      const nextItem = items[nextIdx];
      const nextUrl = itemUrls[nextItem.id] || nextItem.defaultUrl;
      setItemIndex(nextIdx);
      setInCartView(false);
      setCurrentUrl(nextUrl);
      setStatus(Platform.OS === 'web' ? 'Ready to Add' : 'Loading');
      setLastLog(`Marked "${item.shortLabel}" added → Ready for ${nextItem.shortLabel}`);
      onUrlLoaded(platformConfig.key, nextUrl);
    } else {
      setStatus('Added');
      setLastLog('All selected items added! Tap "Go to Cart" to review & pay.');
    }
  };

  const handleShouldStartLoad = (request: ShouldStartLoadRequest): boolean => {
    const url = request.url || '';
    const scheme = extractUpiScheme(url);
    if (scheme) {
      awaitingUpiReturnRef.current = true;
      onUpiIntent(platformConfig.key, scheme);
      setLastLog(`Intercepted ${scheme} intent — opening safely via OS.`);
      Linking.canOpenURL(url)
        .then((supported) => {
          if (supported) {
            return Linking.openURL(url);
          }
          setLastLog(`Intercepted ${scheme} (no handler installed on this device).`);
          return undefined;
        })
        .catch(() => {
          setLastLog(`Intercepted ${scheme} (could not open external app).`);
        });
      return false;
    }

    if (url.startsWith('http://') || url.startsWith('https://')) {
      return true;
    }
    return false;
  };

  const statusMeta = (() => {
    switch (status) {
      case 'Loading':
        return { bg: '#E0F2FE', fg: '#0369A1', icon: 'hourglass-outline' as const };
      case 'Ready to Add':
        return { bg: '#FEF3C7', fg: '#B45309', icon: 'sparkles-outline' as const };
      case 'Adding...':
        return { bg: '#DBEAFE', fg: '#1D4ED8', icon: 'sync-outline' as const };
      case 'Added':
        return { bg: '#D1FAE5', fg: '#047857', icon: 'checkmark-circle' as const };
      case 'Manual Tap Needed':
        return { bg: '#FFE4E6', fg: '#BE123C', icon: 'hand-left-outline' as const };
    }
  })();

  const isWeb = Platform.OS === 'web' || !PlatformWebView;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.container}>
        {/* Top Browser Bar */}
        <View style={styles.topBar}>
          <Pressable
            onPress={onClose}
            style={styles.iconBtn}
            accessibilityLabel="Close Co-Pilot"
          >
            <Ionicons name="close" size={18} color="#FFFFFF" />
          </Pressable>

          <View style={styles.urlBox}>
            <View style={styles.urlTitleRow}>
              <View
                style={[
                  styles.platformDot,
                  { backgroundColor: platformConfig.accentColor },
                ]}
              />
              <Text style={styles.platformText} numberOfLines={1}>
                {platformConfig.displayName} • Quick-Fill Helper
              </Text>
              <Text style={styles.pinPill}>PIN {pinCode}</Text>
              <Text style={styles.timerPill}>{formatElapsed(elapsedSec)}</Text>
            </View>
            <Text style={styles.urlText} numberOfLines={1}>
              {currentUrl}
            </Text>
          </View>

          {!isWeb ? (
            <Pressable
              onPress={() => {
                webViewRef.current?.reload();
                setStatus('Loading');
                setLastLog('Reloading page...');
              }}
              style={styles.iconBtn}
              accessibilityLabel="Reload page"
            >
              <Ionicons name="refresh" size={16} color="#FFFFFF" />
            </Pressable>
          ) : (
            <Pressable
              onPress={() => openLiveUrl(currentUrl, platformConfig.windowName)}
              style={styles.iconBtn}
              accessibilityLabel="Open live URL"
            >
              <Ionicons name="open-outline" size={16} color="#FFFFFF" />
            </Pressable>
          )}
        </View>

        {/* Native WebView vs Active Web Cart Bridge */}
        <View style={styles.webWrap}>
          {isWeb ? (
            <ScrollView
              contentContainerStyle={styles.bridgeScroll}
              showsVerticalScrollIndicator={false}
            >
              {/* Active Cart-Add Hero */}
              <View
                style={[
                  styles.bridgeBanner,
                  {
                    backgroundColor: isAmazon ? '#FFFBEB' : '#ECFDF5',
                    borderColor: isAmazon ? '#FCD34D' : '#6EE7B7',
                  },
                ]}
              >
                <View style={styles.bridgeBannerHeader}>
                  <Ionicons
                    name={isAmazon ? 'bag-check' : 'medkit'}
                    size={20}
                    color={platformConfig.accentColor}
                  />
                  <Text
                    style={[
                      styles.bridgeBannerTitle,
                      { color: isAmazon ? '#92400E' : '#065F46' },
                    ]}
                  >
                    {platformConfig.displayName} Companion Active
                  </Text>
                </View>
                <Text style={styles.bridgeBannerSub}>
                  {isAmazon
                    ? 'Why no fake 1-click button? Amazon India\'s legacy gp/aws/cart/add.html drops items without an AssociateTag, and browsers block embedding amazon.in. Open each product page below and tap Amazon\'s real Add to cart — Amazon Pharmacy shares your main amazon.in cart.'
                    : `Desktop browsers block embedding 1mg.com in a frame, so ${APP_CONFIG.appName} opens each exact medicine page live. Tap Add to Cart inside 1mg, then mark it done here.`}
                </Text>
                <Text style={styles.bridgeNativeNote}>
                  Desktop web cannot embed {platformConfig.displayName} (blocked by X-Frame-Options). To test the real embedded Co-Pilot WebView with persistent OTP cookies &amp; pulsing auto-add, scan the QR code in Expo Go (iOS / Android). Desktop users would use a Chrome/Safari extension.
                </Text>
              </View>

              {isAmazon ? (
                <Pressable
                  onPress={() => {
                    openLiveUrl(AMAZON_PHARMACY_STOREFRONT_URL, platformConfig.windowName);
                    onUrlLoaded(platformConfig.key, AMAZON_PHARMACY_STOREFRONT_URL);
                  }}
                  style={({ pressed }) => [
                    styles.bulkCartBtn,
                    { backgroundColor: '#FEF3C7', borderColor: '#F59E0B' },
                    pressed && { opacity: 0.9 },
                  ]}
                >
                  <Ionicons name="medkit" size={17} color="#92400E" />
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.bulkCartBtnTitle, { color: '#92400E' }]}>
                      Open Amazon Pharmacy Storefront
                    </Text>
                    <Text style={[styles.bulkCartBtnSub, { color: '#78350F' }]}>
                      amazon.in/pharmacy (shares main amazon.in cart)
                    </Text>
                  </View>
                  <Ionicons name="open-outline" size={16} color="#92400E" />
                </Pressable>
              ) : null}

              {/* Per-Item Live Launch + Instant ASIN Add */}
              <Text style={styles.bridgeSectionLabel}>
                Selected Items ({items.length})
              </Text>

              {items.map((item, idx) => {
                const url = itemUrls[item.id] || item.defaultUrl;
                const asin = isAmazon ? extractAmazonAsin(url) : null;
                const qty = quantities[item.id] ?? 1;
                const isDone = addedIds.includes(item.id);
                return (
                  <View
                    key={item.id}
                    style={[styles.bridgeItemCard, isDone && styles.bridgeItemDone]}
                  >
                    <View style={styles.bridgeItemTop}>
                      <View
                        style={[
                          styles.bridgeIdx,
                          isDone && { backgroundColor: '#059669' },
                        ]}
                      >
                        {isDone ? (
                          <Ionicons name="checkmark" size={13} color="#FFFFFF" />
                        ) : (
                          <Text style={styles.bridgeIdxText}>{idx + 1}</Text>
                        )}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.bridgeItemName}>
                          {item.label}{' '}
                          <Text style={styles.bridgeQty}>× {qty}</Text>
                        </Text>
                        <Text style={styles.bridgePriceText}>
                          {APP_CONFIG.appName} Est. ₹{item.expectedPrice * qty}{' '}
                          <Text style={styles.bridgeMrpText}>
                            MRP ₹{item.mrp * qty}
                          </Text>
                        </Text>
                        <Text style={styles.bridgeItemMeta} numberOfLines={1}>
                          {asin
                            ? `ASIN ${asin} • Direct product page`
                            : isAmazon
                            ? 'Search URL — paste /dp/ASIN for direct product page'
                            : url}
                        </Text>
                      </View>
                    </View>

                    {/* Quick Paste ASIN / dp URL inline on Amazon */}
                    {isAmazon ? (
                      <View style={styles.asinPasteRow}>
                        <TextInput
                          value={itemUrls[item.id]}
                          onChangeText={(txt) => onUpdateItemUrl(item.id, txt)}
                          autoCapitalize="none"
                          autoCorrect={false}
                          placeholder="Paste Amazon /dp/ASIN link or ASIN"
                          placeholderTextColor={COLORS.textMuted}
                          style={styles.asinInput}
                        />
                        {item.suggestedAsinUrl && !asin ? (
                          <Pressable
                            onPress={() =>
                              onUpdateItemUrl(item.id, item.suggestedAsinUrl!)
                            }
                            style={styles.useAsinChip}
                          >
                            <Text style={styles.useAsinChipText}>Use Verified ASIN</Text>
                          </Pressable>
                        ) : null}
                      </View>
                    ) : null}

                    <View style={styles.bridgeActionRow}>
                      <Pressable
                        onPress={() => navigateToItem(idx, true)}
                        style={({ pressed }) => [
                          styles.bridgeActionBtn,
                          pressed && { opacity: 0.85 },
                        ]}
                      >
                        <Ionicons name="open-outline" size={13} color={COLORS.textPrimary} />
                        <Text style={styles.bridgeActionText}>
                          Open on {platformConfig.shortName}
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={() => {
                          setAddedIds((prev) =>
                            prev.includes(item.id) ? prev : [...prev, item.id]
                          );
                          onManualMarkAdded(platformConfig.key, item.shortLabel);
                          setLastLog(`Marked "${item.shortLabel}" added to ${platformConfig.shortName}.`);
                        }}
                        style={({ pressed }) => [
                          styles.bridgeActionBtn,
                          styles.bridgeDoneBtn,
                          pressed && { opacity: 0.85 },
                        ]}
                      >
                        <Ionicons
                          name={isDone ? 'checkmark-circle' : 'checkmark-circle-outline'}
                          size={13}
                          color="#047857"
                        />
                        <Text style={styles.bridgeDoneText}>
                          {isDone ? 'Added' : 'Mark Added'}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })}

              <Pressable
                onPress={handleGoToCart}
                style={({ pressed }) => [
                  styles.viewCartBigBtn,
                  pressed && { opacity: 0.85 },
                ]}
              >
                <Ionicons name="cart-outline" size={16} color={COLORS.primaryDark} />
                <Text style={styles.viewCartBigText}>
                  Open {platformConfig.displayName} Cart ({cartUrl.replace('https://www.', '')})
                </Text>
                <Ionicons name="open-outline" size={15} color={COLORS.primaryDark} />
              </Pressable>
            </ScrollView>
          ) : (
            <PlatformWebView
              key={`${platformConfig.key}-${activeItem.id}-${webViewNonce}`}
              ref={webViewRef as unknown as React.Ref<WebView>}
              source={{ uri: currentUrl }}
              javaScriptEnabled={true}
              domStorageEnabled={true}
              sharedCookiesEnabled={true}
              thirdPartyCookiesEnabled={true}
              startInLoadingState={true}
              allowsBackForwardNavigationGestures={true}
              onLoadStart={() => {
                setStatus('Loading');
              }}
              onLoadEnd={(e) => {
                const loadedUrl =
                  (e.nativeEvent as { url?: string } | undefined)?.url ||
                  currentUrl;
                if (loadedUrl) {
                  onUrlLoaded(platformConfig.key, loadedUrl);
                }

                // Layer 1: Thank-you URL detection for automatic Order Placed confirmation
                if (
                  loadedUrl &&
                  !orderConfirmedState &&
                  isOrderThankYouUrl(platformConfig.key, loadedUrl) &&
                  confirmCheckedForUrlRef.current !== loadedUrl
                ) {
                  confirmCheckedForUrlRef.current = loadedUrl;
                  webViewRef.current?.injectJavaScript(buildOrderConfirmScript());
                  setTimeout(() => {
                    // Fallback in case read-only DOM script didn't post back
                    setOrderConfirmedState((curr) => {
                      if (!curr) {
                        triggerOrderConfirmed('thankyou_url', null);
                      }
                      return curr;
                    });
                  }, 1500);
                  return;
                }

                const loadedLower = (loadedUrl || '').toLowerCase();
                const isAddedInterstitial =
                  loadedLower.includes('/huc/view') ||
                  loadedLower.includes('/smart-wagon') ||
                  loadedLower.includes('/handle-buy-box');
                const pendingExtraAutoUnits =
                  (unitsAddedByItemRef.current[activeItem.id] || 0) > 0 &&
                  (unitsAddedByItemRef.current[activeItem.id] || 0) < Math.max(1, quantities[activeItem.id] || 1);
                if (
                  !inCartView &&
                  isAddedInterstitial &&
                  !isAutoAddingRef.current &&
                  !pendingExtraAutoUnits &&
                  !autoAddedItemIdsRef.current.has(activeItem.id) &&
                  !addedIds.includes(activeItem.id)
                ) {
                  autoAddedItemIdsRef.current.add(activeItem.id);
                  setStatus('Added');
                  setIsAutoAdding(false);
                  setPriceMismatch(null);
                  setGuardNotice(null);
                  setAddedIds((prev) =>
                    prev.includes(activeItem.id) ? prev : [...prev, activeItem.id]
                  );
                  onManualMarkAdded(platformConfig.key, activeItem.shortLabel);
                  const isLastItem = itemIndex >= items.length - 1;
                  setLastLog(
                    `Detected "${activeItem.shortLabel}" in cart${
                      isLastItem ? ' — opening cart…' : ` — moving to item ${itemIndex + 2}…`
                    }`
                  );
                  if (autoAdvanceTimeoutRef.current) clearTimeout(autoAdvanceTimeoutRef.current);
                  autoAdvanceTimeoutRef.current = setTimeout(() => {
                    if (isLastItem) handleGoToCart();
                    else navigateToItem(itemIndex + 1, Platform.OS === 'web');
                  }, 1300);
                  return;
                }

                const alreadyAdded =
                  addedIds.includes(activeItem.id) ||
                  autoAddedItemIdsRef.current.has(activeItem.id);
                const onSinglePdp = isSingleProductUrl(
                  platformConfig.key,
                  loadedUrl
                );
                if (!inCartView && !alreadyAdded) {
                  // Always watch passively so a manual tap on the store's Add to Cart auto-advances!
                  webViewRef.current?.injectJavaScript(buildManualAddObserverScript());
                }
                setStatus(alreadyAdded ? 'Added' : 'Ready to Add');
                if (
                  !inCartView &&
                  !alreadyAdded &&
                  onSinglePdp &&
                  autoRunOnLoad &&
                  autoTriggeredForUrlRef.current !== loadedUrl
                ) {
                  autoTriggeredForUrlRef.current = loadedUrl;
                  setGuardNotice(null);
                  setLastLog('Product page loaded — checking price & adding 1 item...');
                  setTimeout(() => {
                    handleTryAutoAdd(loadedUrl);
                  }, 450);
                } else if (!inCartView && !alreadyAdded && !onSinglePdp) {
                  setGuardNotice({
                    tone: 'amber',
                    icon: 'hand-left',
                    title: 'Auto-Add Paused (Search Page)',
                    body: `Tap the exact single product you want above so ${APP_CONFIG.appName} does not add wrong or multiple items.`,
                  });
                  setLastLog(
                    'Search results — tap the exact product you want first (Auto-Add is paused here to prevent wrong items).'
                  );
                } else {
                  setGuardNotice(
                    alreadyAdded
                      ? {
                          tone: 'info',
                          icon: 'shield-checkmark',
                          title: 'Already Added — Duplicate Blocked',
                          body: 'This item is already in your cart session. Tap Next or Review & Pay.',
                        }
                      : null
                  );
                  setLastLog(
                    alreadyAdded
                      ? 'Item already added once — tap Next or Review & Pay.'
                      : 'Product page loaded — tap "Try Auto-Add" or add manually.'
                  );
                }
              }}
              onNavigationStateChange={(navState) => {
                if (navState.url && navState.url !== currentUrl) {
                  setCurrentUrl(navState.url);
                }
                if (
                  navState.url &&
                  !orderConfirmedState &&
                  isOrderThankYouUrl(platformConfig.key, navState.url) &&
                  confirmCheckedForUrlRef.current !== navState.url
                ) {
                  confirmCheckedForUrlRef.current = navState.url;
                  webViewRef.current?.injectJavaScript(buildOrderConfirmScript());
                }
              }}
              onMessage={handleWebViewMessage}
              onShouldStartLoadWithRequest={handleShouldStartLoad}
              renderLoading={() => (
                <View style={styles.loadingOverlay}>
                  <ActivityIndicator size="large" color={COLORS.primary} />
                  <Text style={styles.loadingText}>
                    Loading {platformConfig.displayName}...
                  </Text>
                </View>
              )}
              style={{ flex: 1 }}
            />
          )}

          {/* Non-intrusive top floating guard pill while Auto-Add is actively running */}
          {isAutoAdding ? (
            <View pointerEvents="none" style={styles.guardBannerWrap}>
              <View style={styles.guardBanner}>
                <ActivityIndicator size="small" color="#6EE7B7" />
                <Text style={styles.guardBannerText}>
                  {APP_CONFIG.appName} is checking price &amp; adding {activeItem.shortLabel} — please wait...
                </Text>
              </View>
            </View>
          ) : null}

          {/* Order Placed Confirmation Overlay + Auto-Redirect */}
          {orderConfirmedState ? (
            <View style={styles.orderOverlay}>
              <View style={styles.orderCard}>
                <View style={styles.orderCheckCircle}>
                  <Ionicons name="checkmark" size={34} color="#FFFFFF" />
                </View>
                <Text style={styles.orderTitle}>
                  Order Placed on {platformConfig.displayName}!
                </Text>
                {orderConfirmedState.orderId ? (
                  <Text style={styles.orderIdPill}>
                    Order #{orderConfirmedState.orderId}
                  </Text>
                ) : null}
                <Text style={styles.orderSub}>
                  {addedIds.length || items.length} item
                  {(addedIds.length || items.length) > 1 ? 's' : ''} •{' '}
                  {formatElapsed(elapsedSec)} • Telemetry saved
                </Text>
                {orderConfirmedState.countdown !== null &&
                orderConfirmedState.countdown > 0 ? (
                  <Text style={styles.orderCountdown}>
                    Returning to {APP_CONFIG.appName} in {orderConfirmedState.countdown}s...
                  </Text>
                ) : null}
                <View style={styles.orderBtnRow}>
                  <Pressable
                    onPress={() => {
                      clearRedirectTimer();
                      onClose();
                    }}
                    style={styles.orderPrimaryBtn}
                  >
                    <Text style={styles.orderPrimaryBtnText}>
                      Back to {APP_CONFIG.appName} Now
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      clearRedirectTimer();
                      setOrderConfirmedState((prev) =>
                        prev ? { ...prev, countdown: null } : null
                      );
                    }}
                    style={styles.orderSecondaryBtn}
                  >
                    <Text style={styles.orderSecondaryBtnText}>
                      Stay on Receipt
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>
          ) : null}
        </View>

        {/* Sticky Floating Bottom Co-Pilot Bar */}
        <View style={styles.copilotBar}>
          {/* Basket Progress Bar (prevents user confusion about which item is done) */}
          <View style={styles.basketProgressTrack}>
            {isAutoAdding ? (
              <Animated.View
                style={[
                  styles.basketProgressFill,
                  {
                    backgroundColor: '#2563EB',
                    width: progressAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: ['18%', '92%'],
                    }),
                  },
                ]}
              />
            ) : (
              <View
                style={[
                  styles.basketProgressFill,
                  {
                    width: `${basketProgressPct}%`,
                    backgroundColor: allItemsAdded ? '#059669' : COLORS.primary,
                  },
                ]}
              />
            )}
          </View>

          {/* Clear Saved Rx Banner (Upload Once -> Reuse at Pharmacy Checkout) */}
          {linkedRx && !orderConfirmedState ? (
            <View style={styles.rxReadyBanner}>
              <Ionicons name="document-text" size={16} color="#047857" />
              <View style={{ flex: 1 }}>
                <Text style={styles.rxReadyTitle}>
                  Rx Saved in {APP_CONFIG.appName} — Ready to Attach
                </Text>
                <Text style={styles.rxReadySub} numberOfLines={1}>
                  {linkedRx.fileName} • {linkedRx.doctor} (no re-scan needed)
                </Text>
              </View>
            </View>
          ) : null}

          {/* Clear Guardrail Status Card (Search Page Pause / Duplicate Blocked / Manual Needed) */}
          {guardNotice && !priceMismatch && !orderConfirmedState ? (
            <View
              style={[
                styles.guardNoticeCard,
                guardNotice.tone === 'amber' && styles.gnAmber,
                guardNotice.tone === 'info' && styles.gnInfo,
                guardNotice.tone === 'coral' && styles.gnCoral,
              ]}
            >
              <Ionicons
                name={guardNotice.icon}
                size={18}
                color={
                  guardNotice.tone === 'amber'
                    ? '#B45309'
                    : guardNotice.tone === 'info'
                    ? '#047857'
                    : '#BE123C'
                }
              />
              <View style={{ flex: 1 }}>
                <Text
                  style={[
                    styles.gnTitle,
                    guardNotice.tone === 'amber' && { color: '#92400E' },
                    guardNotice.tone === 'info' && { color: '#065F46' },
                    guardNotice.tone === 'coral' && { color: '#9F1239' },
                  ]}
                >
                  {guardNotice.title}
                </Text>
                <Text
                  style={[
                    styles.gnBody,
                    guardNotice.tone === 'amber' && { color: '#78350F' },
                    guardNotice.tone === 'info' && { color: '#065F46' },
                    guardNotice.tone === 'coral' && { color: '#881337' },
                  ]}
                >
                  {guardNotice.body}
                </Text>
              </View>
              <Pressable onPress={() => setGuardNotice(null)} hitSlop={8}>
                <Ionicons name="close" size={16} color={COLORS.textMuted} />
              </Pressable>
            </View>
          ) : null}

          {/* 4-Attribute Match & Negative-Keyword Guardrail Card */}
          {priceMismatch && !orderConfirmedState ? (
            <View style={styles.mismatchCard}>
              <View style={styles.mismatchHeaderRow}>
                <Text style={styles.mismatchTitle}>
                  Blocked by SKU / Keyword Guardrail
                </Text>
                {typeof priceMismatch.matchScore === 'number' ? (
                  <View style={styles.scoreBadge}>
                    <Text style={styles.scoreBadgeText}>
                      {priceMismatch.matchScore}/100
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.mismatchSub}>{priceMismatch.reason}</Text>
              {priceMismatch.matchChecks && priceMismatch.matchChecks.length > 0 ? (
                <View style={styles.checksChipRow}>
                  {priceMismatch.matchChecks.map((chk) => (
                    <View
                      key={chk.key}
                      style={[
                        styles.checkMiniPill,
                        chk.ok ? styles.checkMiniOk : styles.checkMiniFail,
                      ]}
                    >
                      <Text
                        style={[
                          styles.checkMiniText,
                          chk.ok ? { color: '#065F46' } : { color: '#9F1239' },
                        ]}
                      >
                        {chk.ok ? '✓' : '✕'} {chk.label}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
              <View style={styles.upiReturnRow}>
                <Pressable
                  onPress={() => {
                    setPriceMismatch(null);
                    handleTryAutoAdd(currentUrl, true);
                  }}
                  style={styles.mismatchProceedBtn}
                >
                  <Text style={styles.mismatchProceedText}>Add Anyway</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setPriceMismatch(null);
                    const backUrl = itemUrls[activeItem.id] || activeItem.defaultUrl;
                    setCurrentUrl(backUrl);
                    setLastLog('Switched back to search — pick the exact single item.');
                  }}
                  style={styles.upiNoBtn}
                >
                  <Text style={styles.upiNoText}>Pick Different Pack</Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          {/* Layer 3: Returned from external UPI app prompt */}
          {showUpiReturnPrompt && !orderConfirmedState ? (
            <View style={styles.upiReturnCard}>
              <Text style={styles.upiReturnTitle}>
                Did your payment on {platformConfig.displayName} succeed?
              </Text>
              <View style={styles.upiReturnRow}>
                <Pressable
                  onPress={() => triggerOrderConfirmed('upi_return_prompt', null)}
                  style={styles.upiYesBtn}
                >
                  <Ionicons name="checkmark-circle" size={14} color="#FFFFFF" />
                  <Text style={styles.upiYesText}>Yes, Order Placed</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setShowUpiReturnPrompt(false);
                    awaitingUpiReturnRef.current = false;
                  }}
                  style={styles.upiNoBtn}
                >
                  <Text style={styles.upiNoText}>Still Paying / Retry</Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          <View style={styles.progressRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.progressKicker}>
                {inCartView
                  ? `${platformConfig.shortName.toUpperCase()} CHECKOUT CART`
                  : allItemsAdded
                  ? `ALL ${items.length} ITEMS READY`
                  : `${addedIds.length} OF ${items.length} ADDED • NEXT:`}
              </Text>
              <Text style={styles.progressTitle} numberOfLines={1}>
                {inCartView
                  ? `${platformConfig.displayName} Cart • Est. ₹${items.reduce(
                      (sum, i) => sum + i.expectedPrice * (quantities[i.id] ?? 1),
                      0
                    )}`
                  : allItemsAdded
                  ? `Review & Pay on ${platformConfig.displayName}`
                  : `${activeItem.shortLabel} ×${quantities[activeItem.id] ?? 1} • Est. ₹${
                      activeItem.expectedPrice * (quantities[activeItem.id] ?? 1)
                    }`}
              </Text>
            </View>

            <View style={styles.barRightPills}>
              {!isWeb ? (
                <Pressable
                  onPress={() => setAutoRunOnLoad((v) => !v)}
                  style={[
                    styles.autoTogglePill,
                    autoRunOnLoad && styles.autoTogglePillOn,
                  ]}
                >
                  <Ionicons
                    name={autoRunOnLoad ? 'flash' : 'flash-outline'}
                    size={11}
                    color={autoRunOnLoad ? '#047857' : COLORS.textMuted}
                  />
                  <Text
                    style={[
                      styles.autoToggleText,
                      autoRunOnLoad && { color: '#047857' },
                    ]}
                  >
                    {autoRunOnLoad ? 'Auto' : 'Manual'}
                  </Text>
                </Pressable>
              ) : null}

              <View style={[styles.statusPill, { backgroundColor: statusMeta.bg }]}>
                <Ionicons name={statusMeta.icon} size={12} color={statusMeta.fg} />
                <Text style={[styles.statusText, { color: statusMeta.fg }]}>
                  {status}
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.logStrip}>
            <Ionicons name="pulse-outline" size={12} color={COLORS.primary} />
            <Text style={styles.logText} numberOfLines={2}>
              {lastLog}
            </Text>
          </View>

          {/* Primary Action: Prevents double-adding via locked states */}
          {allItemsAdded && !inCartView ? (
            <Pressable
              onPress={handleGoToCart}
              style={({ pressed }) => [
                styles.primaryAutoBtn,
                styles.reviewPayBtn,
                pressed && { opacity: 0.9, transform: [{ scale: 0.985 }] },
              ]}
            >
              <Ionicons name="shield-checkmark" size={16} color="#FFFFFF" />
              <Text style={styles.primaryAutoBtnText}>
                Review &amp; Pay on {platformConfig.displayName} →
              </Text>
            </Pressable>
          ) : inCartView ? (
            <Pressable
              onPress={() => triggerOrderConfirmed('manual_confirm', null)}
              style={({ pressed }) => [
                styles.primaryAutoBtn,
                styles.reviewPayBtn,
                pressed && { opacity: 0.9, transform: [{ scale: 0.985 }] },
              ]}
            >
              <Ionicons name="checkmark-done-circle" size={17} color="#FFFFFF" />
              <Text style={styles.primaryAutoBtnText}>
                I Placed This Order ✓ (Return to {APP_CONFIG.appName})
              </Text>
            </Pressable>
          ) : isAutoAdding ? (
            <View style={[styles.primaryAutoBtn, styles.addingLockedBtn]}>
              <ActivityIndicator size="small" color="#FFFFFF" />
              <Text style={styles.primaryAutoBtnText}>
                Adding {activeItem.shortLabel}... Please Wait
              </Text>
            </View>
          ) : isActiveAdded ? (
            <Pressable
              onPress={handleAdvanceToNextItem}
              style={({ pressed }) => [
                styles.primaryAutoBtn,
                styles.addedNextBtn,
                pressed && { opacity: 0.9 },
              ]}
            >
              <Ionicons name="checkmark-circle" size={17} color="#065F46" />
              <Text style={[styles.primaryAutoBtnText, { color: '#065F46' }]}>
                Added to Cart — Next Item →
              </Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={() => handleTryAutoAdd()}
              style={({ pressed }) => [
                styles.primaryAutoBtn,
                pressed && { opacity: 0.9, transform: [{ scale: 0.985 }] },
              ]}
            >
              <Ionicons
                name={isWeb ? 'open-outline' : 'flash'}
                size={16}
                color="#FFFFFF"
              />
              <Text style={styles.primaryAutoBtnText}>
                {isWeb
                  ? `Open ${activeItem.shortLabel} on ${platformConfig.shortName}`
                  : 'Try Auto-Add'}
              </Text>
            </Pressable>
          )}

          {/* Secondary Action Row */}
          <View style={styles.secondaryRow}>
            <Pressable
              onPress={handleMarkAddedAndNext}
              style={({ pressed }) => [
                styles.secBtn,
                styles.secBtnHighlight,
                pressed && { opacity: 0.85 },
              ]}
            >
              <Ionicons name="checkmark-done" size={14} color={COLORS.primaryDark} />
              <Text style={styles.secBtnHighlightText} numberOfLines={1}>
                Mark Added &amp; Next
              </Text>
            </Pressable>

            <Pressable
              onPress={handleGoToCart}
              style={({ pressed }) => [styles.secBtn, pressed && { opacity: 0.85 }]}
            >
              <Ionicons name="cart" size={14} color={COLORS.textPrimary} />
              <Text style={styles.secBtnText} numberOfLines={1}>
                Go to Cart
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setSwitcherOpen((v) => !v)}
              style={({ pressed }) => [
                styles.secBtn,
                switcherOpen && styles.secBtnActive,
                pressed && { opacity: 0.85 },
              ]}
            >
              <Ionicons
                name="swap-horizontal"
                size={14}
                color={switcherOpen ? '#FFFFFF' : COLORS.textPrimary}
              />
              <Text
                style={[styles.secBtnText, switcherOpen && { color: '#FFFFFF' }]}
                numberOfLines={1}
              >
                Close / Switch
              </Text>
            </Pressable>
          </View>

          {switcherOpen ? (
            <View style={styles.switcherDrawer}>
              <Pressable
                onPress={() => {
                  setSwitcherOpen(false);
                  onClose();
                }}
                style={({ pressed }) => [
                  styles.drawerBtn,
                  styles.drawerCloseBtn,
                  pressed && { opacity: 0.85 },
                ]}
              >
                <Ionicons name="close-circle-outline" size={14} color={COLORS.coral} />
                <Text style={styles.drawerCloseText}>Close Co-Pilot</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setSwitcherOpen(false);
                  onSwitchPlatform(otherPlatform);
                }}
                style={({ pressed }) => [
                  styles.drawerBtn,
                  styles.drawerSwitchBtn,
                  pressed && { opacity: 0.85 },
                ]}
              >
                <Ionicons
                  name="arrow-forward-circle-outline"
                  size={14}
                  color={COLORS.primaryDark}
                />
                <Text style={styles.drawerSwitchText}>
                  Switch to {otherPlatformLabel}
                </Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.obsidian,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    backgroundColor: COLORS.obsidian,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  urlBox: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  urlTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  platformDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  platformText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#FFFFFF',
    flex: 1,
  },
  pinPill: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#A7F3D0',
    backgroundColor: 'rgba(16,185,129,0.2)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 99,
  },
  timerPill: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#FDE68A',
    backgroundColor: 'rgba(217,119,6,0.24)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 99,
  },
  urlText: {
    fontSize: 10,
    color: 'rgba(255,255,255,0.62)',
    marginTop: 2,
  },
  webWrap: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  loadingText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  bridgeScroll: {
    padding: SPACING.md,
    gap: 10,
    paddingBottom: 20,
  },
  bridgeBanner: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: 12,
    gap: 5,
  },
  bridgeBannerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  bridgeBannerTitle: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  bridgeBannerSub: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
    lineHeight: 16,
  },
  bridgeNativeNote: {
    fontSize: 10.5,
    fontWeight: '700',
    color: COLORS.textMuted,
    marginTop: 2,
  },
  bulkCartBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FBBF24',
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#D97706',
  },
  bulkCartBtnTitle: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#111827',
  },
  bulkCartBtnSub: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#451A03',
  },
  bridgeSectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginTop: 2,
  },
  bridgeItemCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    gap: 9,
  },
  bridgeItemDone: {
    backgroundColor: '#F0FDF9',
    borderColor: '#6EE7B7',
  },
  bridgeItemTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  bridgeIdx: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.obsidian,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bridgeIdxText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  bridgeItemName: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  bridgeQty: {
    color: COLORS.primary,
    fontWeight: '800',
  },
  bridgePriceText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#047857',
    marginTop: 1,
  },
  bridgeMrpText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: COLORS.textMuted,
    textDecorationLine: 'line-through',
  },
  bridgeItemMeta: {
    fontSize: 10.5,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  asinPasteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  asinInput: {
    flex: 1,
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    paddingHorizontal: 9,
    paddingVertical: 6,
    fontSize: 11,
    color: COLORS.textPrimary,
  },
  useAsinChip: {
    backgroundColor: '#FEF3C7',
    borderColor: '#F59E0B',
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  useAsinChipText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#92400E',
  },
  bridgeActionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  bridgeActionBtn: {
    flex: 1,
    height: 34,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  bridgeActionText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  bridgeAddBtn: {
    backgroundColor: '#FBBF24',
    borderColor: '#D97706',
  },
  bridgeAddText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#111827',
  },
  bridgeDoneBtn: {
    backgroundColor: COLORS.mintSoft,
    borderColor: '#A7F3D0',
  },
  bridgeDoneText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#047857',
  },
  viewCartBigBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: COLORS.primaryLight,
    borderColor: COLORS.primaryMuted,
    borderWidth: 1,
    borderRadius: RADIUS.md,
    paddingVertical: 11,
    paddingHorizontal: 12,
    marginTop: 2,
  },
  viewCartBigText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.primaryDark,
    flexShrink: 1,
  },
  copilotBar: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    paddingHorizontal: SPACING.lg,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 14 : 12,
    borderTopWidth: 1,
    borderColor: COLORS.borderStrong,
    gap: 8,
    ...SHADOWS.floating,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  progressKicker: {
    fontSize: 9.5,
    fontWeight: '800',
    color: COLORS.primary,
    letterSpacing: 0.6,
  },
  progressTitle: {
    fontSize: 14.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
  },
  statusText: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  logStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  logText: {
    flex: 1,
    fontSize: 10.5,
    fontWeight: '600',
    color: COLORS.primaryDark,
    lineHeight: 14,
  },
  primaryAutoBtn: {
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  primaryAutoBtnText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  reviewPayBtn: {
    backgroundColor: '#059669',
  },
  barRightPills: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  autoTogglePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  autoTogglePillOn: {
    backgroundColor: '#ECFDF5',
    borderColor: '#6EE7B7',
  },
  autoToggleText: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.textMuted,
  },
  secondaryRow: {
    flexDirection: 'row',
    gap: 6,
  },
  secBtn: {
    flex: 1,
    height: 36,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 6,
  },
  secBtnHighlight: {
    flex: 1.45,
    backgroundColor: COLORS.mintSoft,
    borderColor: '#A7F3D0',
  },
  secBtnText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  secBtnHighlightText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  secBtnActive: {
    backgroundColor: COLORS.obsidian,
    borderColor: COLORS.obsidian,
  },
  switcherDrawer: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: 2,
  },
  drawerBtn: {
    flex: 1,
    height: 36,
    borderRadius: RADIUS.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
  },
  drawerCloseBtn: {
    backgroundColor: COLORS.coralLight,
    borderColor: COLORS.coralBorder,
  },
  drawerCloseText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: COLORS.coral,
  },
  drawerSwitchBtn: {
    backgroundColor: COLORS.primaryLight,
    borderColor: COLORS.primaryMuted,
  },
  drawerSwitchText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  basketProgressTrack: {
    height: 5,
    borderRadius: 99,
    backgroundColor: COLORS.surfaceMuted,
    overflow: 'hidden',
    marginBottom: 2,
  },
  basketProgressFill: {
    height: '100%',
    borderRadius: 99,
  },
  addingLockedBtn: {
    backgroundColor: '#2563EB',
    opacity: 0.92,
  },
  addedNextBtn: {
    backgroundColor: '#D1FAE5',
    borderWidth: 1,
    borderColor: '#6EE7B7',
  },
  guardBannerWrap: {
    position: 'absolute',
    top: 10,
    left: 12,
    right: 12,
    alignItems: 'center',
  },
  guardBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(11, 31, 30, 0.92)',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.4)',
    ...SHADOWS.floating,
  },
  guardBannerText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#FFFFFF',
    flexShrink: 1,
  },
  upiReturnCard: {
    backgroundColor: '#ECFDF5',
    borderColor: '#6EE7B7',
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: 10,
    gap: 8,
  },
  upiReturnTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#065F46',
  },
  upiReturnRow: {
    flexDirection: 'row',
    gap: 8,
  },
  upiYesBtn: {
    flex: 1.2,
    height: 34,
    borderRadius: RADIUS.sm,
    backgroundColor: '#059669',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  upiYesText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  upiNoBtn: {
    flex: 1,
    height: 34,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  upiNoText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  mismatchCard: {
    backgroundColor: '#FFFBEB',
    borderColor: '#F59E0B',
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: 10,
    gap: 6,
  },
  mismatchHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  scoreBadge: {
    backgroundColor: '#FEF3C7',
    borderColor: '#D97706',
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  scoreBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#92400E',
  },
  checksChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
  },
  checkMiniPill: {
    borderRadius: RADIUS.pill,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderWidth: 1,
  },
  checkMiniOk: {
    backgroundColor: '#ECFDF5',
    borderColor: '#6EE7B7',
  },
  checkMiniFail: {
    backgroundColor: '#FFF1F2',
    borderColor: '#FDA4AF',
  },
  checkMiniText: {
    fontSize: 10,
    fontWeight: '800',
  },
  mismatchTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#92400E',
  },
  mismatchSub: {
    fontSize: 11,
    color: '#78350F',
    lineHeight: 15,
  },
  mismatchProceedBtn: {
    flex: 1,
    height: 34,
    borderRadius: RADIUS.sm,
    backgroundColor: '#D97706',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mismatchProceedText: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  guardNoticeCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  gnAmber: {
    backgroundColor: '#FFFBEB',
    borderColor: '#F59E0B',
  },
  gnInfo: {
    backgroundColor: '#ECFDF5',
    borderColor: '#6EE7B7',
  },
  gnCoral: {
    backgroundColor: '#FFF1F2',
    borderColor: '#FDA4AF',
  },
  gnTitle: {
    fontSize: 12,
    fontWeight: '800',
  },
  gnBody: {
    fontSize: 11,
    lineHeight: 15,
    marginTop: 1,
  },
  rxReadyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ECFDF5',
    borderColor: '#6EE7B7',
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  rxReadyTitle: {
    fontSize: 11.2,
    fontWeight: '800',
    color: '#065F46',
  },
  rxReadySub: {
    fontSize: 10.2,
    color: '#047857',
  },
  orderOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(6, 19, 19, 0.76)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.xl,
  },
  orderCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: SPACING.xl,
    alignItems: 'center',
    gap: 10,
    ...SHADOWS.floating,
  },
  orderCheckCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center',
  },
  orderTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textPrimary,
    textAlign: 'center',
  },
  orderIdPill: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#065F46',
    backgroundColor: '#D1FAE5',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  orderSub: {
    fontSize: 12.5,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  orderCountdown: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primary,
  },
  orderBtnRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
    width: '100%',
  },
  orderPrimaryBtn: {
    flex: 1.2,
    height: 42,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orderPrimaryBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  orderSecondaryBtn: {
    flex: 1,
    height: 42,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orderSecondaryBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
});
