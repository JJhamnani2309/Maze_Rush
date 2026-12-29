FROM node:22-bookworm-slim AS build
WORKDIR /game
RUN npm install -g pnpm@11.25.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY apps apps
COPY packages packages
COPY vite.config.js .
RUN pnpm build
FROM node:22-bookworm-slim
WORKDIR /game
COPY --from=build /game /game
ENV NODE_ENV=production
EXPOSE 3000
USER node
CMD ["node","apps/server/index.js"]
