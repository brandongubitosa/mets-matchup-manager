import { useWindowDimensions, Platform } from 'react-native';
import { getWebMaxContentWidth, BREAKPOINTS } from '../constants';

export const useResponsiveLayout = () => {
  const { width } = useWindowDimensions();
  return {
    /** Width the app's content fills: the centered column on the web, the window elsewhere. */
    contentWidth: Platform.OS === 'web' ? getWebMaxContentWidth(width) : width,
    isTablet: width >= BREAKPOINTS.MD,
  };
};
