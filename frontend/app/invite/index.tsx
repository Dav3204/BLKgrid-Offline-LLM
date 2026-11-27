import React, { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, Share, Text, View } from 'react-native';
import * as Linking from 'expo-linking';
import * as Clipboard from 'expo-clipboard';
import { useQuery } from '@tanstack/react-query';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { makeStyles, useTheme } from '@/src/theme';
import { useAuth } from '@/src/auth/auth-context';
import { Glass, Icon, Notice, ScreenHeader } from '@/src/components/ui';
import { tap, tapSuccess } from '@/src/haptics';

type Invite = { code: string; uses: number; limit: number };

// Share a link that unlocks Premium for a friend who has the app.
export default function InviteScreen() {
  const s = useStyles(); const { colors } = useTheme(); const insets = useSafeAreaInsets(); const { authFetch, localOnly, user } = useAuth();
  const [copied, setCopied] = useState(false);
  // Invites are not offered on iPhone, where Premium is sold only through the App Store.
  const guest = localOnly || user?.auth_provider === 'guest' || Platform.OS === 'ios';
  const invite = useQuery({ queryKey: ['invite', user?.user_id], enabled: !guest, queryFn: async (): Promise<Invite> => { const res = await authFetch('/api/invite', { method: 'POST' }); const data = await res.json(); if (!res.ok) throw new Error(typeof data.detail === 'string' ? data.detail : 'Could not create your invite.'); return data; } });
  const link = invite.data ? Linking.createURL(`/invite/${invite.data.code}`) : '';
  const message = invite.data ? `Try BLKgrid with Premium unlocked. With the app installed, open this link: ${link}\nOr enter the code ${invite.data.code} under Premium, “Have a promo code?”.` : '';
  const share = () => { tap(); Share.share({ message }).catch(() => {}); };
  const copy = () => { Clipboard.setStringAsync(Platform.OS === 'web' ? invite.data!.code : link).then(() => { setCopied(true); tapSuccess(); setTimeout(() => setCopied(false), 1600); }).catch(() => {}); };
  return <View style={s.root}>
    <ScreenHeader title="Invite a friend" />
    <ScrollView testID="invite-screen" contentContainerStyle={[s.content, { paddingBottom: insets.bottom + 40 }]}>
      <Text style={s.title}>Give a friend{'\n'}Premium.</Text>
      <Text style={s.subtitle}>Your invite unlocks Premium for up to {invite.data?.limit ?? 4} friends. They need BLKgrid installed first.</Text>
      {guest ? <Notice testID="invite-signin" text="Sign in with Apple or Google to invite friends." />
        : invite.isLoading ? <ActivityIndicator testID="invite-loading" color={colors.onSurface} style={s.loading} />
        : invite.error ? <Notice testID="invite-error" text={invite.error.message} error />
        : <>
          <Glass style={s.card}><Text style={s.label}>Your invite code</Text><Text testID="invite-code" selectable style={s.code}>{invite.data!.code}</Text><Text testID="invite-uses" style={s.label}>{invite.data!.uses} of {invite.data!.limit} used</Text></Glass>
          <Pressable testID="invite-share" accessibilityRole="button" style={({ pressed }) => [s.button, pressed && s.pressed]} onPress={share}><Icon name="share-outline" sf="square.and.arrow.up" size={18} color={colors.onInk} /><Text style={s.buttonText}>Share invite link</Text></Pressable>
          <Pressable testID="invite-copy" accessibilityRole="button" style={({ pressed }) => [s.secondary, pressed && s.pressed]} onPress={copy}><Text style={s.secondaryText}>{copied ? 'Copied' : Platform.OS === 'web' ? 'Copy code' : 'Copy link'}</Text></Pressable>
          <Text style={s.help}>The link opens BLKgrid on a phone that already has it. If it doesn’t open, your friend can type the code under Premium, “Have a promo code?”.</Text>
        </>}
    </ScrollView>
  </View>;
}
const useStyles = makeStyles(c => ({
  root: { flex: 1, backgroundColor: c.surface }, content: { paddingHorizontal: 24, paddingTop: 20 },
  title: { fontSize: 34, lineHeight: 40, fontWeight: '700', letterSpacing: -1.2, color: c.onSurface }, subtitle: { fontSize: 16, lineHeight: 24, color: c.secondaryText, marginTop: 10, marginBottom: 24 },
  card: { borderRadius: 26, padding: 22, alignItems: 'center', gap: 8 }, label: { color: c.secondaryText, fontSize: 13 }, code: { color: c.onSurface, fontSize: 28, fontWeight: '700', letterSpacing: 1 },
  button: { height: 56, borderRadius: 28, backgroundColor: c.ink, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', marginTop: 20 }, buttonText: { color: c.onInk, fontSize: 16, fontWeight: '600' },
  secondary: { height: 52, borderRadius: 26, backgroundColor: c.surfaceSecondary, alignItems: 'center', justifyContent: 'center', marginTop: 10 }, secondaryText: { color: c.onSurface, fontSize: 16, fontWeight: '500' },
  help: { fontSize: 13, lineHeight: 20, color: c.secondaryText, marginTop: 16 }, loading: { marginTop: 30 }, pressed: { opacity: .65 },
}));
