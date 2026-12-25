export async function request<T>(path: string, method = 'GET', body?: object): Promise<T> {
  const response = await fetch('/api' + path, {
    method,
    headers: body && { 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  })
  if (!response.ok) {
    const error = await response.json().catch(() => undefined)
    throw new Error(error?.message ?? 'Could not reach Mondri’s local storage.')
  }
  return response.json()
}
