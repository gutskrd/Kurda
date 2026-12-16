# Kurda API + worker image. One image, two commands:
#   API    (default): npx tsx api/src/server.ts
#   worker:           npx tsx api/src/workers/main.ts
# tsx is declared at the workspace ROOT (see root package.json) so npm hoists it
# to /app/node_modules/.bin — required because these commands run `npx tsx` from
# /app. As only an api dependency it nests under api/node_modules and a
# root-level `npx tsx` can't find it (exit 127). TS runs via tsx for now;
# a compiled/bundled build is a later optimization.

# The workflows pass the same official image from a public mirror, because Docker Hub can refuse shared runners.
ARG NODE_IMAGE=node:22-alpine
FROM ${NODE_IMAGE}

WORKDIR /app
ENV NODE_ENV=production

# Install from the manifests alone so Docker caches the dependency layer. Only the
# server's workspaces and the root are installed: the image runs nothing from the
# web, admin or phone apps, whose packages would make the image several times larger.
COPY package.json package-lock.json ./
COPY api/package.json api/
COPY shared/package.json shared/
# a font, so sharp can draw the signature every community picture carries;
# node:22-alpine ships none, and text would render as empty boxes without one
RUN apk add --no-cache font-dejavu
RUN npm ci --omit=dev --workspace api --workspace shared --include-workspace-root

COPY shared/ shared/
COPY api/ api/

ARG GIT_SHA=unknown
ENV GIT_SHA=$GIT_SHA

EXPOSE 3000

# run as the non-root user provided by the node image
USER node

CMD ["npx", "tsx", "api/src/server.ts"]
