import React, { Suspense, lazy } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { COLORS } from '../constants';

// The Season Builder screens bundle a 2.9 MB projection snapshot. Loading them on first visit keeps it
// out of the startup download and memory for everyone who never opens them.
const lazyScreen = <P extends object>(load: () => Promise<React.ComponentType<P>>) => {
  const Screen = lazy(async () => ({ default: await load() })) as unknown as React.ComponentType<P>;
  const LazyScreen: React.FC<P> = (props) => (
    <ErrorBoundary>
      <Suspense
        fallback={
          <View style={styles.loading}>
            <ActivityIndicator size="large" color={COLORS.primary} />
          </View>
        }
      >
        <Screen {...props} />
      </Suspense>
    </ErrorBoundary>
  );
  return LazyScreen;
};

export const SeasonBuilderScreen = lazyScreen(async () => (await import('./seasonScreens')).SeasonBuilderScreen);
export const SeasonSimScreen = lazyScreen(async () => (await import('./seasonScreens')).SeasonSimScreen);

const styles = StyleSheet.create({
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
