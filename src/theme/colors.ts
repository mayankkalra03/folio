export interface ThemeColors {
  background: string;
  surface: string;
  surfaceSecondary: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  border: string;
  accent: string;
  accentSubtle: string;
  destructive: string;
  destructiveSubtle: string;
  overlay: string;
  readerBackground: string;
  readerChrome: string;
  coverPlaceholder: string;
  coverSpine: string;
}

export const lightColors: ThemeColors = {
  background: '#F7F5F0',
  surface: '#FCFBF8',
  surfaceSecondary: '#EFEEE8',
  text: '#292923',
  textSecondary: '#77766D',
  textMuted: '#A5A297',
  border: '#E7E4DC',
  accent: '#777C63',
  accentSubtle: '#E9EADF',
  destructive: '#A45F55',
  destructiveSubtle: '#F4E8E6',
  overlay: 'rgba(32, 33, 31, 0.36)',
  readerBackground: '#EFEEE8',
  readerChrome: 'rgba(252, 251, 248, 0.96)',
  coverPlaceholder: '#EBE8DF',
  coverSpine: '#DCD8CC',
};

export const darkColors: ThemeColors = {
  background: '#20211F',
  surface: '#282925',
  surfaceSecondary: '#30312C',
  text: '#EEECE4',
  textSecondary: '#B0AEA3',
  textMuted: '#858479',
  border: '#3B3C35',
  accent: '#A8AC8A',
  accentSubtle: '#303329',
  destructive: '#C97B6E',
  destructiveSubtle: '#382724',
  overlay: 'rgba(0, 0, 0, 0.56)',
  readerBackground: '#181917',
  readerChrome: 'rgba(32, 33, 31, 0.96)',
  coverPlaceholder: '#2C2D28',
  coverSpine: '#3B3C35',
};
