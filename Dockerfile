FROM node:22-alpine

ENV NODE_ENV=production
ENV PORT=8080

WORKDIR /app

COPY --chown=node:node server ./server
COPY --chown=node:node pages ./pages
COPY --chown=node:node styles ./styles
COPY --chown=node:node services ./services
COPY --chown=node:node package.json ./package.json

USER node

EXPOSE 8080

CMD ["node", "server/server.js"]
