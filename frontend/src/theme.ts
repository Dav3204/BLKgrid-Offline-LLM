// BLKgrid colour tokens: dark gray surfaces with off-white accents.
// The dark palette is the default; a light (off-white) palette mirrors it.

import { useMemo, useSyncExternalStore } from "react";
import { Appearance, StyleSheet, useColorScheme, ViewStyle, TextStyle, ImageStyle } from "react-native";

export type ColorScheme = "light" | "dark";
export type AppearanceMode = "system" | "dark" | "light";

const dark = {
  surface: "#1A1B1D",
  onSurface: "#ECE9E2",
  surfaceSecondary: "#242528",
  onSurfaceSecondary: "#ECE9E2",
  surfaceTertiary: "#303236",
  onSurfaceTertiary: "#ECE9E2",
  surfaceInverse: "#ECE9E2",
  onSurfaceInverse: "#1A1B1D",
  muted: "#93949A",
  secondaryText: "#ADADB2",
  background: "#1A1B1D",
  grouped: "#242528",
  glass: "rgba(48,50,54,0.78)",
  glassSolid: "rgba(38,39,42,0.97)",
  glassEdge: "rgba(236,233,226,0.14)",
  ink: "#ECE9E2",
  onInk: "#1A1B1D",
  shadow: "#000000",
  subtleBorder: "rgba(236,233,226,0.10)",
  backdrop: "rgba(0,0,0,0.5)",
  // The BLKgrid dot's forest green, identical in light and dark.
  forest: "#26683E",
  onForest: "#F4F2EC",
  forestSoft: "rgba(38,104,62,0.3)",

  brand: "#ECE9E2",
  onBrand: "#1A1B1D",
  brandPrimary: "#ECE9E2",
  onBrandPrimary: "#1A1B1D",
  brandSecondary: "#C9C6BE",
  onBrandSecondary: "#1A1B1D",
  brandTertiary: "rgba(236,233,226,0.12)",
  onBrandTertiary: "#ECE9E2",

  success: "#86D3A0",
  onSuccess: "#1A1B1D",
  warning: "#E3B96F",
  onWarning: "#1A1B1D",
  error: "#F28B80",
  onError: "#1A1B1D",
  info: "#ECE9E2",
  onInfo: "#1A1B1D",

  border: "rgba(236,233,226,0.22)",
  borderStrong: "#ECE9E2",
  divider: "rgba(236,233,226,0.14)",
};

const light: typeof dark = {
  surface: "#F4F2EC",
  onSurface: "#1F2022",
  surfaceSecondary: "#EAE7E0",
  onSurfaceSecondary: "#1F2022",
  surfaceTertiary: "#DEDBD3",
  onSurfaceTertiary: "#1F2022",
  surfaceInverse: "#232427",
  onSurfaceInverse: "#F4F2EC",
  muted: "#66676C",
  secondaryText: "#5A5B60",
  background: "#F4F2EC",
  grouped: "#FBFAF7",
  glass: "rgba(251,250,247,0.8)",
  glassSolid: "rgba(251,250,247,0.97)",
  glassEdge: "rgba(31,32,34,0.10)",
  ink: "#232427",
  onInk: "#F4F2EC",
  shadow: "#000000",
  subtleBorder: "rgba(31,32,34,0.09)",
  backdrop: "rgba(20,20,22,0.32)",
  // The BLKgrid dot's forest green, identical in light and dark.
  forest: "#26683E",
  onForest: "#F4F2EC",
  forestSoft: "rgba(38,104,62,0.3)",

  brand: "#232427",
  onBrand: "#F4F2EC",
  brandPrimary: "#232427",
  onBrandPrimary: "#F4F2EC",
  brandSecondary: "#4A4B50",
  onBrandSecondary: "#F4F2EC",
  brandTertiary: "rgba(31,32,34,0.08)",
  onBrandTertiary: "#232427",

  success: "#27724A",
  onSuccess: "#FFFFFF",
  warning: "#855600",
  onWarning: "#FFFFFF",
  error: "#B5372B",
  onError: "#FFFFFF",
  info: "#232427",
  onInfo: "#F4F2EC",

  border: "rgba(31,32,34,0.22)",
  borderStrong: "#232427",
  divider: "rgba(31,32,34,0.14)",
};

export type ThemeColors = typeof dark;
export const themes: { light: ThemeColors; dark: ThemeColors } = { light, dark };

// The user's Appearance setting. Dark until saved preferences load.
let override: ColorScheme | null = "dark";
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

export function setAppearance(mode: AppearanceMode) {
  override = mode === "system" ? null : mode;
  // Keeps native controls (keyboard, glass, symbols) in step where supported.
  try { Appearance.setColorScheme?.(override ?? "unspecified"); } catch {}
  listeners.forEach(fn => fn());
}
setAppearance("dark");

export function useTheme(): { scheme: ColorScheme; colors: ThemeColors } {
  const system = useColorScheme();
  const chosen = useSyncExternalStore(subscribe, () => override, () => override);
  const scheme: ColorScheme = chosen ?? (system === "light" ? "light" : "dark");
  return { scheme, colors: themes[scheme] };
}

type NamedStyles<T> = { [P in keyof T]: ViewStyle | TextStyle | ImageStyle };
export function makeStyles<T extends NamedStyles<T> | NamedStyles<any>>(
  factory: (colors: ThemeColors) => T & NamedStyles<any>,
): () => T {
  return function useStyles(): T {
    const { colors } = useTheme();
    return useMemo(() => {
      const styles = factory(colors);
      const heavier: Record<string, TextStyle['fontWeight']> = { normal: '500', '400': '500', '500': '600', '600': '700', '700': '800', bold: '800' };
      // A single typographic policy keeps the requested bolder text consistent.
      const result = Object.fromEntries(Object.entries(styles).map(([name, value]) => {
        const style = value as TextStyle;
        return [name, typeof style.fontSize === 'number' ? { ...style, fontWeight: heavier[String(style.fontWeight)] || style.fontWeight || '500' } : style];
      })) as T;
      return StyleSheet.create(result);
    }, [colors]);
  };
}
