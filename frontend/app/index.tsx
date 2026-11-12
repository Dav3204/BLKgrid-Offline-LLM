import { Redirect } from "expo-router";
import { useAuth } from '@/src/auth/auth-context';
import { usePrefs } from '@/src/state/prefs';
import { TERMS_VERSION } from '@/src/terms';

// Picks the first screen: intro once, terms until accepted, sign-in, the model finder once, then chat.
export default function Index() {
  const { status } = useAuth(); const { prefs } = usePrefs();
  if (status !== 'authenticated' && !prefs.introSeen) return <Redirect href="/(auth)/intro" />;
  if (prefs.termsAccepted !== TERMS_VERSION) return <Redirect href="/terms" />;
  if (status !== 'authenticated') return <Redirect href="/(auth)/login" />;
  return <Redirect href={prefs.onboarded ? '/chat/new' : '/onboarding'} />;
}
