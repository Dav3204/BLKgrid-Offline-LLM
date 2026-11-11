import { Redirect } from "expo-router";
import { useAuth } from '@/src/auth/auth-context';

// Entry file routes users to the correct tree. The root layout gate also runs,
// so this just picks a default target.
export default function Index() {
  const { status } = useAuth();
  return <Redirect href={status === 'authenticated' ? '/(tabs)/chats' : '/(auth)/login'} />;
}
