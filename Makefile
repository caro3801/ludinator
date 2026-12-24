.PHONY: install dev keycloak test test-watch build deploy

-include .env.make

# — Deploy config — valeurs par défaut, surcharger dans .env.make (non commité)
DEPLOY_HOST ?= monserveur.o2switch.net
DEPLOY_USER ?= monuser
DEPLOY_PATH ?= ~/www/ludinator
DEPLOY_PORT ?= 22
SERVER_PROCESS ?= bun

# ——————————————————————————————————————————————————————————————————————————————

install:
	npm install

dev:
	@echo "Démarrage de Vite et du serveur Bun..."
	@bun run src/server/server.js &
	@BUN_PID=$$! ; \
	trap "kill $$BUN_PID 2>/dev/null" EXIT INT TERM ; \
	npx vite ; \
	kill $$BUN_PID 2>/dev/null

# Crée vides les fichiers Google et Discord manquants (voir secrets/README.md) : Keycloak démarre sans eux.
keycloak:
	@[ -f secrets/ludinator_google-client-secret ] || { touch secrets/ludinator_google-client-secret && chmod 600 secrets/ludinator_google-client-secret; }
	@[ -f secrets/ludinator_discord-client-secret ] || { touch secrets/ludinator_discord-client-secret && chmod 600 secrets/ludinator_discord-client-secret; }
	@[ -f .env.keycloak ] || { cp .env.keycloak.example .env.keycloak && chmod 600 .env.keycloak; }
	@grep -q '^DISCORD_CLIENT_ID=' .env.keycloak || printf '\nDISCORD_CLIENT_ID=\n' >> .env.keycloak
	docker compose up -d keycloak

test:
	npm test
	bun test

test-watch:
	npx vitest

build:
	npx vite build

deploy: build
	@echo "Envoi du frontend vers $(DEPLOY_USER)@$(DEPLOY_HOST):$(DEPLOY_PATH)..."
	rsync -avz --delete -e "ssh -p $(DEPLOY_PORT)" dist/ $(DEPLOY_USER)@$(DEPLOY_HOST):$(DEPLOY_PATH)/
	@echo "Redémarrage du serveur Bun..."
	ssh -p $(DEPLOY_PORT) $(DEPLOY_USER)@$(DEPLOY_HOST) \
		"cd $(DEPLOY_PATH) && pkill -f 'bun.*server.js' 2>/dev/null; nohup bun run server/server.js > server.log 2>&1 &"
	@echo "Déploiement terminé."
