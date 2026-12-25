import { writeFileSync } from 'node:fs'
import { keycloakThemeCss } from '../src/design-system/keycloakTheme'

writeFileSync('keycloak/themes/ludinator/login/resources/css/ds.css', keycloakThemeCss())
