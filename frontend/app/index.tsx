import { Redirect } from "expo-router";
import { useAuth } from '@/src/auth/auth-context';
import { usePrefs } from '@/src/state/prefs';

// Picks the first screen: intro once, sign-in, the model finder once, then chat.
export default function Index() {
  const { status } = useAuth(); const { prefs } = usePrefs();
  if (status !== 'authenticated') return <Redirect href={prefs.introSeen ? '/(auth)/login' : '/(auth)/intro'} />;
  return <Redirect href={prefs.onboarded ? '/chat/new' : '/onboarding'} />;
}
