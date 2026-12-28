import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

export const PLATFORM_LOGOS: Record<
  string,
  { logoText: string; logoUrl: string; logoBg: string }
> = {
  tata_1mg: {
    logoText: '1mg',
    logoUrl: 'https://www.google.com/s2/favicons?domain=1mg.com&sz=128',
    logoBg: '#FF6F61',
  },
  tata1mg: {
    logoText: '1mg',
    logoUrl: 'https://www.google.com/s2/favicons?domain=1mg.com&sz=128',
    logoBg: '#FF6F61',
  },
  amazon: {
    logoText: 'a',
    logoUrl: 'https://www.google.com/s2/favicons?domain=amazon.in&sz=128',
    logoBg: '#232F3E',
  },
  amazon_pharmacy: {
    logoText: 'a+',
    logoUrl: 'https://www.google.com/s2/favicons?domain=amazon.in&sz=128',
    logoBg: '#232F3E',
  },
  amazon_now: {
    logoText: 'aN',
    logoUrl: 'https://www.google.com/s2/favicons?domain=amazon.in&sz=128',
    logoBg: '#232F3E',
  },
  firstclub: {
    logoText: 'FC',
    logoUrl: 'https://www.firstclub.co.in/app/icon-512.png',
    logoBg: '#065F46',
  },
  blinkit: {
    logoText: 'b',
    logoUrl: 'https://www.google.com/s2/favicons?domain=blinkit.com&sz=128',
    logoBg: '#F8CB46',
  },
  zepto: {
    logoText: 'Z',
    logoUrl: 'https://www.google.com/s2/favicons?domain=zeptonow.com&sz=128',
    logoBg: '#3C006B',
  },
  flipkart: {
    logoText: 'FK',
    logoUrl: 'https://www.google.com/s2/favicons?domain=flipkart.com&sz=128',
    logoBg: '#2874F0',
  },
};

export const PlatformLogo: React.FC<{ platformKey: string; size?: number }> = ({
  platformKey,
  size = 38,
}) => {
  const [failed, setFailed] = useState(false);
  const meta = PLATFORM_LOGOS[platformKey] || {
    logoText: platformKey.slice(0, 2).toUpperCase(),
    logoUrl: '',
    logoBg: '#475569',
  };

  if (failed || !meta.logoUrl) {
    return (
      <View
        style={[
          styles.fallback,
          { width: size, height: size, backgroundColor: meta.logoBg },
        ]}
      >
        <Text style={styles.fallbackText}>{meta.logoText}</Text>
      </View>
    );
  }

  return (
    <View style={[styles.frame, { width: size, height: size }]}>
      <Image
        source={{ uri: meta.logoUrl }}
        style={{ width: size - 6, height: size - 6, borderRadius: 6 }}
        resizeMode="contain"
        onError={() => setFailed(true)}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  frame: {
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  fallback: {
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallbackText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
});
