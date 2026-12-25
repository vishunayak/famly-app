import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CartItem, InitialCartCategory } from '../types';
import { STARTER_CART_CATALOG } from '../data/mockData';
import { useApp } from '../context/AppContext';
import { COLORS, RADIUS, SPACING } from '../theme/colors';
import { Badge } from './Badge';
import { Button } from './Button';

interface InitialCartModalProps {
  visible: boolean;
  onClose: () => void;
}

export const InitialCartModal: React.FC<InitialCartModalProps> = ({
  visible,
  onClose,
}) => {
  const {
    householdPrefs,
    parentAddress,
    addCartItemsBulk,
    showToast,
  } = useApp();

  const availableCategories = useMemo<InitialCartCategory[]>(() => {
    const base: InitialCartCategory[] = ['Medicines', 'Veggies & Greens', 'Staples'];
    if (!householdPrefs.pureVeg) {
      base.push('Meat/Protein');
    }
    return base;
  }, [householdPrefs.pureVeg]);

  const [category, setCategory] = useState<InitialCartCategory>('Veggies & Greens');
  const [selectedIds, setSelectedIds] = useState<string[]>(['st-veg-1', 'st-stp-1']);
  const [swappedIds, setSwappedIds] = useState<string[]>([]);

  const activeCategory = availableCategories.includes(category)
    ? category
    : availableCategories[0];

  const items = useMemo(() => {
    return STARTER_CART_CATALOG.filter((item) => {
      if (item.category !== activeCategory) return false;
      if (householdPrefs.pureVeg && !item.isVeg) return false;
      if (householdPrefs.jain && !item.isJain) return false;
      if (item.regionalCity) {
        if (!householdPrefs.regionalStaples) return false;
        if (item.regionalCity !== parentAddress.city) return false;
      }
      return true;
    });
  }, [activeCategory, householdPrefs, parentAddress.city]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSwap = (id: string) => {
    setSwappedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
    showToast('AI starter swap updated', 'info');
  };

  const handleAddStarterCart = () => {
    const chosen = STARTER_CART_CATALOG.filter(
      (i) =>
        selectedIds.includes(i.id) &&
        (!householdPrefs.pureVeg || i.isVeg) &&
        (!householdPrefs.jain || i.isJain)
    );
    const built: CartItem[] = chosen.map((s) => ({
      id: `cart-init-${Date.now()}-${s.id}`,
      name: s.name,
      subtitle: `${s.pack}${s.regionalCity ? ` • ${s.regionalCity} Local` : ''}`,
      forMember: s.category === 'Medicines' ? 'Appa & Amma' : 'Household',
      category: s.category === 'Medicines' ? 'Medicine' : 'Grocery',
      quantity: s.pack,
      units: 1,
      mrp: s.mrp,
      bestVendor: s.bestVendor,
      tag: s.regionalCity ? `${s.regionalCity} Pick` : householdPrefs.jain ? 'Jain' : 'AI Starter',
      quotes: [
        {
          vendor: 'quick',
          vendorName: s.category === 'Medicines' ? 'Apollo 24/7' : 'Blinkit / Zepto',
          price: s.bestVendor === 'quick' ? s.bestPrice : Math.round(s.bestPrice * 1.08),
          eta: '18 mins',
        },
        {
          vendor: 'amazon',
          vendorName: s.category === 'Medicines' ? 'Amazon Pharmacy' : 'BigBasket',
          price: s.bestVendor === 'amazon' ? s.bestPrice : Math.round(s.bestPrice * 1.05),
          eta: 'Tomorrow, 7 AM',
        },
        {
          vendor: 'tata1mg',
          vendorName: s.category === 'Medicines' ? 'Tata 1mg' : 'Swiggy Instamart',
          price: s.bestVendor === 'tata1mg' ? s.bestPrice : Math.round(s.bestPrice * 1.12),
          eta: 'Tomorrow, 11 AM',
        },
      ],
    }));
    addCartItemsBulk(built, 'Weekly');
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.headRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title}>Initial Cart Builder</Text>
              <Text style={styles.sub}>
                Tailored for {parentAddress.city}
                {householdPrefs.jain
                  ? ' • Jain'
                  : householdPrefs.pureVeg
                  ? ' • Pure Veg'
                  : ' • Non-Veg/Egg'}
                {householdPrefs.lowSodiumDiabetic ? ' • BP/Diabetic Safe' : ''}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={8}>
              <Ionicons name="close" size={22} color={COLORS.textMuted} />
            </Pressable>
          </View>

          {/* Category Chips */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.chipScroll}
            contentContainerStyle={styles.chipRow}
          >
            {availableCategories.map((cat) => {
              const active = cat === activeCategory;
              return (
                <Pressable
                  key={cat}
                  onPress={() => setCategory(cat)}
                  style={[styles.catChip, active && styles.catChipActive]}
                >
                  <Text style={[styles.catChipText, active && styles.catChipTextActive]}>
                    {cat}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Filtered AI Starter Items */}
          <ScrollView style={styles.listArea} showsVerticalScrollIndicator={false}>
            {items.length === 0 ? (
              <Text style={styles.emptyText}>
                No items match the current dietary filter in this category.
              </Text>
            ) : (
              items.map((item) => {
                const selected = selectedIds.includes(item.id);
                const swapped = swappedIds.includes(item.id);
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => toggleSelect(item.id)}
                    style={[styles.itemCard, selected && styles.itemCardActive]}
                  >
                    <View style={styles.itemTop}>
                      <Ionicons
                        name={selected ? 'checkbox' : 'square-outline'}
                        size={20}
                        color={selected ? COLORS.emerald : COLORS.textMuted}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemName}>{item.name}</Text>
                        <Text style={styles.itemMeta}>
                          {item.pack} • Best on {item.bestVendorName} ({item.eta})
                        </Text>
                      </View>
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={styles.priceText}>₹{item.bestPrice}</Text>
                        <Text style={styles.mrpText}>₹{item.mrp}</Text>
                      </View>
                    </View>

                    {/* Preference-Aware Badges */}
                    <View style={styles.badgesRow}>
                      {householdPrefs.jain && item.isJain ? (
                        <Badge compact tone="success" icon="leaf" label="Jain-verified" />
                      ) : null}
                      {householdPrefs.lowSodiumDiabetic && item.isBpSafe ? (
                        <Badge compact tone="primary" icon="checkmark-circle" label="BP-safe" />
                      ) : null}
                      {item.regionalCity ? (
                        <Badge
                          compact
                          tone="amber"
                          icon="location"
                          label={`Local ${item.regionalCity}`}
                        />
                      ) : null}
                      {item.swapHint ? (
                        <Pressable
                          onPress={() => toggleSwap(item.id)}
                          style={styles.swapChip}
                        >
                          <Ionicons name="swap-horizontal" size={11} color={COLORS.primaryDark} />
                          <Text style={styles.swapChipText}>
                            {swapped ? 'Swap applied ✓' : item.swapHint.label}
                          </Text>
                        </Pressable>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })
            )}
          </ScrollView>

          <Button
            label={`Add ${selectedIds.length} Starter Item${selectedIds.length === 1 ? '' : 's'} to Cart`}
            icon="cart-outline"
            disabled={selectedIds.length === 0}
            onPress={handleAddStarterCart}
            fullWidth
          />
        </View>
      </View>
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
    maxHeight: '86%',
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
    fontSize: 11.5,
    color: COLORS.primaryDark,
    fontWeight: '700',
    marginTop: 2,
  },
  chipScroll: {
    flexGrow: 0,
    flexShrink: 0,
    marginBottom: 10,
  },
  chipRow: {
    gap: 7,
    alignItems: 'center',
  },
  catChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceMuted,
  },
  catChipActive: {
    backgroundColor: COLORS.obsidian,
  },
  catChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  catChipTextActive: {
    color: '#FFFFFF',
  },
  listArea: {
    maxHeight: 330,
    marginBottom: 12,
  },
  emptyText: {
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: 'center',
    paddingVertical: 20,
  },
  itemCard: {
    backgroundColor: COLORS.background,
    borderRadius: 14,
    padding: 11,
    marginBottom: 8,
    borderWidth: 1.2,
    borderColor: 'transparent',
    gap: 7,
  },
  itemCardActive: {
    backgroundColor: '#F1FBF6',
    borderColor: '#A7F3D0',
  },
  itemTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  itemName: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  itemMeta: {
    fontSize: 11,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  priceText: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  mrpText: {
    fontSize: 10,
    color: COLORS.textMuted,
    textDecorationLine: 'line-through',
  },
  badgesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    paddingLeft: 29,
  },
  swapChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.primaryLight,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: COLORS.primaryMuted,
  },
  swapChipText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: COLORS.primaryDark,
  },
});
