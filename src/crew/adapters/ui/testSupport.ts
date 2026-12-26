/** Tag and text of the heading that names each section (`aria-labelledby`), looked up in `root`. */
export const names = (root: ParentNode, sections: Element[]) =>
  sections.map(s => { const t = root.querySelector(`#${s.getAttribute('aria-labelledby')}`)!; return [t.tagName, t.textContent] })
