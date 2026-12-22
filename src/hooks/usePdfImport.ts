import { useCallback } from 'react';
import { Alert } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useLibraryStore } from '@/store/useLibraryStore';

export function usePdfImport() {
  const importPdfs = useLibraryStore((s) => s.importPdfs);
  const isImporting = useLibraryStore((s) => s.isImporting);

  const handleImport = useCallback(async () => {
    const result = await importPdfs();
    if (!result) return;

    const { imported, duplicates, errors } = result;

    if (imported.length > 0) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }

    const messages: string[] = [];
    if (imported.length > 0) {
      messages.push(
        imported.length === 1
          ? `Added "${imported[0].title}" to your library.`
          : `Added ${imported.length} books to your library.`
      );
    }
    if (duplicates.length > 0) {
      messages.push(
        duplicates.length === 1
          ? `“${duplicates[0]}” is already in your library.`
          : `${duplicates.length} books are already in your library.`
      );
    }
    if (errors.length > 0) {
      const detail = errors.map((e) => `${e.fileName}: ${e.reason}`).join('\n');
      messages.push(detail);
    }

    if (duplicates.length > 0 || errors.length > 0) {
      Alert.alert(
        imported.length > 0 ? 'Library updated' : 'Couldn’t add book',
        messages.join('\n\n')
      );
    }
  }, [importPdfs]);

  return { handleImport, isImporting };
}
