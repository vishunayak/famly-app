import React from 'react';

// Web stub so Metro never tries to bundle native-only react-native-webview internals for web.
export type WebView = {
  reload: () => void;
  injectJavaScript: (script: string) => void;
};

export const PlatformWebView: React.ComponentType<Record<string, unknown>> | null = null;
