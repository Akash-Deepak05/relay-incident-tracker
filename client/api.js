export async function request(path = '', method = 'GET', body) {
  let response;
  try {
    response = await fetch('/api/incidents' + path, {
      method, signal: AbortSignal.timeout(12000),
      headers: body ? { 'Content-Type': 'application/json' } : {},
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Could not reach Relay. Check your connection and refresh.');
  }
  if (response.status === 204) return;
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error || 'Unexpected server response.');
  return data;
}
