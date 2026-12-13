import { useState } from 'react'
import { Code, ConnectError, createClient } from '@connectrpc/connect'
import { createGrpcWebTransport } from '@connectrpc/connect-web'
import { MessageCircle, Send } from 'lucide-react'
import { StoreQuestions } from './gen/store/v1/questions_pb.js'

const client = createClient(StoreQuestions, createGrpcWebTransport({
  baseUrl: `${window.location.origin}/rpc`,
  defaultTimeoutMs: 75_000,
}))
const numberFormat = new Intl.NumberFormat('ru-RU')

export function StoreQuestion() {
  const [question, setQuestion] = useState('Сколько пользователей?')
  const [answer, setAnswer] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event) {
    event.preventDefault()
    if (busy || !question.trim()) return

    setBusy(true)
    setAnswer('')
    setError('')
    try {
      const { answer, userCount } = await client.ask({ question })
      setAnswer(answer || `Всего пользователей: ${numberFormat.format(userCount)}.`)
    } catch (error) {
      const failure = ConnectError.from(error)
      if (failure.code === Code.DeadlineExceeded) {
        setError('Запрос занял слишком много времени. Попробуйте уточнить вопрос.')
      } else {
        setError(failure.code === Code.InvalidArgument || failure.code === Code.Unavailable
          ? failure.rawMessage
          : 'Не удалось получить ответ. Попробуйте ещё раз.')
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="list-panel question-panel" aria-labelledby="question-title">
      <h2 id="question-title"><MessageCircle size={20} /> Вопрос к базе</h2>
      <form className="question-form" onSubmit={submit}>
        <textarea aria-label="Вопрос" value={question} maxLength={2000} rows={2} required disabled={busy}
          onChange={(event) => setQuestion(event.target.value)} />
        <button className="button primary-button" disabled={busy || !question.trim()}>
          <Send size={16} /> {busy ? 'Запрос…' : 'Спросить'}
        </button>
      </form>
      {answer && <p className="question-answer" role="status">{answer}</p>}
      {error && <p className="error-message" role="alert">{error}</p>}
    </section>
  )
}
