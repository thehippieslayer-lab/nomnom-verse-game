# P3: the online server (server/online.ts): the game's pages and the lobby and matches over a WebSocket.
#   docker build -t nomnom-online . && docker run -p 8787:8787 nomnom-online
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
ENV ELECTRON_SKIP_BINARY_DOWNLOAD=1
RUN npm ci
COPY . .
RUN npm run online:build

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production PORT=8787 WEB=dist/client
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY --from=build /app/dist/client dist/client
COPY server server
COPY src src
COPY electron/serve.cjs electron/serve.cjs
EXPOSE 8787
HEALTHCHECK CMD node -e "fetch('http://localhost:'+process.env.PORT+'/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"
CMD ["node", "--experimental-strip-types", "server/online.ts"]
