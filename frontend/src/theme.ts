// Apple-native color tokens. Light + Dark, system adaptive.
// Keys mirror /app/design_guidelines.json "color" + "color_dark" blocks.

import { useMemo } from "react";
import { Appearance, StyleSheet, useColorScheme } from "react-native";

export type ColorScheme = "light" | "dark";

const light = {
  surface: "#FFFFFF",
  onSurface: "#000000",
  surfaceSecondary: "#F2F2F7",
  onSurfaceSecondary: "#000000",
  surfaceTertiary: "#E5E5EA",
  onSurfaceTertiary: "#000000",
  surfaceInverse: "#1C1C1E",
  onSurfaceInverse: "#FFFFFF",
  muted: "#8E8E93",

  brand: "#007AFF",
  onBrand: "#FFFFFF",
  brandPrimary: "#007AFF",
  onBrandPrimary: "#FFFFFF",
  brandSecondary: "#5856D6",
  onBrandSecondary: "#FFFFFF",
  brandTertiary: "#E5F1FF",
  onBrandTertiary: "#007AFF",

  success: "#34C759",
  onSuccess: "#FFFFFF",
  warning: "#FF9500",
  onWarning: "#FFFFFF",
  error: "#FF3B30",
  onError: "#FFFFFF",
  info: "#007AFF",
  onInfo: "#FFFFFF",

  border: "rgba(60,60,67,0.29)",
  borderStrong: "#3C3C43",
  divider: "rgba(60,60,67,0.29)",
};

const dark: typeof light = {
  surface: "#000000",
  onSurface: "#FFFFFF",
  surfaceSecondary: "#1C1C1E",
  onSurfaceSecondary: "#FFFFFF",
  surfaceTertiary: "#2C2C2E",
  onSurfaceTertiary: "#FFFFFF",
  surfaceInverse: "#FFFFFF",
  onSurfaceInverse: "#000000",
  muted: "#8E8E93",

  brand: "#0A84FF",
  onBrand: "#FFFFFF",
  brandPrimary: "#0A84FF",
  onBrandPrimary: "#FFFFFF",
  brandSecondary: "#5E5CE6",
  onBrandSecondary: "#FFFFFF",
  brandTertiary: "rgba(10,132,255,0.2)",
  onBrandTertiary: "#0A84FF",

  success: "#32D74B",
  onSuccess: "#FFFFFF",
  warning: "#FF9F0A",
  onWarning: "#FFFFFF",
  error: "#FF453A",
  onError: "#FFFFFF",
  info: "#0A84FF",
  onInfo: "#FFFFFF",

  border: "rgba(235,235,245,0.29)",
  borderStrong: "#EBEBF5",
  divider: "rgba(235,235,245,0.29)",
};

// Shared Siri gradient stops — identical in both schemes (brand identity).
export const siriGlowStops = ["#32C5FF", "#D783FF", "#FF9343", "#FF4C65"];

export type ThemeColors = typeof light;

export const defaultScheme = "light" satisfies ColorScheme;

export const themes: { light: ThemeColors; dark?: ThemeColors } = { light, dark };

export function setColorScheme(scheme: ColorScheme | null) {
  Appearance.setColorScheme?.(scheme ?? "unspecified");
}

setColorScheme?.(themes.dark ? null : defaultScheme);

export function useTheme(): { scheme: ColorScheme; colors: ThemeColors } {
  const system = useColorScheme();
  const scheme: ColorScheme = (system === "light" || system === "dark") && themes[system] ? system : defaultScheme;
  return { scheme, colors: themes[scheme] ?? themes.light };
}

export function makeStyles<T extends StyleSheet.NamedStyles<T> | StyleSheet.NamedStyles<any>>(
  factory: (colors: ThemeColors) => T & StyleSheet.NamedStyles<any>,
): () => T {
  return function useStyles(): T {
    const { colors } = useTheme();
    return useMemo(() => StyleSheet.create(factory(colors)), [colors]);
  };
}
