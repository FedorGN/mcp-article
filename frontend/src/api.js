const pageSize = 100

export async function listRecords(resource) {
  const records = []
  let page

  do {
    page = await request(`/api/${resource}?offset=${records.length}&limit=${pageSize}`)
    records.push(...page)
  } while (page.length === pageSize)

  return records
}

export function saveRecord(resource, id, fields) {
  return request(`/api/${resource}${id == null ? '' : `/${id}`}`, {
    method: id == null ? 'POST' : 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(fields),
  })
}

export function deleteRecord(resource, id) {
  return request(`/api/${resource}/${id}`, { method: 'DELETE' })
}

async function request(path, options) {
  const unavailable = 'Не удалось получить ответ от API. Проверьте, запущен ли бэкенд.'
  const response = await fetch(path, options).catch(() => { throw new Error(unavailable) })
  if (response.status === 204) return

  const data = await response.json().catch(() => null)
  if (response.ok && data !== null) return data

  if (data?.detail === 'Email already exists') {
    throw new Error('Пользователь с таким email уже существует.')
  }
  if (response.status === 409) {
    throw new Error('Операция невозможна из-за связанных заказов. Обновите список и проверьте связи.')
  }
  if (response.status === 404) {
    throw new Error('Запись не найдена. Обновите список и попробуйте снова.')
  }
  if (response.status === 422) {
    throw new Error('Проверьте значения полей и попробуйте снова.')
  }
  throw new Error(unavailable)
}
