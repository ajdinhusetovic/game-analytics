import sdkSource from '../sdk/Analytics.server.luau?raw';

const URL_PLACEHOLDER = 'https://YOUR-SERVICE.onrender.com/api/events';
const KEY_PLACEHOLDER = 'REPLACE_WITH_INGEST_KEY';

/** The SDK with this deployment's address and a game's ingestion key filled in. */
export function configuredScript(apiBase: string, ingestKey: string): string {
  const luauString = (value: string) => value.replaceAll('\\', '\\\\').replaceAll('"', '\\"');
  return sdkSource
    .replace(URL_PLACEHOLDER, luauString(`${apiBase.replace(/\/$/, '')}/api/events`))
    .replace(KEY_PLACEHOLDER, luauString(ingestKey));
}

export function downloadScript(contents: string) {
  const url = URL.createObjectURL(new Blob([contents], { type: 'text/plain' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'Analytics.server.luau';
  link.click();
  URL.revokeObjectURL(url);
}
