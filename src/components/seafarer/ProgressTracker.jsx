import { progressOf } from '../../lib/seafarer.js'
import './seafarer.css'

export default function ProgressTracker({ status }) {
  const progress = progressOf(status)
  if (!progress) return null
  return (
    <ol className="sf-progress" aria-label={`Application progress: ${status}`}>
      {progress.steps.map((step, index) => (
        <li key={step} className={index < progress.current ? 'is-done' : index === progress.current ? 'is-current' : ''} aria-current={index === progress.current ? 'step' : undefined}>{step}</li>
      ))}
    </ol>
  )
}
