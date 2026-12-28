/** Body of the rule whose whole selector is `selector` (comments ignored); '' when there is none. */
export const body = (css: string, selector: string): string =>
  [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(m => m[1].trim() === selector)?.[2] ?? ''
