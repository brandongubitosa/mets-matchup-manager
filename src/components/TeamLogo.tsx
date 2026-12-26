import React, { useState } from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';
import { COLORS, MLB_TEAMS } from '../constants';

interface TeamLogoProps {
  teamId: number;
  size?: number;
}

// ESPN's logo names, where they differ from MLB's abbreviations.
const ESPN_ABBR: Record<string, string> = { CWS: 'chw', ATH: 'oak' };

export const TeamLogo: React.FC<TeamLogoProps> = ({
  teamId,
  size = 40,
}) => {
  const [failedTeamId, setFailedTeamId] = useState<number | null>(null);
  const abbreviation = MLB_TEAMS[teamId]?.abbreviation;

  const containerStyle = {
    width: size,
    height: size,
    borderRadius: size / 2,
  };

  if (!abbreviation || failedTeamId === teamId) {
    return (
      <View style={[styles.fallbackContainer, containerStyle]}>
        <Text style={[styles.fallbackText, { fontSize: size * 0.35 }]}>
          {abbreviation ?? '???'}
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, containerStyle]}>
      <Image
        source={{ uri: `https://a.espncdn.com/i/teamlogos/mlb/500/${ESPN_ABBR[abbreviation] ?? abbreviation.toLowerCase()}.png` }}
        style={{ width: size, height: size }}
        onError={() => setFailedTeamId(teamId)}
        resizeMode="contain"
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    backgroundColor: 'transparent',
  },
  fallbackContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.primary,
  },
  fallbackText: {
    color: COLORS.white,
    fontWeight: 'bold',
  },
});
