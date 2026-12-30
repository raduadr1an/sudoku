import { Tabs } from 'expo-router';
import { BarChart3, Calendar, Sun, Trophy } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { FONTS } from '../../src/theme/tokens';
import { useTheme } from '../../src/theme/ThemeContext';

const TAB_CONFIG: Record<
  string,
  { label: string; Icon: React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }> }
> = {
  index: { label: 'Today', Icon: Sun },
  archive: { label: 'Archive', Icon: Calendar },
  leaderboard: { label: 'Ranks', Icon: Trophy },
  stats: { label: 'Stats', Icon: BarChart3 },
};

type CustomTabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];

function CustomTabBar({ state, descriptors, emitter, navigateToTab, insets }: CustomTabBarProps) {
  const { colors } = useTheme();
  const bottomPad = Math.max(insets.bottom, 10);

  return (
    <View
      role="tablist"
      style={[
        styles.bar,
        {
          backgroundColor: colors.tabBarBg,
          borderTopColor: colors.border,
          paddingBottom: bottomPad,
          paddingLeft: Math.max(insets.left, 4),
          paddingRight: Math.max(insets.right, 4),
        },
      ]}
    >
      {state.routes.map((route, index) => {
        const meta = TAB_CONFIG[route.name];
        if (!meta) return null;
        const focused = state.index === index;
        const color = focused ? colors.accentGold : colors.inkMuted;
        const options = descriptors[route.key]?.options;

        const onPress = () => {
          const event = emitter.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!focused && !event.defaultPrevented) {
            navigateToTab(route.key);
          }
        };

        return (
          <Pressable
            key={route.key}
            onPress={onPress}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={options?.tabBarAccessibilityLabel ?? meta.label}
            style={({ pressed }) => [
              styles.item,
              { opacity: pressed ? 0.65 : 1 },
            ]}
          >
            <View pointerEvents="none">
              <meta.Icon size={20} color={color} strokeWidth={focused ? 2.2 : 1.9} />
            </View>
            <Text
              numberOfLines={1}
              style={[
                styles.label,
                {
                  color,
                  fontFamily: focused ? FONTS.sansBold : FONTS.sansSemiBold,
                },
              ]}
            >
              {meta.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <CustomTabBar {...props} />}
      screenOptions={{
        headerShown: false,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Today' }} />
      <Tabs.Screen name="archive" options={{ title: 'Archive' }} />
      <Tabs.Screen name="leaderboard" options={{ title: 'Ranks' }} />
      <Tabs.Screen name="stats" options={{ title: 'Stats' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: 8,
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    gap: 3,
    minHeight: 48,
  },
  label: {
    fontSize: 11,
    lineHeight: 14,
  },
});
