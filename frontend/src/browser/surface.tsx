import React, { useEffect, useImperativeHandle, useRef } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import * as Crypto from 'expo-crypto';
import { useTheme } from '@/src/theme';
import { BrowserSurfaceProps } from './surface-types';
import { extractionScript } from './extract';
import { isWebsite, sourceUrl } from './urls';

export default function BrowserSurface({ ref, url, onNavigate, onExcerpt, onError }: BrowserSurfaceProps) {
  const web = useRef<WebView<object>>(null); const current = useRef(url);
  const pending = useRef<{ id: string; url: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null); const { colors } = useTheme();
  const cancel = () => { pending.current = null; if (timer.current) clearTimeout(timer.current); };
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  useImperativeHandle(ref, () => ({ back: () => web.current?.goBack(), forward: () => web.current?.goForward(), reload: () => web.current?.reload(), extract: () => {
    cancel(); const id = Crypto.randomUUID(); pending.current = { id, url: current.current };
    timer.current = setTimeout(() => { cancel(); onError('This page could not be read. Use Paste an excerpt instead.'); }, 5000);
    web.current?.injectJavaScript(extractionScript(id));
  } }));
  return <WebView<object> ref={web} testID="browser-webview" style={[styles.fill, { backgroundColor: colors.surface }]} source={{ uri: url }}
    incognito sharedCookiesEnabled={false} thirdPartyCookiesEnabled={false} cacheEnabled={false}
    originWhitelist={['*']} allowFileAccess={false} allowFileAccessFromFileURLs={false} allowUniversalAccessFromFileURLs={false}
    mixedContentMode="never" javaScriptCanOpenWindowsAutomatically={false} setSupportMultipleWindows
    allowsInlineMediaPlayback={false} mediaPlaybackRequiresUserAction startInLoadingState
    renderLoading={() => <View style={[styles.loading, { backgroundColor: colors.surface }]}><ActivityIndicator testID="browser-loading" color={colors.onSurface} /></View>}
    onShouldStartLoadWithRequest={request => {
      if (isWebsite(request.url)) return true;
      if (request.url !== 'about:blank') onError('This link is not a secure website. Open the site in your default browser if it requires another app.');
      return false;
    }}
    onOpenWindow={() => onError('This site wants a new window. Use Open in default browser to continue signing in.')}
    onNavigationStateChange={state => {
      if (!isWebsite(state.url)) return;
      if (current.current !== state.url) cancel(); current.current = state.url;
      onNavigate({ url: state.url, title: state.title, back: state.canGoBack, forward: state.canGoForward, loading: state.loading });
    }}
    onMessage={event => {
      if (!pending.current || event.nativeEvent.data.length > 24000) return;
      try {
        const data = JSON.parse(event.nativeEvent.data); const expected = pending.current;
        if (data.type !== 'page-excerpt' || data.requestId !== expected.id) return;
        cancel();
        if (data.error || data.url !== expected.url || event.nativeEvent.url !== expected.url) { onError('The page changed. Try sharing it again.'); return; }
        if (data.blocked) { onError('Sign-in pages are not shared. Finish signing in, then open the page you want to use.'); return; }
        if (typeof data.text !== 'string' || !data.text.trim()) { onError('No readable text was found. Use Paste an excerpt instead.'); return; }
        onExcerpt({ url: sourceUrl(data.url), title: String(data.title || new URL(data.url).hostname).slice(0, 160), text: data.text.slice(0, 4000) });
      } catch { cancel(); onError('This page could not be read. Use Paste an excerpt instead.'); }
    }}
    onError={() => { cancel(); onError('Could not load this page. Check your connection, retry, or open it in your default browser.'); }}
    onHttpError={event => { if (event.nativeEvent.statusCode >= 400) onError('The website could not open this page. Retry or use your default browser.'); }}
    onContentProcessDidTerminate={() => onError('The browser was paused by your phone. Tap Reload to reopen the page.')}
    onRenderProcessGone={() => onError('The browser stopped. Close it and reopen the page to continue.')}
  />;
}
const styles = StyleSheet.create({ fill: { flex: 1 }, loading: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' } });
