# Imagen web (parte 1): el juego compilado con Vite y servido con nginx.
#   docker build -t TU_USUARIO/cafecode-web:0.1.0 frontend
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.27-alpine
# nginx reemplaza ${API_URL} en la plantilla al arrancar. En Kubernetes el Service se llama
# cafecode-api; en docker compose se pasa API_URL=http://api:3000.
ENV API_URL=http://cafecode-api:3000
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
