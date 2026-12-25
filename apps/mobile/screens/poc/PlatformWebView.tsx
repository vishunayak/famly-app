import React from 'react';
import { WebView as RNWebView } from 'react-native-webview';
import type { WebViewProps } from 'react-native-webview';

export type WebView = RNWebView;
export const PlatformWebView = RNWebView as unknown as React.ComponentType<
  WebViewProps & { ref?: React.Ref<RNWebView> }
>;
