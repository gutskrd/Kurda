/**
 * Saves a file the page already holds, through a link the browser follows once. A link to another site's file would be
 * opened rather than saved, so a download from the API is fetched first and saved from here.
 */
export function saveFile(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.hidden = true;
  // The press that asked for the file has already been felt.
  link.setAttribute('data-no-tick', '');
  document.body.append(link);
  link.click();
  link.remove();
  // Some browsers read the file only after the click has returned.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
