import { IconArrowLeft, IconChevronRight, IconMapPin, IconRoute } from '@tabler/icons-react'
import type { ReactNode } from 'react'
import type { CampusQuestion } from '../lib/campusData'
import './RouteQuestions.css'

type RouteQuestionsProps = {
  questions: CampusQuestion[]
  /** The one whose answer is on the map, or null while the list shows. */
  question: CampusQuestion | null
  /** On a phone, leaves the map free of the list. */
  folded: boolean
  onPick: (id: string) => void
  /** Goes back to the list. */
  onBack: () => void
  /** The walk or the place, beside the map. */
  children: ReactNode
}

/** The questions that admins answered with a place or a route. Pressing one shows it on the map. */
export function RouteQuestions({ questions, question, folded, onPick, onBack, children }: RouteQuestionsProps) {
  if (question) {
    return (
      <div key={question.id} className="route-questions" data-testid="route-questions-answer-content">
        <div className="route-questions__asked">
          <button type="button" className="route-questions__back" aria-label="All questions" data-testid="route-questions-back-button" onClick={onBack}>
            <IconArrowLeft className="route-questions__icon" stroke={2} aria-hidden="true" />
          </button>
          <div className="route-questions__topic">
            <h3 className="route-questions__title">{question.title}</h3>
            {question.description && (
              <p className="route-questions__description" data-testid="route-questions-description-content">
                {question.description}
              </p>
            )}
          </div>
        </div>
        {children}
      </div>
    )
  }
  return (
    <div className={folded ? 'route-questions route-questions--folded' : 'route-questions'}>
      <ul className="route-questions__list" data-testid="route-questions-list">
        {questions.map(({ id, title, description, to }) => {
          const Sign = to ? IconRoute : IconMapPin
          return (
            <li key={id} className="route-questions__item">
              <button type="button" className="route-questions__open" data-testid={`route-questions-item-${id}`} onClick={() => onPick(id)}>
                <span className="route-questions__sign">
                  <Sign className="route-questions__icon" stroke={1.9} aria-hidden="true" />
                </span>
                <span className="route-questions__words">
                  {title}
                  {description && <span className="route-questions__hint">{description}</span>}
                </span>
                <IconChevronRight className="route-questions__icon route-questions__icon--onward" stroke={2} aria-hidden="true" />
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
