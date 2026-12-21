FROM node:24-bookworm-slim

WORKDIR /app
COPY package.json ./
COPY server/workspaces.js ./server/workspaces.js

CMD ["node", "server/workspaces.js"]
