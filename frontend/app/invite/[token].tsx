import { useEffect } from 'react';
import { Platform } from 'react-native';
import { Redirect, useLocalSearchParams } from 'expo-router';
import { usePrefs } from '@/src/state/prefs';

// Opened from an invite link. The code is remembered and claimed as soon as
// the person is signed in (see InviteClaimer in the root layout).
export default function InviteLink() {
  const { token } = useLocalSearchParams<{ token: string }>(); const { setPrefs } = usePrefs();
  // Invites are not offered on iPhone, where Premium is sold only through the App Store.
  const code = Platform.OS !== 'ios' && /^INV-[A-Za-z0-9]{6,20}$/.test(token || '') ? token.toUpperCase() : null;
  useEffect(() => { if (code) setPrefs({ pendingInvite: code }); }, [code, setPrefs]);
  return <Redirect href="/" />;
}
