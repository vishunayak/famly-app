import React, { useEffect, useMemo, useRef, useState } from 'react';
import { APP_CONFIG } from '../services/apiClient';
import {
  ActivityIndicator,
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
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { PlatformLogo } from './PlatformLogo';
import { PlatformWebView, WebView } from '../screens/poc/PlatformWebView';
import type { LiveCheckTask } from '../services/liveCheckPlanner';
import {
  buildAmazonSearchUrl,
  computeRealPackCount,
  getAmazonScopeLabel,
  getNextAmazonFallbackScope,
  getStoreSession,
  updateStoreSession,
  type AmazonSubStoreScope,
} from '../services/storeSession';
import {
  buildAgentSearchReaderScript,
  buildAgentSessionPinScript,
} from '../services/liveAgentScripts';
import { COLORS } from '../theme/colors';

const MOBILE_USER_AGENT =
  Platform.OS === 'ios'
    ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
    : 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';

export interface LiveCheckResultItem {
  task: LiveCheckTask;
  status: 'captured' | 'out_of_stock' | 'not_serviceable' | 'skipped';
  matchedTitle: string | null;
  matchedPack: string | null;
  recommendedQty: number;
  quantityNote: string | null;
  subStoreLabel: string | null;
  amazonScope: AmazonSubStoreScope | null;
  confirmedPin: string | null;
  price: number | null;
  mrpPrice: number | null;
  inStock: boolean | null;
  availableQty: number | null;
  maxOrderQty: number | null;
  sourceUrl: string;
  sourceKind: 'webview_auto' | 'manual_entry';
}

interface LiveCheckWebViewModalProps {
  visible: boolean;
  pincode: string;
  tasks: LiveCheckTask[];
  onSnapshotCaptured: (item: LiveCheckResultItem) => void;
  onComplete: (results: LiveCheckResultItem[], addToCart: boolean) => void;
  onClose: () => void;
}

type AgentStage = 'session' | 'search' | 'done';
type PauseReason = 'login' | 'captcha' | 'address' | 'no_match' | null;

interface AgentLogStep {
  id: string;
  label: string;
  state: 'done' | 'active' | 'warn';
}

function getStoreHomeUrl(platform: LiveCheckTask['platform']): string {
  if (platform === 'amazon_now' || platform === 'amazon_pharmacy') {
    return 'https://www.amazon.in/';
  }
  return 'https://www.1mg.com/';
}

export const LiveCheckWebViewModal: React.FC<LiveCheckWebViewModalProps> = ({
  visible,
  pincode,
  tasks,
  onSnapshotCaptured,
  onComplete,
  onClose,
}) => {
  const webViewRef = useRef<WebView | null>(null);
  const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const processedTaskRef = useRef<string | null>(null);
  const verifiedPlatformsRef = useRef<Set<string>>(new Set());

  const [index, setIndex] = useState(0);
  const [stage, setStage] = useState<AgentStage>('session');
  const [amazonScope, setAmazonScope] = useState<AmazonSubStoreScope>('nowstore');
  const [activeUrl, setActiveUrl] = useState<string>('');
  const [webViewKey, setWebViewKey] = useState<string>('init');
  const [pauseReason, setPauseReason] = useState<PauseReason>(null);
  const [pauseMessage, setPauseMessage] = useState<string | null>(null);
  const [showBrowser, setShowBrowser] = useState(false);
  const [confirmedPin, setConfirmedPin] = useState<string | null>(null);
  const [statusLine, setStatusLine] = useState(`Starting ${APP_CONFIG.engines.agentName}…`);
  const [logSteps, setLogSteps] = useState<AgentLogStep[]>([]);
  const [results, setResults] = useState<LiveCheckResultItem[]>([]);
  const [pinCopied, setPinCopied] = useState(false);
  const [manualPriceText, setManualPriceText] = useState('');

  const currentTask = tasks[index] || null;
  const totalCount = tasks.length;
  const completedCount = results.length;
  const progressPct =
    totalCount > 0
      ? Math.round(((stage === 'done' ? totalCount : completedCount + (stage === 'search' ? 0.5 : 0.15)) / totalCount) * 100)
      : 0;

  const pushLog = (id: string, label: string, state: AgentLogStep['state']) => {
    setLogSteps((prev) => {
      const idx = prev.findIndex((s) => s.id === id);
      const next = prev.map((s) => (s.state === 'active' && s.id !== id ? { ...s, state: 'done' as const } : s));
      if (idx >= 0) {
        next[idx] = { id, label, state };
        return next;
      }
      return [...next, { id, label, state }];
    });
  };

  const startTask = (task: LiveCheckTask) => {
    processedTaskRef.current = null;
    setPauseReason(null);
    setPauseMessage(null);
    setShowBrowser(false);
    setManualPriceText('');

    const sess = getStoreSession(task.platform);
    const alreadyVerifiedPin =
      verifiedPlatformsRef.current.has(task.platform) ||
      (sess.connected && sess.activePin === pincode);

    const startScope: AmazonSubStoreScope =
      task.platform === 'amazon_now' ? sess.subStoreScope || 'nowstore' : 'standard';
    setAmazonScope(startScope);

    if (Platform.OS === 'web') {
      setStage('search');
      setStatusLine(`Ready on ${task.platformLabel}`);
      setActiveUrl(
        task.platform === 'amazon_now' ? buildAmazonSearchUrl(task.query, startScope) : task.searchUrl
      );
      return;
    }

    if (!alreadyVerifiedPin) {
      setStage('session');
      setConfirmedPin(sess.activePin);
      const home = getStoreHomeUrl(task.platform);
      setActiveUrl(home);
      setWebViewKey(`session-${task.platform}-${Date.now()}`);
      setStatusLine(
        task.platform === 'amazon_now'
          ? `Checking Amazon login & switching to PIN ${pincode}…`
          : `Checking ${task.platformLabel} session…`
      );
      pushLog(
        `sess-${task.platform}`,
        task.platform === 'amazon_now'
          ? `Checking Amazon session & PIN ${pincode}`
          : `Connecting to ${task.platformLabel}`,
        'active'
      );
    } else {
      setStage('search');
      const targetUrl =
        task.platform === 'amazon_now' ? buildAmazonSearchUrl(task.query, startScope) : task.searchUrl;
      setActiveUrl(targetUrl);
      setWebViewKey(`search-${task.id}-${startScope}-${Date.now()}`);
      setStatusLine(`Searching ${task.itemName} on ${task.platformLabel}…`);
      pushLog(
        `item-${task.id}`,
        `Searching ${task.itemName} on ${
          task.platform === 'amazon_now' ? getAmazonScopeLabel(startScope) : task.platformLabel
        }`,
        'active'
      );
    }
  };

  useEffect(() => {
    if (!visible) return;
    verifiedPlatformsRef.current = new Set();
    setResults([]);
    setLogSteps([]);
    setIndex(0);
    setConfirmedPin(null);
    if (tasks.length > 0) {
      startTask(tasks[0]);
    } else {
      setStage('done');
    }
    return () => {
      if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, tasks, pincode]);

  const recordAndAdvance = (item: LiveCheckResultItem) => {
    if (processedTaskRef.current === item.task.id) return;
    processedTaskRef.current = item.task.id;

    onSnapshotCaptured(item);
    setResults((prev) => [...prev.filter((r) => r.task.id !== item.task.id), item]);
    setPauseReason(null);
    setPauseMessage(null);
    setShowBrowser(false);
    setManualPriceText('');

    const storeText = item.subStoreLabel || item.task.platformLabel;
    if (item.status === 'captured' && item.price !== null) {
      setStatusLine(`Found ₹${item.price} on ${storeText}`);
      pushLog(
        `item-${item.task.id}`,
        `${item.task.itemName}: ₹${item.price}${item.matchedPack ? ` (${item.matchedPack})` : ''} · ${storeText}`,
        'done'
      );
    } else if (item.status === 'out_of_stock') {
      setStatusLine(`${item.task.itemName} out of stock on ${storeText}`);
      pushLog(`item-${item.task.id}`, `${item.task.itemName}: Out of stock (${storeText})`, 'warn');
    } else {
      setStatusLine(`Skipped ${item.task.itemName}`);
      pushLog(`item-${item.task.id}`, `${item.task.itemName}: Skipped`, 'warn');
    }

    if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    advanceTimerRef.current = setTimeout(() => {
      const nextIdx = index + 1;
      if (nextIdx < totalCount) {
        setIndex(nextIdx);
        startTask(tasks[nextIdx]);
      } else {
        setStage('done');
        setStatusLine('Live check complete');
      }
    }, 900);
  };

  const moveFromSessionToSearch = (task: LiveCheckTask, pinFound: string | null, loggedIn: boolean) => {
    verifiedPlatformsRef.current.add(task.platform);
    setConfirmedPin(pinFound);
    updateStoreSession(task.platform, {
      connected: true,
      loggedIn,
      activePin: pinFound || pincode,
    });
    pushLog(
      `sess-${task.platform}`,
      task.platform === 'amazon_now'
        ? pinFound === pincode
          ? `Connected to Amazon · Delivery area ${pincode} confirmed`
          : `Connected to Amazon${pinFound ? ` · Currently set to ${pinFound}` : ''}`
        : `${task.platformLabel} connected`,
      'done'
    );
    const nextScope: AmazonSubStoreScope =
      task.platform === 'amazon_now' ? getStoreSession(task.platform).subStoreScope || 'nowstore' : 'standard';
    setAmazonScope(nextScope);
    setStage('search');
    setPauseReason(null);
    setPauseMessage(null);
    setShowBrowser(false);
    const targetUrl =
      task.platform === 'amazon_now' ? buildAmazonSearchUrl(task.query, nextScope) : task.searchUrl;
    setActiveUrl(targetUrl);
    setWebViewKey(`search-${task.id}-${nextScope}-${Date.now()}`);
    setStatusLine(`Searching ${task.itemName}…`);
    pushLog(
      `item-${task.id}`,
      `Searching ${task.itemName} on ${
        task.platform === 'amazon_now' ? getAmazonScopeLabel(nextScope) : task.platformLabel
      }`,
      'active'
    );
  };

  const handleSkipCurrent = () => {
    if (!currentTask) return;
    recordAndAdvance({
      task: currentTask,
      status: 'skipped',
      matchedTitle: null,
      matchedPack: null,
      recommendedQty: 1,
      quantityNote: null,
      subStoreLabel: currentTask.platformLabel,
      amazonScope: null,
      confirmedPin,
      price: null,
      mrpPrice: null,
      inStock: null,
      availableQty: null,
      maxOrderQty: null,
      sourceUrl: activeUrl || currentTask.searchUrl,
      sourceKind: 'webview_auto',
    });
  };

  const handleResumeAgent = () => {
    if (!currentTask) return;
    setPauseReason(null);
    setPauseMessage(null);
    if (stage === 'session') {
      setShowBrowser(false);
      setStatusLine(`Re-checking ${currentTask.platformLabel}…`);
      webViewRef.current?.injectJavaScript(buildAgentSessionPinScript(currentTask.platform, pincode));
    } else {
      setShowBrowser(false);
      setStatusLine(`Reading ${currentTask.itemName}…`);
      webViewRef.current?.injectJavaScript(
        buildAgentSearchReaderScript({
          platform: currentTask.platform,
          query: currentTask.query,
          expectedSalt: currentTask.expectedSalt,
          amazonScope,
        })
      );
    }
  };

  const capturedCount = useMemo(
    () => results.filter((r) => r.status === 'captured' && r.price !== null).length,
    [results]
  );
  const summaryTotal = useMemo(
    () =>
      results.reduce(
        (sum, r) => sum + (r.status === 'captured' && r.price ? r.price * Math.max(1, r.recommendedQty) : 0),
        0
      ),
    [results]
  );

  const curtainVisible =
    Platform.OS !== 'web' && stage !== 'done' && !showBrowser && pauseReason === null;

  const usedAmazonFallback = results.some(
    (r) => r.task.platform === 'amazon_now' && r.amazonScope && r.amazonScope !== 'nowstore'
  );

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <SafeAreaView style={styles.root}>
        {/* Header */}
        <View style={styles.header}>
          <Pressable onPress={onClose} style={styles.backBtn} hitSlop={8}>
            <Ionicons name="close" size={18} color="#475569" />
            <Text style={styles.backText}>Close</Text>
          </Pressable>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Text style={styles.title}>
              {stage === 'done' ? 'Verified Results' : `${APP_CONFIG.engines.agentName} Price Engine`}
            </Text>
            <Text style={styles.subtitle} numberOfLines={1}>
              {stage === 'done'
                ? `${capturedCount} of ${totalCount} verified live`
                : `Step ${Math.min(index + 1, totalCount)} of ${totalCount} · ${statusLine}`}
            </Text>
          </View>
          {stage !== 'done' && Platform.OS !== 'web' ? (
            <Pressable
              onPress={() => setShowBrowser((v) => !v)}
              style={styles.toggleBrowserBtn}
              hitSlop={6}
            >
              <Ionicons
                name={showBrowser || pauseReason ? 'eye-off-outline' : 'eye-outline'}
                size={14}
                color="#0F766E"
              />
              <Text style={styles.toggleBrowserText}>
                {showBrowser ? 'Hide' : 'View'}
              </Text>
            </Pressable>
          ) : (
            <View style={{ width: 64 }} />
          )}
        </View>

        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${Math.min(100, progressPct)}%` }]} />
        </View>

        {/* Sticky Parent PIN Bar */}
        <View style={styles.pinBanner}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
            <Ionicons name="location" size={13} color="#FDE68A" />
            <Text style={styles.pinBannerText} numberOfLines={1}>
              Delivering to: <Text style={styles.pinBannerCode}>{pincode}</Text>
              {confirmedPin === pincode ? '  ✓' : ''}
            </Text>
          </View>
          <Pressable
            onPress={() => {
              Clipboard.setStringAsync(pincode).catch(() => undefined);
              setPinCopied(true);
              setTimeout(() => setPinCopied(false), 1800);
            }}
            style={[styles.copyPinBtn, pinCopied && styles.copyPinBtnDone]}
          >
            <Ionicons name={pinCopied ? 'checkmark' : 'copy-outline'} size={12} color={pinCopied ? '#065F46' : '#0F172A'} />
            <Text style={[styles.copyPinBtnText, pinCopied && { color: '#065F46' }]}>
              {pinCopied ? 'Copied!' : 'Copy PIN'}
            </Text>
          </Pressable>
        </View>

        {/* DONE SCREEN */}
        {stage === 'done' ? (
          <ScrollView contentContainerStyle={styles.summaryScroll}>
            <View style={styles.summaryHero}>
              <Ionicons name="checkmark-circle" size={34} color="#059669" />
              <Text style={styles.summaryTitle}>Live check complete</Text>
              <Text style={styles.summarySub}>
                {capturedCount} of {totalCount} item{totalCount === 1 ? '' : 's'} verified directly from your connected sessions for PIN {pincode}.
              </Text>
              {summaryTotal > 0 ? (
                <Text style={styles.summaryTotal}>Total for requested qty: ₹{summaryTotal}</Text>
              ) : null}
            </View>

            {usedAmazonFallback ? (
              <View style={styles.infoNote}>
                <Ionicons name="information-circle-outline" size={16} color="#0369A1" />
                <Text style={styles.infoNoteText}>
                  Amazon Now is app-only on mobile web for {pincode}, so {APP_CONFIG.appName} checked Amazon Fresh / standard Amazon automatically instead.
                </Text>
                <Pressable
                  onPress={() => Linking.openURL('https://www.amazon.in/alm/storefront?almBrandId=ctnow').catch(() => undefined)}
                >
                  <Text style={styles.infoNoteLink}>Open Amazon App</Text>
                </Pressable>
              </View>
            ) : null}

            <View style={{ gap: 8 }}>
              {results.map((r) => (
                <View key={r.task.id} style={styles.resultRow}>
                  <PlatformLogo platformKey={r.task.platform} size={32} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.resultName} numberOfLines={2}>
                      {r.matchedTitle || r.task.itemName}
                    </Text>
                    <Text style={styles.resultMeta} numberOfLines={1}>
                      {[
                        r.subStoreLabel || r.task.platformLabel,
                        r.quantityNote || r.matchedPack,
                        r.confirmedPin ? `PIN ${r.confirmedPin}` : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                    {r.maxOrderQty !== null ? (
                      <Text style={{ fontSize: 10.5, fontWeight: '700', color: '#B45309', marginTop: 1 }}>
                        Store limit: max {r.maxOrderQty}/order
                      </Text>
                    ) : null}
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    {r.status === 'captured' && r.price !== null ? (
                      <>
                        <Text style={styles.resultPrice}>
                          ₹{r.price * Math.max(1, r.recommendedQty)}
                        </Text>
                        {r.recommendedQty > 1 ? (
                          <Text style={styles.resultUnitSub}>₹{r.price}/pack</Text>
                        ) : null}
                      </>
                    ) : (
                      <Text style={styles.resultMuted}>
                        {r.status === 'out_of_stock' ? 'Out of stock' : 'Skipped'}
                      </Text>
                    )}
                  </View>
                </View>
              ))}
            </View>

            <Pressable
              disabled={capturedCount === 0}
              onPress={() => onComplete(results, true)}
              style={[styles.primaryCta, capturedCount === 0 && { backgroundColor: '#CBD5E1' }]}
            >
              <Text style={styles.primaryCtaText}>
                Add {capturedCount} Verified Item{capturedCount === 1 ? '' : 's'} to Cart →
              </Text>
            </Pressable>
            <Pressable onPress={() => onComplete(results, false)} style={{ alignSelf: 'center', paddingVertical: 10 }}>
              <Text style={styles.secondaryLink}>Back to Search Results</Text>
            </Pressable>
          </ScrollView>
        ) : (
          <View style={styles.stageContainer}>
            {/* User-Action Banner (Only when Login / Address / CAPTCHA / Manual Pick needed) */}
            {pauseReason ? (
              <View style={styles.pauseBanner}>
                <Ionicons
                  name={pauseReason === 'address' ? 'location-outline' : 'hand-left-outline'}
                  size={16}
                  color="#92400E"
                />
                <Text style={styles.pauseBannerText}>
                  {pauseMessage || `Complete this step on ${currentTask?.platformLabel}, then tap Resume.`}
                </Text>
                <Pressable onPress={handleResumeAgent} style={styles.resumeBtn}>
                  <Text style={styles.resumeBtnText}>Resume</Text>
                </Pressable>
                <Pressable onPress={handleSkipCurrent} hitSlop={6}>
                  <Text style={styles.skipInline}>Skip</Text>
                </Pressable>
              </View>
            ) : null}

            {/* Underlying Live WebView (kept mounted full-size so JS never throttles!) */}
            <View style={styles.viewer}>
              {Platform.OS === 'web' && currentTask ? (
                <ScrollView contentContainerStyle={styles.webFallbackCard}>
                  <View style={styles.webIconCircle}>
                    <Ionicons name="phone-portrait-outline" size={30} color="#0F766E" />
                  </View>
                  <Text style={styles.webCardTitle}>Live Agent runs natively on iOS / Android</Text>
                  <Text style={styles.webCardSub}>
                    Desktop browsers block embedded {currentTask.platformLabel} sessions. On Expo Go, {APP_CONFIG.appName} automatically checks login, switches to PIN {pincode}, falls back from Amazon Now → Fresh if needed, and reads real prices.
                  </Text>
                  <Pressable
                    onPress={() => Linking.openURL(activeUrl || currentTask.searchUrl).catch(() => undefined)}
                    style={styles.webLaunchBtn}
                  >
                    <Ionicons name="open-outline" size={15} color="#0F766E" />
                    <Text style={styles.webLaunchBtnText}>Open {currentTask.platformLabel}</Text>
                  </Pressable>
                  <View style={styles.manualBox}>
                    <Text style={styles.manualLabel}>Enter observed live price (optional test)</Text>
                    <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
                      <TextInput
                        value={manualPriceText}
                        onChangeText={(t) => setManualPriceText(t.replace(/[^0-9]/g, ''))}
                        keyboardType="number-pad"
                        placeholder="₹ e.g. 476"
                        placeholderTextColor="#94A3B8"
                        style={styles.manualInput}
                      />
                      <Pressable
                        disabled={!manualPriceText || Number(manualPriceText) <= 0}
                        onPress={() => {
                          const p = Number(manualPriceText);
                          const packInfo = computeRealPackCount(currentTask.requestedQty, currentTask.packLabel);
                          recordAndAdvance({
                            task: currentTask,
                            status: 'captured',
                            matchedTitle: currentTask.itemName,
                            matchedPack: currentTask.packLabel || null,
                            recommendedQty: packInfo.qty,
                            quantityNote: packInfo.note,
                            subStoreLabel: currentTask.platformLabel,
                            amazonScope: currentTask.platform === 'amazon_now' ? 'nowstore' : null,
                            confirmedPin: pincode,
                            price: p,
                            mrpPrice: p,
                            inStock: true,
                            availableQty: null,
                            maxOrderQty: null,
                            sourceUrl: activeUrl || currentTask.searchUrl,
                            sourceKind: 'manual_entry',
                          });
                        }}
                        style={[
                          styles.manualSaveBtn,
                          (!manualPriceText || Number(manualPriceText) <= 0) && { backgroundColor: '#CBD5E1' },
                        ]}
                      >
                        <Text style={styles.manualSaveText}>Save &amp; Next</Text>
                      </Pressable>
                    </View>
                  </View>
                </ScrollView>
              ) : activeUrl && currentTask ? (
                <PlatformWebView
                  key={webViewKey}
                  ref={webViewRef}
                  source={{ uri: activeUrl }}
                  userAgent={MOBILE_USER_AGENT}
                  startInLoadingState
                  javaScriptEnabled
                  domStorageEnabled
                  sharedCookiesEnabled
                  thirdPartyCookiesEnabled
                  onLoadEnd={() => {
                    if (stage === 'session') {
                      setTimeout(() => {
                        webViewRef.current?.injectJavaScript(
                          buildAgentSessionPinScript(currentTask.platform, pincode)
                        );
                      }, 700);
                    } else if (stage === 'search') {
                      setTimeout(() => {
                        webViewRef.current?.injectJavaScript(
                          buildAgentSearchReaderScript({
                            platform: currentTask.platform,
                            query: currentTask.query,
                            expectedSalt: currentTask.expectedSalt,
                            amazonScope,
                          })
                        );
                      }, 800);
                    }
                  }}
                  onMessage={(event) => {
                    try {
                      const data = JSON.parse(event.nativeEvent.data) as {
                        type?: string;
                        reason?: PauseReason;
                        message?: string;
                        loggedIn?: boolean;
                        activePin?: string | null;
                        fromScope?: AmazonSubStoreScope;
                        status?: 'captured' | 'out_of_stock';
                        matchedTitle?: string | null;
                        matchedPack?: string | null;
                        price?: number | null;
                        mrpPrice?: number | null;
                        inStock?: boolean | null;
                        availableQty?: number | null;
                        maxOrderQty?: number | null;
                        amazonScope?: AmazonSubStoreScope;
                        url?: string;
                      };

                      if (data.type === 'AGENT_STATUS' && data.message) {
                        setStatusLine(data.message);
                        return;
                      }

                      if (data.type === 'AGENT_NEEDS_USER') {
                        setPauseReason(data.reason || 'login');
                        setPauseMessage(data.message || `Action needed on ${currentTask.platformLabel}.`);
                        setShowBrowser(true); // Automatically lift curtain for the user
                        setStatusLine('Waiting for your tap…');
                        return;
                      }

                      if (data.type === 'AGENT_LOCATION_READY') {
                        moveFromSessionToSearch(
                          currentTask,
                          data.activePin ?? null,
                          Boolean(data.loggedIn)
                        );
                        return;
                      }

                      if (data.type === 'AGENT_TRY_FALLBACK_SCOPE' && currentTask.platform === 'amazon_now') {
                        const nextScope = getNextAmazonFallbackScope(data.fromScope || amazonScope);
                        if (nextScope) {
                          setAmazonScope(nextScope);
                          updateStoreSession('amazon_now', { subStoreScope: nextScope });
                          const nextUrl = buildAmazonSearchUrl(currentTask.query, nextScope);
                          setActiveUrl(nextUrl);
                          setWebViewKey(`search-${currentTask.id}-${nextScope}-${Date.now()}`);
                          const nextLabel = getAmazonScopeLabel(nextScope);
                          setStatusLine(`Trying ${nextLabel} for ${currentTask.itemName}…`);
                          pushLog(
                            `item-${currentTask.id}`,
                            `${getAmazonScopeLabel(data.fromScope || amazonScope)} unavailable — trying ${nextLabel}`,
                            'active'
                          );
                          return;
                        }
                      }

                      if (data.type === 'AGENT_NO_MATCH') {
                        setPauseReason('no_match');
                        setPauseMessage(
                          `Couldn't auto-match ${currentTask.itemName}. Tap it below or press Skip.`
                        );
                        setShowBrowser(true);
                        setStatusLine('Select item manually or Skip');
                        return;
                      }

                      if (data.type === 'AGENT_RESULT' && data.status) {
                        const usedScope =
                          currentTask.platform === 'amazon_now' ? data.amazonScope || amazonScope : null;
                        const subStoreLabel =
                          currentTask.platform === 'amazon_now'
                            ? getAmazonScopeLabel(usedScope)
                            : currentTask.platformLabel;
                        const packInfo = computeRealPackCount(
                          currentTask.requestedQty,
                          data.matchedPack
                        );
                        if (data.activePin) setConfirmedPin(data.activePin);
                        recordAndAdvance({
                          task: currentTask,
                          status: data.status,
                          matchedTitle: data.matchedTitle ?? null,
                          matchedPack: data.matchedPack ?? null,
                          recommendedQty: packInfo.qty,
                          quantityNote: packInfo.note,
                          subStoreLabel,
                          amazonScope: usedScope,
                          confirmedPin: data.activePin ?? confirmedPin,
                          price: typeof data.price === 'number' && data.price > 0 ? data.price : null,
                          mrpPrice: typeof data.mrpPrice === 'number' && data.mrpPrice > 0 ? data.mrpPrice : null,
                          inStock: data.inStock ?? data.status === 'captured',
                          availableQty: data.availableQty ?? null,
                          maxOrderQty: data.maxOrderQty ?? null,
                          sourceUrl: data.url || activeUrl || currentTask.searchUrl,
                          sourceKind: 'webview_auto',
                        });
                      }
                    } catch {
                      // Ignore unrelated page messages
                    }
                  }}
                />
              ) : null}

              {/* Calm Agent Status Curtain (covers raw webpages while automating) */}
              {curtainVisible && currentTask ? (
                <View style={styles.curtain}>
                  <View style={styles.agentBadge}>
                    <ActivityIndicator size="small" color="#0F766E" />
                    <Text style={styles.agentBadgeText}>AGENT WORKING</Text>
                  </View>

                  <PlatformLogo platformKey={currentTask.platform} size={52} />
                  <Text style={styles.curtainTitle}>{statusLine}</Text>
                  <Text style={styles.curtainSub}>
                    {APP_CONFIG.appName} is checking your connected store session calmly — it will pause and show the page only if a login or address tap is needed.
                  </Text>

                  <View style={styles.logCard}>
                    {logSteps.map((st) => (
                      <View key={st.id} style={styles.logRow}>
                        {st.state === 'done' ? (
                          <Ionicons name="checkmark-circle" size={16} color="#059669" />
                        ) : st.state === 'warn' ? (
                          <Ionicons name="alert-circle" size={16} color="#D97706" />
                        ) : (
                          <ActivityIndicator size="small" color="#0F766E" />
                        )}
                        <Text
                          style={[
                            styles.logText,
                            st.state === 'done' && { color: '#065F46' },
                          ]}
                          numberOfLines={2}
                        >
                          {st.label}
                        </Text>
                      </View>
                    ))}
                  </View>

                  <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
                    <Pressable onPress={() => setShowBrowser(true)} style={styles.curtainGhostBtn}>
                      <Ionicons name="eye-outline" size={14} color="#0F766E" />
                      <Text style={styles.curtainGhostText}>Show Browser</Text>
                    </Pressable>
                    <Pressable onPress={handleSkipCurrent} style={styles.curtainSkipBtn}>
                      <Text style={styles.curtainSkipText}>Skip Item</Text>
                    </Pressable>
                  </View>
                </View>
              ) : null}
            </View>
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFFFF' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#E2E8F0', gap: 8 },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 2, width: 64 },
  backText: { fontSize: 13, fontWeight: '700', color: '#475569' },
  title: { fontSize: 14.5, fontWeight: '800', color: COLORS.obsidian },
  subtitle: { fontSize: 11, color: '#64748B', marginTop: 1 },
  toggleBrowserBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 999, backgroundColor: '#F0FDFA', borderWidth: 1, borderColor: '#99F6E4' },
  toggleBrowserText: { fontSize: 11.5, fontWeight: '700', color: '#0F766E' },
  progressTrack: { height: 3, backgroundColor: '#E2E8F0' },
  progressFill: { height: '100%', backgroundColor: '#0F766E' },
  pinBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 7, backgroundColor: '#0F172A' },
  pinBannerText: { fontSize: 12, fontWeight: '600', color: '#FFFFFF' },
  pinBannerCode: { fontWeight: '900', color: '#FDE68A', letterSpacing: 0.4 },
  copyPinBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: '#FDE68A' },
  copyPinBtnDone: { backgroundColor: '#A7F3D0' },
  copyPinBtnText: { fontSize: 11, fontWeight: '800', color: '#0F172A' },
  stageContainer: { flex: 1 },
  viewer: { flex: 1, position: 'relative', backgroundColor: '#F8FAFC' },
  pauseBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 9, backgroundColor: '#FEF3C7', borderBottomWidth: 1, borderBottomColor: '#FCD34D' },
  pauseBannerText: { flex: 1, fontSize: 11.5, fontWeight: '600', color: '#92400E', lineHeight: 16 },
  resumeBtn: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: '#0F766E' },
  resumeBtnText: { fontSize: 11.5, fontWeight: '800', color: '#FFFFFF' },
  skipInline: { fontSize: 11.5, fontWeight: '700', color: '#78350F', paddingHorizontal: 4 },
  curtain: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  agentBadge: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999, backgroundColor: '#CCFBF1' },
  agentBadgeText: { fontSize: 10.5, fontWeight: '800', color: '#0F766E', letterSpacing: 0.6 },
  curtainTitle: { fontSize: 17, fontWeight: '800', color: COLORS.obsidian, textAlign: 'center', marginTop: 4 },
  curtainSub: { fontSize: 12.5, color: '#64748B', textAlign: 'center', lineHeight: 18, maxWidth: 320 },
  logCard: { width: '100%', maxWidth: 340, padding: 14, borderRadius: 16, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', gap: 10, marginTop: 6 },
  logRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  logText: { flex: 1, fontSize: 12.5, fontWeight: '600', color: '#334155' },
  curtainGhostBtn: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#99F6E4' },
  curtainGhostText: { fontSize: 12.5, fontWeight: '700', color: '#0F766E' },
  curtainSkipBtn: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, backgroundColor: '#F1F5F9' },
  curtainSkipText: { fontSize: 12.5, fontWeight: '700', color: '#475569' },
  webFallbackCard: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 24, gap: 12 },
  webIconCircle: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#E6F7F4', alignItems: 'center', justifyContent: 'center' },
  webCardTitle: { fontSize: 16, fontWeight: '800', color: COLORS.obsidian, textAlign: 'center' },
  webCardSub: { fontSize: 12.5, color: '#64748B', textAlign: 'center', lineHeight: 18 },
  webLaunchBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, backgroundColor: '#F0FDFA', borderWidth: 1, borderColor: '#0F766E' },
  webLaunchBtnText: { fontSize: 12.5, fontWeight: '700', color: '#0F766E' },
  manualBox: { width: '100%', maxWidth: 360, padding: 14, borderRadius: 14, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E2E8F0', marginTop: 8 },
  manualLabel: { fontSize: 11.5, fontWeight: '700', color: '#475569' },
  manualInput: { flex: 1, borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, fontSize: 14, fontWeight: '700', color: COLORS.obsidian },
  manualSaveBtn: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 10, backgroundColor: '#0F766E', justifyContent: 'center' },
  manualSaveText: { fontSize: 12.5, fontWeight: '800', color: '#FFFFFF' },
  summaryScroll: { padding: 18, gap: 14 },
  summaryHero: { padding: 18, borderRadius: 18, backgroundColor: '#ECFDF5', borderWidth: 1, borderColor: '#A7F3D0', alignItems: 'center', gap: 6 },
  summaryTitle: { fontSize: 18, fontWeight: '800', color: '#065F46' },
  summarySub: { fontSize: 12.5, color: '#047857', textAlign: 'center', lineHeight: 18 },
  summaryTotal: { fontSize: 16, fontWeight: '800', color: COLORS.obsidian, marginTop: 4 },
  infoNote: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 11, borderRadius: 12, backgroundColor: '#F0F9FF', borderWidth: 1, borderColor: '#BAE6FD', flexWrap: 'wrap' },
  infoNoteText: { flex: 1, fontSize: 11.5, color: '#0C4A6E', lineHeight: 16 },
  infoNoteLink: { fontSize: 11.5, fontWeight: '800', color: '#0369A1', textDecorationLine: 'underline' },
  resultRow: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#E2E8F0' },
  resultName: { fontSize: 13, fontWeight: '800', color: COLORS.obsidian },
  resultMeta: { fontSize: 11, color: '#64748B', marginTop: 2 },
  resultPrice: { fontSize: 15, fontWeight: '800', color: '#047857' },
  resultUnitSub: { fontSize: 10.5, fontWeight: '600', color: '#64748B' },
  resultMuted: { fontSize: 11.5, fontWeight: '700', color: '#64748B' },
  primaryCta: { marginTop: 8, backgroundColor: '#0F766E', borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  primaryCtaText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  secondaryLink: { fontSize: 13, fontWeight: '700', color: '#475569' },
});
