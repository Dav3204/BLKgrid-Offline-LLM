import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Linking, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Crypto from 'expo-crypto';
import { useAuth } from '@/src/auth/auth-context';
import { usePrefs } from '@/src/state/prefs';
import { makeStyles, useTheme } from '@/src/theme';
import { Icon, IconButton, Notice } from '@/src/components/ui';
import { Sheet } from '@/src/components/sheet';
import BrowserSurface from '@/src/browser/surface';
import { BrowserHome } from '@/src/browser/home';
import { ExcerptEditor, LinkEditor } from '@/src/browser/sheets';
import { BrowserHandle, Navigation } from '@/src/browser/surface-types';
import { WebContext, useWebDraft } from '@/src/browser/context';
import { WebsiteLink, readLinks, writeLinks } from '@/src/browser/links';
import { addressDestination, sourceUrl, websiteUrl } from '@/src/browser/urls';

const emptyNav: Navigation = { url: '', title: '', back: false, forward: false, loading: false };
const layout = StyleSheet.create({ fill: { flex: 1 } });
export default function BrowserScreen() {
  const params = useLocalSearchParams<{ fromChat?: string; target?: string; engine?: string; url?: string }>();
  const s = useStyles(); const { colors } = useTheme(); const insets = useSafeAreaInsets(); const router = useRouter();
  const { user, localOnly } = useAuth(); const owner = user?.user_id || 'this-device'; const { prefs, setPrefs } = usePrefs(); const { stage } = useWebDraft();
  const [links, setLinks] = useState<WebsiteLink[]>([]); const [ready, setReady] = useState(false);
  const [editor, setEditor] = useState<WebsiteLink | null>(null); const [remove, setRemove] = useState<WebsiteLink | null>(null);
  const [address, setAddress] = useState(typeof params.url === 'string' ? params.url : ''); const [url, setUrl] = useState<string | null>(null);
  const [nav, setNav] = useState<Navigation>(emptyNav); const [error, setError] = useState('');
  const [permission, setPermission] = useState<string | null>(null); const [excerpt, setExcerpt] = useState<WebContext | null>(null);
  const surface = useRef<BrowserHandle | null>(null); const busy = useRef(false); const initialOpened = useRef(false);
  const local = localOnly || (params.engine ? params.engine === 'local' : prefs.engine === 'on_device');
  useEffect(() => { let alive = true; readLinks(owner).then(data => { if (alive) setLinks(data); }).catch(() => { if (alive) setError('Saved websites could not be loaded.'); }).finally(() => { if (alive) setReady(true); }); return () => { alive = false; }; }, [owner]);
  const launch = useCallback((next: string) => { Keyboard.dismiss(); setError(''); setAddress(next); setNav({ ...emptyNav, url: next, loading: Platform.OS !== 'web' }); setUrl(next); }, []);
  useEffect(() => {
    if (initialOpened.current || !params.url) return;
    let alive = true; const value = params.url;
    queueMicrotask(() => { if (!alive) return; initialOpened.current = true;
      try { const next = websiteUrl(value); if (prefs.browserConsent) launch(next); else setPermission(next); }
      catch { setError('This source is not a secure website.'); }
    });
    return () => { alive = false; };
  }, [params.url, prefs.browserConsent, launch]);
  const open = (value: string) => { try { const next = addressDestination(value); setError(''); if (!prefs.browserConsent) setPermission(next); else launch(next); } catch (e: any) { setError(e.message || 'Check that website address.'); } };
  const home = () => { setUrl(null); setNav(emptyNav); setAddress(''); setError(''); };
  const close = () => router.canGoBack() ? router.back() : router.replace('/chat/new');
  const external = () => { try { const safe = websiteUrl(nav.url || address); Linking.openURL(safe).catch(() => setError('Could not open your default browser.')); } catch { setError('Open a secure website first.'); } };
  const persist = async (next: WebsiteLink[]) => { await writeLinks(owner, next); setLinks(next); };
  const save = async (link: WebsiteLink) => {
    if (busy.current) throw new Error('Wait for the current change to finish.');
    if (!ready) throw new Error('Wait for your saved websites to load.');
    if (!link.id && links.length >= 30) throw new Error('You can save 30 websites. Remove one first.');
    if (links.some(item => item.id !== link.id && item.url === link.url)) throw new Error('This website is already saved.');
    busy.current = true;
    try { await persist(link.id ? links.map(item => item.id === link.id ? link : item) : [...links, { ...link, id: Crypto.randomUUID() }]); } finally { busy.current = false; }
  };
  const deleteLink = async () => { if (!remove || busy.current) return; busy.current = true; try { await persist(links.filter(item => item.id !== remove.id)); setRemove(null); } catch { setError('Could not remove this website.'); setRemove(null); } finally { busy.current = false; } };
  const blankExcerpt = () => { setError(''); setExcerpt({ title: nav.title || '', url: nav.url ? sourceUrl(nav.url) : '', text: '' }); };
  const attach = (page: WebContext) => {
    const fromChat = params.fromChat === '1'; const target = fromChat && typeof params.target === 'string' ? params.target : 'new';
    stage(target, page); setExcerpt(null); setUrl(null);
    if (fromChat && router.canGoBack()) router.back(); else router.push('/chat/new');
  };
  return <KeyboardAvoidingView testID="browser-screen" style={[s.root, { paddingTop: insets.top }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <View style={s.header}><IconButton testID="browser-close" icon="chevron-back" sf="chevron.left" label="Back to app" onPress={close} /><Text testID="browser-title" style={s.heading}>Browse</Text><View style={s.private}><Icon name="lock-closed-outline" sf="lock" size={12} /><Text testID="browser-session-label" style={s.privateLabel}>{Platform.OS === 'web' ? 'Preview' : 'Private'}</Text></View></View>
    <View style={s.address}><Icon name="search-outline" sf="magnifyingglass" size={18} color={colors.secondaryText} /><TextInput testID="browser-address" accessibilityLabel="Search or enter a website" value={address} onChangeText={setAddress} placeholder="Search or enter website" placeholderTextColor={colors.muted} style={s.input} autoCapitalize="none" autoCorrect={false} maxLength={2000} returnKeyType="go" onSubmitEditing={() => open(address)} /><IconButton testID="browser-go" icon="arrow-forward" sf="arrow.right" label="Search or open website" size={19} onPress={() => open(address)} /></View>
    {!!error && <View style={s.error}><View style={layout.fill}><Notice testID="browser-error" error text={error} /></View><IconButton testID="browser-dismiss-error" icon="close" sf="xmark" label="Dismiss browser message" onPress={() => setError('')} /></View>}
    {url ? <><Text testID="browser-current-host" style={s.host} numberOfLines={1}>{nav.loading ? 'Loading · ' : ''}{new URL(nav.url || url).hostname}</Text><BrowserSurface ref={surface} url={url} onNavigate={next => { setNav(next); setAddress(next.url); }} onError={message => { setError(message); setNav(current => ({ ...current, loading: false })); }} onExcerpt={setExcerpt} /></>
      : <BrowserHome links={links} ready={ready} onOpen={open} onAdd={() => setEditor({ id: '', title: '', url: '' })} onEdit={setEditor} onDelete={setRemove} />}
    {url && <View style={s.actions}>
      {Platform.OS !== 'web' && <Pressable testID="browser-use-page" accessibilityRole="button" disabled={nav.loading} style={({ pressed }) => [s.action, (pressed || nav.loading) && s.dim]} onPress={() => { setError(''); surface.current?.extract(); }}><Icon name="chatbubble-outline" sf="text.bubble" size={17} /><Text style={s.actionLabel}>Use page in chat</Text></Pressable>}
      <Pressable testID="browser-paste-excerpt" accessibilityRole="button" style={({ pressed }) => [s.action, pressed && s.dim]} onPress={blankExcerpt}><Icon name="clipboard-outline" sf="doc.on.clipboard" size={17} /><Text style={s.actionLabel}>Paste an excerpt</Text></Pressable>
    </View>}
    {!url && <Pressable testID="browser-paste-without-page" accessibilityRole="button" style={s.pasteHome} onPress={blankExcerpt}><Text style={s.actionLabel}>Paste text from a website</Text></Pressable>}
    {url && <View style={[s.toolbar, { paddingBottom: Math.max(10, insets.bottom) }]}>
      <IconButton testID="browser-home-button" icon="home-outline" sf="house" label="End private session and return to websites" onPress={home} />
      <IconButton testID="browser-back" icon="chevron-back" sf="chevron.left" label="Previous page" disabled={!nav.back || Platform.OS === 'web'} onPress={() => surface.current?.back()} />
      <IconButton testID="browser-forward" icon="chevron-forward" sf="chevron.right" label="Next page" disabled={!nav.forward || Platform.OS === 'web'} onPress={() => surface.current?.forward()} />
      <IconButton testID="browser-reload" icon="reload-outline" sf="arrow.clockwise" label="Reload page" disabled={Platform.OS === 'web'} onPress={() => { setError(''); surface.current?.reload(); }} />
      <IconButton testID="browser-save-current" icon="bookmark-outline" sf="bookmark" label="Save this website" onPress={() => setEditor({ id: '', title: (nav.title || new URL(nav.url).hostname).slice(0, 60), url: sourceUrl(nav.url) })} />
      <IconButton testID="browser-open-external" icon="open-outline" sf="arrow.up.right.square" label="Open in default browser" onPress={external} />
    </View>}
    {!url && <View style={{ height: Math.max(8, insets.bottom) }} />}
    {!!editor && <LinkEditor initial={editor} onSave={save} onClose={() => setEditor(null)} />}
    {!!excerpt && <ExcerptEditor initial={excerpt} local={local} onConfirm={attach} onClose={() => setExcerpt(null)} />}
    <Sheet testID="browser-consent-sheet" visible={!!permission} title="Go online, on your terms" onClose={() => setPermission(null)}>
      <Text testID="browser-consent-text" style={s.note}>Searches go to DuckDuckGo. Websites receive your visit and anything you type into their pages, under their own privacy policies. This needs internet, even with a local AI model.{ '\n\n' }On your phone, the browser uses a private session, separate from other browsers. Some sign-ins only work in Safari, Chrome or Firefox. Closing this browser ends its private session.{ '\n\n' }Nothing is sent to a model unless you review an excerpt, attach it, and send a message.</Text>
      <Pressable testID="browser-consent-allow" accessibilityRole="button" style={s.primary} onPress={() => { const next = permission; setPrefs({ browserConsent: true }); setPermission(null); if (next) launch(next); }}><Text style={s.primaryLabel}>Continue to website</Text></Pressable>
      <Pressable testID="browser-consent-cancel" accessibilityRole="button" style={s.pasteHome} onPress={() => setPermission(null)}><Text style={s.actionLabel}>Not now</Text></Pressable>
    </Sheet>
    <Sheet testID="browser-remove-sheet" visible={!!remove} title="Remove website?" onClose={() => setRemove(null)}><Text testID="browser-remove-text" style={s.note}>Remove “{remove?.title}” from your shortcuts? This does not delete your account on that website.</Text><Pressable testID="browser-remove-confirm" accessibilityRole="button" style={s.primary} onPress={deleteLink}><Text style={s.primaryLabel}>Remove shortcut</Text></Pressable><Pressable testID="browser-remove-cancel" accessibilityRole="button" style={s.pasteHome} onPress={() => setRemove(null)}><Text style={s.actionLabel}>Keep website</Text></Pressable></Sheet>
  </KeyboardAvoidingView>;
}
const useStyles = makeStyles(c => ({ root: { flex: 1, backgroundColor: c.surface }, header: { paddingHorizontal: 10, height: 60, flexDirection: 'row', alignItems: 'center', gap: 8 }, heading: { flex: 1, color: c.onSurface, fontSize: 22 }, private: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, marginRight: 10, borderRadius: 16, backgroundColor: c.surfaceSecondary }, privateLabel: { color: c.secondaryText, fontSize: 12 }, address: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 16, paddingRight: 2, borderRadius: 26, backgroundColor: c.surfaceSecondary, marginHorizontal: 16, minHeight: 52, marginBottom: 10 }, input: { flex: 1, minWidth: 0, minHeight: 44, color: c.onSurface, fontSize: 15 }, host: { color: c.secondaryText, fontSize: 12, textAlign: 'center', paddingBottom: 8, paddingHorizontal: 22 }, error: { marginHorizontal: 18, flexDirection: 'row', alignItems: 'center', flexShrink: 1 }, toolbar: { flexDirection: 'row', justifyContent: 'space-around', paddingHorizontal: 8, paddingTop: 6, borderTopWidth: 1, borderTopColor: c.subtleBorder }, actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', paddingHorizontal: 10, paddingVertical: 4, gap: 6 }, action: { minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12 }, actionLabel: { color: c.onSurface, fontSize: 13 }, pasteHome: { minHeight: 48, justifyContent: 'center', alignItems: 'center' }, dim: { opacity: .5 }, note: { color: c.secondaryText, fontSize: 14, lineHeight: 21 }, primary: { minHeight: 52, backgroundColor: c.ink, borderRadius: 26, alignItems: 'center', justifyContent: 'center', marginTop: 20 }, primaryLabel: { color: c.onInk, fontSize: 16 } }));