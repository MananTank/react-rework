const base =
  "whitespace-nowrap text-muted-foreground outline-offset-2 transition-colors duration-150 select-none hover:text-foreground has-checked:text-foreground has-focus-visible:outline-2"

/** The look of a tab in `Tabs`, for a label around a radio button. */
export const tabStyle = `${base} relative rounded-md px-2 py-0.5 text-[13px] leading-5 font-[450]`

/**
 * A tab in a circle, for a character or two. Repeat its text in `data-label`,
 * which keeps room for the heavier weight so it doesn't move.
 */
export const roundTabStyle = `${base} inline-flex size-9 flex-col items-center justify-center rounded-full text-sm leading-normal after:invisible after:h-0 after:overflow-hidden after:font-medium after:content-[attr(data-label)] has-checked:bg-accent has-checked:font-medium`
