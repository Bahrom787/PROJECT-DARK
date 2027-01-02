/**
 * Find in page. WebKit's own search reports no number of matches, so Aether looks through the
 * page's text itself (in an isolated world) and marks the matches with the CSS Custom Highlight
 * API, which changes nothing in the page's document.
 */
function findInDocument(text: string, options: { forward: boolean; findNext: boolean; matchCase: boolean }): { matches: number; activeMatchOrdinal: number } {
  const w = window as unknown as {
    __aetherFind?: { key: string; ranges: Range[]; at: number; sheet: CSSStyleSheet };
    Highlight: new (...ranges: Range[]) => unknown;
  };
  const highlights = (CSS as unknown as { highlights?: Map<string, unknown> }).highlights;
  const key = JSON.stringify([text, options.matchCase]);
  let state = w.__aetherFind;
  if (!state || state.key !== key || !options.findNext) {
    const previous = state && state.ranges[state.at];
    const needle = options.matchCase ? text : text.toLowerCase();
    const ranges: Range[] = [];
    // One run of text per block, so a match can go across bold words and links in a line.
    let run = '';
    let nodes: { node: Text; start: number }[] = [];
    const flush = () => {
      const hay = options.matchCase ? run : run.toLowerCase();
      // A few letters change length in lower case; then only exact text can be matched.
      const source = hay.length === run.length ? hay : run;
      for (let i = source.indexOf(needle); i >= 0 && ranges.length < 5000; i = source.indexOf(needle, i + needle.length)) {
        const place = (offset: number, end: boolean): [Text, number] => {
          let k = nodes.length - 1;
          while (k > 0 && (end ? nodes[k]!.start >= offset : nodes[k]!.start > offset)) k--;
          return [nodes[k]!.node, offset - nodes[k]!.start];
        };
        const range = document.createRange();
        range.setStart(...place(i, false));
        range.setEnd(...place(i + needle.length, true));
        if (range.getClientRects().length) ranges.push(range);
      }
      run = '';
      nodes = [];
    };
    const walk = (node: Node): void => {
      if (node.nodeType === 3) {
        nodes.push({ node: node as Text, start: run.length });
        run += (node as Text).data;
        return;
      }
      if (node.nodeType !== 1 && node.nodeType !== 11) return;
      let inline = false;
      if (node.nodeType === 1) {
        const el = node as HTMLElement;
        if (/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|TEXTAREA|SELECT|OPTION)$/.test(el.tagName)) return;
        const display = getComputedStyle(el).display;
        if (display === 'none') return;
        inline = display.startsWith('inline') || display === 'contents';
      }
      if (!inline) flush();
      const root = (node as HTMLElement).shadowRoot;
      for (const child of (root ?? node).childNodes) walk(child);
      if (!inline) flush();
    };
    if (document.body) walk(document.body);
    flush();
    let sheet = state?.sheet;
    if (!sheet) {
      sheet = new CSSStyleSheet();
      sheet.replaceSync('::highlight(aether-find){background-color:#ffe066;color:#111}::highlight(aether-find-active){background-color:#ff9632;color:#111}');
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    }
    // Start at the match in view, or stay near the one before while the user goes on typing.
    let at = ranges.findIndex((r) => (previous ? r.compareBoundaryPoints(Range.START_TO_START, previous) >= 0 : r.getBoundingClientRect().bottom > 0));
    if (at < 0) at = 0;
    state = { key, ranges, at, sheet };
  } else if (state.ranges.length) state.at = (state.at + (options.forward ? 1 : -1) + state.ranges.length) % state.ranges.length;
  w.__aetherFind = state;
  const active = state.ranges[state.at];
  if (highlights) {
    highlights.set('aether-find', new w.Highlight(...state.ranges));
    if (active) {
      const mark = new w.Highlight(active) as { priority: number };
      mark.priority = 1;
      highlights.set('aether-find-active', mark);
    } else highlights.delete('aether-find-active');
  }
  const box = active?.getBoundingClientRect();
  if (active && box && (box.top < 60 || box.bottom > innerHeight - 60)) active.startContainer.parentElement?.scrollIntoView({ block: 'center' });
  return { matches: state.ranges.length, activeMatchOrdinal: state.ranges.length ? state.at + 1 : 0 };
}

function clearFind(): void {
  const w = window as unknown as { __aetherFind?: { sheet: CSSStyleSheet } };
  const highlights = (CSS as unknown as { highlights?: Map<string, unknown> }).highlights;
  highlights?.delete('aether-find');
  highlights?.delete('aether-find-active');
  if (w.__aetherFind) document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== w.__aetherFind!.sheet);
  delete w.__aetherFind;
}

export const findScript = (text: string, options: { forward: boolean; findNext: boolean; matchCase: boolean }): string => `(${findInDocument.toString()})(${JSON.stringify(text)}, ${JSON.stringify(options)})`;
export const clearFindScript = `(${clearFind.toString()})()`;
