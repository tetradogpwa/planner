// ────────────────────────────────────────────────────────────────────
// mcp.rs — Servidor MCP local (Model Context Protocol) del Planificador.
//
// Solo se compila en escritorio (Linux, Windows, macOS). En
// Android/iOS este módulo ni se incluye.
//
// ## Arquitectura
//
// Los datos (tareas, fecha de inicio) viven en `localStorage` del
// webview, no en Rust. El servidor MCP no los lee directamente: cuando
// llega una llamada a una herramienta (tool call), el servidor la
// reenvía al frontend como evento Tauri y se queda esperando (oneshot)
// a que el frontend responda con `mcp_reply`.
//
//   cliente MCP --(HTTP)-->  mcp_start(port, token)  -->  Tauri evento
//                                                          'mcp:call'
//                                                       --> webview
//                                                          (PlannerApi)
//                                                       -->  invoke
//                                                          'mcp_reply'
//                                                       --> oneshot
//                                                          resuelve
//   cliente MCP <--(JSON-RPC)--  HTTP response
//
// El servidor escucha solo en 127.0.0.1, exige un token Bearer en
// `Authorization`, y rechaza todo lo demás con 401.
//
// ## Dónde vive el token
//
// El token NO lo genera el navegador ni se guarda en su `localStorage`
// (hallazgo R-03 de `docs/revision-senior.md`): cualquier script que
// se ejecutara en el WebView podría leerlo de ahí. Lo genera esta
// capa nativa con entropía criptográfica y lo guarda en un fichero
// dentro del directorio de datos de la app, con permisos 0600 (Unix).
// El frontend solo lo pide con `invoke('mcp_token')` para poder
// mostrarlo (el usuario lo copia a un `claude mcp add`) y para
// arrancarlo con `mcp_start`.
//
// El token se guarda en disco a propósito: el usuario lo pega en un
// comando `claude mcp add`, así que si al reiniciar la app el token
// fuera otro, su cliente MCP dejaría de funcionar.
// ────────────────────────────────────────────────────────────────────

use axum::middleware::{self, Next};
use axum::response::Response;
use axum::{extract::Request, http::StatusCode, Router};
use rmcp::handler::server::tool::{Parameters, ToolRouter};
use rmcp::model::*;
use rmcp::schemars;
use rmcp::tool;
use rmcp::tool_handler;
use rmcp::tool_router;
use rmcp::transport::streamable_http_server::session::local::LocalSessionManager;
use rmcp::transport::streamable_http_server::{StreamableHttpServerConfig, StreamableHttpService};
use rmcp::ErrorData as McpError;
use rmcp::ServerHandler;
use serde::{Deserialize, Serialize};
use std::fmt::Write as _;
use std::fs;
use std::future::Future;
use std::io::Write as _;
use std::net::SocketAddr;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::sync::Mutex;
use tauri::AppHandle;
use tauri::Wry;
use tauri::{Emitter, Manager};
use tokio::sync::oneshot;

// ── Bloqueo de los mutex ─────────────────────────────────────────────

/// Toma el lock de un `Mutex` aunque esté **envenenado**.
///
/// Un mutex se envenena cuando el hilo que lo tenía entra en pánico
/// mientras lo sujetaba. Con `panic = "abort"` (perfil release) ese
/// pánico ya tumba la app entera, así que reventar el lock de un mutex
/// envenenado la tumbaría también (y por el mismo motivo: aborta el
/// proceso). Con `unwrap_or_else(|e| e.into_inner())` el guard se queda
/// con los datos que hubiera y la app sigue viva: un mutex envenenado
/// puede dejar datos a medias, pero es preferible a perder la sesión.
fn bloquear<T>(m: &Mutex<T>) -> std::sync::MutexGuard<'_, T> {
    m.lock().unwrap_or_else(|e| e.into_inner())
}

// ── Estado compartido del servidor ───────────────────────────────────

/// Mapa de respuestas pendientes: id de la llamada al canal que el
/// frontend usa para responder.
type ReplyMap = Arc<Mutex<std::collections::HashMap<String, oneshot::Sender<McpReply>>>>;

/// Token actual del servidor. `Arc<Mutex<Option<String>>>` para que el
/// middleware de autenticación pueda leer SIEMPRE el token vivo (si se
/// regenera con el servidor en pie, el siguiente request ya ve el
/// nuevo y el viejo deja de funcionar, sin tener que rearrancar).
type TokenSlot = Arc<Mutex<Option<String>>>;

/// Estado global del MCP. Vive como `tauri::State` mientras la app
/// esté abierta.
pub struct McpState {
    /// Token Bearer actual (32 bytes hex = 64 chars). `None` si el
    /// servidor no está activo.
    pub token: TokenSlot,
    /// JoinHandle del task que escucha en el puerto (para pararlo).
    pub task: Mutex<Option<tokio::task::JoinHandle<()>>>,
    /// Puerto en el que se escucha (para devolverlo a la UI).
    pub port: Mutex<Option<u16>>,
    /// Mapa de respuestas pendientes: el id de la llamada al canal
    /// que el frontend usa para responder.
    pub pending: ReplyMap,
    /// Turno para arrancar o parar: start tiene esperas en medio y dos llamadas a la vez se pisarían.
    pub arranque: tokio::sync::Mutex<()>,
}

impl Default for McpState {
    fn default() -> Self {
        Self {
            token: Arc::new(Mutex::new(None)),
            task: Mutex::new(None),
            port: Mutex::new(None),
            pending: Arc::new(Mutex::new(std::collections::HashMap::new())),
            arranque: tokio::sync::Mutex::new(()),
        }
    }
}

/// Mensaje que el frontend envía de vuelta con el resultado de una
/// herramienta. Lo definimos como JSON plano para que el webview
/// pueda construirlo con un `JSON.stringify`.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct McpReply {
    pub id: String,
    pub ok: bool,
    /// Resultado o mensaje de error, según `ok`. Se devuelve tal cual
    /// al cliente MCP dentro de `CallToolResult`.
    pub payload: serde_json::Value,
}

/// Estado público del servidor MCP para el frontend.
#[derive(Debug, Clone, Serialize)]
pub struct McpStatus {
    pub active: bool,
    pub port: Option<u16>,
}

// ── Argumentos de las herramientas ──────────────────────────────────

/// Referencia a una tarea: su `id` (lo normal) o su `index` (obsoleto,
/// se conserva por compatibilidad con las integraciones antiguas).
///
/// `index` es la posición en la lista: si otra tarea se borra mientras
/// el asistente edita esta, la posición ya no es la misma tarea (T-049).
#[derive(Debug, Serialize, Deserialize, schemars::JsonSchema)]
pub struct ReferenciaTarea {
    #[schemars(description = "Identificador único de la tarea (el que devuelve listar_tareas). Es lo que hay que usar.")]
    pub id: Option<String>,
    #[schemars(description = "Índice de la tarea (0..N-1). OBSOLETO: usa el id, que no cambia aunque se borren otras tareas.")]
    pub index: Option<i64>,
}

#[derive(Debug, Serialize, Deserialize, schemars::JsonSchema)]
pub struct CrearTareaArgs {
    #[schemars(description = "Spec JSON plano de la tarea (ver descripción de crear_tarea).")]
    pub spec: serde_json::Value,
}

#[derive(Debug, Serialize, Deserialize, schemars::JsonSchema)]
pub struct EditarTareaArgs {
    #[schemars(description = "Spec JSON plano de la nueva tarea")]
    pub spec: serde_json::Value,
    #[schemars(description = "Identificador único de la tarea a sustituir. Es lo que hay que usar.")]
    pub id: Option<String>,
    #[schemars(description = "Índice de la tarea a sustituir. OBSOLETO: usa el id, que no cambia aunque se borren otras tareas.")]
    pub index: Option<i64>,
}

#[derive(Debug, Serialize, Deserialize, schemars::JsonSchema)]
pub struct VerSemanaArgs {
    #[schemars(description = "Semana desde la fecha de inicio (0 = actual, 1 = la siguiente, -1 = la anterior)")]
    pub offset: i64,
}

/// Una aparición de una tarea: la tarea, el día (por su fecha real) y
/// el número de vez (para las tareas con más de una vez al día).
#[derive(Debug, Serialize, Deserialize, schemars::JsonSchema)]
pub struct MarcarTareaArgs {
    #[schemars(description = "Identificador único de la tarea (el que devuelve listar_tareas). Es lo que hay que usar.")]
    pub id: String,
    #[schemars(description = "Fecha ISO 'YYYY-MM-DD' del día (la fecha real del día, no el índice del día de la semana).")]
    pub date: String,
    #[schemars(description = "Número de vez dentro del día (0 = la primera). Solo hace falta si la tarea tiene más de una vez al día.")]
    pub slot: Option<i64>,
}

#[derive(Debug, Serialize, Deserialize, schemars::JsonSchema)]
pub struct CambiarFechaArgs {
    #[schemars(description = "Fecha ISO 'YYYY-MM-DD'")]
    pub iso_date: String,
}

#[derive(Debug, Serialize, Deserialize, schemars::JsonSchema)]
pub struct AbrirVistaArgs {
    #[schemars(description = "Nombre de la vista: tasks, week, allWeeks, data, print, legal, settings o accessibility")]
    pub view: String,
}

// ── Validación de los argumentos (antes de llamar al frontend) ───────
//
// El frontend (`mcp-bridge.js`) también valida, pero solo después de
// que la llamada haya llegado al webview. Estas funciones la rechazan
// antes, en Rust, con un mensaje en español: el cliente MCP se
// equivoca y lo sabe sin esperas.

/// Vistas que acepta el frontend en `navigate(view)` (api.js): las
/// cuatro canónicas y los alias heredados que abren Ajustes en su
/// pestaña.
const VISTAS: [&str; 9] = [
    "tasks", "week", "allWeeks", "ajustes",
    "settings", "data", "print", "legal", "accessibility",
];

/// El índice de una tarea es su posición en la lista: no puede ser
/// negativo.
fn validar_indice(indice: Option<i64>) -> Result<(), String> {
    match indice {
        Some(i) if i < 0 => Err("El índice no puede ser negativo".to_string()),
        _ => Ok(()),
    }
}

/// La vista tiene que ser una de las que acepta el frontend.
fn validar_vista(vista: &str) -> Result<(), String> {
    if VISTAS.contains(&vista) {
        Ok(())
    } else {
        Err(format!("Vista inválida: '{vista}'"))
    }
}

/// El spec de la tarea tiene que ser un objeto JSON.
fn validar_spec(spec: &serde_json::Value) -> Result<(), String> {
    if spec.is_object() {
        Ok(())
    } else {
        Err("La tarea debe ser un objeto".to_string())
    }
}

// ── ServerHandler: herramientas que se exponen al cliente MCP ─────────

#[derive(Clone)]
pub struct PlannerServer {
    tool_router: ToolRouter<Self>,
    /// AppHandle de Tauri para emitir el evento 'mcp:call' al webview.
    /// Usamos `AppHandle` (Wry) que es el runtime real en escritorio.
    app: AppHandle,
    /// Mapa de respuestas pendientes.
    pending: ReplyMap,
}

impl PlannerServer {
    fn new(app: AppHandle, pending: ReplyMap) -> Self {
        Self {
            tool_router: Self::tool_router(),
            app,
            pending,
        }
    }
}

#[tool_router]
impl PlannerServer {
    /// `listar_tareas` — devuelve la lista de tareas como JSON.
    #[tool(
        description = "Lista todas las tareas del planificador con su id (identificador único y estable), su tipo, nombre, total y, si aplica, los días o el ciclo. Cada tarea incluye su `summary`: el resumen legible de cuándo se repite (\"Diaria · 3 veces\", \"Lun, Mié, Vie\", \"Cada 3 días desde el 25/11\", \"Ciclo de 2 semanas\", \"Una vez · 25/11\"). Equivalente a PlannerApi.listTasks().",
        annotations(read_only_hint = true)
    )]
    async fn listar_tareas(&self) -> Result<CallToolResult, McpError> {
        self.call_frontend("listar_tareas", serde_json::json!({})).await
    }

    /// `ver_tarea` — devuelve una tarea por id (o por índice, obsoleto).
    #[tool(
        description = "Devuelve la tarea con el id dado como JSON plano (el id es el que devuelve listar_tareas). Si no existe devuelve null. El index (posición en la lista) se sigue aceptando por compatibilidad, pero está obsoleto: usa el id.",
        annotations(read_only_hint = true)
    )]
    async fn ver_tarea(
        &self,
        Parameters(args): Parameters<ReferenciaTarea>,
    ) -> Result<CallToolResult, McpError> {
        if let Err(msg) = validar_indice(args.index) {
            return Err(McpError::invalid_params(msg, None));
        }
        self.call_frontend("ver_tarea", serde_json::json!({
            "id":    args.id,
            "index": args.index,
        })).await
    }

    /// `crear_tarea` — crea una tarea a partir de un spec JSON plano.
    #[tool(description = "Crea una tarea nueva a partir de un spec JSON plano validado. Campos: name (str, obligatorio), repeat ('none' | 'daily' | 'nDays' | 'daysOfWeek' | 'cycle'), total (int >= 1, opcional, default 1), startDate (str 'YYYY-MM-DD', opcional): el día en el que la tarea empieza a aplicar; si no se pone, empieza hoy. daysFrom (int, opcional) se sigue aceptando por compatibilidad: son los días desde la fecha de inicio del planificador; puede ser negativo si la tarea empieza antes de esa fecha. Para 'nDays' añadir nDays (int >= 2). Para 'daysOfWeek' añadir days ([0..6]). Para 'cycle' añadir cycle ([[0..6], ...], puede incluir semanas de descanso vacías). Devuelve la tarea creada como JSON (con su id, que es su identificador único y estable, y con su startDate, que es el dato que manda, y un daysFrom derivado de la fecha de inicio actual del planificador).")]
    async fn crear_tarea(
        &self,
        Parameters(args): Parameters<CrearTareaArgs>,
    ) -> Result<CallToolResult, McpError> {
        if let Err(msg) = validar_spec(&args.spec) {
            return Err(McpError::invalid_params(msg, None));
        }
        self.call_frontend("crear_tarea", args.spec).await
    }

    /// `editar_tarea` — sustituye la tarea con el id dado por un spec nuevo.
    #[tool(description = "Sustituye la tarea con el id dado por un spec JSON plano. Mismos campos que crear_tarea. El id es lo que hay que usar (el index, la posición en la lista, se sigue aceptando por compatibilidad, pero está obsoleto: no cambia aunque se borren otras tareas). Devuelve la nueva tarea como JSON, con el mismo id.")]
    async fn editar_tarea(
        &self,
        Parameters(args): Parameters<EditarTareaArgs>,
    ) -> Result<CallToolResult, McpError> {
        if let Err(msg) = validar_indice(args.index) {
            return Err(McpError::invalid_params(msg, None));
        }
        if let Err(msg) = validar_spec(&args.spec) {
            return Err(McpError::invalid_params(msg, None));
        }
        self.call_frontend("editar_tarea", serde_json::json!({
            "id":    args.id,
            "index": args.index,
            "spec":  args.spec,
        })).await
    }

    /// `borrar_tarea` — elimina la tarea con el id dado.
    #[tool(
        description = "Elimina la tarea con el id dado. El index (posición en la lista) se sigue aceptando por compatibilidad, pero está obsoleto. Devuelve el nombre de la tarea borrada como JSON.",
        annotations(destructive_hint = true)
    )]
    async fn borrar_tarea(
        &self,
        Parameters(args): Parameters<ReferenciaTarea>,
    ) -> Result<CallToolResult, McpError> {
        if let Err(msg) = validar_indice(args.index) {
            return Err(McpError::invalid_params(msg, None));
        }
        self.call_frontend("borrar_tarea", serde_json::json!({
            "id":    args.id,
            "index": args.index,
        })).await
    }

    /// `ver_semana` — devuelve los 7 días de la semana `offset`.
    #[tool(
        description = "Devuelve los 7 días de la semana `offset` desde la fecha de inicio (0 = actual, 1 = la siguiente, -1 = la anterior). Cada día incluye la fecha ISO local, el nombre del día (Lun, Mar, ...) y la lista de tareas que tocan ese día.",
        annotations(read_only_hint = true)
    )]
    async fn ver_semana(
        &self,
        Parameters(args): Parameters<VerSemanaArgs>,
    ) -> Result<CallToolResult, McpError> {
        self.call_frontend("ver_semana", serde_json::json!({ "offset": args.offset })).await
    }

    /// `marcar_tarea` — marca una aparición de una tarea como hecha.
    #[tool(description = "Marca como hecha una aparición de una tarea: la tarea (por su id), el día (por su fecha real 'YYYY-MM-DD') y el número de vez (0 = la primera del día; solo hace falta para tareas con más de una vez al día). Devuelve la marca como JSON.")]
    async fn marcar_tarea(
        &self,
        Parameters(args): Parameters<MarcarTareaArgs>,
    ) -> Result<CallToolResult, McpError> {
        self.call_frontend("marcar_tarea", serde_json::json!({
            "id":   args.id,
            "date": args.date,
            "slot": args.slot.unwrap_or(0),
        })).await
    }

    /// `desmarcar_tarea` — deja pendiente una aparición de una tarea.
    #[tool(description = "Quita la marca de 'hecho' de una aparición de una tarea (la deja pendiente). Mismos datos que marcar_tarea: id de la tarea, fecha ISO 'YYYY-MM-DD' del día y número de vez. Devuelve la marca como JSON.")]
    async fn desmarcar_tarea(
        &self,
        Parameters(args): Parameters<MarcarTareaArgs>,
    ) -> Result<CallToolResult, McpError> {
        self.call_frontend("desmarcar_tarea", serde_json::json!({
            "id":   args.id,
            "date": args.date,
            "slot": args.slot.unwrap_or(0),
        })).await
    }

    /// `cambiar_fecha_inicio` — fija la fecha de inicio.
    #[tool(description = "Cambia la fecha de inicio del planificador. Acepta una cadena ISO 'YYYY-MM-DD'. Devuelve la fecha aceptada como JSON.")]
    async fn cambiar_fecha_inicio(
        &self,
        Parameters(args): Parameters<CambiarFechaArgs>,
    ) -> Result<CallToolResult, McpError> {
        self.call_frontend("cambiar_fecha_inicio", serde_json::json!({ "isoDate": args.iso_date })).await
    }

    /// `abrir_vista` — pide al frontend que cambie la vista activa.
    #[tool(description = "Cambia la vista activa del planificador. `view` debe ser uno de: 'tasks', 'week', 'allWeeks', 'data', 'print', 'legal', 'settings', 'accessibility'.")]
    async fn abrir_vista(
        &self,
        Parameters(args): Parameters<AbrirVistaArgs>,
    ) -> Result<CallToolResult, McpError> {
        if let Err(msg) = validar_vista(&args.view) {
            return Err(McpError::invalid_params(msg, None));
        }
        self.call_frontend("abrir_vista", serde_json::json!({ "view": args.view })).await
    }

    /// `exportar_json` — devuelve el JSON exportable de todas las tareas.
    #[tool(
        description = "Devuelve un string JSON con todas las tareas (mismo formato que 'Importar JSON' en Ajustes › Datos).",
        annotations(read_only_hint = true)
    )]
    async fn exportar_json(&self) -> Result<CallToolResult, McpError> {
        self.call_frontend("exportar_json", serde_json::json!({})).await
    }
}

#[tool_handler]
impl ServerHandler for PlannerServer {
    fn get_info(&self) -> ServerInfo {
        ServerInfo {
            capabilities: ServerCapabilities::builder().enable_tools().build(),
            ..Default::default()
        }
    }
}

// ── Implementación: reenviar la llamada al frontend y esperar la respuesta

/// Una respuesta pendiente en `pending` que se borra sola al salir de
/// ámbito: tanto si llega la respuesta como si vence el plazo, se
/// cancela la llamada o falla el envío.
struct EntradaPendiente {
    mapa: ReplyMap,
    id: String,
}

impl EntradaPendiente {
    fn nueva(mapa: ReplyMap, id: String, tx: oneshot::Sender<McpReply>) -> Self {
        bloquear(&mapa).insert(id.clone(), tx);
        Self { mapa, id }
    }
}

impl Drop for EntradaPendiente {
    fn drop(&mut self) {
        bloquear(&self.mapa).remove(&self.id);
    }
}

impl PlannerServer {
    /// Emite un evento 'mcp:call' al webview con `tool` y `args`, y
    /// espera (timeout 10s) a que el frontend conteste con `mcp_reply`.
    /// Si el frontend no responde a tiempo, devuelve un error MCP claro.
    async fn call_frontend(
        &self,
        tool: &str,
        args: serde_json::Value,
    ) -> Result<CallToolResult, McpError> {
        // Generamos un id único por llamada para emparejar la respuesta.
        let id = format!("{}-{}", tool, std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0));

        // Canal oneshot: el frontend lo resolverá con `mcp_reply`.
        let (tx, rx) = oneshot::channel::<McpReply>();
        // La entrada se borra sola del mapa al salir de ámbito, tanto
        // si la llamada va bien como si falla el envío o vence el plazo.
        let _entrada = EntradaPendiente::nueva(self.pending.clone(), id.clone(), tx);

        // Emitimos el evento al webview. Si no hay ventana principal
        // (p.ej. el usuario la cerró), devolvemos un error claro.
        let payload = serde_json::json!({ "id": id, "tool": tool, "args": args });
        if let Err(err) = self.app.emit("mcp:call", payload) {
            return Err(McpError::internal_error(
                format!("No se pudo enviar la llamada al frontend: {err}"),
                None,
            ));
        }

        // Esperamos hasta 10 segundos. Pasado ese tiempo devolvemos
        // un error en vez de colgarnos.
        let reply = match tokio::time::timeout(std::time::Duration::from_secs(10), rx).await {
            Ok(Ok(reply)) => reply,
            Ok(Err(_canceled)) => {
                return Err(McpError::internal_error(
                    "El frontend cerró el canal de respuesta".to_string(),
                    None,
                ));
            }
            Err(_elapsed) => {
                return Err(McpError::internal_error(
                    "El frontend no respondió en 10 s. ¿Ha aceptado términos y consentimiento?",
                    None,
                ));
            }
        };

        // Convertimos la respuesta del frontend en `CallToolResult`.
        if reply.ok {
            // El frontend devuelve un `serde_json::Value` con el
            // resultado: lo serializamos como texto.
            let text = serde_json::to_string(&reply.payload)
                .unwrap_or_else(|_| "null".to_string());
            Ok(CallToolResult::success(vec![Content::text(text)]))
        } else {
            let msg = reply.payload.get("message")
                .and_then(|m| m.as_str())
                .unwrap_or("Error desconocido del frontend")
                .to_string();
            Err(McpError::internal_error(msg, None))
        }
    }
}

// ── Middleware: comprobar el token Bearer ────────────────────────────

/// Compara el token del header `Authorization: Bearer XXX` con el
/// guardado en el estado global. Si no coincide, devuelve 401.
///
/// El token se lee SIEMPRE del mismo `Arc<Mutex<>>` que
/// `McpState::token`, de modo que regenerarlo deja el viejo inservible
/// sin tener que rearrancar el servidor.
async fn auth_middleware(
    axum::extract::State(state): axum::extract::State<McpHandle>,
    req: Request,
    next: Next,
) -> Result<Response, StatusCode> {
    let header = req.headers()
        .get(axum::http::header::AUTHORIZATION)
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");
    let provided = header.strip_prefix("Bearer ").unwrap_or("");
    let expected = bloquear(&state.token).clone().unwrap_or_default();
    // Comparación en tiempo constante para evitar timing attacks.
    let matches = !expected.is_empty()
        && provided.len() == expected.len()
        && provided.bytes()
            .zip(expected.bytes())
            .fold(0u8, |acc, (a, b)| acc | (a ^ b))
            == 0;
    if !matches {
        return Err(StatusCode::UNAUTHORIZED);
    }
    Ok(next.run(req).await)
}

/// Handle que se clona para cada request: contiene el MISMO `Arc` del
/// token que `McpState`, para que las regeneraciones se vean al
/// instante en el middleware.
#[derive(Clone)]
struct McpHandle {
    token: TokenSlot,
}

// ── Arranque y parada del servidor ──────────────────────────────────

/// Los puertos por debajo de 1024 son del sistema y el 0 elegiría uno
/// al azar: el usuario no sabría dónde conectarse.
fn validar_puerto(port: u16) -> Result<u16, String> {
    if port < 1024 {
        return Err(format!("El puerto debe estar entre 1024 y 65535 (has puesto {port})"));
    }
    Ok(port)
}

/// Arranca el servidor HTTP en `127.0.0.1:port` con el token dado.
///
/// Si ya está activo, para la tarea anterior antes de rearrancar
/// (necesario cuando cambia el puerto). Si el puerto está ocupado,
/// devuelve `Err` SIN tocar el estado y deja `token` y `port` en
/// `None` para que la UI muestre el error y pueda intentarlo de nuevo.
pub async fn start(
    app: &AppHandle<Wry>,
    port: u16,
    token: String,
) -> Result<(), String> {
    let port = validar_puerto(port)?;
    let state = app.state::<McpState>();
    let _turno = state.arranque.lock().await;

    // Si ya había un servidor corriendo, lo paramos y limpiamos el
    // estado. Da igual que el puerto cambie o no: queremos volver a
    // enlazar para que la UI nunca diga "activo" en un puerto que no
    // está realmente escuchando.
    if bloquear(&state.token).is_some() {
        if let Some(handle) = bloquear(&state.task).take() {
            handle.abort();
        }
        *bloquear(&state.token) = None;
        *bloquear(&state.port) = None;
        bloquear(&state.pending).clear();
        // Damos un instante al task anterior para soltar el socket.
        tokio::time::sleep(std::time::Duration::from_millis(20)).await;
    }

    // Probamos a escuchar ANTES de mover el estado a "activo": así, si
    // el puerto está ocupado, devolvemos error y la UI puede mostrarlo
    // en lugar de fingir que todo va bien.
    //
    // Usamos `TcpSocket` (no `TcpListener::bind` directo) para fijar
    // `SO_REUSEADDR`: sin esto, al desactivar y volver a activar el
    // servidor, el puerto puede quedarse en TIME_WAIT durante decenas
    // de segundos y el re-bind falla con EADDRINUSE aunque sea el
    // mismo proceso. Esto es estrictamente local (127.0.0.1) y solo lo
    // usa esta app, así que `SO_REUSEADDR` no abre ninguna superficie
    // de ataque.
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    let listener = match tokio::net::TcpSocket::new_v4() {
        Ok(socket) => {
            if let Err(e) = socket.set_reuseaddr(true) {
                return Err(format!(
                    "No se pudo configurar SO_REUSEADDR en el puerto {port}: {e}"
                ));
            }
            match socket.bind(addr) {
                Ok(_) => match socket.listen(128) {
                    Ok(l) => Ok(l),
                    Err(e) => Err(format!(
                        "No se pudo escuchar en el puerto {port}: {e}"
                    )),
                },
                Err(e) => Err(format!(
                    "El puerto {port} está ocupado o no se puede abrir: {e}"
                )),
            }
        }
        Err(e) => Err(format!("No se pudo crear el socket del puerto {port}: {e}")),
    };
    let listener = match listener {
        Ok(l) => l,
        Err(msg) => {
            // Limpiamos lo que pudiéramos haber movido al rearrancar.
            *bloquear(&state.token) = None;
            *bloquear(&state.port) = None;
            return Err(msg);
        }
    };

    // A partir de aquí el servidor está en marcha. Movemos estado.
    *bloquear(&state.token) = Some(token.clone());
    *bloquear(&state.port) = Some(port);

    let pending = state.pending.clone();
    let app_for_task = app.clone();
    let token_for_task = state.token.clone();

    let handle = tokio::spawn(async move {
        let svc = StreamableHttpService::new(
            move || {
                let pending = pending.clone();
                Ok(PlannerServer::new(app_for_task.clone(), pending))
            },
            LocalSessionManager::default().into(),
            StreamableHttpServerConfig::default(),
        );

        let mcp_handle = McpHandle {
            token: token_for_task,
        };

        let router: Router = Router::new()
            .nest_service("/mcp", svc)
            .layer(middleware::from_fn_with_state(
                mcp_handle.clone(),
                auth_middleware,
            ));

        eprintln!("[mcp] servidor escuchando en http://{addr}/mcp");
        if let Err(e) = axum::serve(listener, router).await {
            eprintln!("[mcp] servidor terminado: {e}");
        }
    });

    *bloquear(&state.task) = Some(handle);
    Ok(())
}

/// Detiene el servidor. Limpia token, puerto y la tarea en background.
pub async fn stop(app: &AppHandle<Wry>) {
    let state = app.state::<McpState>();
    let _turno = state.arranque.lock().await;
    *bloquear(&state.token) = None;
    *bloquear(&state.port) = None;
    if let Some(handle) = bloquear(&state.task).take() {
        handle.abort();
    }
    // Las respuestas pendientes se cancelan al soltar el oneshot.
    bloquear(&state.pending).clear();
}

/// Devuelve el estado actual: (activo, puerto) si lo está.
pub fn status(app: &AppHandle<Wry>) -> (bool, Option<u16>) {
    let state = app.state::<McpState>();
    let active = bloquear(&state.token).is_some();
    let port   = *bloquear(&state.port);
    (active, port)
}

// ── Reply: comando Tauri que el frontend usa para responder ──────────

/// Recibe la respuesta de una herramienta MCP. El frontend la
/// invoca como `invoke('mcp_reply', { id, ok, payload })`. Si el
/// id no está en el mapa, simplemente se ignora.
#[tauri::command]
pub fn mcp_reply(
    app: AppHandle,
    id: String,
    ok: bool,
    payload: serde_json::Value,
) -> Result<(), String> {
    let state = app.state::<McpState>();
    let tx = bloquear(&state.pending).remove(&id);
    match tx {
        Some(tx) => {
            // Si el frontend no escucha ya, `send` falla, pero no
            // es grave: el servidor habrá devuelto un timeout.
            let _ = tx.send(McpReply { id, ok, payload });
            Ok(())
        }
        None => Err(format!("id de respuesta MCP desconocido: {id}")),
    }
}

// ── Almacén del token Bearer ──────────────────────────────────────────
//
// El token se guarda en un fichero (no solo en memoria) para que
// sobreviva a un reinicio de la app: el usuario lo pega en un comando
// `claude mcp add` y su cliente MCP debe seguir funcionando después
// de que la app se cierre y vuelva a abrir.
//
// El fichero vive en el directorio de datos de la app
// (`app.path().app_data_dir()`), que se crea si no existe, y se
// escribe con permisos 0600 (solo el usuario) en Unix.

/// Nombre del fichero donde se guarda el token.
pub const FICHERO_TOKEN: &str = "mcp-token";

/// Bytes de entropía por token (32 bytes → 64 caracteres hex).
const BYTES_TOKEN: usize = 32;

/// Ruta del fichero del token. Crea el directorio de datos de la app
/// si no existe (la primera vez, o tras reinstalar la app).
pub fn ruta_token(app: &AppHandle<Wry>) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| {
        format!("No se pudo localizar el directorio de datos de la app: {e}")
    })?;
    crear_directorio(&dir)?;
    Ok(dir.join(FICHERO_TOKEN))
}

/// Devuelve el token actual. Si no hay ninguno guardado, o el fichero
/// no se puede leer, genera uno nuevo y lo guarda: la app nunca se
/// queda sin token.
pub fn token_actual(app: &AppHandle<Wry>) -> Result<String, String> {
    let ruta = ruta_token(app)?;
    if let Some(token) = leer_token(&ruta) {
        return Ok(token);
    }
    let token = generar_token()?;
    guardar_token(&ruta, &token)?;
    Ok(token)
}

/// Genera un token nuevo, lo guarda (el anterior deja de servir) y lo
/// devuelve.
pub fn token_nuevo(app: &AppHandle<Wry>) -> Result<String, String> {
    let ruta = ruta_token(app)?;
    let token = generar_token()?;
    guardar_token(&ruta, &token)?;
    Ok(token)
}

/// 32 bytes aleatorios con calidad criptográfica → 64 hex en minúsculas.
fn generar_token() -> Result<String, String> {
    let mut bytes = [0u8; BYTES_TOKEN];
    getrandom::fill(&mut bytes)
        .map_err(|e| format!("No se pudo generar un token aleatorio: {e}"))?;
    let mut token = String::with_capacity(BYTES_TOKEN * 2);
    for b in bytes {
        // Escribir en un String nunca falla.
        let _ = write!(token, "{b:02x}");
    }
    Ok(token)
}

/// Lee el token del fichero. Devuelve `None` si no existe, si no se
/// puede leer o si no tiene el formato esperado (64 hex en minúsculas).
fn leer_token(ruta: &Path) -> Option<String> {
    let texto = fs::read_to_string(ruta).ok()?;
    let token = texto.trim();
    let valido = token.len() == BYTES_TOKEN * 2
        && token
            .chars()
            .all(|c| c.is_ascii_digit() || ('a'..='f').contains(&c));
    if valido {
        Some(token.to_string())
    } else {
        None
    }
}

/// Guarda el token en el fichero, con permisos 0600 (solo el usuario).
fn guardar_token(ruta: &Path, token: &str) -> Result<(), String> {
    let mut opciones = fs::OpenOptions::new();
    opciones.write(true).create(true).truncate(true);
    #[cfg(unix)]
    {
        // 0600: el token solo lo puede leer el usuario de la app.
        use std::os::unix::fs::OpenOptionsExt;
        opciones.mode(0o600);
    }
    let mut archivo = opciones.open(ruta).map_err(|e| {
        format!("No se pudo escribir el token en {}: {e}", ruta.display())
    })?;
    archivo.write_all(token.as_bytes()).map_err(|e| {
        format!("No se pudo escribir el token en {}: {e}", ruta.display())
    })?;
    #[cfg(unix)]
    {
        // Si el fichero ya existía, se ajustan los permisos: podrían
        // ser más abiertos de lo que queremos.
        use std::os::unix::fs::PermissionsExt;
        archivo
            .set_permissions(fs::Permissions::from_mode(0o600))
            .map_err(|e| format!("No se pudo proteger el token: {e}"))?;
    }
    Ok(())
}

/// Crea el directorio de datos de la app si no existe (0700 en Unix).
fn crear_directorio(dir: &Path) -> Result<(), String> {
    if dir.is_dir() {
        return Ok(());
    }
    let mut constructor = fs::DirBuilder::new();
    constructor.recursive(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::DirBuilderExt;
        constructor.mode(0o700);
    }
    constructor.create(dir).map_err(|e| {
        format!("No se pudo crear el directorio de datos {}: {e}", dir.display())
    })
}

/// Cambia el token vivo del servidor (si está activo) sin reiniciarlo:
/// tras regenerar el token, el viejo deja de servir al instante.
pub fn set_token(app: &AppHandle<Wry>, token: &str) {
    let state = app.state::<McpState>();
    let mut slot = bloquear(&state.token);
    if slot.is_some() {
        *slot = Some(token.to_string());
    }
}

// ── Comandos Tauri del token ──────────────────────────────────────────

/// Devuelve el token Bearer del servidor MCP. Si todavía no hay uno,
/// la capa nativa lo genera y lo guarda (fichero con permisos 0600 en
/// el directorio de datos de la app). El frontend no lo persiste en el
/// `localStorage`: solo lo muestra para que el usuario lo copie.
#[tauri::command]
pub fn mcp_token(app: AppHandle) -> Result<String, String> {
    token_actual(&app)
}

/// Genera un token nuevo, lo guarda (el anterior deja de servir) y lo
/// devuelve. Si el servidor está en marcha, su token vivo cambia al
/// instante, sin necesidad de reiniciarlo.
#[tauri::command]
pub fn mcp_token_regenerate(app: AppHandle) -> Result<String, String> {
    let token = token_nuevo(&app)?;
    set_token(&app, &token);
    Ok(token)
}

// ── Pruebas ──────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::{Arc, Mutex};

    /// Un mutex envenenado no debe reventar la app.
    ///
    /// Con `panic = "abort"` (perfil release) un pánico aborta el
    /// proceso entero: si el código reventara el lock de un mutex
    /// envenenado, la app moriría. `bloquear` tiene que devolver el
    /// valor igualmente.
    #[test]
    fn bloquear_devuelve_el_valor_de_un_mutex_envenenado() {
        let m = Arc::new(Mutex::new(42));

        // Envenenamos el mutex: un hilo toma el lock y entra en pánico
        // mientras lo tiene. Los tests se compilan con panic=unwind
        // (el perfil de test ignora `panic = "abort"`), así que el hilo
        // muere y el mutex queda envenenado.
        let m2 = Arc::clone(&m);
        let _ = std::thread::spawn(move || {
            let _guarda = m2.lock().unwrap_or_else(|e| e.into_inner());
            panic!("envenenamos el mutex a propósito");
        })
        .join();

        // El mutex está envenenado, pero el valor sigue ahí.
        assert_eq!(*bloquear(&m), 42);
    }

    /// Un puerto por debajo de 1024 es del sistema (o el 0, que elegiría
    /// uno al azar): hay que rechazarlo antes de abrir el socket.
    #[test]
    fn validar_puerto_rechaza_puertos_de_sistema() {
        for port in [0u16, 80, 1023] {
            let err = validar_puerto(port)
                .expect_err("debería rechazar un puerto por debajo de 1024");
            assert!(
                err.contains("entre 1024 y 65535"),
                "el mensaje debería decir el rango permitido, no: {err}"
            );
        }
    }

    /// Un puerto de usuario (1024 o más) se acepta tal cual: el
    /// servidor escucha en el que le pidan.
    #[test]
    fn validar_puerto_acepta_puertos_de_usuario() {
        for port in [1024u16, 41237, 65535] {
            assert_eq!(validar_puerto(port), Ok(port));
        }
    }

    /// Un índice negativo no es la posición de ninguna tarea.
    #[test]
    fn validar_indice_rechaza_un_indice_negativo() {
        assert_eq!(
            validar_indice(Some(-1)),
            Err("El índice no puede ser negativo".to_string())
        );
    }

    /// Un índice dentro de la lista se acepta.
    #[test]
    fn validar_indice_acepta_un_indice_valido() {
        assert_eq!(validar_indice(Some(0)), Ok(()));
        assert_eq!(validar_indice(Some(3)), Ok(()));
    }

    /// Si no viene índice, la referencia va por id: no hay nada que validar.
    #[test]
    fn validar_indice_acepta_un_indice_ausente() {
        assert_eq!(validar_indice(None), Ok(()));
    }

    /// Las vistas que acepta el frontend (`navigate` en api.js): las
    /// cuatro canónicas y los alias heredados que abren Ajustes.
    #[test]
    fn validar_vista_acepta_las_vistas_del_frontend() {
        for vista in [
            "tasks", "week", "allWeeks", "ajustes",
            "settings", "data", "print", "legal", "accessibility",
        ] {
            assert_eq!(validar_vista(vista), Ok(()), "debería aceptar {vista}");
        }
    }

    /// Una vista que el frontend no conoce se rechaza en Rust.
    #[test]
    fn validar_vista_rechaza_una_vista_desconocida() {
        assert_eq!(
            validar_vista("inventada"),
            Err("Vista inválida: 'inventada'".to_string())
        );
    }

    /// Una vista vacía tampoco es una vista.
    #[test]
    fn validar_vista_rechaza_una_vista_vacia() {
        assert_eq!(validar_vista(""), Err("Vista inválida: ''".to_string()));
    }

    /// El spec de una tarea es un objeto JSON.
    #[test]
    fn validar_spec_acepta_un_objeto() {
        let spec = serde_json::json!({ "name": "Tarea" });
        assert_eq!(validar_spec(&spec), Ok(()));
    }

    /// Una lista no es una tarea: se rechaza.
    #[test]
    fn validar_spec_rechaza_un_array() {
        let spec = serde_json::json!([1, 2]);
        assert_eq!(
            validar_spec(&spec),
            Err("La tarea debe ser un objeto".to_string())
        );
    }

    /// Un texto suelto tampoco es una tarea: se rechaza.
    #[test]
    fn validar_spec_rechaza_un_string() {
        let spec = serde_json::json!("Tarea");
        assert_eq!(
            validar_spec(&spec),
            Err("La tarea debe ser un objeto".to_string())
        );
    }

    /// Una respuesta pendiente se borra sola del mapa al soltarla: si
    /// la llamada se cancela o caduca, no queda nada colgando.
    #[test]
    fn entrada_pendiente_se_borra_sola_al_soltarla() {
        let mapa: ReplyMap = Arc::new(Mutex::new(std::collections::HashMap::new()));
        let (tx, _rx) = oneshot::channel::<McpReply>();

        let entrada = EntradaPendiente::nueva(mapa.clone(), "a".to_string(), tx);
        assert!(
            bloquear(&mapa).contains_key("a"),
            "la entrada recién creada debería estar en el mapa"
        );

        drop(entrada);
        assert!(
            bloquear(&mapa).is_empty(),
            "al soltar la entrada el mapa debería quedar vacío"
        );
    }

    /// Al soltar una entrada solo se borra la suya: las demás siguen
    /// esperando su respuesta.
    #[test]
    fn entrada_pendiente_solo_borra_la_suya() {
        let mapa: ReplyMap = Arc::new(Mutex::new(std::collections::HashMap::new()));
        let (tx_a, _rx_a) = oneshot::channel::<McpReply>();
        let (tx_b, _rx_b) = oneshot::channel::<McpReply>();

        let entrada_a = EntradaPendiente::nueva(mapa.clone(), "a".to_string(), tx_a);
        let _entrada_b = EntradaPendiente::nueva(mapa.clone(), "b".to_string(), tx_b);

        drop(entrada_a);

        let ids: Vec<String> = bloquear(&mapa).keys().cloned().collect();
        assert_eq!(ids, vec!["b".to_string()]);
    }

    /// Si la respuesta ya se consumió (`mcp_reply` quitó la entrada del
    /// mapa), soltar la entrada no debe fallar ni dejar nada.
    #[test]
    fn entrada_pendiente_no_falla_si_la_respuesta_ya_se_consumo() {
        let mapa: ReplyMap = Arc::new(Mutex::new(std::collections::HashMap::new()));
        let (tx, _rx) = oneshot::channel::<McpReply>();

        let entrada = EntradaPendiente::nueva(mapa.clone(), "a".to_string(), tx);
        // Como hace `mcp_reply` al responder: quita la entrada del mapa.
        bloquear(&mapa).remove("a");

        drop(entrada);
        assert!(bloquear(&mapa).is_empty());
    }

    /// El camino del plazo vencido (el frontend no contesta) no deja
    /// entradas colgando en el mapa: al salir de la llamada, la entrada
    /// pendiente se borra sola.
    ///
    /// Reproduce lo que hace `call_frontend` sin `AppHandle`: crea la
    /// entrada, espera el plazo y, al salir del bloque, comprueba que
    /// el mapa queda vacío.
    #[tokio::test]
    async fn el_plazo_vencido_deja_el_mapa_sin_entradas() {
        let mapa: ReplyMap = Arc::new(Mutex::new(std::collections::HashMap::new()));
        let (tx, rx) = oneshot::channel::<McpReply>();

        {
            let _entrada = EntradaPendiente::nueva(mapa.clone(), "x".into(), tx);
            // El frontend no responde: el plazo se agota.
            let _ = tokio::time::timeout(std::time::Duration::from_millis(10), rx).await;
        }

        assert!(
            bloquear(&mapa).is_empty(),
            "tras vencer el plazo el mapa no debería quedar con entradas"
        );
    }
}
