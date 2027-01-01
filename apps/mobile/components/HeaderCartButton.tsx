import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import type { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import type { MainTabParamList } from '../types';
import { isCartItemOwnedBy, useHousehold } from '../context/HouseholdContext';
import { COLORS } from '../theme/colors';

export const HeaderCartButton: React.FC = () => {
  const navigation = useNavigation<BottomTabNavigationProp<MainTabParamList>>();
  const { cartBasket, activeCoordinator } = useHousehold();
  const count = cartBasket.filter(
    (i) => i.status !== 'skipped' && isCartItemOwnedBy(i, activeCoordinator)
  ).length;

  return (
    <Pressable
      onPress={() => navigation.navigate('CartTab', { initialTab: 'active' })}
      style={({ pressed }) => [styles.btn, pressed && { opacity: 0.72 }]}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={`Open cart with ${count} items`}
    >
      <Ionicons name="cart-outline" size={20} color={COLORS.obsidian} />
      {count > 0 ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{count > 99 ? '99+' : count}</Text>
        </View>
      ) : null}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  btn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
  },
  badge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 17,
    height: 17,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.surface,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.textInverse,
  },
});
