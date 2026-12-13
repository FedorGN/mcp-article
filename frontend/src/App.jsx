import { useEffect, useState } from 'react'
import { ArrowRight, CircleAlert, Layers3, Pencil, Plus, RefreshCw, Search, Trash2 } from 'lucide-react'
import { deleteRecord, listRecords, saveRecord } from './api'
import { RecordDialog } from './RecordDialog'
import { resources, rowCells } from './resources'
import { StoreQuestion } from './StoreQuestion'

const sections = Object.entries(resources)
const emptyData = { orders: [], users: [], products: [] }

export function App() {
  const [section, setSection] = useState('orders')
  const [data, setData] = useState(emptyData)
  const [loading, setLoading] = useState(true)
  const [loaded, setLoaded] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [query, setQuery] = useState('')
  const [modal, setModal] = useState(null)
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState('')

  const resource = resources[section]
  const SectionIcon = resource.icon
  const orderDependencies = ['users', 'products'].filter((key) => data[key].length === 0)
  const needsDependencies = section === 'orders' && orderDependencies.length > 0
  const canCreate = loaded && !loading && !needsDependencies
  const names = {
    users: new Map(data.users.map(({ id, name }) => [id, name])),
    products: new Map(data.products.map(({ id, name }) => [id, name])),
  }
  const search = query.trim().toLocaleLowerCase('ru')
  const rows = data[section]
    .map((record) => ({ record, cells: rowCells(section, record, names) }))
    .filter(({ record, cells }) => [`#${record.id}`, ...cells].some((cell) => (
      String(cell).toLocaleLowerCase('ru').includes(search)
    )))

  async function reload() {
    setLoading(true)
    setLoadError('')
    try {
      const collections = await Promise.all(sections.map(async ([key]) => [key, await listRecords(key)]))
      setData(Object.fromEntries(collections))
      setLoaded(true)
    } catch (error) {
      setLoadError(error.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { void reload() }, [])

  function navigate(key) {
    setSection(key)
    setQuery('')
  }

  function openModal(action, record) {
    setFormError('')
    setModal({ resource: section, action, record })
  }

  async function mutate(fields) {
    setBusy(true)
    setFormError('')
    try {
      if (modal.action === 'delete') {
        await deleteRecord(modal.resource, modal.record.id)
      } else {
        await saveRecord(modal.resource, modal.record?.id, fields)
      }
      setModal(null)
      await reload()
    } catch (error) {
      setFormError(error.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand"><span className="brand-mark"><Layers3 size={21} /></span>MCP Demo</div>
        <nav className="navigation" aria-label="Разделы">
          {sections.map(([key, { label, icon: Icon }]) => (
            <button key={key} type="button" className="nav-button" aria-current={key === section ? 'page' : undefined}
              onClick={() => navigate(key)}>
              <Icon size={19} />{label}
            </button>
          ))}
        </nav>
        <div className="connection" role="status">
          <span className={`status-dot ${loadError ? 'offline' : loaded ? 'online' : ''}`} />
          {loadError ? 'API недоступен' : loaded ? 'API подключён' : 'Подключение к API'}
        </div>
      </aside>

      <main className="workspace">
        <div className="page-header">
          <h1>{resource.label}</h1>
          <button className="button primary-button" type="button" disabled={!canCreate} onClick={() => openModal('save')}>
            <Plus size={19} /> Добавить {resource.singular}
          </button>
        </div>

        {loadError && <p className="load-error error-message" role="alert"><CircleAlert size={18} />{loadError}</p>}

        <StoreQuestion />

        <section className="list-panel" aria-label={`Список: ${resource.label}`} aria-busy={loading}>
          <div className="toolbar">
            <label className="search-box">
              <Search size={18} />
              <input type="search" aria-label="Поиск по списку" placeholder="Поиск по списку" value={query}
                onChange={(event) => setQuery(event.target.value)} />
            </label>
            <button className="button refresh-button" type="button" disabled={loading} onClick={reload}>
              <RefreshCw size={17} /> <span>Обновить</span>
            </button>
          </div>

          <div className="table-scroll" tabIndex={0} role="region" aria-label={`Таблица: ${resource.label}`}>
            <table>
              <thead>
                <tr>
                  <th scope="col">ID</th>
                  {resource.columns.map((column) => <th key={column} scope="col">{column}</th>)}
                  <th scope="col">Действия</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ record, cells }) => (
                  <tr key={record.id}>
                    <td className="row-id">#{record.id}</td>
                    {cells.map((cell, index) => <td key={resource.columns[index]}>{cell}</td>)}
                    <td>
                      <div className="row-actions">
                        <button className="icon-button" type="button" aria-label={`Редактировать ${resource.singular} #${record.id}`}
                          title="Редактировать" disabled={loading} onClick={() => openModal('save', record)}><Pencil size={17} /></button>
                        <button className="icon-button delete-button" type="button" aria-label={`Удалить ${resource.singular} #${record.id}`}
                          title="Удалить" disabled={loading} onClick={() => openModal('delete', record)}><Trash2 size={17} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {rows.length === 0 && (
            <div className="empty-state">
              <div className="empty-icon">{search ? <Search size={26} /> : <SectionIcon size={27} />}</div>
              <h2>{loading ? 'Загрузка…' : !loaded ? 'Список недоступен' : search ? 'Ничего не найдено' : resource.empty}</h2>
              {loaded && !loading && !search && needsDependencies && (
                <>
                  <p>{orderDependencies.length === 2 ? 'Для заказа нужны пользователь и продукт.' : (
                    orderDependencies[0] === 'users' ? 'Сначала добавьте пользователя.' : 'Сначала добавьте продукт.'
                  )}</p>
                  <div className="empty-links">
                    {orderDependencies.map((key) => (
                      <button key={key} type="button" className="button" onClick={() => navigate(key)}>
                        {resources[key].label}<ArrowRight size={16} />
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}

          {loaded && <div className="table-footer">{search ? `Найдено: ${rows.length} из ${data[section].length}` : `Записей: ${rows.length}`}</div>}
        </section>
      </main>

      {modal && <RecordDialog modal={modal} data={data} busy={busy} error={formError}
        onClose={() => setModal(null)} onSave={mutate} onDelete={mutate} />}
    </div>
  )
}
