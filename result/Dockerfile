# syntax=docker/dockerfile:1
FROM node:18-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

FROM node:18-alpine
ENV NODE_ENV=production \
    PORT=8888
WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY package*.json server.js ./
COPY views ./views

# Utilisateur non-root fourni par l'image node
USER node

EXPOSE 8888

HEALTHCHECK --interval=15s --timeout=5s --start-period=10s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
