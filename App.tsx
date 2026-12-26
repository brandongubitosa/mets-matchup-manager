import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import {
  HomeScreen,
  LiveScoresScreen,
  BatterMatchupScreen,
  PitcherMatchupScreen,
  MatchupDetailScreen,
  GamePredictionScreen,
  PlayerBackCardScreen,
  PredictionHistoryScreen,
  SeasonBuilderScreen,
  SeasonSimScreen,
} from './src/screens';
import { ErrorBoundary, WebContainer } from './src/components';
import { WebDocumentHead } from './src/components/WebDocumentHead';
import { RootStackParamList } from './src/types';
import { Analytics } from '@vercel/analytics/react';

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function App() {
  return (
    <ErrorBoundary>
      <WebDocumentHead />
      <WebContainer>
        <NavigationContainer>
          <StatusBar style="light" />
          <Stack.Navigator
            initialRouteName="Home"
            screenOptions={{
              headerShown: false,
              animation: 'slide_from_right',
            }}
          >
            <Stack.Screen name="Home" component={HomeScreen} />
            <Stack.Screen
              name="LiveScores"
              component={LiveScoresScreen}
              options={{ title: 'Live Scores' }}
            />
            <Stack.Screen
              name="BatterMatchup"
              component={BatterMatchupScreen}
              options={{ title: 'Batter Matchups' }}
            />
            <Stack.Screen
              name="PitcherMatchup"
              component={PitcherMatchupScreen}
              options={{ title: 'Pitcher Matchups' }}
            />
            <Stack.Screen
              name="MatchupDetail"
              component={MatchupDetailScreen}
              options={{ title: 'Matchup Details' }}
            />
            <Stack.Screen
              name="GamePrediction"
              component={GamePredictionScreen}
              options={{ title: 'Game Prediction' }}
            />
            <Stack.Screen
              name="PlayerBackCard"
              component={PlayerBackCardScreen}
              options={{ title: 'Player Card' }}
            />
            <Stack.Screen
              name="PredictionHistory"
              component={PredictionHistoryScreen}
              options={{ title: 'Prediction Record' }}
            />
            <Stack.Screen
              name="SeasonBuilder"
              component={SeasonBuilderScreen}
              options={{ title: 'Season Builder' }}
            />
            <Stack.Screen
              name="SeasonSim"
              component={SeasonSimScreen}
              options={{ title: 'Season Sim' }}
            />
          </Stack.Navigator>
        </NavigationContainer>
      </WebContainer>
      <Analytics />
    </ErrorBoundary>
  );
}
