export async function exportData(blob: Blob, format: 'json' | 'csv') {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `mis-datos.${format}`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
