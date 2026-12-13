import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { formatCents, resources } from './resources'

export function RecordDialog({ modal, data, busy, error, onClose, onSave, onDelete }) {
  const dialog = useRef(null)
  const { resource, record, action } = modal
  const { singular } = resources[resource]
  const deleting = action === 'delete'
  const title = `${deleting ? 'Удалить' : record ? 'Редактировать' : 'Добавить'} ${singular}`

  useEffect(() => {
    const element = dialog.current
    element.showModal()
    return () => element.close()
  }, [])

  function submit(event) {
    event.preventDefault()
    if (busy) return

    if (deleting) {
      onDelete()
      return
    }

    const fields = Object.fromEntries(new FormData(event.currentTarget))
    for (const key of ['price_cents', 'user_id', 'product_id', 'quantity']) {
      if (key in fields) fields[key] = Number(fields[key])
    }
    onSave(fields)
  }

  return (
    <dialog ref={dialog} aria-labelledby="dialog-title" onCancel={(event) => {
      event.preventDefault()
      if (!busy) onClose()
    }}>
      <div className="dialog-header">
        <h2 id="dialog-title">{title}</h2>
        <button className="icon-button" type="button" aria-label="Закрыть" onClick={onClose} disabled={busy}>
          <X size={20} />
        </button>
      </div>
      <form onSubmit={submit}>
        {deleting ? (
          <p>Запись {record.name ? `«${record.name}»` : `#${record.id}`} будет удалена.</p>
        ) : (
          <fieldset disabled={busy} className="fields">
            {resource === 'orders' ? (
              <>
                <label>Пользователь
                  <select name="user_id" defaultValue={record?.user_id ?? ''} required autoFocus>
                    <option value="" disabled>Выберите пользователя</option>
                    {data.users.map((user) => (
                      <option key={user.id} value={user.id}>{user.name} · {user.email}</option>
                    ))}
                  </select>
                </label>
                <label>Продукт
                  <select name="product_id" defaultValue={record?.product_id ?? ''} required>
                    <option value="" disabled>Выберите продукт</option>
                    {data.products.map((product) => {
                      const price = record?.product_id === product.id ? record.unit_price_cents : product.price_cents
                      return <option key={product.id} value={product.id}>{product.name} · {formatCents(price)}</option>
                    })}
                  </select>
                </label>
                <label>Количество
                  <input name="quantity" type="number" min="1" max="1000000" defaultValue={record?.quantity ?? 1} required />
                </label>
              </>
            ) : (
              <>
                <label>{resource === 'users' ? 'Имя' : 'Название'}
                  <input name="name" pattern=".*\S.*" maxLength="100" defaultValue={record?.name ?? ''} required autoFocus />
                </label>
                {resource === 'users' ? (
                  <label>Email
                    <input name="email" type="email" maxLength="254" defaultValue={record?.email ?? ''} required />
                  </label>
                ) : (
                  <label>Цена в центах
                    <input name="price_cents" type="number" min="0" max="1000000000" defaultValue={record?.price_cents ?? ''} required />
                  </label>
                )}
              </>
            )}
          </fieldset>
        )}
        {error && <p className="error-message" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="button" onClick={onClose} disabled={busy}>Отмена</button>
          <button className={`button ${deleting ? 'danger-button' : 'primary-button'}`} disabled={busy}>
            {busy ? 'Выполняется…' : deleting ? 'Удалить' : 'Сохранить'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
