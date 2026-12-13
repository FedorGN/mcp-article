import { Package, ShoppingBag, UsersRound } from 'lucide-react'

export const resources = {
  orders: {
    label: 'Заказы', singular: 'заказ', icon: ShoppingBag,
    columns: ['Пользователь', 'Продукт', 'Количество', 'Сумма'],
    empty: 'Заказов пока нет',
  },
  users: {
    label: 'Пользователи', singular: 'пользователя', icon: UsersRound,
    columns: ['Имя', 'Email'],
    empty: 'Пользователей пока нет',
  },
  products: {
    label: 'Продукты', singular: 'продукт', icon: Package,
    columns: ['Название', 'Цена'],
    empty: 'Продуктов пока нет',
  },
}

const numberFormat = new Intl.NumberFormat('ru-RU')

export function formatCents(amount) {
  return `${numberFormat.format(amount)} ¢`
}

export function rowCells(resource, row, names) {
  if (resource === 'users') return [row.name, row.email]
  if (resource === 'products') return [row.name, formatCents(row.price_cents)]

  return [
    names.users.get(row.user_id) ?? `#${row.user_id}`,
    names.products.get(row.product_id) ?? `#${row.product_id}`,
    row.quantity,
    formatCents(row.total_cents),
  ]
}
