import { File, Paths } from 'expo-file-system';
import { isAvailableAsync, shareAsync } from 'expo-sharing';

export async function exportData(blob: Blob, format: 'json' | 'csv') {
  if (!await isAvailableAsync()) throw new Error('Compartir archivos no está disponible en este dispositivo.');
  const file = new File(Paths.cache, `mis-datos-${Date.now()}.${format}`);
  const content = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No pudimos leer el archivo.'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsText(blob);
  });
  try {
    await file.write(content);
    await shareAsync(file.uri, { mimeType: format === 'json' ? 'application/json' : 'text/csv', dialogTitle: 'Guardar mis datos' });
  } finally {
    if (file.exists) await file.delete();
  }
}
