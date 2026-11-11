// Apple-native color tokens. Light + Dark, system adaptive.
// Keys mirror /app/design_guidelines.json "color" + "color_dark" blocks.

import { useMemo } from "react";
import { Appearance, StyleSheet, useColorScheme, ViewStyle, TextStyle, ImageStyle } from "react-native";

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
  muted: "#686870",
  secondaryText: "#63636B",
  background: "#F2F2F7",
  grouped: "#FFFFFF",
  glass: "rgba(255,255,255,0.82)",
  glassEdge: "rgba(255,255,255,0.9)",
  ink: "#1C1C1E",
  onInk: "#FFFFFF",
  shadow: "#000000",
  subtleBorder: "rgba(60,60,67,0.10)",

  brand: "#005FCC",
  onBrand: "#FFFFFF",
  brandPrimary: "#005FCC",
  onBrandPrimary: "#FFFFFF",
  brandSecondary: "#5856D6",
  onBrandSecondary: "#FFFFFF",
  brandTertiary: "#E5F1FF",
  onBrandTertiary: "#005FCC",

  success: "#16803B",
  onSuccess: "#FFFFFF",
  warning: "#935600",
  onWarning: "#FFFFFF",
  error: "#C92A20",
  onError: "#FFFFFF",
  info: "#005FCC",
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
  muted: "#A1A1AA",
  secondaryText: "#AAAAB2",
  background: "#000000",
  grouped: "#1C1C1E",
  glass: "rgba(36,36,39,0.86)",
  glassEdge: "rgba(255,255,255,0.13)",
  ink: "#F5F5F7",
  onInk: "#161618",
  shadow: "#000000",
  subtleBorder: "rgba(235,235,245,0.12)",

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
