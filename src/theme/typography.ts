import { Platform, TextStyle } from 'react-native';

const fallbackSerif = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia',
});

const fallbackSans = Platform.select({
  ios: 'System',
  android: 'sans-serif',
  default: 'System',
});

export const fontFamilies = {
  serifRegular: 'Lora_400Regular',
  serifMedium: 'Lora_500Medium',
  serifSemiBold: 'Lora_600SemiBold',
  serifItalic: 'Lora_400Regular_Italic',
  sansRegular: 'Inter_400Regular',
  sansMedium: 'Inter_500Medium',
  sansSemiBold: 'Inter_600SemiBold',
  fallbackSerif,
  fallbackSans,
} as const;

export const typography: Record<string, TextStyle> = {
  editorialLarge: {
    fontFamily: fontFamilies.serifRegular,
    fontSize: 32,
    lineHeight: 38,
    letterSpacing: -0.4,
  },
  sectionTitle: {
    fontFamily: fontFamilies.serifRegular,
    fontSize: 24,
    lineHeight: 30,
    letterSpacing: -0.2,
  },
  bookTitleLarge: {
    fontFamily: fontFamilies.serifMedium,
    fontSize: 22,
    lineHeight: 28,
    letterSpacing: -0.2,
  },
  bookTitle: {
    fontFamily: fontFamilies.serifMedium,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: -0.1,
  },
  bookTitleCompact: {
    fontFamily: fontFamilies.serifMedium,
    fontSize: 15,
    lineHeight: 20,
  },
  editorialItalic: {
    fontFamily: fontFamilies.serifItalic,
    fontSize: 15,
    lineHeight: 22,
  },
  body: {
    fontFamily: fontFamilies.sansRegular,
    fontSize: 15,
    lineHeight: 22,
  },
  bodyMedium: {
    fontFamily: fontFamilies.sansMedium,
    fontSize: 15,
    lineHeight: 22,
  },
  button: {
    fontFamily: fontFamilies.sansMedium,
    fontSize: 14,
    lineHeight: 20,
    letterSpacing: 0.1,
  },
  metadata: {
    fontFamily: fontFamilies.sansRegular,
    fontSize: 13,
    lineHeight: 18,
  },
  metadataMedium: {
    fontFamily: fontFamilies.sansMedium,
    fontSize: 13,
    lineHeight: 18,
  },
  label: {
    fontFamily: fontFamilies.sansMedium,
    fontSize: 11,
    lineHeight: 15,
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
  caption: {
    fontFamily: fontFamilies.sansRegular,
    fontSize: 12,
    lineHeight: 16,
  },
};
