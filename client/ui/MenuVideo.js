import videoUrl from "../assets/video/menu_artemis.webm";
import posterUrl from "../assets/video/menu_artemis_poster.jpg";

// Animação da tela inicial: a Artemis segurando o cubo (1920x1080, 16 s, em
// loop, sem som). Fica FORA do canvas, num <video> atrás dele, de propósito: o
// canvas tem 1280x720 e é ampliado com `image-rendering: pixelated` (o jogo é
// pixel art), então um vídeo desenhado pelo Phaser seria reduzido e depois
// ampliado em pixels duros. Aqui o navegador desenha o arquivo original no
// tamanho real da tela; o menu só deixa o canvas transparente por cima.
//
// O <video> é posicionado em cima do canvas a cada quadro (sync), então vale
// também quando o Phaser muda o canvas de lugar (tela cheia).
//
// As outras telas do menu (opções, seleção de capítulos) mostram a MESMA
// animação, desfocada e escurecida (`dim`): é o menu continuando atrás delas,
// e a identidade visual fica uma só.

const DIM_FILTER = "blur(5px) brightness(0.42) saturate(1.15)";

let el = null;

function ensure() {
    if (el) return el;
    el = document.createElement("video");
    el.src = videoUrl;
    el.poster = posterUrl;
    el.muted = true;
    el.loop = true;
    el.playsInline = true;
    el.preload = "auto";
    el.setAttribute("muted", "");
    el.setAttribute("playsinline", "");
    el.setAttribute("aria-hidden", "true");
    Object.assign(el.style, {
        position: "absolute",
        objectFit: "cover",
        pointerEvents: "none",
        zIndex: "0",
        display: "none",
        transition: "filter 260ms ease, transform 260ms ease"
    });
    return el;
}

// Coloca o vídeo atrás do canvas, no mesmo retângulo dele.
export function syncMenuVideo(canvas) {
    if (!el || el.style.display === "none" || !canvas?.parentElement) return;
    const parent = canvas.parentElement;
    if (el.parentElement !== parent) {
        parent.insertBefore(el, canvas);
    }
    if (getComputedStyle(parent).position === "static") {
        parent.style.position = "relative";
    }
    canvas.style.position = "relative";
    canvas.style.zIndex = "1";
    el.style.left = `${canvas.offsetLeft}px`;
    el.style.top = `${canvas.offsetTop}px`;
    el.style.width = `${canvas.offsetWidth}px`;
    el.style.height = `${canvas.offsetHeight}px`;
}

export function showMenuVideo(canvas, { dim = false } = {}) {
    const video = ensure();
    video.style.display = "block";
    setMenuVideoDim(dim);
    syncMenuVideo(canvas);
    video.play()?.catch(() => {});      // sem autoplay: o pôster fica no lugar
}

// Desfoca/escurece (telas por cima do menu) ou volta ao normal. O leve zoom
// esconde a borda que o desfoque apaga.
export function setMenuVideoDim(dim) {
    if (!el) return;
    el.style.filter = dim ? DIM_FILTER : "none";
    el.style.transform = dim ? "scale(1.04)" : "none";
}

export function hideMenuVideo() {
    if (!el) return;
    el.pause();
    el.style.display = "none";
}
