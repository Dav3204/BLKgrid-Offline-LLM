import { Redirect } from "expo-router";

// Entry file routes users to the correct tree. The root layout gate also runs,
// so this just picks a default target.
export default function Index() {
  return <Redirect href="/(tabs)/chats" />;
}
