import { useEffect, useMemo, useRef, useState } from 'react'
import { themeAttributes } from './theme.js'
import type { ThemeProps } from './theme.js'
import { stepCaption } from './caption.js'
import RecoveryWaterfall from './RecoveryWaterfall.js'
import Towers from './Towers.js'
import type { ScaleMode } from './TowerChart.js'
import { formatAmount } from './tower.js'
import type { RecoveryStory, StoryStep, TowersResponse } from './types.js'

export type ClaimStoryProps = ThemeProps & {
  /** The towers response as the backend returned it. */
  data: TowersResponse
  /** The Claim story from POST /recoveries with trace: true. */
  story: RecoveryStory
  /** Show only this risk. */
  riskId?: string
  currency?: string
  scale?: ScaleMode
  height?: number
  /** Controlled Event position (index into story.events). Leave out to let the component keep its own. */
  eventIndex?: number
  onEventChange?: (index: number) => void
  /** Milliseconds between Events while playing. Default 1500. */
  playInterval?: number
  className?: string
}

function eventTimeline(story: RecoveryStory) {
  const eventByLoss = new Map<string, string>()
  for (const step of story.steps) {
    if (step.reofferedBy === undefined) eventByLoss.set(step.lossId, step.eventId ?? step.lossId)
  }

  const stepsByEvent = new Map<string, StoryStep[]>()
  for (const step of story.steps) {
    const key = step.reofferedBy === undefined
      ? step.eventId ?? step.lossId
      : eventByLoss.get(step.reofferedBy)
    if (key === undefined) continue
    const steps = stepsByEvent.get(key)
    if (steps) steps.push(step)
    else stepsByEvent.set(key, [step])
  }

  for (const steps of stepsByEvent.values()) steps.sort((a, b) => a.step - b.step)

  let previous = 0
  return story.events.map(({ key }, index) => {
    const steps = stepsByEvent.get(key) ?? []
    previous = story.snapshots?.[index]?.untilStep ?? steps.at(-1)?.step ?? previous
    return { steps, cutoff: previous }
  })
}

export default function ClaimStory({
  theme,
  mode,
  data,
  story,
  riskId,
  currency,
  scale,
  height,
  eventIndex,
  onEventChange,
  playInterval = 1500,
  className,
}: ClaimStoryProps) {
  const [ownIndex, setOwnIndex] = useState(0)
  const [previousStory, setPreviousStory] = useState(story)
  if (story !== previousStory) {
    setPreviousStory(story)
    setOwnIndex(0)
  }
  const [playingStory, setPlayingStory] = useState<RecoveryStory | null>(null)
  const [requestedFrom, setRequestedFrom] = useState<number | null>(null)
  const { events, stages } = story
  const lastIndex = events.length - 1
  const index = Math.max(0, Math.min(lastIndex, Math.trunc(eventIndex ?? ownIndex) || 0))
  const event = events[index]
  const playing = playingStory === story && index < lastIndex && index !== requestedFrom
  const timeline = useMemo(() => eventTimeline(story), [story])
  const [stepSelection, setStepSelection] = useState<{
    story: RecoveryStory
    eventIndex: number
    stepIndex: number
  } | null>(null)
  const selection = stepSelection?.story === story && stepSelection.eventIndex === index ? stepSelection : null
  if (stepSelection !== selection) setStepSelection(null)
  const controlled = eventIndex !== undefined

  const eventChange = useRef(onEventChange)
  useEffect(() => {
    eventChange.current = onEventChange
  }, [onEventChange])

  useEffect(() => {
    if (!playing) {
      setPlayingStory(null)
      return
    }

    const timer = setTimeout(() => {
      const next = index + 1
      if (controlled) setRequestedFrom(index)
      else setOwnIndex(next)
      eventChange.current?.(next)
    }, playInterval)

    return () => clearTimeout(timer)
  }, [story, playing, index, controlled, playInterval])

  function move(next: number) {
    if (next === index) return
    if (!controlled) setOwnIndex(next)
    onEventChange?.(next)
  }

  function navigate(next: number) {
    setPlayingStory(null)
    move(next)
  }

  function togglePlay() {
    if (playing) {
      setPlayingStory(null)
    } else {
      setRequestedFrom(null)
      if (index === lastIndex) move(0)
      setPlayingStory(story)
    }
  }

  const rootClass = className ? `rt-claim-story ${className}` : 'rt-claim-story'
  if (!event) return <p className={rootClass} {...themeAttributes({ theme, mode })}>No Events in this story.</p>

  const { steps, cutoff } = timeline[index]
  const stepIndex = selection?.stepIndex ?? steps.length - 1
  const currentStep = steps[stepIndex]

  function navigateStep(next: number) {
    setPlayingStory(null)
    setStepSelection({ story, eventIndex: index, stepIndex: next })
  }

  return (
    <div className={rootClass} {...themeAttributes({ theme, mode })}>
      <div className="rt-claim-story-events" role="group" aria-label="Events">
        {events.map(({ key, gross }, i) => (
          <button key={`${i}:${key}`} type="button" aria-current={i === index ? 'true' : undefined} onClick={() => navigate(i)}>
            {key} · {formatAmount(gross)}
          </button>
        ))}
      </div>
      <div className="rt-claim-story-controls">
        <button type="button" disabled={index === 0} onClick={() => navigate(index - 1)}>Previous</button>
        <button type="button" disabled={index === lastIndex} onClick={() => navigate(index + 1)}>Next</button>
        <button type="button" disabled={lastIndex === 0} onClick={togglePlay}>{playing ? 'Pause' : 'Play'}</button>
        <p className="rt-claim-story-status" aria-live="polite">Event {index + 1} of {events.length}: {event.key}</p>
        {currentStep && (
          <>
            <button type="button" disabled={stepIndex === 0} onClick={() => navigateStep(stepIndex - 1)}>Previous step</button>
            <button type="button" disabled={stepIndex === steps.length - 1} onClick={() => navigateStep(stepIndex + 1)}>Next step</button>
            <p className="rt-claim-story-status">Step {stepIndex + 1} of {steps.length}</p>
          </>
        )}
      </div>
      {currentStep && <p className="rt-claim-story-caption" aria-live="polite">{stepCaption(currentStep, story)}</p>}
      <Towers theme={theme} mode={mode} data={data} story={story} untilStep={selection && stepIndex < steps.length - 1 ? currentStep.step : cutoff} riskId={riskId} scale={scale} height={height} legend />
      <div>
        <p className="rt-claim-story-heading">{event.key}: recovery waterfall</p>
        <RecoveryWaterfall theme={theme} mode={mode} event={event} stages={stages} currency={currency} />
      </div>
    </div>
  )
}
