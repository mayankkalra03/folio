import React, { useState } from 'react';
import { Image, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Lock } from 'lucide-react-native';
import { useTheme } from '@/theme';

interface BookCoverProps {
  title: string;
  author?: string | null;
  thumbnailPath?: string | null;
  isPasswordProtected?: boolean;
  width: number;
  height?: number;
  style?: ViewStyle;
}

export function BookCover({
  title,
  author,
  thumbnailPath,
  isPasswordProtected = false,
  width,
  height,
  style,
}: BookCoverProps) {
  const { colors, radius, fontFamilies, iconStroke } = useTheme();
  const [imageError, setImageError] = useState(false);

  const computedHeight = height ?? Math.round(width * 1.42);
  const showThumbnail = Boolean(thumbnailPath) && !imageError;
  const isCompact = width < 80;

  return (
    <View
      style={[
        styles.container,
        {
          width,
          height: computedHeight,
          borderRadius: radius.cover,
          backgroundColor: colors.coverPlaceholder,
          borderColor: colors.border,
        },
        style,
      ]}
    >
      {showThumbnail ? (
        <Image
          source={{ uri: thumbnailPath! }}
          style={styles.image}
          resizeMode="cover"
          onError={() => setImageError(true)}
        />
      ) : (
        <View style={[styles.fallbackInner, { padding: isCompact ? 6 : 12 }]}>
          <View
            style={[
              styles.spineRule,
              { backgroundColor: colors.coverSpine },
            ]}
          />
          <View style={[styles.fallbackContent, { paddingLeft: isCompact ? 4 : 8 }]}>
            {!isCompact && (
              <View style={[styles.topRule, { backgroundColor: colors.border }]} />
            )}
            <Text
              numberOfLines={isCompact ? 3 : 4}
              style={{
                fontFamily: fontFamilies.serifMedium,
                fontSize: isCompact ? 10 : width > 150 ? 18 : 13,
                lineHeight: isCompact ? 13 : width > 150 ? 24 : 18,
                color: colors.text,
              }}
            >
              {title}
            </Text>
            {author && !isCompact ? (
              <Text
                numberOfLines={2}
                style={{
                  fontFamily: fontFamilies.sansRegular,
                  fontSize: width > 150 ? 12 : 10,
                  lineHeight: width > 150 ? 16 : 14,
                  color: colors.textSecondary,
                  marginTop: 6,
                }}
              >
                {author}
              </Text>
            ) : null}
          </View>
          {isPasswordProtected && (
            <View style={styles.lockBadge}>
              <Lock size={isCompact ? 10 : 13} color={colors.textMuted} strokeWidth={iconStroke} />
            </View>
          )}
        </View>
      )}
      {/* Subtle physical book spine highlight */}
      <View
        pointerEvents="none"
        style={[
          styles.spineOverlay,
          { backgroundColor: 'rgba(0, 0, 0, 0.06)' },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  fallbackInner: {
    flex: 1,
    justifyContent: 'space-between',
  },
  spineRule: {
    position: 'absolute',
    left: 6,
    top: 0,
    bottom: 0,
    width: StyleSheet.hairlineWidth,
  },
  fallbackContent: {
    flex: 1,
    justifyContent: 'center',
  },
  topRule: {
    width: 18,
    height: 1,
    marginBottom: 10,
  },
  lockBadge: {
    alignSelf: 'flex-end',
  },
  spineOverlay: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 3,
  },
});
