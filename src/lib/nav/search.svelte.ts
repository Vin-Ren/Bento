// Shared search query (Svelte 5 rune store). The search box now lives in the
// global Header, so its value must outlive any single page: the home grid reads
// it to filter tiles, and typing it from a tool page routes back to the grid.
class SearchStore {
  q = $state('');

  clear() {
    this.q = '';
  }
}

export const search = new SearchStore();
