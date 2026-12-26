import React, { useEffect, useRef } from 'react';
import { Animated } from 'react-native';

export const PulsingDot: React.FC<{ size: number; color: string }> = ({ size, color }) => {
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const fade = (toValue: number) => Animated.timing(opacity, { toValue, duration: 800, useNativeDriver: true });
    const animation = Animated.loop(Animated.sequence([fade(0.3), fade(1)]));
    animation.start();
    return () => animation.stop();
  }, [opacity]);

  return <Animated.View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, opacity }} />;
};
