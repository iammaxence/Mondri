export async function request<T>(path: string, method = 'GET', body?: object, signal?: AbortSignal): Promise<T> {
  const file = body instanceof Blob ? body : undefined
  const response = await fetch('/api' + path, {
    method,
    headers: body && { 'Content-Type': file?.type ?? 'application/json' },
    body: file ?? (body && JSON.stringify(body)),
    ...(signal && { signal }),
  })
  if (!response.ok) {
    const error = await response.json().catch(() => undefined)
    throw new Error(error?.message ?? 'Could not reach Mondri’s local storage.')
  }
  return response.json()
}
