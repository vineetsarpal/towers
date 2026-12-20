import { expect, it } from 'vitest'
import { fitBlock, fitCaption } from './labels.js'

const measure = (text: string) => text.length * 6
const fit = (width: number, height: number, labels = ['Amber Re', '25%'], caption = 0) =>
  fitBlock(labels, { width, height, captionHeight: caption, retention: false }, measure)

it('keeps the centred original down to the last pixel and drops trailing rows by height', () => {
  expect(fit(56, 64, undefined, 16)).toEqual({
    lines: ['Amber Re', '25%'], sideways: false, nameLines: 1, paddingTop: 0,
  })
  expect(fit(56, 63, undefined, 16).lines).toEqual(['Amber Re'])
  expect(fit(56, 12).lines).toEqual([])
  expect(fit(56, 13).lines).toEqual(['Amber Re'])
})

it('wraps at spaces on at most three lines and keeps the figures below', () => {
  expect(fit(55, 45).lines).toEqual(['Amber', 'Re', '25%'])
  expect(fit(55, 44).lines).toEqual(['Amber', 'Re'])
  expect(fit(38, 100, ['Amber Hills Re', '25%']).nameLines).toBe(3)
  expect(fit(38, 150, ['Amber Hills Bay Re', '25%']).sideways).toBe(true)
  expect(fit(37, 100).sideways).toBe(true)
})

it('turns one line, then two, then drops the share if there is only one column', () => {
  expect(fit(17, 76)).toMatchObject({ sideways: true, lines: ['Amber Re 25%'] })
  expect(fit(31, 75)).toMatchObject({ sideways: true, lines: ['Amber Re', '25%'] })
  expect(fit(30, 75).lines).toEqual(['Amber Re'])
  expect(fit(15, 100).lines).toEqual([])
  expect(fit(31, 52).lines).toEqual(['Amber Re', '25%'])
  expect(fit(31, 51).lines).toEqual(['Amber…', '25%'])
})

it('uses the longer prefix and leaves out fragments shorter than three letters', () => {
  expect(fit(44, 35, ['Cinnamon', '25%']).lines).toEqual(['Cinna…', '25%'])
  expect(fit(32, 28, ['Cinnamon']).lines).toEqual(['Cin…'])
  expect(fit(31, 27, ['Cinnamon']).lines).toEqual([])
  expect(fit(17, 58, ['Peppermint', '25%']).lines).toEqual(['Pepp… 25%'])
})

it('drops a status before shortening a name or losing the share', () => {
  expect(fit(38, 55, ['Amber Re', '25%', 'indication']).lines).toEqual(['Amber', 'Re', '25%'])
  expect(fit(17, 80, ['Amber Re', '25%', 'quoted']).lines).toEqual(['Amber Re 25%'])
})

it.each(['10M xs 10M', 'Placed at 85%', '12.345%'])('never shortens %s or skips ahead', figure => {
  expect(fit(32, 40, ['Oak', figure, '1%']).lines).toEqual(['Oak'])
  expect(fit(32, 200, ['Oak', figure, '1%']).lines).toEqual(['Oak ' + figure + ' 1%'])
})

it('treats a retention share as a whole figure', () => {
  const retention = (width: number, height: number) =>
    fitBlock(['Retention 15%'], { width, height, captionHeight: 0, retention: true }, measure).lines
  expect(retention(86, 34)).toEqual(['Retention 15%'])
  expect(retention(85, 34)).toEqual(['Retention', '15%'])
  expect(retention(85, 29)).toEqual(['Retention'])
  expect(retention(17, 100)).toEqual(['Retention 15%'])
  expect(retention(44, 34)).toEqual(['Reten…', '15%'])
})

it('leaves room for the actual caption height', () => {
  expect(fit(56, 80, undefined, 30).paddingTop).toBe(30)
  expect(fit(56, 80, undefined, 16).paddingTop).toBe(0)
  expect(fit(56, 28, undefined, 16).lines).toEqual([])
})

it('removes all terms before wrapping or shortening the caption', () => {
  const text = 'North Bay, 10M xs 5M'
  const full = measure(text) + 10
  const caption = (w: number, h = 94) => fitCaption(text, 'North Bay', w, h, measure)
  expect(caption(full)).toBe(text)
  expect(caption(full - 1)).toBe('North Bay')
  expect(caption(64)).toBe('North Bay')
  expect(caption(63)).toBe('North\nBay')
  expect(caption(63, 93)).toBe('North B…')
  expect(caption(39)).toBe('Nor…')
})

it('only moves labels covered by a loss flag and hides them if neither gap holds a line', () => {
  const box = { width: 100, height: 120, captionHeight: 16, retention: false }
  const labels = ['Amber Re', '25%']
  const flag = { left: 50, top: 43, bottom: 61 }
  expect(fitBlock(labels, { ...box, flag }, measure).paddingTop).toBe(61)
  expect(fitBlock(labels, { ...box, flag: { ...flag, left: 90 } }, measure).paddingTop).toBe(0)
  expect(fitBlock(labels, { ...box, height: 42, flag: { left: 0, top: 30, bottom: 48 } }, measure).lines).toEqual([])
})
