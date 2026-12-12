# Imagen de la API (parte 3). Se construye desde la RAÍZ del repo, porque necesita copiar los
# niveles que escribe la parte 2 (frontend/src/niveles):
#   docker build -f backend/Dockerfile -t TU_USUARIO/cafecode-api:0.1.0 .
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY backend/package.json ./
# Sin package-lock todavía: cuando se genere con `npm install`, copiarlo también y usar `npm ci --omit=dev`.
RUN npm install --omit=dev && npm cache clean --force
COPY backend/src ./src
COPY backend/db ./db
# Los niveles van dentro de la imagen, así funciona igual en Docker Compose y en Kubernetes.
COPY frontend/src/niveles ./niveles
ENV NIVELES_DIR=/app/niveles
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD wget -qO- http://localhost:3000/api/salud || exit 1
CMD ["node", "src/server.js"]
