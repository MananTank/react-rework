// Adapted from DialKit, MIT © 2026 Josh Puckett. See LICENSE-dialkit.

export type Range = { min: number; max: number; step: number }

/** Values that are usually fractions, even when they happen to be 0 or 1. */
const FRACTIONS =
  /opacity|alpha|scale|zoom|ratio|progress|speed|duration|delay|bounce|mass/i

const UNKNOWN: Range = { min: 0, max: 100, step: 1 }

/** Nothing in the page says how far a number may go, so guess from its size. */
export function inferRange(value: number | undefined, name: string): Range {
  const isFraction = FRACTIONS.test(name)
  if (value === undefined || !Number.isFinite(value)) {
    return isFraction ? { min: 0, max: 1, step: 0.01 } : UNKNOWN
  }
  const size = Math.abs(value)
  let step = size > 100 ? 10 : 1
  let max = Math.max(size * 3, 10)
  if (isFraction || !Number.isInteger(value)) {
    if (size <= 1) [max, step] = [1, 0.01]
    else if (size <= 10) [max, step] = [size * 3, 0.1]
  }
  // Whole steps on both sides of zero, so zero itself can be reached.
  max = cleanNumber(Math.ceil(cleanNumber(max / step)) * step)
  return { min: value < 0 ? -max : 0, max, step }
}

export const contains = ({ min, max }: Range, value: number | undefined) =>
  value === undefined ||
  !Number.isFinite(value) ||
  (value >= min && value <= max)

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))

/** Drops noise such as 0.30000000000000004. */
const cleanNumber = (value: number) =>
  Number.isSafeInteger(value) ? value : Number(value.toPrecision(14))

export function percentOf(value: number | undefined, { min, max }: Range) {
  if (value === undefined || Number.isNaN(value)) return 0
  return clamp(((value - min) / (max - min)) * 100, 0, 100)
}

export const valueAt = (percent: number, { min, max }: Range) =>
  min + (percent / 100) * (max - min)

export function roundToStep(value: number, { min, max, step }: Range) {
  if (value <= min || value >= max) return clamp(value, min, max)
  const snapped = min + Math.round((value - min) / step) * step
  return clamp(cleanNumber(snapped), min, max)
}

export const stepCount = ({ min, max, step }: Range) =>
  cleanNumber((max - min) / step)

/** A click lands on a tenth of the range when it's close to one. */
export function snapToTenth(percent: number) {
  const tenth = Math.round(percent / 10) * 10
  return Math.abs(percent - tenth) <= 3.125 ? tenth : percent
}

const MAX_DECIMALS = 3

const decimalsOf = (value: number) => {
  const [digits, exponent = "0"] = String(cleanNumber(value)).split("e")
  return Math.max(0, (digits.split(".")[1]?.length ?? 0) - Number(exponent))
}

/** Keeps the step's decimals, so 0.5 reads 0.50 and nothing shifts. */
export function formatNumber(value: number | undefined, { step }: Range) {
  if (value === undefined) return "Not set"
  if (!Number.isFinite(value)) return String(value)
  const decimals = Math.max(decimalsOf(step), decimalsOf(value))
  return value.toFixed(Math.min(MAX_DECIMALS, decimals))
}
