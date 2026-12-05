// Обёртка над fetch: те же cookie-сессии, что у EJS-сайта (запросы идут на тот же адрес).
export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(path, {
    method,
    credentials: 'same-origin',
    headers: body ? { 'Content-Type': 'application/json' } : { Accept: 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });

  let data = null;
  try {
    data = await res.json();
  } catch {
    /* пустое тело */
  }
  if (!res.ok) {
    const message = (data && typeof data.error === 'string' && data.error) || `Ошибка ${res.status}`;
    throw new ApiError(res.status, message);
  }
  return data;
}
