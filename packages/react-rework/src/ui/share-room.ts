/** Low ones get all they want. The others get the same part of what's left. */
export function shareRoom(wants: number[], room: number): number[] {
  const shares = wants.map(() => 0)
  const lowestFirst = wants
    .map((want, index) => ({ want, index }))
    .sort((a, b) => (a.want < b.want ? -1 : a.want > b.want ? 1 : 0))
  let left = room
  lowestFirst.forEach(({ want, index }, done) => {
    const part = Math.floor(left / (wants.length - done))
    shares[index] = Math.min(want, part)
    left -= shares[index]
  })
  return shares
}

export const sumOf = (heights: number[]) =>
  heights.reduce((sum, height) => sum + height, 0)
