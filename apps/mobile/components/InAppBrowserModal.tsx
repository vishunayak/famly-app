import React, { useRef, useState } from 'react';
import { APP_CONFIG } from '../services/apiClient';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { PlatformWebView, WebView } from '../screens/poc/PlatformWebView';
import { COLORS } from '../theme/colors';

const MOBILE_USER_AGENT =
  Platform.OS === 'ios'
    ? 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'
    : 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';

const WEBVIEW_DETECT_SCRIPT = `
  (function() {
    try {
      var text = (document.body && document.body.innerText ? document.body.innerText : '').toLowerCase();
      if (!text || text.length < 40) return;

      var unavailSignals = [
        "we don't deliver",
        "not serviceable",
        "not available at your location",
        "currently unavailable in your area",
        "coming soon to your area",
        "sorry, we are not available",
        "does not deliver to this"
      ];
      var availSignals = [
        "add to cart",
        "buy now",
        "add to bag",
        "delivering in",
        "in stock"
      ];

      var matched = null;
      var serviceable = null;
      for (var i = 0; i < unavailSignals.length; i++) {
        if (text.indexOf(unavailSignals[i]) !== -1) {
          serviceable = false;
          matched = unavailSignals[i];
          break;
        }
      }
      if (serviceable === null) {
        for (var j = 0; j < availSignals.length; j++) {
          if (text.indexOf(availSignals[j]) !== -1) {
            serviceable = true;
            matched = availSignals[j];
            break;
          }
        }
      }

      var priceMatch = text.match(/₹\\s?(\\d{1,5}(?:,\\d{3})?)/);
      var detectedPrice = priceMatch ? Number(priceMatch[1].replace(/,/g, '')) : null;

      // Live stock / max-order-cap detection
      var outOfStock = /\\b(out of stock|currently out of stock|sold out)\\b/.test(text);
      var availMatch = text.match(/\\bonly\\s+(\\d{1,2})\\s+left\\b/);
      var maxMatch = text.match(/\\b(?:max(?:imum)?(?:\\s+qty|\\s+quantity)?|limit(?:ed)?\\s+to|up\\s+to)\\s*:?\\s*(\\d{1,2})(?:\\s*(?:per\\s+order|packs?|units?|items?))?/);
      var availableQty = outOfStock ? 0 : (availMatch ? Number(availMatch[1]) : null);
      var maxOrderQty = maxMatch ? Number(maxMatch[1]) : null;
      if (outOfStock) {
        serviceable = serviceable === null ? true : serviceable;
      }

      if ((serviceable !== null || detectedPrice !== null || availableQty !== null || maxOrderQty !== null || outOfStock) && window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify({
          type: 'STORE_SIGNAL',
          serviceable: serviceable,
          detectedPrice: detectedPrice && detectedPrice > 0 ? detectedPrice : null,
          availableQty: availableQty,
          maxOrderQty: maxOrderQty,
          inStock: outOfStock ? false : null,
          matchedSignal: matched,
          url: window.location.href
        }));
      }
    } catch (e) {}
  })();
  true;
`;

interface InAppBrowserModalProps {
  visible: boolean;
  url: string;
  title: string;
  subtitle?: string;
  pincode?: string;
  expectedPrice?: number | null;
  requestedPacks?: number;
  packLabel?: string;
  showServiceabilityPrompt?: boolean;
  onVerifyServiceability?: (delivers: boolean) => void;
  onReportStockCap?: (maxQty: number) => void;
  onConfirmOrder?: () => void;
  onAutoDetected?: (signal: {
    serviceable: boolean | null;
    detectedPrice: number | null;
    availableQty: number | null;
    maxOrderQty: number | null;
    inStock: boolean | null;
    sourceUrl: string;
  }) => void;
  onClose: () => void;
}

function getDisplayHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export const InAppBrowserModal: React.FC<InAppBrowserModalProps> = ({
  visible,
  url,
  title,
  subtitle,
  pincode,
  expectedPrice,
  requestedPacks,
  packLabel,
  showServiceabilityPrompt = false,
  onVerifyServiceability,
  onReportStockCap,
  onConfirmOrder,
  onAutoDetected,
  onClose,
}) => {
  const webViewRef = useRef<WebView | null>(null);
  const autoSentRef = useRef<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [canGoBack, setCanGoBack] = useState(false);
  const [canGoForward, setCanGoForward] = useState(false);
  const [currentUrl, setCurrentUrl] = useState(url);
  const [copied, setCopied] = useState(false);
  const [pinCopied, setPinCopied] = useState(false);
  const [promptDismissed, setPromptDismissed] = useState(false);
  const [troubleOpen, setTroubleOpen] = useState(false);
  const [autoBadge, setAutoBadge] = useState<string | null>(null);

  const displayUrl = currentUrl || url;
  const host = getDisplayHost(displayUrl);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.root}>
        {/* In-App Header */}
        <View style={styles.header}>
          <Pressable onPress={onClose} style={styles.doneBtn} hitSlop={8}>
            <Ionicons name="chevron-back" size={18} color="#0F766E" />
            <Text style={styles.doneText}>Back to Cart</Text>
          </Pressable>
          <View style={{ flex: 1, alignItems: 'center', paddingHorizontal: 6 }}>
            <Text style={styles.title} numberOfLines={1}>
              {title}
            </Text>
            <View style={styles.urlRow}>
              <Ionicons name="lock-closed" size={10} color="#059669" />
              <Text style={styles.hostText} numberOfLines={1}>
                {subtitle ? `${subtitle} · ${host}` : host}
              </Text>
            </View>
          </View>
          <View style={{ width: 92, alignItems: 'flex-end' }}>
            {loading && Platform.OS !== 'web' ? (
              <ActivityIndicator size="small" color="#0F766E" />
            ) : (
              <Pressable
                onPress={() => {
                  setLoadError(null);
                  setLoading(true);
                  webViewRef.current?.reload();
                }}
                hitSlop={8}
                style={styles.iconBtn}
              >
                <Ionicons name="refresh" size={18} color="#475569" />
              </Pressable>
            )}
          </View>
        </View>

        {/* Sticky High-Contrast Parent PIN Banner + 1-Tap Copy */}
        {pincode ? (
          <View style={styles.pinBanner}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
              <Ionicons name="location" size={14} color="#FDE68A" />
              <Text style={styles.pinBannerText} numberOfLines={1}>
                Ordering for Parent PIN: <Text style={styles.pinBannerCode}>{pincode}</Text>
              </Text>
            </View>
            <Pressable
              onPress={() => {
                Clipboard.setStringAsync(pincode).catch(() => undefined);
                setPinCopied(true);
                setTimeout(() => setPinCopied(false), 2000);
              }}
              style={[styles.copyPinBtn, pinCopied && styles.copyPinBtnDone]}
            >
              <Ionicons
                name={pinCopied ? 'checkmark' : 'copy-outline'}
                size={12}
                color={pinCopied ? '#065F46' : '#0F172A'}
              />
              <Text style={[styles.copyPinBtnText, pinCopied && { color: '#065F46' }]}>
                {pinCopied ? 'Copied!' : 'Copy PIN'}
              </Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.banner}>
            <Ionicons name="shield-checkmark-outline" size={13} color="#0F766E" />
            <Text style={styles.bannerText} numberOfLines={1}>
              Browsing {title} inside {APP_CONFIG.appName} — tap Back to Cart anytime
            </Text>
          </View>
        )}

        {/* Embedded Viewer */}
        <View style={styles.viewer}>
          {Platform.OS === 'web' ? (
            <View style={styles.webFallbackCard}>
              <View style={styles.webIconCircle}>
                <Ionicons name="globe-outline" size={32} color="#0F766E" />
              </View>
              <Text style={styles.webCardTitle}>Open {title} to Check Live Availability</Text>
              <Text style={styles.webCardSub}>
                Desktop web browsers block embedded store previews (X-Frame-Options). On iOS/Android Expo Go, this loads natively inside {APP_CONFIG.appName}.
              </Text>
              <Text style={styles.webUrlBox} numberOfLines={2}>
                {displayUrl}
              </Text>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
                <Pressable
                  onPress={() => {
                    Linking.openURL(displayUrl).catch(() => undefined);
                  }}
                  style={styles.webPrimaryBtn}
                >
                  <Ionicons name="open-outline" size={16} color="#FFFFFF" />
                  <Text style={styles.webPrimaryBtnText}>Launch Store</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    Clipboard.setStringAsync(displayUrl).catch(() => undefined);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1800);
                  }}
                  style={styles.webSecondaryBtn}
                >
                  <Ionicons name={copied ? 'checkmark' : 'copy-outline'} size={15} color="#0F766E" />
                  <Text style={styles.webSecondaryBtnText}>{copied ? 'Copied' : 'Copy Link'}</Text>
                </Pressable>
              </View>
              {onConfirmOrder ? (
                <Pressable
                  onPress={onConfirmOrder}
                  style={[styles.webPrimaryBtn, { backgroundColor: '#059669', marginTop: 8 }]}
                >
                  <Ionicons name="checkmark-circle-outline" size={16} color="#FFFFFF" />
                  <Text style={styles.webPrimaryBtnText}>Order Placed? Save to {APP_CONFIG.appName}</Text>
                </Pressable>
              ) : null}
            </View>
          ) : loadError ? (
            <View style={styles.webFallbackCard}>
              <View style={[styles.webIconCircle, { backgroundColor: '#FEF3C7' }]}>
                <Ionicons name="alert-circle-outline" size={32} color="#B45309" />
              </View>
              <Text style={styles.webCardTitle}>Could not load {title}</Text>
              <Text style={styles.webCardSub}>{loadError}</Text>
              <Pressable
                onPress={() => {
                  setLoadError(null);
                  setLoading(true);
                  webViewRef.current?.reload();
                }}
                style={styles.webPrimaryBtn}
              >
                <Ionicons name="refresh" size={16} color="#FFFFFF" />
                <Text style={styles.webPrimaryBtnText}>Retry</Text>
              </Pressable>
            </View>
          ) : (
            <PlatformWebView
              ref={webViewRef}
              source={{ uri: url }}
              userAgent={MOBILE_USER_AGENT}
              startInLoadingState
              javaScriptEnabled
              domStorageEnabled
              sharedCookiesEnabled
              thirdPartyCookiesEnabled
              onLoadStart={() => {
                setLoading(true);
                setLoadError(null);
              }}
              onLoadEnd={() => {
                setLoading(false);
                webViewRef.current?.injectJavaScript(WEBVIEW_DETECT_SCRIPT);
              }}
              onMessage={(event) => {
                try {
                  const data = JSON.parse(event.nativeEvent.data) as {
                    type?: string;
                    serviceable?: boolean | null;
                    detectedPrice?: number | null;
                    availableQty?: number | null;
                    maxOrderQty?: number | null;
                    inStock?: boolean | null;
                    url?: string;
                  };
                  if (data.type !== 'STORE_SIGNAL') return;
                  const sigKey = `${data.serviceable}|${data.detectedPrice}|${data.availableQty}|${data.maxOrderQty}|${data.inStock}|${data.url || url}`;
                  if (autoSentRef.current === sigKey) return;
                  autoSentRef.current = sigKey;
                  const capNum =
                    typeof data.maxOrderQty === 'number'
                      ? data.maxOrderQty
                      : typeof data.availableQty === 'number'
                      ? data.availableQty
                      : null;
                  if (data.inStock === false) {
                    setAutoBadge(`Out of stock on ${title} — we've noted this`);
                  } else if (capNum !== null) {
                    setAutoBadge(`Limit noted: max ${capNum} pack${capNum === 1 ? '' : 's'} — we'll help split the rest`);
                  } else if (
                    typeof data.detectedPrice === 'number' &&
                    typeof expectedPrice === 'number' &&
                    Math.abs(data.detectedPrice - expectedPrice) >= 5
                  ) {
                    setAutoBadge(
                      `Price updated: ₹${data.detectedPrice} (was ₹${expectedPrice}) — saved for your family`
                    );
                  } else if (data.serviceable === false) {
                    setAutoBadge(`Not delivering to ${pincode || 'this PIN'} — noted`);
                  } else if (data.serviceable === true && data.detectedPrice) {
                    setAutoBadge(`Verified live · ₹${data.detectedPrice}`);
                  }
                  onAutoDetected?.({
                    serviceable: typeof data.serviceable === 'boolean' ? data.serviceable : null,
                    detectedPrice: typeof data.detectedPrice === 'number' ? data.detectedPrice : null,
                    availableQty: typeof data.availableQty === 'number' ? data.availableQty : null,
                    maxOrderQty: typeof data.maxOrderQty === 'number' ? data.maxOrderQty : null,
                    inStock: typeof data.inStock === 'boolean' ? data.inStock : null,
                    sourceUrl: data.url || url,
                  });
                } catch {
                  // ignore unrelated postMessage payloads
                }
              }}
              onError={(e) => {
                setLoading(false);
                setLoadError(e.nativeEvent.description || 'Network error while opening store.');
              }}
              onHttpError={(e) => {
                if (e.nativeEvent.statusCode >= 400) {
                  setLoading(false);
                  setLoadError(`Store returned HTTP ${e.nativeEvent.statusCode}.`);
                }
              }}
              onNavigationStateChange={(nav) => {
                setCanGoBack(nav.canGoBack);
                setCanGoForward(nav.canGoForward);
                if (nav.url) setCurrentUrl(nav.url);
              }}
              renderLoading={() => (
                <View style={styles.loadingOverlay}>
                  <ActivityIndicator size="large" color="#0F766E" />
                  <Text style={styles.loadingText}>Opening {title} in {APP_CONFIG.appName}…</Text>
                </View>
              )}
              style={{ flex: 1 }}
            />
          )}
        </View>

        {/* Auto-Detected Signal Pill */}
        {autoBadge ? (
          <View style={styles.autoBanner}>
            <Ionicons name="sparkles" size={12} color="#0F766E" />
            <Text style={styles.autoBannerText}>{autoBadge}</Text>
          </View>
        ) : null}

        {/* Quiet, non-nagging expandable helper (hidden during normal shopping!) */}
        {((onReportStockCap && requestedPacks && requestedPacks > 1) ||
          (pincode && onVerifyServiceability && showServiceabilityPrompt && !promptDismissed)) ? (
          <View>
            <Pressable
              onPress={() => setTroubleOpen((v) => !v)}
              style={styles.troubleToggle}
            >
              <Ionicons name="help-circle-outline" size={14} color="#64748B" />
              <Text style={styles.troubleToggleText}>
                Trouble delivering or limited qty?
              </Text>
              <Ionicons
                name={troubleOpen ? 'chevron-down' : 'chevron-up'}
                size={14}
                color="#64748B"
              />
            </Pressable>

            {troubleOpen ? (
              <View>
                {onReportStockCap && requestedPacks && requestedPacks > 1 ? (
                  <View style={styles.capBar}>
                    <Text style={styles.capLabel} numberOfLines={1}>
                      Store limited {packLabel || 'pack'} qty?
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 5 }}>
                      {[1, 2, 3, 0].filter((n) => n < requestedPacks).map((cap) => (
                        <Pressable
                          key={cap}
                          onPress={() => {
                            onReportStockCap(cap);
                            onClose();
                          }}
                          style={styles.capChip}
                        >
                          <Text style={styles.capChipText}>{cap === 0 ? 'Out of stock' : `Limit ${cap}`}</Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                ) : null}

                {pincode && onVerifyServiceability && showServiceabilityPrompt && !promptDismissed ? (
                  <View style={styles.verifyBar}>
                    <Text style={styles.verifyLabel} numberOfLines={1}>
                      Does {title} deliver to {pincode}?
                    </Text>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <Pressable
                        onPress={() => {
                          setPromptDismissed(true);
                          setTroubleOpen(false);
                          onVerifyServiceability(true);
                        }}
                        style={styles.verifyYesBtn}
                      >
                        <Ionicons name="checkmark-circle" size={14} color="#047857" />
                        <Text style={styles.verifyYesText}>Yes</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => {
                          onVerifyServiceability(false);
                          onClose();
                        }}
                        style={styles.verifyNoBtn}
                      >
                        <Ionicons name="close-circle" size={14} color="#B45309" />
                        <Text style={styles.verifyNoText}>No</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Bottom Navigation Bar (Native) */}
        {Platform.OS !== 'web' ? (
          <View style={styles.footer}>
            <Pressable
              disabled={!canGoBack}
              onPress={() => webViewRef.current?.goBack()}
              style={[styles.navBtn, !canGoBack && { opacity: 0.35 }]}
              hitSlop={8}
            >
              <Ionicons name="arrow-back" size={20} color={COLORS.obsidian} />
            </Pressable>
            <Pressable
              disabled={!canGoForward}
              onPress={() => webViewRef.current?.goForward()}
              style={[styles.navBtn, !canGoForward && { opacity: 0.35 }]}
              hitSlop={8}
            >
              <Ionicons name="arrow-forward" size={20} color={COLORS.obsidian} />
            </Pressable>
            <Pressable
              onPress={() => {
                setLoadError(null);
                setLoading(true);
                webViewRef.current?.reload();
              }}
              style={styles.navBtn}
              hitSlop={8}
            >
              <Ionicons name="reload" size={18} color={COLORS.obsidian} />
            </Pressable>
            {onConfirmOrder ? (
              <Pressable onPress={onConfirmOrder} style={[styles.closePill, { backgroundColor: '#059669' }]}>
                <Text style={styles.closePillText}>Order Placed ✓</Text>
              </Pressable>
            ) : (
              <Pressable onPress={onClose} style={styles.closePill}>
                <Text style={styles.closePillText}>Done</Text>
              </Pressable>
            )}
          </View>
        ) : null}
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FFFFFF' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  doneBtn: { flexDirection: 'row', alignItems: 'center', gap: 2, width: 92 },
  doneText: { fontSize: 12.5, fontWeight: '800', color: '#0F766E' },
  title: { fontSize: 14, fontWeight: '800', color: COLORS.obsidian },
  urlRow: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 1 },
  hostText: { fontSize: 10.5, fontWeight: '600', color: '#64748B' },
  iconBtn: { padding: 4 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#F0FDFA',
    borderBottomWidth: 1,
    borderBottomColor: '#CCFBF1',
  },
  bannerText: { fontSize: 11, fontWeight: '600', color: '#0F766E' },
  pinBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#0F172A',
  },
  pinBannerText: { fontSize: 12, fontWeight: '600', color: '#FFFFFF' },
  pinBannerCode: { fontWeight: '900', color: '#FDE68A', letterSpacing: 0.4 },
  copyPinBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#FDE68A',
  },
  copyPinBtnDone: { backgroundColor: '#DCFCE7' },
  copyPinBtnText: { fontSize: 11, fontWeight: '800', color: '#0F172A' },
  viewer: { flex: 1, backgroundColor: '#F8FAFC' },
  webFallbackCard: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    gap: 10,
  },
  webIconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#E6F7F4',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  webCardTitle: { fontSize: 16, fontWeight: '800', color: COLORS.obsidian, textAlign: 'center' },
  webCardSub: { fontSize: 12.5, color: '#64748B', textAlign: 'center', lineHeight: 18, maxWidth: 360 },
  webUrlBox: {
    fontSize: 11,
    color: '#334155',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    maxWidth: 400,
  },
  webPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: '#0F766E',
  },
  webPrimaryBtnText: { fontSize: 13, fontWeight: '800', color: '#FFFFFF' },
  webSecondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#99F6E4',
  },
  webSecondaryBtnText: { fontSize: 13, fontWeight: '800', color: '#0F766E' },
  loadingOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: '#F8FAFC',
  },
  loadingText: { fontSize: 13, fontWeight: '600', color: '#475569' },
  autoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 5,
    backgroundColor: '#DCFCE7',
    borderTopWidth: 1,
    borderTopColor: '#86EFAC',
  },
  autoBannerText: { fontSize: 11, fontWeight: '800', color: '#065F46' },
  troubleToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 7,
    backgroundColor: '#F8FAFC',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  troubleToggleText: { fontSize: 11.5, fontWeight: '600', color: '#64748B' },
  capBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 7,
    backgroundColor: '#FFFBEB',
    borderTopWidth: 1,
    borderTopColor: '#FDE68A',
  },
  capLabel: { flex: 1, fontSize: 11, fontWeight: '700', color: '#92400E' },
  capChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#F59E0B',
  },
  capChipText: { fontSize: 11, fontWeight: '800', color: '#B45309' },
  verifyBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: '#F8FAFC',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  verifyLabel: { flex: 1, fontSize: 11.5, fontWeight: '700', color: COLORS.obsidian },
  verifyYesBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
  },
  verifyYesText: { fontSize: 11, fontWeight: '800', color: '#047857' },
  verifyNoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FCD34D',
  },
  verifyNoText: { fontSize: 11, fontWeight: '800', color: '#B45309' },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
  },
  navBtn: { padding: 6 },
  closePill: {
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#0F766E',
  },
  closePillText: { fontSize: 12.5, fontWeight: '800', color: '#FFFFFF' },
});
