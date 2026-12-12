# Despliegue en Kubernetes (Rancher Desktop)

Tres componentes en el namespace `cafecode`:

| Componente | Archivo | Imagen | Acceso |
|---|---|---|---|
| PostgreSQL | `10-postgres.yaml` | `postgres:16-alpine` | Interno: `cafecode-db:5432` |
| API (parte 3) | `20-api.yaml` | `brandonr26/cafecode-api:0.1.0` | <http://localhost:30091/api/docs> (Swagger) |
| Juego (partes 1 y 2) | `30-web.yaml` | `brandonr26/cafecode-web:0.1.0` | <http://localhost:30090> |

`00-namespace.yaml`, `01-secret.yaml` (contraseñas y clave de tokens) y `02-configmap.yaml`
(configuración de la API) van primero; por eso los archivos están numerados.

```
navegador ──► cafecode-web (nginx :80, NodePort 30090)
                 │  /api/*
                 ▼
              cafecode-api (Express :3000, NodePort 30091) ──► cafecode-db (PostgreSQL :5432)
```

## Desplegar

Con Rancher Desktop encendido (Kubernetes activado):

```bash
kubectl --context rancher-desktop apply -f k8s/
kubectl --context rancher-desktop -n cafecode get pods,svc
```

Los tres pods deben quedar `Running` y `1/1`. La API crea las tablas y carga los 8 niveles sola
al arrancar. En el Rancher Dashboard se ven en **Workloads → Deployments**, namespace `cafecode`.

Para actualizar una imagen después de publicar una versión nueva en Docker Hub:

```bash
kubectl --context rancher-desktop -n cafecode set image deployment/cafecode-api api=brandonr26/cafecode-api:0.2.0
```

Para borrar todo: `kubectl --context rancher-desktop delete namespace cafecode`.

## Tutor de IA (opcional)

Sin API key el tutor responde con el diccionario de errores y las pistas. Para usar el LLM, se
crea un Secret aparte (la clave nunca se sube al repositorio) y se elige el proveedor:

```bash
kubectl --context rancher-desktop -n cafecode create secret generic cafecode-tutor --from-literal=GROQ_API_KEY=<la-clave>
kubectl --context rancher-desktop -n cafecode patch configmap cafecode-config -p '{"data":{"TUTOR_PROVIDER":"groq"}}'
kubectl --context rancher-desktop -n cafecode rollout restart deployment/cafecode-api
```

## Lo que estos YAML esperan de las imágenes

**`cafecode-api`** (Dockerfile de la parte 3):
- Escucha en el puerto **3000** y responde `GET /api/salud`.
- Trae los JSON de los niveles en **`/app/niveles`** (copiados de `frontend/src/niveles/`).
  La ruta llega por `NIVELES_DIR` desde el ConfigMap.
- Lee `DATABASE_URL`, `JWT_SECRET`, `PORT`, `CORS_ORIGIN`, `TOTAL_NIVELES` y `TUTOR_PROVIDER`
  de variables de entorno, como ya hace `backend/src/config.js`.

**`cafecode-web`** (Dockerfile de la parte 1):
- `npm run build` de `frontend/` servido con **nginx en el puerto 80** (incluye
  `public/vendor/skulpt`, que Vite copia al build).
- En la configuración de nginx, reenviar la API al Service:
  ```nginx
  location /api/ { proxy_pass http://cafecode-api:3000; }
  location /      { try_files $uri /index.html; }
  ```
  Así el frontend llama a `/api/...` con rutas relativas, igual en desarrollo (proxy de Vite)
  que en Kubernetes.
