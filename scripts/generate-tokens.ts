import { writeFileSync } from 'node:fs'
import { generateCss } from '../src/design-system/tokens/generateCss'

writeFileSync('src/design-system/tokens/tokens.generated.css', generateCss())
