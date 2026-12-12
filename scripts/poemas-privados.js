// scripts/poemas-privados.js
// Páginas privadas de Dai y Yes.
//
// El visitante solo escribe la contraseña. El correo fijo de cada página
// va en el código y no es secreto; Firebase Auth verifica la contraseña
// en su servidor y las reglas de Firestore solo dejan leer la colección
// al usuario de esa página (o a un admin). Los poemas ya no van en el
// HTML: se cargan de Firestore después de iniciar sesión.

import { auth, db, signInWithEmailAndPassword, onAuthStateChanged, signOut,
         collection, getDocs } from "./firestore.js";

function escapar(texto) {
    return String(texto ?? "")
        .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function pdfBlobUrl(base64) {
    const binario = atob(base64);
    const bytes = new Uint8Array(binario.length);
    for (let i = 0; i < binario.length; i++) bytes[i] = binario.charCodeAt(i);
    return URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
}

function pintarPoemas(poemas) {
    const lista = document.getElementById("listaIndice");
    const contenedor = document.getElementById("poemas");
    lista.innerHTML = poemas.map((p) => `
        <li>
            <a href="#${escapar(p.id)}">${escapar(p.tituloIndice || p.titulo)}</a>
            ${p.especialIndice ? '<span class="special">especial</span>' : ""}
            <span class="d">${escapar(p.fechaIndice || "")}</span>
        </li>`).join("");

    contenedor.innerHTML = poemas.map((p) => {
        const meta = (p.fechaArticulo || p.especialArticulo)
            ? `<p class="meta">${p.fechaArticulo ? `<time>${escapar(p.fechaArticulo)}</time>` : ""}${p.especialArticulo ? ' <span class="special">especial</span>' : ""}</p>`
            : "";
        const cuerpo = p.tipo === "pdf"
            ? `<div class="pdf" data-src="${pdfBlobUrl(p.pdfBase64)}"${p.pdfSkip ? ` data-skip="${Number(p.pdfSkip)}"` : ""}>
                    <div class="pdf-bar">
                        <button type="button" class="prev" aria-label="Página anterior">‹</button>
                        <span class="pdf-count"><span class="cur">1</span> de <span class="tot">–</span></span>
                        <button type="button" class="next" aria-label="Página siguiente">›</button>
                    </div>
                    <div class="pdf-stage">
                        <p class="pdf-msg">Cargando PDF…</p>
                        <canvas hidden></canvas>
                    </div>
                </div>`
            : (p.cuerpoHtml || "");
        return `
        <article class="poem" id="${escapar(p.id)}">
            <header class="poem-head">
                <h2>${escapar(p.titulo)}</h2>
                ${meta}
            </header>
            <div class="poem-body">${cuerpo}</div>
        </article>`;
    }).join("");

    if (typeof window.iniciarVisoresPdf === "function") window.iniciarVisoresPdf();
    if (location.hash) {
        document.getElementById(location.hash.slice(1))?.scrollIntoView();
    }
}

export function iniciarPaginaPrivada({ coleccion, correo }) {
    const form = document.getElementById("passForm");
    const input = document.getElementById("passInput");
    const error = document.getElementById("passError");
    const bloqueo = document.getElementById("screenBlock");
    const cerrar = document.getElementById("cerrarSesion");
    let cargando = false;

    function mostrarError(texto) {
        error.textContent = texto;
        error.hidden = !texto;
    }

    async function cargar() {
        if (cargando) return;
        cargando = true;
        try {
            const snap = await getDocs(collection(db, coleccion));
            const poemas = snap.docs
                .map((d) => ({ id: d.id, ...d.data() }))
                .sort((a, b) => (a.orden || 0) - (b.orden || 0));
            if (!poemas.length) throw new Error("sin-poemas");
            pintarPoemas(poemas);
            bloqueo.hidden = true;
            if (cerrar) cerrar.hidden = false;
            mostrarError("");
        } catch (e) {
            console.error(e);
            bloqueo.hidden = false;
            if (e.code === "permission-denied") {
                mostrarError("Esa sesión no tiene acceso. Escribe la contraseña.");
            } else if (e.message === "sin-poemas") {
                mostrarError("Todavía no hay poemas cargados.");
            } else {
                mostrarError("No se pudieron cargar los poemas. Revisa tu conexión e inténtalo de nuevo.");
            }
        } finally {
            cargando = false;
        }
    }

    form.addEventListener("submit", async (ev) => {
        ev.preventDefault();
        mostrarError("");
        try {
            await signInWithEmailAndPassword(auth, correo, input.value);
            input.value = "";
            // onAuthStateChanged carga los poemas.
        } catch (e) {
            console.error(e);
            if (e.code === "auth/too-many-requests") {
                mostrarError("Demasiados intentos. Espera un momento e inténtalo de nuevo.");
            } else if (e.code === "auth/network-request-failed") {
                mostrarError("Sin conexión. Revisa tu internet e inténtalo de nuevo.");
            } else {
                mostrarError("Contraseña incorrecta.");
            }
        }
    });

    document.getElementById("clearBtn")?.addEventListener("click", () => {
        input.value = "";
        mostrarError("");
        input.focus();
    });

    cerrar?.addEventListener("click", async (ev) => {
        ev.preventDefault();
        await signOut(auth);
        location.reload();
    });

    onAuthStateChanged(auth, (user) => {
        if (user) cargar();
        else bloqueo.hidden = false;
    });
}
