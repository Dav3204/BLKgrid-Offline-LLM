import React, { useEffect, useMemo } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { LinearGradient } from "expo-linear-gradient";

import { siriGlowStops } from "@/src/theme";

type Props = {
  active?: boolean;
  radius?: number;
  borderWidth?: number;
  style?: object;
  children?: React.ReactNode;
};

/**
 * Siri-style rainbow gradient border. Rotates slowly when `active`.
 * Used for the Chat screen edge while the AI is responding and on the selected
 * model card. Implemented with a large rotating conic-like gradient that is
 * clipped by an inner view so only the outer ring shows.
 */
export function SiriGlow({ active = true, radius = 24, borderWidth = 2, style, children }: Props) {
  const rotation = useSharedValue(0);

  useEffect(() => {
    if (active) {
      rotation.value = 0;
      rotation.value = withRepeat(
        withTiming(360, { duration: 4000, easing: Easing.linear }),
        -1,
        false,
      );
    } else {
      cancelAnimation(rotation);
      rotation.value = 0;
    }
    return () => cancelAnimation(rotation);
  }, [active, rotation]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.value}deg` }],
  }));

  const stops = useMemo(
    () => [siriGlowStops[0], siriGlowStops[1], siriGlowStops[2], siriGlowStops[3], siriGlowStops[0]],
    [],
  );

  return (
    <View style={[{ borderRadius: radius }, style, styles.wrap]}>
      <View style={[styles.gradientClip, { borderRadius: radius }]} pointerEvents="none">
        <Animated.View style={[styles.gradientLayer, animStyle]}>
          <LinearGradient
            colors={stops as any}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
        </Animated.View>
      </View>
      <View style={{ margin: borderWidth, borderRadius: Math.max(0, radius - borderWidth), overflow: "hidden" }}>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { overflow: "hidden" },
  gradientClip: { ...StyleSheet.absoluteFillObject, overflow: "hidden" },
  gradientLayer: { position: "absolute", top: "-50%", left: "-50%", width: "200%", height: "200%" },
});
