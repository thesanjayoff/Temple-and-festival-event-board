FROM node:22-alpine

WORKDIR /app

# Copy application source (zero npm runtime dependencies required!)
COPY package.json ./
COPY locales ./locales
COPY public ./public
COPY src ./src

RUN mkdir -p /data && chown -R node:node /app /data

USER node

ENV NODE_ENV=production \
    PORT=3000 \
    HOST=0.0.0.0 \
    DB_PATH=/data/koyilkalam.db \
    TZ=Asia/Kolkata

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/v1/organisations.json').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "src/server.js"]
