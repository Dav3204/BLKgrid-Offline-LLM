import { Platform } from "react-native";

// Native tabs land on iOS 26+. Everywhere else uses the JS Tabs with a custom
// frosted-glass tab bar.
export const usesNativeTabs =
  Platform.OS === "ios" && parseInt(String(Platform.Version), 10) >= 26;
