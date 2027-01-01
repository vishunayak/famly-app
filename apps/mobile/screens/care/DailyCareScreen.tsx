import React, { useMemo, useState } from 'react';
import { APP_CONFIG } from '../../services/apiClient';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { CareStackParamList } from '../../types';
import { useApp } from '../../context/AppContext';
import { ScreenContainer } from '../../components/ScreenContainer';
import { Header } from '../../components/Header';
import { Card } from '../../components/Card';
import { Badge } from '../../components/Badge';
import { Button } from '../../components/Button';
import { CareGuidedOnboarding } from '../../components/CareGuidedOnboarding';
import { CoPilotWebViewModal } from '../poc/CoPilotWebViewModal';
import { CATALOG_PLATFORMS, CatalogPlatformKey } from '../poc/catalog';
import {
  DEFAULT_PARENT_PIN,
  openLiveUrl,
  POC_PLATFORMS,
  PoCFixtureItem,
  PoCPlatformKey,
} from '../poc/types';
import {
  BucketRecurrence,
  CarePickedEntry,
  useCareSetup,
} from './careSetupStore';
import { COLORS, GRADIENTS, RADIUS, SHADOWS, SPACING } from '../../theme/colors';

type Props = NativeStackScreenProps<CareStackParamList, 'DailyCareHome'>;

export const DailyCareScreen: React.FC<Props> = () => {
  const {
    parentAddress,
    householdPrefs,
    toggleHouseholdPref,
    monthlyBudgetCap,
    setMonthlyBudgetCap,
    spentThisMonth,
    savedThisMonthBase,
    recordCheckoutOrders,
    showToast,
  } = useApp();

  const {
    onboardingDone,
    selectedPlatforms,
    pickedEntries,
    medicineRecurrence,
    groceryRecurrence,
    linkedRx,
    setOnboardingDone,
    togglePlatform,
    setMedicineRecurrence,
    setGroceryRecurrence,
    addOrSelectOffer,
    updatePickedQty,
    removePickedEntry,
    replacePickedEntry,
    deriveFromPrescription,
  } = useCareSetup();

  const [careTab, setCareTab] = useState<'cart' | 'prefs'>('cart');
  const [wizardInitialStep, setWizardInitialStep] = useState<1 | 2 | 3 | 4>(1);
  const [activeCoPilotPlatform, setActiveCoPilotPlatform] =
    useState<PoCPlatformKey | null>(null);
  const [customUrls, setCustomUrls] = useState<Record<string, string>>({});

  // Single unified source of truth — zero duplicate mock carts!
  const medicineEntries = useMemo(
    () => pickedEntries.filter((e) => e.sku.category !== 'Grocery'),
    [pickedEntries]
  );
  const groceryEntries = useMemo(
    () => pickedEntries.filter((e) => e.sku.category === 'Grocery'),
    [pickedEntries]
  );

  const totals = useMemo(() => {
    return pickedEntries.reduce(
      (acc, e) => ({
        price: acc.price + e.offer.price * e.qty,
        mrp: acc.mrp + e.offer.mrp * e.qty,
        count: acc.count + e.qty,
      }),
      { price: 0, mrp: 0, count: 0 }
    );
  }, [pickedEntries]);

  const savings = Math.max(0, totals.mrp - totals.price);
  const totalSavedThisMonth = savedThisMonthBase + savings;
  const projectedSpend = spentThisMonth + totals.price;
  const budgetPct = Math.min(
    100,
    Math.round((projectedSpend / monthlyBudgetCap) * 100)
  );
  const overBudgetBy = Math.max(0, projectedSpend - monthlyBudgetCap);

  const pickedByPlatform = useMemo(() => {
    const acc: Partial<Record<CatalogPlatformKey, CarePickedEntry[]>> = {};
    pickedEntries.forEach((e) => {
      const k = e.offer.platform;
      acc[k] = [...(acc[k] || []), e];
    });
    return acc;
  }, [pickedEntries]);

  const buildCoPilotItems = (platform: PoCPlatformKey): PoCFixtureItem[] =>
    (pickedByPlatform[platform] || []).map((e) => ({
      id: e.sku.id,
      platform,
      label: `${e.sku.canonicalName} (${e.sku.packSize})`,
      shortLabel: e.sku.shortLabel,
      defaultUrl: customUrls[e.sku.id] || e.offer.exactUrl,
      expectedPrice: e.offer.price,
      mrp: e.offer.mrp,
      priceNote: `${e.sku.packSize} • ${e.sku.parentFitLabel}`,
      matchSpec: e.sku.matchSpec,
    }));

  const handleLaunchCareCoPilot = (platform: PoCPlatformKey) => {
    const items = buildCoPilotItems(platform);
    if (items.length === 0) return;
    if (Platform.OS === 'web') {
      openLiveUrl(items[0].defaultUrl, POC_PLATFORMS[platform].windowName);
    }
    setActiveCoPilotPlatform(platform);
  };

  const openWizardAt = (step: 1 | 2 | 3 | 4) => {
    setWizardInitialStep(step);
    setOnboardingDone(false);
  };

  const coPilotModalItems = activeCoPilotPlatform
    ? buildCoPilotItems(activeCoPilotPlatform)
    : [];
  const coPilotHasRx = activeCoPilotPlatform
    ? (pickedByPlatform[activeCoPilotPlatform] || []).some(
        (e) => e.fromRx || e.sku.requiresRx
      )
    : false;

  const coPilotModalElement =
    activeCoPilotPlatform && coPilotModalItems.length > 0 ? (
      <CoPilotWebViewModal
        visible={Boolean(activeCoPilotPlatform)}
        platformConfig={{
          ...POC_PLATFORMS[activeCoPilotPlatform],
          items: coPilotModalItems,
        }}
        selectedItems={coPilotModalItems}
        quantities={(pickedByPlatform[activeCoPilotPlatform] || []).reduce<
          Record<string, number>
        >((m, e) => {
          m[e.sku.id] = e.qty;
          return m;
        }, {})}
        itemUrls={coPilotModalItems.reduce<Record<string, string>>((m, i) => {
          m[i.id] = customUrls[i.id] || i.defaultUrl;
          return m;
        }, {})}
        cartUrl={POC_PLATFORMS[activeCoPilotPlatform].defaultCartUrl}
        pinCode={DEFAULT_PARENT_PIN}
        linkedRx={coPilotHasRx ? linkedRx : null}
        onUpdateItemUrl={(id, url) =>
          setCustomUrls((prev) => ({ ...prev, [id]: url }))
        }
        onClose={() => setActiveCoPilotPlatform(null)}
        onSwitchPlatform={(next) => {
          if ((pickedByPlatform[next] || []).length > 0) {
            setActiveCoPilotPlatform(next);
          } else {
            setActiveCoPilotPlatform(null);
          }
        }}
        onUrlLoaded={() => {}}
        onAutoAddAttempt={() => {}}
        onManualMarkAdded={() => {}}
        onUpiIntent={() => {}}
        onGoToCart={() => {}}
        onOrderConfirmed={(platform, _src, orderId) => {
          const entries = pickedByPlatform[platform] || [];
          const paid = entries.reduce((s, e) => s + e.offer.price * e.qty, 0);
          const saved = entries.reduce(
            (s, e) => s + Math.max(0, e.offer.mrp - e.offer.price) * e.qty,
            0
          );
          recordCheckoutOrders(Math.round(paid), Math.round(saved), 1);
          showToast(
            `Order placed on ${POC_PLATFORMS[platform].displayName}${
              orderId ? ` (#${orderId})` : ''
            } — budget updated!`,
            'success'
          );
        }}
      />
    ) : null;

  // Prompt-driven onboarding on first visit (or when adding items / re-running Setup)
  if (!onboardingDone) {
    return (
      <ScreenContainer>
        <CareGuidedOnboarding
          initialStep={wizardInitialStep}
          selectedPlatforms={selectedPlatforms}
          pickedEntries={pickedEntries}
          medicineRecurrence={medicineRecurrence}
          groceryRecurrence={groceryRecurrence}
          linkedRx={linkedRx}
          onTogglePlatform={togglePlatform}
          onSetMedicineRecurrence={setMedicineRecurrence}
          onSetGroceryRecurrence={setGroceryRecurrence}
          onDeriveFromRx={() => {
            deriveFromPrescription();
            showToast('Rx linked — medicines, qty & Monthly reminder set!', 'success');
          }}
          onAddOrSelectOffer={addOrSelectOffer}
          onReplacePickedEntry={replacePickedEntry}
          onUpdateQty={updatePickedQty}
          onRemoveEntry={removePickedEntry}
          onComplete={() => setOnboardingDone(true)}
          onLaunchCoPilot={handleLaunchCareCoPilot}
        />
        {coPilotModalElement}
      </ScreenContainer>
    );
  }

  const renderBucketItems = (entries: CarePickedEntry[]) =>
    entries.map((entry) => {
      const meta = CATALOG_PLATFORMS[entry.offer.platform];
      const liveCapable =
        entry.offer.platform === 'tata_1mg' ||
        entry.offer.platform === 'amazon_pharmacy';
      return (
        <View key={entry.sku.id} style={styles.itemRow}>
          <View style={{ flex: 1 }}>
            <View style={styles.itemNameRow}>
              <Text style={styles.itemName} numberOfLines={1}>
                {entry.sku.shortLabel}
              </Text>
              {entry.fromRx ? (
                <View style={styles.rxTinyPill}>
                  <Text style={styles.rxTinyText}>Rx</Text>
                </View>
              ) : null}
            </View>
            <Text style={styles.itemMeta}>
              {meta.shortName} • ₹{entry.offer.price * entry.qty} ({entry.sku.packSize})
            </Text>
          </View>

          <View style={styles.qtyBox}>
            <Pressable
              onPress={() => updatePickedQty(entry.sku.id, -1)}
              style={styles.qtyBtn}
            >
              <Text style={styles.qtyBtnText}>−</Text>
            </Pressable>
            <Text style={styles.qtyVal}>{entry.qty}</Text>
            <Pressable
              onPress={() => updatePickedQty(entry.sku.id, 1)}
              style={styles.qtyBtn}
            >
              <Text style={styles.qtyBtnText}>+</Text>
            </Pressable>
          </View>

          {liveCapable ? (
            <Pressable
              onPress={() => handleLaunchCareCoPilot(entry.offer.platform as PoCPlatformKey)}
              style={styles.itemGoBtn}
              accessibilityLabel={`Open ${meta.shortName} Co-Pilot`}
            >
              <Ionicons name="open-outline" size={14} color={COLORS.primaryDark} />
            </Pressable>
          ) : null}

          <Pressable
            onPress={() => removePickedEntry(entry.sku.id)}
            hitSlop={8}
          >
            <Ionicons name="trash-outline" size={15} color={COLORS.textMuted} />
          </Pressable>
        </View>
      );
    });

  return (
    <ScreenContainer>
      <Header
        title="Daily Care"
        subtitle={`Delivering to ${parentAddress.area}, ${parentAddress.city}`}
        whatsAppThread="care"
      />

      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Single Unified Care Cart Hero */}
        <LinearGradient
          colors={GRADIENTS.heroDark}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.heroGrad}
        >
          <View style={styles.heroTop}>
            <View style={styles.heroChip}>
              <Ionicons name="cart" size={11} color="#6EE7B7" />
              <Text style={styles.heroChipText}>
                {totals.count === 0
                  ? 'CART EMPTY'
                  : `${totals.count} ITEM${totals.count === 1 ? '' : 'S'} IN CART`}
              </Text>
            </View>
            {savings > 0 ? (
              <Text style={styles.savingsTagLight}>Save ₹{savings.toFixed(0)}</Text>
            ) : null}
          </View>
          <Text style={styles.heroTitleLight}>
            {totals.count === 0
              ? 'Ready to build your Care Cart'
              : `Your Care Cart — ₹${totals.price.toFixed(0)}`}
          </Text>
          <Text style={styles.heroSubLight}>
            ₹{spentThisMonth.toLocaleString()} spent + ₹{totals.price.toFixed(0)} cart • Cap ₹
            {monthlyBudgetCap.toLocaleString()}
          </Text>
          <View style={styles.heroBudgetTrack}>
            <View
              style={[
                styles.heroBudgetFill,
                {
                  width: `${budgetPct}%`,
                  backgroundColor: overBudgetBy > 0 ? '#FDE68A' : '#6EE7B7',
                },
              ]}
            />
          </View>
          {overBudgetBy > 0 ? (
            <Text style={styles.heroOverText}>
              ⚠ Over monthly cap by ₹{overBudgetBy.toLocaleString()}
            </Text>
          ) : (
            <Text style={styles.heroSavedLine}>
              Saved ₹{totalSavedThisMonth.toFixed(0)} this month across your preferred apps
            </Text>
          )}
          <View style={styles.heroBtns}>
            <Pressable
              onPress={() => openWizardAt(3)}
              style={({ pressed }) => [styles.heroPrimaryBtn, pressed && { opacity: 0.88 }]}
            >
              <Ionicons name="add-circle" size={15} color="#06201E" />
              <Text style={styles.heroPrimaryText}>Add Items</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                deriveFromPrescription();
                showToast('Rx linked — medicines, qty & Monthly reminder set!', 'success');
              }}
              style={({ pressed }) => [styles.heroGhostBtn, pressed && { opacity: 0.8 }]}
            >
              <Ionicons name="document-text-outline" size={14} color="#FFFFFF" />
              <Text style={styles.heroGhostText}>From Rx</Text>
            </Pressable>
            <Pressable
              onPress={() => openWizardAt(1)}
              style={({ pressed }) => [styles.heroGhostBtn, pressed && { opacity: 0.8 }]}
            >
              <Ionicons name="sparkles-outline" size={14} color="#FFFFFF" />
              <Text style={styles.heroGhostText}>Setup</Text>
            </Pressable>
          </View>
        </LinearGradient>

        {/* Clean 2-Tab Switcher */}
        <View style={styles.careTabBar}>
          <Pressable
            onPress={() => setCareTab('cart')}
            style={[styles.careTabBtn, careTab === 'cart' && styles.careTabBtnActive]}
          >
            <Text style={[styles.careTabText, careTab === 'cart' && { color: '#FFFFFF' }]}>
              Cart ({totals.count})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setCareTab('prefs')}
            style={[styles.careTabBtn, careTab === 'prefs' && styles.careTabBtnActive]}
          >
            <Text style={[styles.careTabText, careTab === 'prefs' && { color: '#FFFFFF' }]}>
              Apps, Rules &amp; Budget
            </Text>
          </Pressable>
        </View>

        {careTab === 'cart' ? (
          <>
            {/* BUCKET 1: MEDICINES (Separated + Recurrence + Single Rx Upload) */}
            <Card padding="sm" style={styles.bucketCard}>
              <View style={styles.bucketHead}>
                <View style={styles.bucketTitleRow}>
                  <View style={[styles.bucketIcon, { backgroundColor: '#E6F7F4' }]}>
                    <Ionicons name="medkit" size={16} color={COLORS.primary} />
                  </View>
                  <View>
                    <Text style={styles.bucketTitle}>
                      Medicines ({medicineEntries.length})
                    </Text>
                    <Text style={styles.bucketSub}>
                      {medicineRecurrence} •{' '}
                      {linkedRx ? `Rx: ${linkedRx.doctor}` : 'Add via search or Rx'}
                    </Text>
                  </View>
                </View>
                <Pressable onPress={() => openWizardAt(3)}>
                  <Text style={styles.linkText}>+ Add</Text>
                </Pressable>
              </View>

              {/* Per-Bucket Recurrence Pills */}
              <View style={styles.recPills}>
                {(['One-time', 'Weekly', 'Monthly', 'Quarterly'] as BucketRecurrence[]).map(
                  (r) => (
                    <Pressable
                      key={r}
                      onPress={() => setMedicineRecurrence(r)}
                      style={[
                        styles.recPill,
                        medicineRecurrence === r && styles.recPillActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.recPillText,
                          medicineRecurrence === r && { color: '#FFFFFF' },
                        ]}
                      >
                        {r}
                      </Text>
                    </Pressable>
                  )
                )}
              </View>

              {/* Upload Once Rx Strip */}
              {linkedRx ? (
                <View style={styles.rxLinkedBox}>
                  <Ionicons name="checkmark-circle" size={15} color="#047857" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rxLinkedTitle}>
                      {linkedRx.fileName} (saved once)
                    </Text>
                    <Text style={styles.rxLinkedSub}>
                      Auto-sets qty &amp; reminder: {linkedRx.nextReminder}
                    </Text>
                  </View>
                </View>
              ) : (
                <Pressable
                  onPress={() => {
                    deriveFromPrescription();
                    showToast('Rx linked — medicines & Monthly reminder set!', 'success');
                  }}
                  style={styles.rxUploadPrompt}
                >
                  <Ionicons
                    name="document-text-outline"
                    size={15}
                    color={COLORS.primaryDark}
                  />
                  <Text style={styles.rxUploadText}>
                    Upload Rx once → auto-fill qty, refill schedule &amp; attach at pharmacy checkout
                  </Text>
                </Pressable>
              )}

              {medicineEntries.length === 0 ? (
                <Text style={styles.emptyBucketText}>
                  No medicines yet — tap + Add or From Rx above.
                </Text>
              ) : (
                <View style={styles.itemList}>{renderBucketItems(medicineEntries)}</View>
              )}
            </Card>

            {/* BUCKET 2: GROCERIES (Separated + Recurrence) */}
            <Card padding="sm" style={styles.bucketCard}>
              <View style={styles.bucketHead}>
                <View style={styles.bucketTitleRow}>
                  <View style={[styles.bucketIcon, { backgroundColor: '#FEF3C7' }]}>
                    <Ionicons name="leaf" size={16} color="#B45309" />
                  </View>
                  <View>
                    <Text style={styles.bucketTitle}>
                      Groceries ({groceryEntries.length})
                    </Text>
                    <Text style={styles.bucketSub}>
                      {groceryRecurrence} • Filtered to your dietary rules
                    </Text>
                  </View>
                </View>
                <Pressable onPress={() => openWizardAt(3)}>
                  <Text style={styles.linkText}>+ Add</Text>
                </Pressable>
              </View>

              <View style={styles.recPills}>
                {(['One-time', 'Weekly', 'Bi-weekly', 'Monthly'] as BucketRecurrence[]).map(
                  (r) => (
                    <Pressable
                      key={r}
                      onPress={() => setGroceryRecurrence(r)}
                      style={[
                        styles.recPill,
                        groceryRecurrence === r && styles.recPillActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.recPillText,
                          groceryRecurrence === r && { color: '#FFFFFF' },
                        ]}
                      >
                        {r}
                      </Text>
                    </Pressable>
                  )
                )}
              </View>

              {groceryEntries.length === 0 ? (
                <Text style={styles.emptyBucketText}>
                  No groceries yet — tap + Add to pick Atta, Oats, or Dairy.
                </Text>
              ) : (
                <View style={styles.itemList}>{renderBucketItems(groceryEntries)}</View>
              )}
            </Card>

            {/* Direct Real Co-Pilot Checkout Launchers (Grouped by Preferred App) */}
            {pickedEntries.length > 0 ? (
              <Card padding="sm" style={styles.checkoutCard}>
                <Text style={styles.checkoutKicker}>
                  CHECKOUT IN YOUR APPS (HUMAN APPROVAL)
                </Text>
                <Text style={styles.checkoutSub}>
                  Opens live Tata 1mg / Amazon inside {APP_CONFIG.appName} with your saved Rx &amp;
                  price guardrails ready — zero auto-pay.
                </Text>
                {(Object.keys(pickedByPlatform) as CatalogPlatformKey[]).map(
                  (platKey) => {
                    const meta = CATALOG_PLATFORMS[platKey];
                    const entries = pickedByPlatform[platKey] || [];
                    const sub = entries.reduce(
                      (s, e) => s + e.offer.price * e.qty,
                      0
                    );
                    const liveCapable =
                      platKey === 'tata_1mg' || platKey === 'amazon_pharmacy';
                    return liveCapable ? (
                      <Button
                        key={platKey}
                        label={`Open ${meta.shortName} Co-Pilot (${entries.length} • ₹${sub.toFixed(0)})`}
                        icon="open-outline"
                        variant={platKey === 'tata_1mg' ? 'primary' : 'dark'}
                        fullWidth
                        onPress={() => handleLaunchCareCoPilot(platKey)}
                      />
                    ) : (
                      <Button
                        key={platKey}
                        label={`Open ${meta.name} (${entries.length} • ₹${sub.toFixed(0)})`}
                        icon="open-outline"
                        variant="outline"
                        fullWidth
                        onPress={() =>
                          openLiveUrl(entries[0].offer.exactUrl, `care_${platKey}`)
                        }
                      />
                    );
                  }
                )}
              </Card>
            ) : null}
          </>
        ) : (
          <>
            {/* Preferred Shopping Apps (Child's Apps) */}
            <Card padding="sm" style={styles.prefCard}>
              <Text style={styles.checkoutKicker}>YOUR PREFERRED APPS</Text>
              <Text style={styles.prefMeta}>
                {APP_CONFIG.appName} only compares prices inside apps you already use.
              </Text>
              <View style={styles.prefRow}>
                {(Object.keys(CATALOG_PLATFORMS) as CatalogPlatformKey[]).map(
                  (key) => {
                    const meta = CATALOG_PLATFORMS[key];
                    const active = selectedPlatforms[key];
                    return (
                      <Pressable
                        key={key}
                        onPress={() => togglePlatform(key)}
                        style={[styles.prefChip, active && styles.prefChipActive]}
                      >
                        <Text
                          style={[
                            styles.prefChipText,
                            active && { color: '#FFFFFF' },
                          ]}
                        >
                          {active ? '✓ ' : '+ '}
                          {meta.name}
                        </Text>
                      </Pressable>
                    );
                  }
                )}
              </View>
            </Card>

            {/* Food & Health Rules */}
            <Card padding="sm" style={styles.prefCard}>
              <Text style={styles.checkoutKicker}>
                HOUSEHOLD FOOD &amp; HEALTH RULES
              </Text>
              {(
                [
                  { key: 'pureVeg', label: 'Pure Veg (hide meat & egg)' },
                  { key: 'jain', label: 'Jain (no onion / garlic)' },
                  { key: 'lowSodiumDiabetic', label: 'BP & Diabetic safe (flag sugar/salt)' },
                  { key: 'regionalStaples', label: `Local ${parentAddress.city} staples` },
                ] as Array<{ key: keyof typeof householdPrefs; label: string }>
              ).map((item) => (
                <View key={item.key} style={styles.switchLine}>
                  <Text style={styles.switchLabel}>{item.label}</Text>
                  <Switch
                    value={householdPrefs[item.key]}
                    onValueChange={() => toggleHouseholdPref(item.key)}
                    trackColor={{
                      false: COLORS.borderStrong,
                      true: COLORS.primaryMuted,
                    }}
                    thumbColor={
                      householdPrefs[item.key] ? COLORS.primary : COLORS.surface
                    }
                  />
                </View>
              ))}
            </Card>

            {/* Monthly Budget Cap */}
            <Card padding="sm" style={styles.prefCard}>
              <View style={styles.bucketHead}>
                <Text style={styles.checkoutKicker}>MONTHLY BUDGET CAP</Text>
                <Badge
                  compact
                  tone="success"
                  label={`₹${(monthlyBudgetCap / 1000).toFixed(0)}k / mo`}
                />
              </View>
              <View style={styles.recPills}>
                {[5000, 8000, 12000, 15000].map((cap) => (
                  <Pressable
                    key={cap}
                    onPress={() => setMonthlyBudgetCap(cap)}
                    style={[
                      styles.recPill,
                      monthlyBudgetCap === cap && styles.recPillActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.recPillText,
                        monthlyBudgetCap === cap && { color: '#FFFFFF' },
                      ]}
                    >
                      ₹{(cap / 1000).toFixed(0)}k
                    </Text>
                  </Pressable>
                ))}
              </View>
            </Card>

            <Button
              label="Re-run Guided Care Setup"
              variant="outline"
              icon="sparkles-outline"
              fullWidth
              onPress={() => openWizardAt(1)}
            />
          </>
        )}
      </ScrollView>

      {coPilotModalElement}
    </ScreenContainer>
  );
};

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: SPACING.lg,
    paddingTop: 4,
    paddingBottom: 104,
    gap: 12,
  },
  heroGrad: {
    borderRadius: 24,
    padding: 18,
    ...SHADOWS.floating,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(16,185,129,0.2)',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  heroChipText: {
    fontSize: 9.5,
    fontWeight: '800',
    color: '#6EE7B7',
    letterSpacing: 0.7,
  },
  savingsTagLight: {
    fontSize: 15,
    fontWeight: '800',
    color: '#6EE7B7',
  },
  heroTitleLight: {
    fontSize: 20,
    fontWeight: '800',
    color: '#FFFFFF',
    marginTop: 10,
    letterSpacing: -0.4,
  },
  heroSubLight: {
    fontSize: 12,
    color: 'rgba(255,255,255,0.75)',
    marginTop: 3,
    marginBottom: 8,
  },
  heroBudgetTrack: {
    height: 6,
    borderRadius: 99,
    backgroundColor: 'rgba(255,255,255,0.16)',
    overflow: 'hidden',
  },
  heroBudgetFill: {
    height: '100%',
    borderRadius: 99,
  },
  heroOverText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FDE68A',
    marginTop: 6,
  },
  heroSavedLine: {
    fontSize: 11,
    fontWeight: '700',
    color: '#A7F3D0',
    marginTop: 6,
  },
  heroBtns: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  heroPrimaryBtn: {
    flex: 1.3,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#6EE7B7',
    borderRadius: RADIUS.md,
    paddingVertical: 10,
  },
  heroPrimaryText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#06201E',
  },
  heroGhostBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: RADIUS.md,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  heroGhostText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  careTabBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADIUS.md,
    padding: 4,
    gap: 4,
  },
  careTabBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: RADIUS.sm,
    alignItems: 'center',
  },
  careTabBtnActive: {
    backgroundColor: COLORS.obsidian,
  },
  careTabText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  bucketCard: {
    gap: 10,
  },
  bucketHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bucketTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    flex: 1,
  },
  bucketIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bucketTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  bucketSub: {
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  linkText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: COLORS.primaryDark,
  },
  recPills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  recPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceMuted,
  },
  recPillActive: {
    backgroundColor: COLORS.obsidian,
  },
  recPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  rxLinkedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: '#ECFDF5',
    borderColor: '#6EE7B7',
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  rxLinkedTitle: {
    fontSize: 11.2,
    fontWeight: '800',
    color: '#065F46',
  },
  rxLinkedSub: {
    fontSize: 10.2,
    color: '#047857',
  },
  rxUploadPrompt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.primaryLight,
    borderColor: COLORS.primaryMuted,
    borderWidth: 1,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  rxUploadText: {
    flex: 1,
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primaryDark,
    lineHeight: 15,
  },
  emptyBucketText: {
    fontSize: 12,
    color: COLORS.textMuted,
    paddingVertical: 4,
  },
  itemList: {
    gap: 7,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  itemNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  itemName: {
    fontSize: 12.8,
    fontWeight: '800',
    color: COLORS.textPrimary,
    flexShrink: 1,
  },
  rxTinyPill: {
    backgroundColor: '#D1FAE5',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  rxTinyText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#065F46',
  },
  itemMeta: {
    fontSize: 10.5,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  qtyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    overflow: 'hidden',
  },
  qtyBtn: {
    width: 22,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.surfaceMuted,
  },
  qtyBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  qtyVal: {
    width: 20,
    textAlign: 'center',
    fontSize: 11.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  itemGoBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkoutCard: {
    gap: 8,
    backgroundColor: '#F0FDF9',
    borderWidth: 1,
    borderColor: '#6EE7B7',
  },
  checkoutKicker: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.primaryDark,
    letterSpacing: 0.7,
  },
  checkoutSub: {
    fontSize: 11.5,
    color: '#065F46',
    lineHeight: 16,
  },
  prefCard: {
    gap: 8,
  },
  prefMeta: {
    fontSize: 11.5,
    color: COLORS.textSecondary,
  },
  prefRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  prefChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  prefChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  prefChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  switchLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 3,
  },
  switchLabel: {
    fontSize: 12.8,
    fontWeight: '600',
    color: COLORS.textPrimary,
    flex: 1,
    paddingRight: 10,
  },
});
