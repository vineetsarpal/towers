import { useEffect, useMemo, useRef, useState } from 'react'
import RecoveryWaterfall from './RecoveryWaterfall.js'
import Towers from './Towers.js'
import type { ScaleMode } from './TowerChart.js'
import { formatAmount } from './tower.js'
import type { RecoveryStory, TowersResponse } from './types.js'

export type ClaimStoryProps = {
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

function eventCutoffs(story: RecoveryStory) {
  const lastStep = new Map<string, number>()
  for (const step of story.steps) {
    const key = step.eventId ?? step.lossId
    lastStep.set(key, Math.max(lastStep.get(key) ?? 0, step.step))
  }

  let previous = 0
  return story.events.map(({ key }, index) => {
    previous = story.snapshots?.[index]?.untilStep ?? lastStep.get(key) ?? previous
    return previous
  })
}

export default function ClaimStory({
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
  const cutoffs = useMemo(() => eventCutoffs(story), [story])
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
  if (!event) return <p className={rootClass}>No Events in this story.</p>

  return (
    <div className={rootClass}>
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
      </div>
      <Towers data={data} story={story} untilStep={cutoffs[index]} riskId={riskId} scale={scale} height={height} legend />
      <div>
        <p className="rt-claim-story-heading">{event.key}: recovery waterfall</p>
        <RecoveryWaterfall event={event} stages={stages} currency={currency} />
      </div>
    </div>
  )
}
