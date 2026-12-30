# syntax=docker/dockerfile:1
# Imagem do front com o BFF (DB-WEB-02): o TanStack Start compila a SPA e o handler do servidor, e o srvx serve
# os dois. Construa a partir da raiz: docker build -t devkit-produto-web admin
FROM node:24.21.0-alpine AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# O workspace declara o tema do Keycloak: o package.json dele entra para o lockfile bater, e o install
# fica só no pacote do front. O resto do tema está fora do contexto (.dockerignore).
COPY keycloak-theme/package.json keycloak-theme/
RUN pnpm install --frozen-lockfile --filter devkit-produto-web
COPY . .
# O navegador chama a API pelo proxy do BFF, no próprio endereço do front.
ENV VITE_API_URL=/api/v1/
# O pnpm build termina com a conferência do scripts/check-build.mjs (AMB-03).
RUN pnpm build

# Só as dependências de produção: o handler do servidor importa os pacotes de node_modules em vez de embuti-los.
FROM node:24.21.0-alpine AS dependencies
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY keycloak-theme/package.json keycloak-theme/
RUN pnpm install --frozen-lockfile --prod --ignore-scripts --filter devkit-produto-web

FROM node:24.21.0-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production PORT=3000
# O servidor roda com o node direto; o npm e o corepack da imagem base não são usados.
# O apk upgrade pega as correções do Alpine que a imagem base ainda não trouxe.
RUN apk upgrade --no-cache && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
    /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack
COPY --from=dependencies /app/node_modules ./node_modules
COPY --from=build /app/package.json ./
COPY --from=build /app/dist ./dist
USER node
EXPOSE 3000
# O mesmo que pnpm start, sem precisar do pnpm na imagem. O caminho dos estáticos é relativo ao do handler (dist/server).
CMD ["node", "node_modules/srvx/bin/srvx.mjs", "serve", "--prod", "--entry", "dist/server/server.js", "--static", "../client"]
