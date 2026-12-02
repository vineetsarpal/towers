// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ClaimStory } from './index.js'
import type { RecoveryStory, StoryStep, TowersResponse } from './types.js'

vi.mock('./Towers.js', () => ({
  default: ({ untilStep }: { untilStep?: number }) => <output aria-label="Tower cutoff">{untilStep}</output>,
}))

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const data: TowersResponse = { warnings: [], limitations: [], unlimitedDisplayHeight: 1_000_000, risks: [] }
const position = { limitLeft: null, aadLeft: 0, reinstatementsUsed: 0 }
const first: StoryStep = {
  step: 1, lossId: 'one', eventId: 'River', claimId: null, riskId: 'r1', date: '2026-01-01',
  inuringStage: 1, contractRef: 'C1', layerRef: 'L1', basis: 'EVT', occurrenceKey: 'EVT:River',
  input: { before: 0, after: 50 }, belowAttachment: 0, absorbedByAad: 0, paid: 50,
  blockedByLimit: 0, aboveLimit: 0, notCovered: 0, outsideCession: 0, blockedBy: null,
  ceded: 50, retained: 0, reinstatementPremium: 0, before: position, after: position,
}
const story: RecoveryStory = {
  stages: [],
  steps: [
    first,
    { ...first, step: 2, lossId: 'Wind', eventId: null, date: '2026-02-01', occurrenceKey: 'EVT:Wind' },
    { ...first, step: 3, lossId: 'three', date: '2026-03-01', paid: 75 },
  ],
  events: [
    { key: 'River', gross: 2_000, netRetained: 1_900, stages: [] },
    { key: 'Wind', gross: 500, netRetained: 450, stages: [] },
    { key: 'Hail', gross: 120, netRetained: 120, stages: [] },
  ],
  snapshots: [
    { eventKey: 'River', untilStep: 3, layers: [] },
    { eventKey: 'Wind', untilStep: 2, layers: [] },
    { eventKey: 'Hail', untilStep: 2, layers: [] },
  ],
}
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name })
const click = (name: string | RegExp) => fireEvent.click(button(name))
const cutoff = () => screen.getByLabelText('Tower cutoff').textContent
const tick = (ms: number) => act(() => vi.advanceTimersByTime(ms))

describe('ClaimStory', () => {
  it('lists Events in story order and marks the current Event', () => {
    render(<ClaimStory data={data} story={story} />)
    const group = within(screen.getByRole('group', { name: 'Events' }))
    expect(group.getAllByRole('button').map((event) => event.textContent)).toEqual(['River · 2K', 'Wind · 500', 'Hail · 120'])
    expect(group.getByRole('button', { current: true })).toBe(button(/River/))
    expect(screen.getByText('Event 1 of 3: River').getAttribute('aria-live')).toBe('polite')
  })

  it('moves one Event at a time and disables navigation at the ends', () => {
    render(<ClaimStory data={data} story={story} />)
    expect(button('Previous').disabled).toBe(true)
    click('Next')
    expect(screen.getByText('Event 2 of 3: Wind')).toBeTruthy()
    expect(button('Previous').disabled).toBe(false)
    click('Next')
    expect(screen.getByText('Event 3 of 3: Hail')).toBeTruthy()
    expect(button('Next').disabled).toBe(true)
    click('Previous')
    expect(screen.getByText('Event 2 of 3: Wind')).toBeTruthy()
  })

  it('jumps directly to Events, including a lower snapshot cutoff, and updates the waterfall', () => {
    render(<ClaimStory data={data} story={story} currency="USD" />)
    expect(cutoff()).toBe('3')
    click(/Hail/)
    expect(screen.getByText('Event 3 of 3: Hail')).toBeTruthy()
    expect(cutoff()).toBe('2')
    click(/Wind/)
    const waterfall = screen.getByRole('list', { name: 'Recovery waterfall' })
    expect(within(waterfall).getByText('500 USD')).toBeTruthy()
    expect(waterfall.previousElementSibling?.textContent).toBe('Wind: recovery waterfall')
    expect(cutoff()).toBe('2')
    click(/River/)
    expect(cutoff()).toBe('3')
  })

  it('starts at the last Step and moves through sorted, interleaved Steps of the current Event', () => {
    render(<ClaimStory data={data} story={{ ...story, steps: [...story.steps].reverse() }} />)
    expect(screen.getByText('Step 2 of 2')).toBeTruthy()
    expect(screen.getByText('Per-event XL L1 paid 75.').getAttribute('aria-live')).toBe('polite')
    expect(cutoff()).toBe('3')
    expect(button('Next step').disabled).toBe(true)

    const waterfall = screen.getByRole('list', { name: 'Recovery waterfall' })
    click('Previous step')
    expect(screen.getByText('Step 1 of 2')).toBeTruthy()
    expect(screen.getByText('Per-event XL L1 paid 50.')).toBeTruthy()
    expect(cutoff()).toBe('1')
    expect(button('Previous step').disabled).toBe(true)
    expect(screen.getByRole('list', { name: 'Recovery waterfall' })).toBe(waterfall)

    click('Next step')
    expect(screen.getByText('Per-event XL L1 paid 75.')).toBeTruthy()
    expect(cutoff()).toBe('3')
  })

  it('names each Step by its Layer kind and keeps the mixed stage label on the waterfall', () => {
    const stageLabel = 'Per-event XL and aggregate XL'
    render(<ClaimStory data={data} story={{
      stages: [{ inuringStage: 1, rank: 4, label: stageLabel }],
      steps: [first, { ...first, step: 2, basis: 'AGR', layerRef: 'L2', occurrenceKey: 'AGR' }],
      events: [{ key: 'River', gross: 2_000, netRetained: 1_900, stages: [{ inuringStage: 1, ceded: 100 }] }],
    }} />)

    expect(screen.getByText('Aggregate XL L2 paid 50.')).toBeTruthy()
    click('Previous step')
    expect(screen.getByText('Per-event XL L1 paid 50.')).toBeTruthy()
    expect(within(screen.getByRole('list', { name: 'Recovery waterfall' })).getByText(stageLabel)).toBeTruthy()
  })

  it('hides Step controls and caption on an Event without Steps', () => {
    const { container } = render(<ClaimStory data={data} story={story} />)
    click(/Hail/)
    expect(screen.queryByRole('button', { name: 'Previous step' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Next step' })).toBeNull()
    expect(screen.queryByText(/^Step /)).toBeNull()
    expect(container.querySelector('.rt-claim-story-caption')).toBeNull()
  })

  it('pauses Event playback when navigating Steps', () => {
    vi.useFakeTimers()
    render(<ClaimStory data={data} story={story} playInterval={100} />)
    click('Play')
    click('Previous step')
    tick(200)
    expect(button('Play')).toBeTruthy()
    expect(screen.getByText('Event 1 of 3: River')).toBeTruthy()
    expect(cutoff()).toBe('1')
  })

  it('keeps Step navigation internal and resets on controlled Event or story changes', () => {
    const onEventChange = vi.fn()
    const { rerender } = render(<ClaimStory data={data} story={story} eventIndex={0} onEventChange={onEventChange} />)
    click('Previous step')
    expect(onEventChange).not.toHaveBeenCalled()
    rerender(<ClaimStory data={data} story={story} eventIndex={1} onEventChange={onEventChange} />)
    expect(screen.getByText('Step 1 of 1')).toBeTruthy()
    expect(cutoff()).toBe('2')
    rerender(<ClaimStory data={data} story={story} eventIndex={0} onEventChange={onEventChange} />)
    expect(screen.getByText('Step 2 of 2')).toBeTruthy()
    click('Previous step')
    rerender(<ClaimStory data={data} story={{ ...story }} eventIndex={0} onEventChange={onEventChange} />)
    expect(screen.getByText('Step 2 of 2')).toBeTruthy()
  })

  it('falls back to the highest matching Step or the previous cutoff, starting at zero', () => {
    const noSteps = { key: 'Snow', gross: 10, netRetained: 10, stages: [] }
    render(<ClaimStory data={data} story={{
      ...story,
      snapshots: undefined,
      events: [noSteps, ...story.events],
      steps: [...story.steps].reverse(),
    }} />)
    expect(cutoff()).toBe('0')
    click('Next')
    expect(cutoff()).toBe('3')
    click('Next')
    expect(cutoff()).toBe('2')
    click('Next')
    expect(cutoff()).toBe('2')
  })

  it.each([true, false])('shows re-offers under the reducing Event (snapshots: %s)', (withSnapshots) => {
    const reoffer = {
      ...first, step: 4, date: '2026-03-01', paid: 25, blockedByLimit: -25,
      blockedBy: 'annual' as const, reofferedBy: 'Wind',
    }
    render(<ClaimStory data={data} story={{
      ...story,
      steps: [reoffer, ...story.steps],
      snapshots: withSnapshots
        ? story.snapshots?.map((snapshot, index) => index === 0 ? snapshot : { ...snapshot, untilStep: 4 })
        : undefined,
    }} />)

    expect(screen.getByText('Step 2 of 2')).toBeTruthy()
    expect(screen.getByText('Per-event XL L1 paid 75.')).toBeTruthy()
    expect(cutoff()).toBe('3')
    click(/Wind/)
    expect(screen.getByText('Step 2 of 2')).toBeTruthy()
    expect(screen.getByText('Per-event XL L1 paid 25 after Wind went down.')).toBeTruthy()
    expect(cutoff()).toBe('4')
    click('Previous step')
    expect(cutoff()).toBe('2')
    click(/Hail/)
    expect(cutoff()).toBe('4')
  })

  it('plays at the given interval, stops at the last Event and restarts from the first', () => {
    vi.useFakeTimers()
    render(<ClaimStory data={data} story={story} playInterval={100} />)
    click('Play')
    tick(99)
    expect(screen.getByText('Event 1 of 3: River')).toBeTruthy()
    tick(1)
    expect(screen.getByText('Event 2 of 3: Wind')).toBeTruthy()
    tick(100)
    expect(screen.getByText('Event 3 of 3: Hail')).toBeTruthy()
    expect(vi.getTimerCount()).toBe(0)
    click('Play')
    expect(screen.getByText('Event 1 of 3: River')).toBeTruthy()
    expect(button('Pause')).toBeTruthy()
    tick(100)
    expect(screen.getByText('Event 2 of 3: Wind')).toBeTruthy()
  })

  it('keeps the playback schedule and uses the latest handler when the parent rerenders', () => {
    vi.useFakeTimers()
    const onEventChange = vi.fn()
    function Parent({ revision }: { revision: number }) {
      return <ClaimStory data={data} story={story} playInterval={100}
        onEventChange={(index) => onEventChange(revision, index)} />
    }

    const { rerender } = render(<Parent revision={1} />)
    click('Play')
    tick(50)
    rerender(<Parent revision={2} />)
    tick(49)
    expect(onEventChange).not.toHaveBeenCalled()
    tick(1)
    expect(screen.getByText('Event 2 of 3: Wind')).toBeTruthy()
    expect(onEventChange).toHaveBeenCalledExactlyOnceWith(2, 1)
  })

  it.each(['Next', /Wind/, 'Pause'])('pauses play on manual action %s', (action) => {
    vi.useFakeTimers()
    render(<ClaimStory data={data} story={story} />)
    click('Play')
    click(action)
    expect(button('Play')).toBeTruthy()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('cleans up playback on story replacement and unmount', () => {
    vi.useFakeTimers()
    const { rerender, unmount } = render(<ClaimStory data={data} story={story} />)
    click('Play')
    expect(vi.getTimerCount()).toBe(1)
    rerender(<ClaimStory data={data} story={{ ...story }} />)
    expect(button('Play')).toBeTruthy()
    expect(vi.getTimerCount()).toBe(0)
    click('Play')
    expect(vi.getTimerCount()).toBe(1)
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('returns to the first Event and stops play when the uncontrolled story changes', () => {
    vi.useFakeTimers()
    const onEventChange = vi.fn()
    const { rerender } = render(<ClaimStory data={data} story={story} onEventChange={onEventChange} />)
    click('Next')
    click('Play')
    expect(screen.getByText('Event 2 of 3: Wind')).toBeTruthy()
    onEventChange.mockClear()

    rerender(<ClaimStory data={data} story={{ ...story }} onEventChange={onEventChange} />)
    expect(screen.getByText('Event 1 of 3: River')).toBeTruthy()
    expect(button('Play')).toBeTruthy()
    expect(onEventChange).not.toHaveBeenCalled()
  })

  it('requests a new index and follows the controlled prop', () => {
    vi.useFakeTimers()
    const onEventChange = vi.fn()
    const { rerender } = render(<ClaimStory data={data} story={story} eventIndex={1} onEventChange={onEventChange} />)
    click('Previous')
    expect(onEventChange).toHaveBeenLastCalledWith(0)
    expect(screen.getByText('Event 2 of 3: Wind')).toBeTruthy()
    rerender(<ClaimStory data={data} story={story} eventIndex={0} onEventChange={onEventChange} />)
    expect(screen.getByText('Event 1 of 3: River')).toBeTruthy()
    click('Play')
    tick(1500)
    expect(onEventChange).toHaveBeenLastCalledWith(1)
    expect(screen.getByText('Event 1 of 3: River')).toBeTruthy()
  })

  it('stops after one playback request when the controlled index does not move', () => {
    vi.useFakeTimers()
    const onEventChange = vi.fn()
    render(<ClaimStory data={data} story={story} eventIndex={0} onEventChange={onEventChange} playInterval={100} />)
    click('Play')
    tick(100)
    expect(button('Play')).toBeTruthy()
    expect(vi.getTimerCount()).toBe(0)
    tick(500)
    expect(onEventChange).toHaveBeenCalledExactlyOnceWith(1)
  })

  it('restarts controlled playback from the last Event and advances again', () => {
    vi.useFakeTimers()
    const onEventChange = vi.fn()
    function Parent() {
      const [index, setIndex] = useState(2)
      return <ClaimStory data={data} story={story} eventIndex={index} playInterval={100}
        onEventChange={(next) => {
          onEventChange(next)
          setIndex(next)
        }} />
    }

    render(<Parent />)
    click('Play')
    expect(screen.getByText('Event 1 of 3: River')).toBeTruthy()
    tick(100)
    expect(screen.getByText('Event 2 of 3: Wind')).toBeTruthy()
    expect(onEventChange.mock.calls).toEqual([[0], [1]])
    tick(100)
    expect(screen.getByText('Event 3 of 3: Hail')).toBeTruthy()
    expect(button('Play')).toBeTruthy()
  })

  it('clamps a controlled index to the first or last Event', () => {
    const { rerender } = render(<ClaimStory data={data} story={story} eventIndex={-1} />)
    expect(screen.getByText('Event 1 of 3: River')).toBeTruthy()
    expect(button('Previous').disabled).toBe(true)
    rerender(<ClaimStory data={data} story={story} eventIndex={9} />)
    expect(screen.getByText('Event 3 of 3: Hail')).toBeTruthy()
    expect(button('Next').disabled).toBe(true)
  })

  it('lands on the last Step again after a manual Step move and an uncontrolled Event change', () => {
    render(<ClaimStory data={data} story={story} />)
    click('Previous step')
    expect(cutoff()).toBe('1')
    click('Next')
    click('Previous')
    expect(button('Next step').disabled).toBe(true)
    expect(cutoff()).toBe('3')
  })

  it('uses the snapshot cutoff when the last Step is selected again by hand', () => {
    render(<ClaimStory data={data} story={story} />)
    click('Previous step')
    click('Next step')
    expect(cutoff()).toBe('3')
  })

  it('renders only a message for an empty story', () => {
    const { container } = render(<ClaimStory data={data} story={{ events: [], steps: [], stages: [] }} />)
    expect(container.textContent).toBe('No Events in this story.')
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryByLabelText('Tower cutoff')).toBeNull()
  })
})
