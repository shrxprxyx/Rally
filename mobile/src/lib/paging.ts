// Lists from the API come a page at a time: { items, limit, offset }. A page that comes back short means there is nothing more.
export type Page = { items: unknown[]; limit: number; offset: number };

// Where the next page starts, or undefined when this one was short, which ends an infinite query.
export function nextOffset(page: Page): number | undefined {
  return page.items.length < page.limit ? undefined : page.offset + page.limit;
}
