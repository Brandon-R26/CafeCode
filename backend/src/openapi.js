// Especificación OpenAPI 3 de la API (se muestra con Swagger UI en /api/docs).
const seguro = [{ bearerAuth: [] }];
const json = (schema) => ({ "application/json": { schema } });
const ref = (n) => ({ $ref: `#/components/schemas/${n}` });
const resp = (descripcion, schema) => ({ description: descripcion, ...(schema ? { content: json(schema) } : {}) });
const err = (d) => resp(d, ref("Error"));
const idUsuario = { name: "id", in: "path", required: true, schema: { type: "integer", minimum: 1 } };
const idNivel = { name: "id", in: "path", required: true, schema: { type: "integer", minimum: 1 } };

export const openapi = {
  openapi: "3.0.3",
  info: {
    title: "CafeCode API",
    version: "0.1.0",
    description:
      "API de CafeCode (parte 3): usuarios, niveles, progreso, granos, ranking y tutor de IA.\n\n" +
      "Para probar los endpoints protegidos: crea un usuario (`POST /usuarios`), copia el `token` " +
      "y pégalo en **Authorize**.",
  },
  servers: [{ url: "/api" }],
  tags: [
    { name: "Usuarios" }, { name: "Niveles" }, { name: "Progreso" },
    { name: "Granos" }, { name: "Ranking" }, { name: "Tutor" }, { name: "Sistema" },
  ],
  paths: {
    "/salud": {
      get: { tags: ["Sistema"], summary: "Estado de la API y de la base de datos",
        responses: { 200: resp("Todo bien", { type: "object", properties: { estado: { type: "string", example: "ok" } } }), 503: err("Base de datos no disponible") } },
    },
    "/usuarios": {
      post: { tags: ["Usuarios"], summary: "Registrar un usuario",
        requestBody: { required: true, content: json(ref("Registro")) },
        responses: { 201: resp("Usuario creado", ref("Sesion")), 400: err("Datos inválidos"), 409: err("Nombre o correo ya existen") } },
    },
    "/usuarios/login": {
      post: { tags: ["Usuarios"], summary: "Iniciar sesión",
        requestBody: { required: true, content: json(ref("Login")) },
        responses: { 200: resp("Sesión iniciada", ref("Sesion")), 401: err("Credenciales incorrectas") } },
    },
    "/usuarios/me": {
      get: { tags: ["Usuarios"], summary: "Mi perfil, granos e insignias", security: seguro,
        responses: { 200: resp("Perfil", ref("Perfil")), 401: err("No autenticado") } },
    },
    "/niveles": {
      get: { tags: ["Niveles"], summary: "Lista de niveles para el mapa (con token incluye bloqueado/completado)", security: [{}, ...seguro],
        responses: { 200: resp("Niveles", { type: "array", items: ref("NivelResumen") }) } },
    },
    "/niveles/{id}": {
      get: { tags: ["Niveles"], summary: "Un nivel en el formato del contrato",
        description: "`pistas` trae solo las pistas que el usuario ya desbloqueó (vacío sin token). `totalPistas` dice cuántas existen.",
        security: [{}, ...seguro], parameters: [idNivel],
        responses: { 200: resp("Nivel", ref("Nivel")), 404: err("No existe") } },
    },
    "/usuarios/{id}": {
      get: { tags: ["Usuarios"], summary: "Consultar un estudiante y sus granos", security: seguro,
        description: "El correo solo aparece si consultas tu propia cuenta.",
        parameters: [idUsuario],
        responses: { 200: resp("Estudiante", ref("Usuario")), 401: err("No autenticado"), 404: err("No existe") } },
    },
    "/usuarios/{id}/progreso": {
      get: { tags: ["Progreso"], summary: "Ver los niveles que el estudiante ha jugado", security: seguro,
        parameters: [idUsuario],
        responses: { 200: resp("Progreso", { type: "array", items: ref("Progreso") }), 401: err("No autenticado"), 403: err("No es tu cuenta") } },
      post: { tags: ["Progreso"], summary: "Registrar que superó un nivel y sumar los granos",
        description: "Suma los granos del nivel solo la primera vez que se supera. Con `exito: false` solo cuenta el intento. Si el nivel anterior no está completado responde 403.",
        security: seguro, parameters: [idUsuario],
        requestBody: { required: true, content: json(ref("Resultado")) },
        responses: { 200: resp("Progreso registrado", ref("ResultadoGuardado")), 400: err("Datos inválidos"), 401: err("No autenticado"), 403: err("Nivel bloqueado o cuenta ajena"), 404: err("No existe el nivel") } },
    },
    "/granos": {
      get: { tags: ["Granos"], summary: "Mi saldo y mis últimos movimientos", security: seguro,
        responses: { 200: resp("Saldo", ref("Granos")), 401: err("No autenticado") } },
    },
    "/ranking": {
      get: { tags: ["Ranking"], summary: "Ranking por eficiencia",
        description: "Ordena por niveles completados (más es mejor), luego acciones acumuladas (menos es mejor) y luego granos ganados.",
        parameters: [{ name: "limite", in: "query", schema: { type: "integer", minimum: 1, maximum: 100, default: 20 } }],
        responses: { 200: resp("Ranking", { type: "array", items: ref("Puesto") }) } },
    },
    "/tutor/consulta": {
      post: { tags: ["Tutor"], summary: "Pedir ayuda al tutor",
        description: "Intenta con el LLM; si falla o no está configurado, responde con el diccionario de errores y las pistas (`fuente: respaldo`). Límite: 10 por minuto.",
        security: seguro, requestBody: { required: true, content: json(ref("ConsultaTutor")) },
        responses: { 200: resp("Respuesta del tutor", ref("RespuestaTutor")), 400: err("Datos inválidos"), 401: err("No autenticado"), 404: err("No existe el nivel"), 429: err("Demasiadas consultas") } },
    },
    "/tutor/pista": {
      post: { tags: ["Tutor"], summary: "Desbloquear la siguiente pista del nivel",
        description: "La primera pista de cada nivel es gratis; las siguientes cuestan granos.",
        security: seguro, requestBody: { required: true, content: json({ type: "object", required: ["nivelId"], properties: { nivelId: { type: "integer", example: 1 } } }) },
        responses: { 200: resp("Pista desbloqueada", ref("Pista")), 402: err("Granos insuficientes"), 403: err("Nivel bloqueado"), 404: err("No existe el nivel"), 409: err("No quedan pistas") } },
    },
  },
  components: {
    securitySchemes: { bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" } },
    schemas: {
      Error: { type: "object", properties: { error: { type: "string" } } },
      Registro: { type: "object", required: ["nombre", "email", "password"], properties: { nombre: { type: "string", example: "ana" }, email: { type: "string", example: "ana@correo.com" }, password: { type: "string", minLength: 6, example: "secreto123" } } },
      Login: { type: "object", required: ["email", "password"], properties: { email: { type: "string", example: "ana@correo.com" }, password: { type: "string", example: "secreto123" } } },
      Usuario: { type: "object", properties: { id: { type: "integer" }, nombre: { type: "string" }, email: { type: "string" }, granos: { type: "integer" }, creadoEn: { type: "string", format: "date-time" } } },
      Sesion: { type: "object", properties: { usuario: ref("Usuario"), token: { type: "string" } } },
      Insignia: { type: "object", properties: { codigo: { type: "string" }, nombre: { type: "string" }, descripcion: { type: "string" }, obtenidaEn: { type: "string", format: "date-time" } } },
      Perfil: { allOf: [ref("Usuario"), { type: "object", properties: { insignias: { type: "array", items: ref("Insignia") } } }] },
      NivelResumen: { type: "object", properties: { id: { type: "integer" }, titulo: { type: "string" }, concepto: { type: "string" }, granos: { type: "integer" }, totalPistas: { type: "integer" }, completado: { type: "boolean" }, desbloqueado: { type: "boolean" } } },
      Nivel: { type: "object", description: "Formato de docs/contrato.md §3, más `totalPistas`.", additionalProperties: true,
        properties: { id: { type: "integer" }, titulo: { type: "string" }, concepto: { type: "string" }, objetivo: { type: "string" }, granos: { type: "integer" }, pistas: { type: "array", items: { type: "string" } }, totalPistas: { type: "integer" } } },
      Progreso: { type: "object", properties: { nivelId: { type: "integer" }, completado: { type: "boolean" }, intentos: { type: "integer" }, mejorAcciones: { type: "integer", nullable: true }, mejorLineas: { type: "integer", nullable: true }, completadoEn: { type: "string", format: "date-time", nullable: true } } },
      Resultado: { type: "object", required: ["nivelId"], properties: { nivelId: { type: "integer", example: 1 }, exito: { type: "boolean", default: true }, acciones: { type: "integer", minimum: 0, maximum: 1000, example: 12 }, lineas: { type: "integer", minimum: 0, example: 4 }, codigo: { type: "string", description: "Código del estudiante (máx. 4000 caracteres)" } } },
      ResultadoGuardado: { type: "object", properties: { completado: { type: "boolean" }, primeraVez: { type: "boolean" }, granosGanados: { type: "integer" }, granos: { type: "integer", description: "Saldo actual" }, mejoroMarca: { type: "boolean" }, insigniasNuevas: { type: "array", items: { type: "string" } } } },
      Granos: { type: "object", properties: { granos: { type: "integer" }, movimientos: { type: "array", items: { type: "object", properties: { cantidad: { type: "integer" }, motivo: { type: "string", enum: ["nivel", "pista", "mejora", "otro"] }, nivelId: { type: "integer", nullable: true }, creadoEn: { type: "string", format: "date-time" } } } } } },
      Puesto: { type: "object", properties: { puesto: { type: "integer" }, usuarioId: { type: "integer" }, nombre: { type: "string" }, nivelesCompletados: { type: "integer" }, accionesTotales: { type: "integer" }, granosGanados: { type: "integer" } } },
      ConsultaTutor: { type: "object", required: ["nivelId"], properties: {
        nivelId: { type: "integer", example: 4 }, codigo: { type: "string", example: "for i in range(6):\n    sembar()" },
        error: { type: "object", description: "El `error` del resultado de ejecutar (contrato §2)", properties: { tipo: { type: "string", example: "NameError" }, linea: { type: "integer", example: 2 }, mensaje: { type: "string", example: "name 'sembar' is not defined" } } },
        pregunta: { type: "string", description: "Pregunta libre del estudiante (máx. 500 caracteres)" } } },
      RespuestaTutor: { type: "object", properties: {
        fuente: { type: "string", enum: ["llm", "respaldo"] }, mensaje: { type: "string" },
        error: { type: "object", nullable: true, properties: { titulo: { type: "string" }, explicacion: { type: "string" }, sugerencia: { type: "string" }, tipo: { type: "string" }, linea: { type: "integer", nullable: true } } },
        motivoRespaldo: { type: "string", description: "Solo si fuente=respaldo y el LLM estaba configurado" } } },
      Pista: { type: "object", properties: { indice: { type: "integer" }, pista: { type: "string" }, costo: { type: "integer" }, granos: { type: "integer", description: "Saldo después de pagar" }, quedan: { type: "integer" } } },
    },
  },
};
