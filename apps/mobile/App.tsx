import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider } from './context/AppContext';
import { FamlyV1Provider } from './context/FamlyV1Context';
import { AppNavigator } from './navigation/AppNavigator';
import { navigationRef } from './navigation/navigationRef';
import { CitationModal } from './components/CitationModal';
import { WhatsAppPreviewModal } from './components/WhatsAppPreviewModal';
import { Toast } from './components/Toast';
import { COLORS } from './theme/colors';

const FamlyNavTheme = {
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
        <FamlyV1Provider>
          <NavigationContainer ref={navigationRef} theme={FamlyNavTheme}>
            <StatusBar style="dark" />
            <AppNavigator />
            <WhatsAppPreviewModal />
            <CitationModal />
            <Toast />
          </NavigationContainer>
        </FamlyV1Provider>
      </AppProvider>
    </SafeAreaProvider>
  );
}
