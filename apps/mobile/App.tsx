import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider } from './context/AppContext';
import { HouseholdProvider } from './context/HouseholdContext';
import { AppNavigator } from './navigation/AppNavigator';
import { navigationRef } from './navigation/navigationRef';
import { CitationModal } from './components/CitationModal';
import { WhatsAppPreviewModal } from './components/WhatsAppPreviewModal';
import { Toast } from './components/Toast';
import { COLORS } from './theme/colors';

const AppNavTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: COLORS.background,
    card: COLORS.surface,
    text: COLORS.textPrimary,
    border: COLORS.border,
    primary: COLORS.primary,
  },
};

export default function App() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <HouseholdProvider>
          <NavigationContainer ref={navigationRef} theme={AppNavTheme}>
            <StatusBar style="dark" />
            <AppNavigator />
            <WhatsAppPreviewModal />
            <CitationModal />
            <Toast />
          </NavigationContainer>
        </HouseholdProvider>
      </AppProvider>
    </SafeAreaProvider>
  );
}
