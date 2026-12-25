import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CartItem } from '../types';
import { GROCERY_SEARCH_CATALOG, PRESCRIPTION_TEMPLATES } from '../data/mockData';
import { COLORS, RADIUS, SPACING } from '../theme/colors';
import { Badge } from './Badge';
import { Button } from './Button';

type BuilderTab = 'rx' | 'grocery';
type ScheduleMode = 'Weekly' | 'Monthly' | 'Custom';

interface BaseCartBuilderModalProps {
  visible: boolean;
  initialTab?: BuilderTab;
  onClose: () => void;
  onConfirm: (items: CartItem[], scheduleLabel: string) => void;
}

export const BaseCartBuilderModal: React.FC<BaseCartBuilderModalProps> = ({
  visible,
  initialTab = 'rx',
  onClose,
  onConfirm,
}) => {
  const [tab, setTab] = useState<BuilderTab>(initialTab);
  const [selectedRxId, setSelectedRxId] = useState(PRESCRIPTION_TEMPLATES[0].id);
  const [checkedRxItems, setCheckedRxItems] = useState<string[]>(['rxi-1', 'rxi-2']);
  const [parsingRx, setParsingRx] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGroceryIds, setSelectedGroceryIds] = useState<string[]>(['gc-1', 'gc-2']);

  const [scheduleMode, setScheduleMode] = useState<ScheduleMode>('Monthly');
  const [customDays, setCustomDays] = useState('15');

  // Sync initial tab whenever modal opens
  React.useEffect(() => {
    if (visible) {
      setTab(initialTab);
    }
  }, [visible, initialTab]);

  const activeRx =
    PRESCRIPTION_TEMPLATES.find((p) => p.id === selectedRxId) ?? PRESCRIPTION_TEMPLATES[0];

  const handleSelectRx = (rxId: string) => {
    setSelectedRxId(rxId);
    setParsingRx(true);
    const tpl = PRESCRIPTION_TEMPLATES.find((p) => p.id === rxId);
    setTimeout(() => {
      setParsingRx(false);
      setCheckedRxItems(tpl ? tpl.items.map((i) => i.id) : []);
    }, 180);
  };

  const toggleRxItem = (id: string) => {
    setCheckedRxItems((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleGroceryItem = (id: string) => {
    setSelectedGroceryIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const filteredGroceries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return GROCERY_SEARCH_CATALOG;
    return GROCERY_SEARCH_CATALOG.filter(
      (g) =>
        g.name.toLowerCase().includes(q) ||
        (g.healthTag ?? '').toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const scheduleLabel =
    scheduleMode === 'Custom'
      ? `Every ${parseInt(customDays, 10) || 15} days`
      : scheduleMode;

  const selectedCount =
    tab === 'rx'
      ? activeRx.items.filter((i) => checkedRxItems.includes(i.id)).length
      : selectedGroceryIds.length;

  const handleConfirm = () => {
    if (tab === 'rx') {
      const built: CartItem[] = activeRx.items
        .filter((i) => checkedRxItems.includes(i.id))
        .map((r) => ({
          id: `cart-rx-${Date.now()}-${r.id}`,
          name: r.name,
          subtitle: `${r.dosage} • ${activeRx.doctor}`,
          forMember: r.forMember,
          category: 'Medicine',
          quantity: r.dosage.split('•')[0].trim(),
          units: 1,
          mrp: r.mrp,
          bestVendor: r.bestVendor,
          tag: r.tag,
          quotes: r.quotes,
        }));
      onConfirm(built, scheduleLabel);
      onClose();
      return;
    }

    const built: CartItem[] = GROCERY_SEARCH_CATALOG.filter((g) =>
      selectedGroceryIds.includes(g.id)
    ).map((g) => ({
      id: `cart-gc-${Date.now()}-${g.id}`,
      name: g.name,
      subtitle: `${g.pack}${g.healthTag ? ` • ${g.healthTag}` : ''}`,
      forMember: 'Amma & Appa',
      category: 'Grocery',
      quantity: g.pack,
      units: 1,
      mrp: g.mrp,
      bestVendor: g.bestVendor,
      tag: g.healthTag,
      quotes: g.quotes,
    }));
    onConfirm(built, scheduleLabel);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.backdrop}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.headRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Build Base Cart</Text>
              <Text style={styles.sub}>
                From prescriptions or searchable groceries + refill schedule
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={8}>
              <Ionicons name="close" size={22} color={COLORS.textMuted} />
            </Pressable>
          </View>

          {/* Source Switcher */}
          <View style={styles.segBar}>
            <Pressable
              onPress={() => setTab('rx')}
              style={[styles.segBtn, tab === 'rx' && styles.segBtnActive]}
            >
              <Ionicons
                name="document-text-outline"
                size={14}
                color={tab === 'rx' ? '#FFFFFF' : COLORS.textSecondary}
              />
              <Text style={[styles.segText, tab === 'rx' && styles.segTextActive]}>
                From Prescription
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setTab('grocery')}
              style={[styles.segBtn, tab === 'grocery' && styles.segBtnActive]}
            >
              <Ionicons
                name="search-outline"
                size={14}
                color={tab === 'grocery' ? '#FFFFFF' : COLORS.textSecondary}
              />
              <Text style={[styles.segText, tab === 'grocery' && styles.segTextActive]}>
                Search Groceries
              </Text>
            </Pressable>
          </View>

          <ScrollView style={styles.listArea} showsVerticalScrollIndicator={false}>
            {tab === 'rx' ? (
              <View style={{ gap: 10 }}>
                <Text style={styles.kicker}>SELECT SAVED PRESCRIPTION (AI PARSED)</Text>
                <View style={{ gap: 7 }}>
                  {PRESCRIPTION_TEMPLATES.map((tpl) => {
                    const active = tpl.id === selectedRxId;
                    return (
                      <Pressable
                        key={tpl.id}
                        onPress={() => handleSelectRx(tpl.id)}
                        style={[styles.rxCard, active && styles.rxCardActive]}
                      >
                        <Ionicons
                          name={active ? 'radio-button-on' : 'radio-button-off'}
                          size={18}
                          color={active ? COLORS.primary : COLORS.textMuted}
                        />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.rxTitle}>{tpl.label}</Text>
                          <Text style={styles.rxMeta}>
                            {tpl.doctor} • {tpl.date} • For {tpl.forMember}
                          </Text>
                        </View>
                        <Badge compact tone="info" label={`${tpl.items.length} meds`} />
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={[styles.kicker, { marginTop: 4 }]}>EXTRACTED MEDICINES</Text>
                {parsingRx ? (
                  <View style={styles.parseBox}>
                    <ActivityIndicator size="small" color={COLORS.primary} />
                    <Text style={styles.parseText}>Parsing dosages & checking prices...</Text>
                  </View>
                ) : (
                  activeRx.items.map((med) => {
                    const checked = checkedRxItems.includes(med.id);
                    const best = Math.min(...med.quotes.map((q) => q.price));
                    return (
                      <Pressable
                        key={med.id}
                        onPress={() => toggleRxItem(med.id)}
                        style={[styles.itemRow, checked && styles.itemRowActive]}
                      >
                        <Ionicons
                          name={checked ? 'checkbox' : 'square-outline'}
                          size={20}
                          color={checked ? COLORS.emerald : COLORS.textMuted}
                        />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.itemName}>{med.name}</Text>
                          <Text style={styles.itemMeta}>{med.dosage}</Text>
                        </View>
                        <View style={{ alignItems: 'flex-end' }}>
                          <Text style={styles.bestPrice}>₹{best}</Text>
                          <Text style={styles.mrpText}>MRP ₹{med.mrp}</Text>
                        </View>
                      </Pressable>
                    );
                  })
                )}
              </View>
            ) : (
              <View style={{ gap: 9 }}>
                <View style={styles.searchWrap}>
                  <Ionicons name="search" size={16} color={COLORS.textMuted} />
                  <TextInput
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    placeholder="Search atta, milk, dal, oats, salt..."
                    placeholderTextColor={COLORS.textMuted}
                    style={styles.searchInput}
                  />
                  {searchQuery ? (
                    <Pressable onPress={() => setSearchQuery('')}>
                      <Ionicons name="close-circle" size={16} color={COLORS.textMuted} />
                    </Pressable>
                  ) : null}
                </View>

                {filteredGroceries.map((g) => {
                  const selected = selectedGroceryIds.includes(g.id);
                  const bestQuote = g.quotes.reduce((b, q) => (q.price < b.price ? q : b));
                  return (
                    <Pressable
                      key={g.id}
                      onPress={() => toggleGroceryItem(g.id)}
                      style={[styles.itemRow, selected && styles.itemRowActive]}
                    >
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <Text style={styles.itemName}>{g.name}</Text>
                          {g.healthTag ? <Badge compact tone="success" label={g.healthTag} /> : null}
                        </View>
                        <Text style={styles.itemMeta}>
                          {g.pack} • Best on {bestQuote.vendorName} ({bestQuote.eta})
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end', gap: 2 }}>
                        <Text style={styles.bestPrice}>₹{bestQuote.price}</Text>
                        <Text style={[styles.addPillText, selected && { color: COLORS.emerald }]}>
                          {selected ? '✓ Added' : '+ Add'}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </ScrollView>

          {/* Schedule Picker */}
          <View style={styles.scheduleBox}>
            <Text style={styles.kicker}>REFILL SCHEDULE</Text>
            <View style={styles.schedRow}>
              {(['Weekly', 'Monthly', 'Custom'] as const).map((mode) => {
                const active = scheduleMode === mode;
                return (
                  <Pressable
                    key={mode}
                    onPress={() => setScheduleMode(mode)}
                    style={[styles.schedPill, active && styles.schedPillActive]}
                  >
                    <Text style={[styles.schedText, active && styles.schedTextActive]}>
                      {mode}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {scheduleMode === 'Custom' ? (
              <View style={styles.customRow}>
                {['10', '15', '21', '45'].map((d) => (
                  <Pressable
                    key={d}
                    onPress={() => setCustomDays(d)}
                    style={[
                      styles.dayChip,
                      customDays === d && styles.dayChipActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayChipText,
                        customDays === d && { color: COLORS.primaryDark },
                      ]}
                    >
                      Every {d}d
                    </Text>
                  </Pressable>
                ))}
                <TextInput
                  value={customDays}
                  onChangeText={(txt) => setCustomDays(txt.replace(/[^0-9]/g, '').slice(0, 3))}
                  keyboardType="number-pad"
                  style={styles.customInput}
                  placeholder="Days"
                />
              </View>
            ) : null}

            <Button
              label={`Add ${selectedCount} Item${selectedCount === 1 ? '' : 's'} (${scheduleLabel})`}
              icon="cart-outline"
              disabled={selectedCount === 0}
              onPress={handleConfirm}
              fullWidth
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 14,
  },
  sheet: {
    width: '100%',
    maxWidth: 404,
    maxHeight: '88%',
    backgroundColor: COLORS.surface,
    borderRadius: 26,
    padding: 16,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.borderStrong,
    alignSelf: 'center',
    marginBottom: 10,
  },
  headRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 10,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  sub: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  segBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: RADIUS.pill,
    padding: 3,
    marginBottom: 10,
  },
  segBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
  },
  segBtnActive: {
    backgroundColor: COLORS.obsidian,
  },
  segText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  segTextActive: {
    color: '#FFFFFF',
  },
  listArea: {
    maxHeight: 280,
    marginBottom: 10,
  },
  kicker: {
    fontSize: 9.5,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 0.7,
    marginBottom: 4,
  },
  rxCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: 13,
    padding: 10,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  rxCardActive: {
    backgroundColor: COLORS.primaryLight,
    borderColor: COLORS.primaryMuted,
  },
  rxTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  rxMeta: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  parseBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 18,
  },
  parseText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.primaryDark,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: 12,
    paddingHorizontal: 11,
    height: 40,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    color: COLORS.textPrimary,
    fontWeight: '600',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: COLORS.background,
    borderRadius: 13,
    padding: 10,
    borderWidth: 1.2,
    borderColor: 'transparent',
  },
  itemRowActive: {
    backgroundColor: '#F1FBF6',
    borderColor: '#A7F3D0',
  },
  itemName: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  itemMeta: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  bestPrice: {
    fontSize: 13.5,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  mrpText: {
    fontSize: 10,
    color: COLORS.textMuted,
    textDecorationLine: 'line-through',
  },
  addPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.primary,
  },
  scheduleBox: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.border,
    paddingTop: 10,
    gap: 8,
  },
  schedRow: {
    flexDirection: 'row',
    gap: 6,
  },
  schedPill: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
  },
  schedPillActive: {
    backgroundColor: COLORS.primary,
  },
  schedText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  schedTextActive: {
    color: '#FFFFFF',
  },
  customRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexWrap: 'wrap',
  },
  dayChip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceMuted,
  },
  dayChipActive: {
    backgroundColor: COLORS.primaryLight,
    borderWidth: 1,
    borderColor: COLORS.primaryMuted,
  },
  dayChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  customInput: {
    width: 48,
    height: 28,
    borderRadius: 8,
    backgroundColor: COLORS.surfaceMuted,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
});
