# TeamPilot AI

**Del objetivo a la ejecución supervisada.** TeamPilot convierte una meta del equipo en un proyecto revisable, tareas con responsables, actividad auditable y un brief descargable. La navegación de una sola página incluye Inicio, Proyectos, Tareas, Agentes, Documentos, Actividad y Workspace.

## Entregables

- **Repositorio:** el proyecto está en la rama local `main`, pero todavía no tiene un remoto de GitHub configurado. Para publicarlo:
  1. Inicia sesión y crea un repositorio vacío llamado `TeamPilot-AI` con visibilidad **Public**. No marques las opciones para crear README, `.gitignore` ni licencia.
  2. Desde PowerShell, en la carpeta `C:\Users\zamud\Desktop\Proyectos\hackaton`, ejecuta:
     ```powershell
     git remote add origin https://github.com/ELANONIMOGG/TeamPilot-AI.git
     git push -u origin main
     ```
  3. El enlace será `https://github.com/ELANONIMOGG/TeamPilot-AI` una vez que el repositorio y el push existan.
- **Demo en vivo:** [TeamPilot AI en AWS Amplify](https://main.dx8ku7n0loc5n.amplifyapp.com/). El job de publicación de Amplify terminó correctamente; la URL pública se comprobó y muestra la aplicación.
- **Notebook:** abre [TeamPilot_AI_Demo.ipynb](./TeamPilot_AI_Demo.ipynb) con Jupyter o impórtalo en SageMaker Studio para ejecutar el flujo de planificación y revisión humana.

## Arquitectura

```text
Vite SPA (Amplify Hosting)
  ├─ Amazon Cognito: registro, inicio y sesión
  └─ API Gateway HTTP API (JWT)
       ├─ Workspace Lambda ── DynamoDB Workspaces
       ├─ Projects Lambda  ── DynamoDB Projects
       ├─ Tasks Lambda     ── DynamoDB Tasks
       ├─ Activity Lambda  ── DynamoDB Activity
       ├─ Agents Lambda   ── propuesta de plan
       └─ Documents Lambda ── brief Markdown
```

Cada Lambda es un servicio de dominio con permisos IAM limitados a su tabla. El identificador de usuario sale de la identidad JWT validada por API Gateway; el cliente no puede elegir el `userId` usado como partición. Las tablas usan `PAY_PER_REQUEST`. El servicio Agents de esta versión genera planes con reglas deterministas: **no** llama a un modelo de lenguaje ni a servicios de investigación externos. El paso de aprobación humana se conserva antes de guardar el proyecto y sus tareas.

## Ejecutar en modo demo

Requiere Node.js y npm. El modo demo usa adaptadores locales (`localStorage`) y no crea recursos AWS:

```powershell
cd C:\Users\zamud\Desktop\Proyectos\hackaton
npm ci
Copy-Item .env.example .env.local
npm run dev
```

`.env.example` activa `VITE_DEMO_MODE=true`. Abre la URL que imprime Vite y pulsa **Entrar como Miguel**. El modo demo sirve para probar las páginas y acciones, pero no es la arquitectura de producción. Para reiniciar esos datos, borra el almacenamiento del sitio `team-pilot-microservices-demo-v1` desde las herramientas del navegador.

## Desplegar los microservicios

Requiere AWS CLI, AWS SAM CLI y una cuenta AWS configurada. Revisa los precios y permisos de la cuenta antes de desplegar.

```powershell
cd C:\Users\zamud\Desktop\Proyectos\hackaton\backend
npm ci
sam build --template-file template.yaml
sam deploy --guided
```

Al desplegar, incluye en `AllowedOrigins` la URL local (`http://localhost:5173`) y la URL pública de Amplify, separadas por coma. La pila crea Cognito, API Gateway, seis Lambdas y cuatro tablas DynamoDB. Guarda los outputs `ApiUrl`, `CognitoUserPoolId`, `CognitoAppClientId` y `AwsRegion`.

## Desplegar el frontend en Amplify

1. Publica el código en un repositorio GitHub nuevo.
2. En AWS Amplify, crea una app desde ese repositorio. El archivo [`amplify.yml`](./amplify.yml) instala las dependencias y compila Vite.
3. En las variables de entorno de Amplify, establece:
   - `VITE_DEMO_MODE=false`
   - `VITE_API_URL` = output `ApiUrl`
   - `VITE_AWS_REGION` = output `AwsRegion`
   - `VITE_COGNITO_USER_POOL_ID` = output `CognitoUserPoolId`
   - `VITE_COGNITO_CLIENT_ID` = output `CognitoAppClientId`
4. Actualiza `AllowedOrigins` en la pila para permitir exactamente el origen Amplify, y vuelve a desplegar la pila si cambia el dominio.
5. Despliega el frontend y prueba registro, confirmación por correo, inicio de sesión, proyectos, tareas, brief y cierre de sesión desde una ventana privada.

Amplify Hosting sirve la SPA y los servicios backend se despliegan con SAM; son dos despliegues separados. La aplicación está publicada en `us-east-2` y la URL pública indicada arriba está activa. El frontend se publicó mediante un artefacto ZIP; para automatizar próximas versiones, conecta la app Amplify al repositorio GitHub cuando este se publique. La plantilla usa tablas bajo demanda, pero eso **no garantiza** costo cero: Cognito, solicitudes, almacenamiento, transferencia, compilaciones y las condiciones vigentes de Free Tier pueden generar cargos. El costo facturado real no se ha verificado; revisa AWS Billing y configura alertas de presupuesto.

## Botones y apartados

- **Inicio / Proyectos:** navegar, crear planes, abrir, archivar o reactivar proyectos.
- **Tareas:** cambiar filtros, agregar, completar/reabrir y eliminar tareas.
- **Agentes:** iniciar una propuesta y revisar los roles.
- **Documentos:** generar y volver a generar el brief Markdown para descargarlo.
- **Actividad:** revisar el registro de los cambios.
- **Workspace / perfil:** renombrar el espacio, volver a sus ajustes y cerrar sesión.
- Las propuestas quedan pendientes si se cierra el diálogo; pueden reabrirse para aprobar o descartar.

## Requisitos del hackathon

- [ ] Instalar la Amplify skill en AWS Agent Toolkit y guardar evidencia de instalación y uso.
- [x] Desplegar en AWS y verificar la URL pública de Amplify.
- [ ] Publicar el código y README en GitHub y añadir aquí la URL.
- [ ] Grabar un video de menos de 3 minutos usando la app desplegada.
- [x] Preparar el artículo de 500+ palabras de abajo.
- [ ] Aplicar `#workplace-efficiency` en Builder Center.
- [x] Crear este proyecto nuevo para la participación; no se había publicado.

La evidencia de AWS Agent Toolkit y la etiqueta de Builder Center requieren acciones en las cuentas del participante; este repo no afirma haberlas completado.

## Guion de demo (~2:20)

1. **0:00–0:15:** explica el problema de convertir una idea de equipo en responsables y fechas.
2. **0:15–0:35:** enseña las secciones, el proyecto de evento y las tareas.
3. **0:35–1:15:** describe un evento para 100 estudiantes en tres semanas y presenta las propuestas de Manager, Planning y Task.
4. **1:15–1:40:** revisa las tareas; aprueba o descarta para mostrar el control humano.
5. **1:40–2:05:** completa una tarea, añade otra y enseña el avance y el historial.
6. **2:05–2:20:** descarga el brief y muestra la URL pública de Amplify.

El servicio Agents usa reglas deterministas, no un LLM. No presentes el modo demo local como si guardara datos en AWS.

## Artículo (500+ palabras)

### TeamPilot AI: pasar de coordinar a empezar

Los equipos pequeños rara vez se quedan sin ideas. Lo que suele faltar es un camino compartido para convertir una idea en trabajo que alguien pueda empezar. “Organicemos un evento tecnológico para 100 estudiantes en tres semanas” parece una sola meta, pero en realidad incluye reservar un espacio, definir una agenda, coordinar ponentes, abrir registros, difundir la invitación y preparar voluntarios. Si esas decisiones quedan repartidas entre chats y documentos, las personas gastan tiempo reconstruyendo el contexto antes de poder avanzar.

TeamPilot AI reúne ese primer tramo del trabajo en un workspace. La persona responsable describe el objetivo y recibe una propuesta revisable. Manager delimita el resultado y las prioridades; Planning ordena fases y fechas; Task traduce el plan en tareas editables. Documentation prepara un brief Markdown desde los datos del proyecto. Después, el usuario decide: aprobar, descartar, editar tareas o descargar el documento. La actividad queda visible para que la propuesta no sea una caja negra.

La aplicación tiene apartados para Inicio, Proyectos, Tareas, Agentes, Documentos, Actividad y Workspace. Elegí una navegación de una sola página con rutas para que cada apartado tenga un propósito sin obligar al usuario a perder el contexto del equipo. Las acciones principales están conectadas: se puede abrir o archivar un proyecto, crear tareas, completarlas, filtrarlas, revisar el historial, cambiar el nombre del workspace y cerrar sesión. La autenticación de la versión AWS usa Amazon Cognito; API Gateway valida el JWT y deriva solicitudes a Lambdas separadas por dominio. Cada servicio conserva la responsabilidad sobre sus datos en DynamoDB y opera con permisos IAM acotados.

El momento “ajá” fue reconocer que el botón de aprobación no es un detalle visual: es el límite entre sugerir y ejecutar. Si una persona no puede inspeccionar lo que el sistema propone, no puede responsabilizarse de ese plan. Por eso las tareas no se guardan en la versión AWS hasta que la persona aprueba y la actividad permite ver quién aportó al plan. Si se cierra el diálogo de revisión, la propuesta queda disponible para retomarla en vez de desaparecer.

Un tip útil para construir con tiempo limitado fue terminar una ruta de extremo a extremo antes de sumar pantallas: objetivo, propuesta, aprobación, tareas y brief. Para el alojamiento, la [documentación oficial de AWS Amplify Hosting](https://docs.amplify.aws/react/deploy-and-host/amplify-hosting/) explica cómo conectar el repositorio y configurar el despliegue. La plantilla SAM deja el backend expresado como infraestructura en código, lo que facilita revisar los recursos creados y repetir el despliegue. La instalación de Amplify skill en AWS Agent Toolkit debe documentarse por separado con evidencia real del entorno del participante.

También aprendí que llamar “agente” a una tarjeta de interfaz no convierte una regla en inteligencia artificial. El microservicio Agents de este MVP crea propuestas con reglas deterministas; no usa un LLM, no investiga en la web y no envía mensajes. El modo demo local guarda datos en `localStorage` solo para probar interacciones. La versión desplegada separa autenticación en Cognito, API Gateway, Lambdas y tablas DynamoDB. En una versión posterior incorporaría un modelo con herramientas acotadas, observabilidad, reintentos, controles de duplicidad y mejores pruebas de autorización. También mediría el valor real del producto con equipos que organicen eventos.

El costo de operación no se puede presentar como cero garantizado. **La estimación objetivo es $0 mientras el uso permanezca dentro de las cuotas de Free Tier aplicables a la cuenta**, pero no se ha verificado la factura real y podrían aplicarse cargos por Amplify, Cognito, API Gateway, invocaciones Lambda, almacenamiento, transferencia, región o compilaciones. Antes y después del despliegue, el equipo debe consultar AWS Billing, revisar las cuotas de la cuenta y configurar alertas de presupuesto. En esta versión no hay costo de inferencia porque no se invoca ningún modelo. Si se conecta uno después, su uso debe medirse y declararse en la estimación.

TeamPilot importa porque la coordinación es parte del trabajo, no una tarea administrativa separada. El objetivo del MVP es modesto y comprobable: que una persona describa una meta, comprenda qué se propone, conserve la última palabra y salga con próximos pasos compartidos. El siguiente paso es desplegarlo, validar los permisos y observar si ese flujo realmente le ahorra tiempo a un equipo.
