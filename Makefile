.DEFAULT_GOAL := help
NPM ?= npm
.PHONY: help setup db db-update db-validate db-fixture images dev phone test typecheck build preview e2e check pages pages-preview github clean
REPO ?= ygo-assistant

help: ## Lista los comandos
	@awk 'BEGIN{FS=":.*## "} /^[a-zA-Z0-9_-]+:.*## /{printf "  %-14s %s\n",$$1,$$2}' $(MAKEFILE_LIST)

node_modules: package.json
	$(NPM) install
	@touch node_modules

setup: node_modules ## Instala dependencias
db: node_modules ## Genera la base REAL desde la API y la valida
	$(NPM) run db:build
	$(NPM) run db:validate
db-update: node_modules ## Regenera solo si cambió la versión
	$(NPM) run db:update
db-validate: node_modules ## Valida public/cards.sqlite
	$(NPM) run db:validate
db-fixture: node_modules ## Base de PRUEBA sin red
	$(NPM) run db:build:fixture
images: node_modules ## Baja a la caché las imágenes chicas que falten (para publicar)
	$(NPM) run images:fetch
dev: node_modules ## http://localhost:5173
	$(NPM) run dev
phone: node_modules ## HTTPS en la red local, para la cámara del teléfono
	$(NPM) run dev:phone
test: node_modules ## Tests
	$(NPM) test
typecheck: node_modules ## Chequeo de tipos
	$(NPM) run typecheck
build: node_modules ## Build de producción
	$(NPM) run build
preview: build ## Sirve dist/ en :4173
	$(NPM) run preview
e2e: node_modules ## Recorrido en navegador (requiere playwright)
	$(NPM) run e2e
check: typecheck test build ## Todo antes de dar algo por terminado
pages: node_modules ## Build como en GitHub Pages (en /ygo-assistant/, o REPO=...)
	BASE_PATH=/$(REPO)/ $(NPM) run build
pages-preview: pages ## Sirve ese build en http://localhost:4173/ygo-assistant/
	BASE_PATH=/$(REPO)/ npx vite preview
github: ## Crea el repo PÚBLICO en GitHub con gh, sube main y activa Pages (una sola vez)
	@test -d .git || (git init -b main && git add -A && git commit -m "Primer commit")
	gh repo create $(REPO) --public --source . --remote origin --push
	gh api -X POST "repos/{owner}/{repo}/pages" -f build_type=workflow
	@echo "Listo. Cada push a main publica en GitHub Pages (pestaña Actions)."
clean: ## Borra dist/ y la caché de la API
	rm -rf dist data/.cache
