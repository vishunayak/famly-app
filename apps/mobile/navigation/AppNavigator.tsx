import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { MainTabParamList } from '../types';
import { isCartItemOwnedBy, useHousehold } from '../context/HouseholdContext';
import { COLORS } from '../theme/colors';

import { OnboardingV1Screen } from '../screens/v1/OnboardingV1Screen';
import { HomeV1Screen } from '../screens/v1/HomeV1Screen';
import { CartV1Screen } from '../screens/v1/CartV1Screen';
import { BillsV1Screen } from '../screens/v1/BillsV1Screen';
import { HealthV1Screen } from '../screens/v1/HealthV1Screen';
import { EmergencyWalletScreen } from '../screens/v1/EmergencyWalletScreen';
import { AccountV1Screen } from '../screens/v1/AccountV1Screen';
import { ProfileSheetModal } from '../components/ProfileSheetModal';

const Tab = createBottomTabNavigator<MainTabParamList>();

export const AppNavigator: React.FC = () => {
  const insets = useSafeAreaInsets();
  const { onboardingCompleted, cartBasket, activeCoordinator, bills } = useHousehold();
  const cartCount = cartBasket.filter(
    (i) => i.status !== 'skipped' && isCartItemOwnedBy(i, activeCoordinator)
  ).length;
  const upcomingBillsCount = bills.filter((b) => b.status === 'upcoming').length;
  if (!onboardingCompleted) {
    return <OnboardingV1Screen />;
  }
  const dockBottom = Math.max(insets.bottom, Platform.OS === 'web' ? 10 : 12);
  return (
  <View style={{ flex: 1, backgroundColor: COLORS.background }}>
  <Tab.Navigator
    screenOptions={({ route }) => ({
      headerShown: false,
      tabBarActiveTintColor: route.name === 'EmergencyTab' ? '#BE123C' : COLORS.primary,
      tabBarInactiveTintColor: '#64748B',
      tabBarShowLabel: true,
      tabBarLabelStyle: {
        fontSize: 11,
        fontWeight: '700',
        marginTop: -2,
        marginBottom: 4,
      },
      tabBarStyle: [styles.floatingDock, { bottom: dockBottom }],
      tabBarItemStyle: {
        paddingTop: 5,
      },
      tabBarIcon: ({ focused, color }) => {
        let iconName: keyof typeof Ionicons.glyphMap = 'home-outline';
        if (route.name === 'HomeTab') {
          iconName = focused ? 'home' : 'home-outline';
        } else if (route.name === 'CartTab') {
          iconName = focused ? 'cart' : 'cart-outline';
        } else if (route.name === 'BillsTab') {
          iconName = focused ? 'receipt' : 'receipt-outline';
        } else if (route.name === 'HealthTab') {
          iconName = focused ? 'medkit' : 'medkit-outline';
        } else if (route.name === 'EmergencyTab') {
          iconName = focused ? 'alert-circle' : 'alert-circle-outline';
        } else if (route.name === 'AccountTab') {
          iconName = focused ? 'person-circle' : 'person-circle-outline';
        }

        return (
          <View
            style={[
              styles.iconPill,
              focused &&
                (route.name === 'EmergencyTab'
                  ? styles.iconPillEmergency
                  : styles.iconPillActive),
            ]}
          >
            <Ionicons name={iconName} size={20} color={color} />
          </View>
        );
      },
    })}
  >
    <Tab.Screen
      name="HomeTab"
      component={HomeV1Screen}
      options={{ title: 'Home' }}
    />
    <Tab.Screen
      name="CartTab"
      component={CartV1Screen}
      options={{
        title: 'Cart',
        tabBarBadge: cartCount > 0 ? (cartCount > 99 ? '99+' : cartCount) : undefined,
        tabBarBadgeStyle: {
          backgroundColor: COLORS.primary,
          color: '#FFFFFF',
          fontSize: 10,
          fontWeight: '800',
        },
      }}
    />
    <Tab.Screen
      name="BillsTab"
      component={BillsV1Screen}
      options={{
        title: 'Bills',
        tabBarBadge:
          upcomingBillsCount > 0
            ? upcomingBillsCount > 99
              ? '99+'
              : upcomingBillsCount
            : undefined,
        tabBarBadgeStyle: {
          backgroundColor: '#0F766E',
          color: '#FFFFFF',
          fontSize: 10,
          fontWeight: '800',
        },
      }}
    />
    <Tab.Screen
      name="HealthTab"
      component={HealthV1Screen}
      options={{ title: 'Health' }}
    />
    <Tab.Screen
      name="EmergencyTab"
      component={EmergencyWalletScreen}
      options={{ title: 'Emergency' }}
    />
    <Tab.Screen
      name="AccountTab"
      component={AccountV1Screen}
      options={{
        title: 'Account',
        tabBarButton: () => null,
        tabBarItemStyle: { display: 'none' },
      }}
    />
  </Tab.Navigator>
  <ProfileSheetModal />
  </View>
  );
};

const styles = StyleSheet.create({
  floatingDock: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: Platform.OS === 'web' ? 10 : 12,
    height: 66,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    borderRadius: 28,
    borderTopWidth: 1.5,
    borderWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.98)',
    borderColor: 'rgba(15, 118, 110, 0.14)',
    paddingHorizontal: 8,
    shadowColor: '#0F766E',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.14,
    shadowRadius: 24,
    elevation: 9,
  },
  iconPill: {
    width: 46,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconPillActive: {
    backgroundColor: '#E3F6F1',
    borderWidth: 1,
    borderColor: 'rgba(15, 118, 110, 0.16)',
  },
  iconPillEmergency: {
    backgroundColor: '#FFF1F3',
    borderWidth: 1,
    borderColor: 'rgba(225, 29, 72, 0.18)',
  },
});
