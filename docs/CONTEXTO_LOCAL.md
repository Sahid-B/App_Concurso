# Contexto local, datos de demostración y puntos de apoyo (Santo Domingo de los Tsáchilas)

Fecha de revisión documental: **11 de diciembre de 2026**.  
Regla editorial: este documento separa estrictamente los **datos verificados en fuentes públicas**, los **datos ficticios de demostración** y los **candidatos preliminares de investigación** que **no** han sido contactados ni registrados como participantes.

---

## 1. Sectores locales con fuentes comprobables

El cantón **Santo Domingo** (provincia de Santo Domingo de los Tsáchilas) está organizado administrativamente en **7 parroquias urbanas oficiales**, de acuerdo con la información pública del Gobierno Provincial de Santo Domingo de los Tsáchilas (`gptsachila.gob.ec`), el Consejo Nacional Electoral (`cne.gob.ec`) y el GAD Municipal de Santo Domingo (`gob.ec`):

| Parroquia urbana oficial | Referencia territorial y sectores conocidos | Uso dentro de Huella SD | Fuente comprobable |
| --- | --- | --- | --- |
| **Santo Domingo** | Casco central, zona comercial tradicional, Av. Quito, barrios fundacionales y cooperativas tradicionales (ej. 17 de Diciembre, Indio Colorado, La Asunción) | Zona de consulta «Av. Quito» en el directorio municipal y ejemplos de referencia en reportes | `cne.gob.ec` · `gptsachila.gob.ec` · [Trámite GAD Municipal en Gob.ec](https://www.gob.ec/gadmsd/tramites/programacion-esterilizacion-perros-gatos) |
| **Bombolí** | Faldas del cerro Bombolí, ciudadelas y cooperativas del flanco oriental y sur-este | Sector de prueba en ejemplos comunitarios (`Rocky`) y filtros de búsqueda | `gptsachila.gob.ec` |
| **Río Verde** | Flanco noroccidental y cooperativas de vivienda urbana | Sector de prueba en ejemplos comunitarios (`Nala`) y pruebas de API | `gptsachila.gob.ec` |
| **Abraham Calazacón** | Sector norte y nor-este hacia vía Quinindé / bypass | Referencia urbana válida para pruebas y demostración | `gptsachila.gob.ec` |
| **Chiguilpe** | Sector vía a Quito y zonas vinculadas a comunas y asentamientos del cantón | Referencia urbana válida para pruebas | `gptsachila.gob.ec` |
| **Río Toachi** | Zona sur y ribera del río Toachi hacia la vía a Quevedo | Referencia urbana válida para pruebas | `gptsachila.gob.ec` |
| **Zaracay** | Zona occidental y norte, urbanizaciones y avenidas periféricas | Referencia urbana válida para pruebas | `gptsachila.gob.ec` |

Sectores y barrios específicos utilizados en fichas de demostración o en el directorio verificado:

- **Santa Martha (Coop. Santa Martha, sector 3):** ubicación declarada en el sitio web oficial del Hospital Veterinario Santa Martha (`https://hosvetsantamartha.com/`).
- **Av. Quito:** vía pública consignada en la ficha oficial del trámite municipal en `Gob.ec` para la Dirección de Gestión Ambiental y Fauna Urbana (ex Escuela 9 de Octubre, frente al Palacio de Justicia) y el Centro de Atención Ciudadana (Av. Quito y Tulcán). No se infiere un barrio distinto al indicado por la fuente.
- **Los Rosales:** sector urbano usado únicamente como ejemplo ficticio en la ficha semilla `Luna` (`server/app.mjs`).

---

## 2. Datos ficticios claramente identificados para la demostración

> **AVISO:** Todos los nombres de personas, correos `@example.test`, teléfonos, microchips, mascotas, avistamientos y reportes listados en esta sección son **DATOS FICTICIOS DE DEMOSTRACIÓN**. Las fotografías en `public/images/` son imágenes ilustrativas de Unsplash citadas en `README.md` y **no acreditan la identidad de una mascota real**.

### A. Datos semilla incluidos en modo demostración (`server/app.mjs`)

| Elemento | Valor ficticio en la app | Rol en la demostración | Identificación visible |
| --- | --- | --- | --- |
| Cuenta demo automática | `Familia de prueba` (`demo: true`) | Espacio aislado creado al usar «Probar demo» | Etiqueta «Modo demostración · Datos ficticios» |
| Mascota demo 1 | **Luna** (Perro, Golden retriever, Hembra, Los Rosales, chip `EJEMPLO-001`) | Ficha base en casa con recordatorio de control veterinario | `demo: true` |
| Mascota demo 2 | **Milo** (Gato, Europeo de pelo corto, Macho, Los Rosales, chip `EJEMPLO-002`) | Segunda mascota para mostrar filtrado y edición | `demo: true` |
| Mascota comunidad 1 | **Rocky** (Perro, Mestizo, Macho, **Bombolí**, `lost`, `publishCommunity: true`) | Aviso comunitario de demostración | Insignia «Ejemplo de demostración» |
| Mascota comunidad 2 | **Nala** (Gato, Mestiza, Hembra, **Río Verde**, `lost`, `publishCommunity: true`) | Aviso comunitario de demostración | Insignia «Ejemplo de demostración» |

### B. Conjunto de cuentas y casos ficticios para el guion en vivo

*(Usar una base limpia o cuentas dedicadas con dominio reservado `@example.test`; nunca usar correos o teléfonos reales en la presentación).*

| Papel en la demo | Nombre ficticio | Correo ficticio (`@example.test`) | Contraseña de ensayo | Datos ficticios asociados |
| --- | --- | --- | --- | --- |
| **Dueña / Propietaria** | Ana Demo (ficticia) | `ana.demo@example.test` | `Demo-HuellaSD-2026` | Mascota: **Toby Demo** (Perro, Mestizo, Macho, sector **Bombolí**, nota privada ficticia `Medicación de prueba - no pública`, chip ficticio `SD-EJEMPLO-901`, teléfono ficticio `+593 99 000 0101` con `showPhone: false`). |
| **Visitante / Quien encuentra** | Marco Vecino (sesión privada sin cuenta o cuenta aparte) | `marco.vecino@example.test` | `Demo-HuellaSD-2026` | Avistamiento ficticio: lugar `Parque de Bombolí (referencia ficticia)`, nota `Ejemplo de avistamiento: está tranquilo junto a la banca norte.`, coordenadas opcionales de ejemplo cerca de Santo Domingo (`-0.25305, -79.17536`). Reporte sin QR ficticio en sector `Los Rosales`. |
| **Familiar colaborador (`editor`)** | Carlos Familiar (ficticio) | `carlos.familiar@example.test` | `Demo-HuellaSD-2026` | Recibe acceso `editor` sobre Toby Demo; registra cuidado ficticio `Paseo y agua (ejemplo)` y mensaje en el grupo privado. |
| **Cuidadora temporal (`caregiver`)** | Lucía Cuidadora (ficticia) | `lucia.cuidadora@example.test` | `Demo-HuellaSD-2026` | Recibe acceso `caregiver` con vencimiento dentro de las próximas 48 horas; demuestra pérdida automática de acceso al vencer o revocarse. |

---

## 3. Puntos de apoyo investigados (sin contactar ni registrar como participantes)

### A. Fichas ya incluidas en `server/directory.mjs` (con fuente primaria verificable)

Estas tres entradas aparecen en la pestaña **Red de apoyo -> Directorio** únicamente como referencia informativa con su enlace de procedencia (`updatedAt: 2026-12-11`). Ninguna implica alianza comercial, convenio ni disponibilidad garantizada:

1. **Hospital Veterinario Santa Martha** (`kind: vet`, sector `Santa Martha`)  
   - Dirección publicada: Av. Jacinto Cortéz Jhayya 184, Coop. Santa Martha, sector 3.  
   - Teléfono publicado: `+593963130108`.  
   - Fuente primaria: [https://hosvetsantamartha.com/](https://hosvetsantamartha.com/)  
2. **Dirección de Gestión Ambiental y Fauna Urbana — GAD Municipal de Santo Domingo** (`kind: support`, sector `Av. Quito`)  
   - Ubicación publicada: Av. Quito, ex Escuela 9 de Octubre, frente al Palacio de Justicia (regulada bajo la Ordenanza Municipal E-019-VQM sobre tenencia y convivencia responsable).  
   - Teléfono publicado: `023836320` (la fuente menciona la extensión `4142`).  
   - Fuente primaria: [Trámite GAD Municipal en Gob.ec](https://www.gob.ec/gadmsd/tramites/programacion-esterilizacion-perros-gatos)  
3. **Centro de Atención Ciudadana del Municipio** (`kind: support`, sector `Av. Quito`)  
   - Ubicación publicada: Municipio de Santo Domingo, Av. Quito y Tulcán (recepción de solicitudes y trámites municipales).  
   - Teléfono publicado: `023836320`.  
   - Fuente primaria: [Trámite GAD Municipal en Gob.ec](https://www.gob.ec/gadmsd/tramites/programacion-esterilizacion-perros-gatos)

### B. Candidatos locales investigados de forma preliminar (NO incorporados, NO contactados)

Durante la investigación documental de contexto local se identificaron menciones públicas de otros establecimientos veterinarios en Santo Domingo. **No se han incluido en `server/directory.mjs`, no se ha contactado a sus responsables ni deben mencionarse en la demo como negocios participantes o aliados:**

| Establecimiento identificado en listados públicos | Referencia pública encontrada (pendiente de verificación directa) | Estado actual en Huella SD |
| --- | --- | --- |
| **Clínica Veterinaria Santo Domingo** | Referenciada en listados públicos en Calle Sebastián de Benalcázar 108, Santo Domingo. | **No incluida / no contactada.** |
| **Clínica Veterinaria Bethoven** | Referenciada en listados públicos en Calle Loja (entre Av. Quito y Galápagos), Santo Domingo. | **No incluida / no contactada.** |
| **Clínica Santiago** | Referenciada en listados públicos en Av. Quito y C. de las Oranzonas 118, Santo Domingo. | **No incluida / no contactada.** |

### C. Protocolo obligatorio antes de contactar o incorporar cualquier negocio

Para pasar de investigación preliminar a un punto de apoyo verificado o aliado piloto después del concurso:

1. **Verificar fuente primaria directa:** confirmar dirección vigente, horarios reales y canal de contacto oficial directamente con el establecimiento o entidad.
2. **Consentimiento explícito:** obtener autorización escrita del responsable del negocio antes de mostrar su marca como participante, punto de lectura de placas o colaborador de campaña.
3. **Sin promesas implícitas:** no publicar horarios de emergencia 24 h, recepción de mascotas ni atención gratuita salvo confirmación formal por escrito.
