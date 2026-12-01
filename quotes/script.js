// Substitui o plugin SplitText por uma divisão local de palavras.
function dividirEmPalavras(elemento) {
  const palavras = [];
  const walker = document.createTreeWalker(elemento, NodeFilter.SHOW_TEXT);
  const nos = [];
  while (walker.nextNode()) nos.push(walker.currentNode);
  nos.forEach(no => {
    const texto = no.nodeValue;
    if (!texto || !texto.trim()) return;
    const frag = document.createDocumentFragment();
    // Evita quebra isolada de aspas ou pontuação coladas em spans coloridos.
    if (no.previousSibling && no.previousSibling.nodeType === 1 && !/^\s/.test(texto)) {
      frag.appendChild(document.createTextNode("\u2060"));
    }
    texto.split(/(\s+)/).forEach(parte => {
      if (!parte) return;
      if (/^\s+$/.test(parte)) frag.appendChild(document.createTextNode(" "));
      else {
        const span = document.createElement("span");
        span.className = "palavra-animada";
        span.textContent = parte;
        frag.appendChild(span);
        palavras.push(span);
      }
    });
    if (no.nextSibling && no.nextSibling.nodeType === 1 && !/\s$/.test(texto)) {
      frag.appendChild(document.createTextNode("\u2060"));
    }
    no.parentNode.replaceChild(frag, no);
  });
  return { words: palavras, lines: palavras };
}

let webgl = {};
let tail = {};

function getMaxGridDim() {
  return 250;
}

function configureTexture(tex, markNeedsUpdate = true) {
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  if (markNeedsUpdate) tex.needsUpdate = true;
  return tex;
}

function initVideoElement() {
  const video = document.createElement("video");
  video.muted = true;
  video.defaultMuted = true;
  video.loop = true;
  video.playsInline = true;
  video.controls = false;
  video.preload = "auto";
  video.crossOrigin = "anonymous";
  video.setAttribute("muted", "");
  video.setAttribute("playsinline", "");
  video.setAttribute("webkit-playsinline", "");
  video.setAttribute("disablePictureInPicture", "");
  video.setAttribute("x-webkit-airplay", "deny");
  video.setAttribute("controlsList", "nodownload nofullscreen noremoteplayback");
  // Mantém o vídeo no DOM sem display:none (Safari exige elemento montado para decodificar frames inline).
  video.style.cssText = "position:fixed;left:-10px;top:-10px;width:1px;height:1px;opacity:0.001;pointer-events:none;z-index:-1;";
  video.addEventListener("webkitbeginfullscreen", () => {
    if (typeof video.webkitExitFullscreen === "function") {
      try { video.webkitExitFullscreen(); } catch (_) {}
    }
  });
  document.body.appendChild(video);

  webgl.videoEl = video;
  webgl.videoTexture = configureTexture(new THREE.VideoTexture(video), false);
}

function loadImageTexture(url) {
  if (!webgl.imageCache) webgl.imageCache = new Map();
  if (webgl.imageCache.has(url)) return webgl.imageCache.get(url);

  const promise = new Promise((resolve, reject) => {
    webgl.loader.load(
      url,
      tex => resolve(configureTexture(tex)),
      undefined,
      err => {
        webgl.imageCache.delete(url);
        reject(err);
      }
    );
  });

  webgl.imageCache.set(url, promise);
  return promise;
}

function preloadAhead(startIndex) {
  if (!webgl.texturesOptions) return;
  const total = webgl.texturesOptions.length;
  for (let step = 0; step < 3; step++) {
    const item = webgl.texturesOptions[(startIndex + step) % total];
    if (item && item.texture === "image" && item.url) {
      loadImageTexture(item.url).catch(() => {});
    }
  }
}

(function initThree() {
  try {
    webgl.container = document.getElementById("canvas_container");
    webgl.quoteText = document.querySelector(".quoteText");
    webgl.text = document.querySelector(".text");

    webgl.scene = new THREE.Scene();
    webgl.camera = new THREE.PerspectiveCamera(50, webgl.container.clientWidth / webgl.container.clientHeight, 0.1, 10000);
    webgl.camera.position.z = 180;
    webgl.renderer = new THREE.WebGLRenderer({ alpha: true, powerPreference: "high-performance" });
    webgl.renderer.setSize(webgl.container.clientWidth, webgl.container.clientHeight);
    webgl.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    webgl.container.appendChild(webgl.renderer.domElement);

    webgl.renderer.domElement.addEventListener("webglcontextlost", e => {
      e.preventDefault();
    }, false);

    webgl.loader = new THREE.TextureLoader();
    webgl.loader.setCrossOrigin("anonymous");
    webgl.clock = new THREE.Clock(true);
    webgl.imageCache = new Map();

    webgl.textureIndex = 1;
    webgl.threshold = 30;
    webgl.lastClick = 0;
    webgl.transitionId = 0;
    webgl.isVideoActive = false;
    webgl.currentBaseSize = 1.5;
    webgl.ready = false;
    tail.on = false;

    initVideoElement();

    webgl.texturesOptions = [
      { index: 0, texture: "image", url: "https://i.imgur.com/hDB2Egy.jpg", quote: "“As coisas nem sempre são <span style=\"color:#666666\">#000000</span> e <em>#FFFFFF</em>.”", threshold: 20, random: 4.0, depth: 30.0, size: 1.7, square: 0, focusX: 0.50 },
      { index: 1, texture: "image", url: "https://i.ibb.co/WnbfKGk/2.jpg", quote: "“Talvez você precise conhecer a <span style=\"color:#f4852a\">escuridão</span> antes de conseguir apreciar a luz.”", threshold: 60, random: 2.0, depth: 4.0, size: 1.5, square: 0, focusX: 0.50, mobileZoom: 1.85 },
      { index: 2, texture: "image", url: "https://i.ibb.co/4RWFQtT/3.jpg", quote: "“Algumas pessoas nunca ficam <span style=\"color:#3ac5f8\">loucas.</span> Que vidas realmente horríveis elas devem ter.”", threshold: 10, random: 1.0, depth: 2.0, size: 1.2, square: 0, focusX: 0.72, mobileZoom: 1.95 },
      { index: 3, texture: "video", url: "https://i.imgur.com/FyHLAY8.mp4", quote: "“Quando você para de correr atrás, <span style=\"color:#a87171; font-style: italic;\">começam a notar.</span>”", threshold: 100, random: 2.0, depth: 2.0, maxDepth: 60, size: 1.5, square: 0, focusX: 0.50 },
      { index: 4, texture: "image", url: "https://i.ibb.co/RjjfRYn/4.jpg", quote: "“Preso à realidade, <span style=\"color:#f81b1b\">liberto pela imaginação</span>.”", threshold: 80, random: 1.0, depth: 4.0, maxDepth: 120, size: 1.5, square: 0, focusX: 0.50, mobileZoom: 1.85 },
      { index: 5, texture: "image", url: "https://i.ibb.co/wzXGCjc/5.jpg", quote: "Um dia eu vou <span style=\"color:#c89c5b\">partir</span> para bem longe!", threshold: 30, random: 2.0, depth: 4.0, size: 1.5, square: 0, focusX: 0.68, mobileZoom: 1.95 },
      { index: 6, texture: "image", url: "https://i.ibb.co/CvFkkt5/6.jpg", quote: "Esta é a <span style=\"color:#f14646\">Lucy</span>, mas perdi alguns dos melhores pixels dela.", threshold: 30, random: 2.0, depth: 3.0, size: 1.0, square: 1, focusX: 0.46, mobileZoom: 1.90 },
      { index: 7, texture: "image", url: "https://i.ibb.co/dMyyJRf/7.jpg", quote: "Alguns <span style=\"color:#e7aa27\">pixels</span> são bons e outros são ruins!", threshold: 60, random: 0.8, depth: 4.0, size: 0.6, square: 1, focusX: 0.48, mobileZoom: 1.85 },
      { index: 8, texture: "image", url: "https://i.ibb.co/0B8zcfx/8.jpg", quote: "“É difícil abrir mão do açúcar em um mundo cheio de <span style=\"color:#f4852a\">pirulitos.</span>”", threshold: 20, random: 2.0, depth: 4.0, size: 1.5, square: 0, focusX: 0.52, mobileZoom: 1.90 },
      { index: 9, texture: "image", url: "https://i.ibb.co/0FJ11K8/9.jpg", quote: "Às vezes finjo ser <span style=\"color:#C32B59\">normal</span>. Mas isso fica entediante.", threshold: 20, random: 2.0, depth: 8.0, size: 1.5, square: 0, a2: true, focusX: 0.50, mobileZoom: 1.90 },
      { index: 10, texture: "image", url: "https://i.ibb.co/m0623ht/10.jpg", quote: "<span style=\"color:#eeb9b9\">Anjos,</span> duendes, <span style=\"color:#e89191\">pó de fada</span> <span style=\"color:#e76e6e\">espalhando amor</span> e <span style=\"color:#e33131\">vivendo o desejo</span>.", threshold: 30, random: 2.0, depth: 30.0, maxDepth: 100, size: 1.5, square: 0, a3: true, a4: true, stagger: 0.3, focusX: 0.47, mobileZoom: 2.00 },
      { index: 11, texture: "image", url: "https://i.ibb.co/NZG7sTH/11.jpg", quote: "Você está vendo algum Teletubbie? <span style=\"font-style: italic; color:#f91a1a\">— Eu vi.</span>", threshold: 60, random: 2.0, depth: 2.0, maxDepth: 80, size: 1.5, square: 0, color: "transparent", stagger: 1, focusX: 0.55, mobileZoom: 1.90 },
      { index: 12, texture: "image", url: "https://i.ibb.co/n0mP4YD/12.jpg", quote: "“Meu amigo imaginário diz que eu preciso de um <span style=\"color:#f3ee62\">terapeuta.</span>”", threshold: 60, random: 2.0, depth: 4.0, maxDepth: 60, size: 1.5, square: 0, focusX: 0.50, mobileZoom: 1.90 },
      { index: 13, texture: "video", url: "https://i.imgur.com/8v7cwEB.mp4", quote: "“Algumas pessoas de quem eu <span style=\"color:#f91a1a\">gosto</span> e outras de quem não gosto.” <span style=\"font-style: italic; font-size: 0.85em; color:#f77e7e\">Covid-19</span>", threshold: 60, random: 2.0, depth: 15.0, maxDepth: 120, size: 2.0, square: 0, stagger: 1, focusX: 0.50 },
      { index: 14, texture: "image", url: "https://i.ibb.co/DktpY1G/13.jpg", quote: "“O caos também faz parte do plano.”", threshold: 20, random: 2.0, depth: 4.0, maxDepth: 180, size: 1.5, square: 0, focusX: 0.52 },
      { index: 15, texture: "image", url: "https://i.ibb.co/YhD5x95/14.jpg", quote: "Quando a vida ficar difícil, mergulhe de cabeça na <span style=\"color:#b3be1e\">criatividade!</span>", threshold: 0, random: 2.0, depth: 3.0, maxDepth: 100, size: 1.5, square: 0, a5: true, focusX: 0.50, mobileZoom: 1.20 },
      { index: 16, texture: "video", url: "https://i.imgur.com/CltKjqc.mp4", quote: "e solte a imaginação!", threshold: 100, random: 4.0, depth: 20.0, maxDepth: 100, size: 1.5, square: 0, a4: true, focusX: 0.50 },
      { index: 17, texture: "image", url: "https://i.ibb.co/99kssL1/15.jpg", quote: "“No começo, não havia <span style=\"color:#f17946\">nada</span>.”", threshold: 60, random: 2.0, depth: 40.0, maxDepth: -100, size: 1.5, square: 0, a6: true, focusX: 0.58, mobileZoom: 1.90 },
      { index: 18, texture: "video", url: "https://i.imgur.com/xFaOgpw.mp4", quote: "...então tudo <span style=\"color:#259be9\">explodiu</span>.", threshold: 30, random: 2.0, depth: 20.0, maxDepth: 80, size: 1.5, square: 0, focusX: 0.50 },
      { index: 19, texture: "video", url: "https://i.imgur.com/FOnGfth.mp4", quote: "“A vida é sobre usar a caixa inteira de lápis de cor.”", threshold: 30, random: 2.0, depth: 30.0, maxDepth: 100, size: 1.5, square: 0, a8: true, focusX: 0.50 },
      { index: 20, texture: "video", url: "https://i.imgur.com/RxoPTCO.mp4", quote: "“É maravilhoso estar <span style=\"color:#fac370\">vivo</span>.”", threshold: 100, random: 2.0, depth: 10.0, size: 1.5, square: 0, focusX: 0.50 },
      { index: 21, texture: "image", url: "https://i.ibb.co/FX4bL6Z/16.jpg", quote: "“<span style=\"color:#979f28\">Viva</span> como se não houvesse amanhã!”", threshold: 30, random: 1.0, depth: 4.0, size: 1.5, square: 0, focusX: 0.50, mobileZoom: 1.85 },
      { index: 22, texture: "video", url: "https://i.imgur.com/0mT1FdC.mp4", quote: "Se não for agora, <span style=\"font-style: italic; color:#3bbbd8\">então quando?</span>", threshold: 30, random: 2.0, depth: 30.0, maxDepth: -50, size: 1.5, square: 0, focusX: 0.50 },
      { index: 23, texture: "image", url: "https://i.ibb.co/KNv9Sk0/17.jpg", quote: "“De que adianta viver se você não tentar algumas <span style=\"color:#f2f637\">coisas</span>?”", threshold: 30, random: 2.0, depth: 4.0, size: 1.5, square: 0, focusX: 0.50, mobileZoom: 1.65 },
      { index: 24, texture: "image", url: "https://i.ibb.co/26jn4mf/18.jpg", quote: "“Eu <span style=\"color:#ea1f66\">sempre</span> pego dois!”", threshold: 10, random: 2.0, depth: 4.0, size: 1.5, square: 0, focusX: 0.50, mobileZoom: 1.85 },
      { index: 25, texture: "image", url: "https://i.ibb.co/BGhZSPY/19.jpg", quote: "“Minha mente é um lugar incrível. Pena que nem eu tenho acesso a tudo.”", threshold: 20, random: 2.0, depth: 4.0, size: 1.5, square: 0, a1: true, focusX: 0.46, mobileZoom: 1.80 },
      { index: 26, texture: "image", url: "https://i.ibb.co/khHC166/20.jpg", quote: "“Alguns caminhos bonitos não podem ser <span style=\"color:#D873EE\">descobertos</span> sem se <span style=\"color:#1BACBF\">perder.</span>”", threshold: 20, random: 2.0, depth: 4.0, maxDepth: 150, size: 1.5, square: 0, a10: true, focusX: 0.56, mobileZoom: 1.90 },
      { index: 27, texture: "video", url: "https://i.imgur.com/Bm7WdGD.mp4", quote: "“Na teoria, tudo funciona. Na prática, precisamos de mais um café.”", threshold: 30, random: 2.0, depth: 15.0, maxDepth: 50, size: 1.5, square: 0, a6: true, focusX: 0.50 },
      { index: 28, texture: "video", url: "https://i.imgur.com/eC1nmy0.mp4", quote: "“Minha imaginação não tem limites. Meu tempo, infelizmente, tem.”", threshold: 60, random: 2.0, depth: 18.0, size: 1.5, square: 0, a9: true, focusX: 0.50 },
      { index: 29, texture: "video", url: "https://i.imgur.com/N0XnaNd.mp4", quote: "“Falar é fácil. Mostre a <span style=\"color:#f1ee46\">mágica!</span>”", threshold: 150, random: 2.0, depth: 20.0, maxDepth: 70, bg: "#000", size: 1.5, square: 0, focusX: 0.50 },
      { index: 30, texture: "image", url: "https://i.ibb.co/Z8jb7zk/21.jpg", quote: "“As ações falam <span style=\"color:#ea1f66\">mais alto</span> que as palavras!”", threshold: 60, random: 2.0, depth: 4.0, size: 1.5, square: 0, a4: true, a1: true, focusX: 0.56, mobileZoom: 1.85 },
      { index: 31, texture: "video", url: "https://i.imgur.com/uxaxWKi.mp4", quote: "“<span style=\"color:#f6a62c\">Criatividade</span> é saber esconder suas <span style=\"color:#f6a62c\">fontes</span>.”", threshold: 100, random: 2.0, depth: 10.0, maxDepth: 60, size: 1.5, square: 0, a1: true, focusX: 0.50 },
      { index: 32, texture: "video", url: "https://i.imgur.com/ijKZXbr.mp4", quote: "“Plante seu próprio jardim e decore sua própria <span style=\"color:#f91a1a\">alma</span>.”", threshold: 160, random: 2.0, depth: 3.0, size: 1.5, square: 0, focusX: 0.50 },
      { index: 33, texture: "video", url: "https://i.imgur.com/Cw3BCnG.mp4", quote: "O fim não é o <span style=\"color:#f4e25d\">fim</span> se eu criar um ciclo!", threshold: 60, random: 2.0, depth: 5.0, maxDepth: 40.0, size: 1.5, square: 0, focusX: 0.50 },
    ];

    const firstUrl = webgl.texturesOptions[0].url;
    loadImageTexture(firstUrl)
      .then(tex => {
        webgl.texture = tex;
        setup();
        preloadAhead(1);
      })
      .catch(err => {
        console.warn("Não foi possível carregar a textura inicial:", err);
        webgl.texture = configureTexture(new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, THREE.RGBAFormat));
        setup();
        preloadAhead(1);
      });

    document.getElementById("wrapper").addEventListener("click", changeTexture, false);
  } catch (erro) {
    console.error("Não foi possível iniciar a experiência 3D:", erro);
    const aviso = document.getElementById("erro-webgl");
    if (aviso) aviso.hidden = false;
  }
})();


function setup() {
  webgl.currentOpt = webgl.texturesOptions[0];
  webgl.currentBaseSize = webgl.currentOpt.size;

  initAmbientBackdrop();
  initParticles();
  initTail();
  initRaycaster();

  const initialThreshold = webgl.texturesOptions[0].threshold;
  applyImageParticles(webgl.texture, initialThreshold);

  window.addEventListener("resize", () => {
    clearTimeout(webgl.timeout_Debounce);
    webgl.timeout_Debounce = setTimeout(resize, 50);
  });
  resize();

  webgl.scene.add(webgl.ambientMesh);
  webgl.scene.add(webgl.particlesMesh);
  webgl.ready = true;

  webgl.firstAnimation1 = gsap.to(webgl.particlesMesh.rotation, 30, { z: 2, repeat: -1, yoyo: true });
  webgl.firstAnimation2 = gsap.fromTo(webgl.particlesMesh.material.uniforms.uDepth, 2, { value: 30 }, { value: 45.0, ease: "elastic.in(1, 0.3)", delay: 2 });

  webgl.timeoutClickInfo = window.setTimeout(() => {
    if (webgl.textureIndex === 1) gsap.to(document.querySelector(".clickInfo"), 1.5, { top: 0, ease: "power4.out" });
  }, 4000);

  animate();
}


function createBaseParticleGeometry() {
  const geom = new THREE.InstancedBufferGeometry();

  const positions = new THREE.BufferAttribute(new Float32Array(4 * 3), 3);
  positions.setXYZ(0, -0.5, 0.5, 0.0);
  positions.setXYZ(1, 0.5, 0.5, 0.0);
  positions.setXYZ(2, -0.5, -0.5, 0.0);
  positions.setXYZ(3, 0.5, -0.5, 0.0);
  geom.setAttribute("position", positions);

  const uvs = new THREE.BufferAttribute(new Float32Array(4 * 2), 2);
  uvs.setXY(0, 0.0, 0.0);
  uvs.setXY(1, 1.0, 0.0);
  uvs.setXY(2, 0.0, 1.0);
  uvs.setXY(3, 1.0, 1.0);
  geom.setAttribute("uv", uvs);

  geom.setIndex(new THREE.BufferAttribute(new Uint16Array([0, 2, 1, 2, 3, 1]), 1));
  return geom;
}


function setParticleBuffers(gridW, gridH, filterFn) {
  const total = gridW * gridH;
  const visibleIndices = [];

  for (let i = 0; i < total; i++) {
    if (filterFn && !filterFn(i)) continue;
    visibleIndices.push(i);
  }

  // Fallback se o threshold filtrar quase tudo (evita fundo preto/vazio).
  if (visibleIndices.length < Math.max(50, total * 0.03) && filterFn) {
    visibleIndices.length = 0;
    for (let i = 0; i < total; i++) visibleIndices.push(i);
  }

  const count = visibleIndices.length;
  const offsets = new Float32Array(count * 3);
  const indices = new Float32Array(count);
  const angles = new Float32Array(count);

  for (let j = 0; j < count; j++) {
    const idx = visibleIndices[j];
    offsets[j * 3 + 0] = idx % gridW;
    offsets[j * 3 + 1] = Math.floor(idx / gridW);
    offsets[j * 3 + 2] = 0;
    indices[j] = idx;
    angles[j] = Math.random() * Math.PI;
  }

  webgl.width = gridW;
  webgl.height = gridH;
  webgl.totalPoints = total;
  webgl.visiblePoints = count;

  // Cria uma nova InstancedBufferGeometry a cada troca para evitar que o Three.js r128
  // limite o render ao _maxInstanceCount do primeiro slide (que cortava metade da imagem/vídeo).
  const newGeometry = createBaseParticleGeometry();
  newGeometry.setAttribute("offset", new THREE.InstancedBufferAttribute(offsets, 3, false));
  newGeometry.setAttribute("angle", new THREE.InstancedBufferAttribute(angles, 1, false));
  newGeometry.setAttribute("pindex", new THREE.InstancedBufferAttribute(indices, 1, false));
  newGeometry.instanceCount = count;

  const oldGeometry = webgl.geometryParticles;
  webgl.geometryParticles = newGeometry;
  webgl.particlesMesh.geometry = newGeometry;
  if (oldGeometry) oldGeometry.dispose();

  webgl.particlesMesh.material.uniforms.uTextureSize.value.set(gridW, gridH);
  updateMeshScale();
}


function setActiveTexture(tex) {
  webgl.texture = tex;
  if (webgl.particlesMesh) {
    webgl.particlesMesh.material.uniforms.uTexture.value = tex;
  }
  if (webgl.ambientMesh) {
    webgl.ambientMesh.material.uniforms.uTexture.value = tex;
  }
}


function applyImageParticles(tex, threshold) {
  const img = tex && tex.image;
  const maxDim = getMaxGridDim();
  const natW = (img && (img.naturalWidth || img.width)) || maxDim;
  const natH = (img && (img.naturalHeight || img.height)) || Math.round(maxDim * 0.6);

  const ratio = Math.min(1, maxDim / Math.max(natW, natH));
  const gridW = Math.max(16, Math.round(natW * ratio));
  const gridH = Math.max(16, Math.round(natH * ratio));

  let data = null;
  if (img && natW > 0 && natH > 0) {
    try {
      const canvas = document.createElement("canvas");
      const ctx = canvas.getContext("2d");
      canvas.width = gridW;
      canvas.height = gridH;
      ctx.scale(1, -1);
      ctx.drawImage(img, 0, 0, gridW, -gridH);
      data = ctx.getImageData(0, 0, gridW, gridH).data;
    } catch (err) {
      // Se o navegador bloquear getImageData por CORS, renderiza a grade completa sem falhar.
      data = null;
    }
  }

  setActiveTexture(tex);

  if (data) {
    setParticleBuffers(gridW, gridH, i => data[i * 4] > threshold);
  } else {
    setParticleBuffers(gridW, gridH, null);
  }
}


function applyVideoParticles(videoW, videoH) {
  const maxDim = getMaxGridDim();
  const w = videoW > 0 ? videoW : 250;
  const h = videoH > 0 ? videoH : 145;
  const ratio = Math.min(1, maxDim / Math.max(w, h));
  const gridW = Math.max(32, Math.round(w * ratio));
  const gridH = Math.max(32, Math.round(h * ratio));

  setActiveTexture(webgl.videoTexture);
  if (webgl.videoEl && webgl.videoEl.readyState >= webgl.videoEl.HAVE_CURRENT_DATA) {
    webgl.videoTexture.needsUpdate = true;
  }
  setParticleBuffers(gridW, gridH, null);
}


function initAmbientBackdrop() {
  const geom = new THREE.PlaneGeometry(1, 1);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTexture: { value: webgl.texture },
      uTime: { value: 0 },
      uFocalScaleX: { value: 1.0 },
      uFocalOffsetX: { value: 0.5 },
      uCenterBand: { value: 0.5 },
    },
    vertexShader: ambientVertexShader(),
    fragmentShader: ambientFragmentShader(),
    depthTest: false,
    depthWrite: false,
    transparent: true,
  });
  webgl.ambientMesh = new THREE.Mesh(geom, mat);
  webgl.ambientMesh.position.z = -25;
  webgl.ambientMesh.renderOrder = -1;
  webgl.ambientMesh.frustumCulled = false;
  webgl.ambientMesh.visible = false;
}


function initParticles() {
  webgl.geometryParticles = createBaseParticleGeometry();

  const uniforms = {
    uTime: { value: 0 },
    uRandom: { value: 3.0 },
    uDepth: { value: 30.0 },
    uSize: { value: 1.5 },
    uTextureSize: { value: new THREE.Vector2(250, 145) },
    uTexture: { value: webgl.texture },
    uTouch: { value: null },
    uAlphaCircle: { value: 0.0 },
    uAlphaSquare: { value: 1.0 },
    uCircleORsquare: { value: 0.0 },
    uEdgeFeather: { value: 0.0 },
  };

  const materialParticles = new THREE.RawShaderMaterial({
    uniforms: uniforms,
    vertexShader: vertexShader(),
    fragmentShader: fragmentShader(),
    depthTest: false,
    depthWrite: false,
    transparent: true,
  });
  webgl.particlesMesh = new THREE.Mesh(webgl.geometryParticles, materialParticles);
  webgl.particlesMesh.renderOrder = 1;
  webgl.particlesMesh.frustumCulled = false;
}


function initTail() {
  tail.array = [];
  tail.size = 80;
  tail.maxAge = 70;
  tail.radius = 0.08;
  tail.red = 255;
  tail.canvas = document.createElement("canvas");
  tail.canvas.width = tail.canvas.height = tail.size;
  tail.ctx = tail.canvas.getContext("2d");
  tail.ctx.fillStyle = "black";
  tail.ctx.fillRect(0, 0, tail.canvas.width, tail.canvas.height);
  tail.texture = configureTexture(new THREE.Texture(tail.canvas));
  webgl.particlesMesh.material.uniforms.uTouch.value = tail.texture;
}


function initRaycaster() {
  const geometryPlate = new THREE.PlaneGeometry(1, 1, 1, 1);
  const materialPlate = new THREE.MeshBasicMaterial({ color: 0xFFFFFF, wireframe: true, depthTest: false });
  materialPlate.visible = false;
  webgl.hoverPlate = new THREE.Mesh(geometryPlate, materialPlate);
  webgl.scene.add(webgl.hoverPlate);
  webgl.raycaster = new THREE.Raycaster();
  webgl.mouse = new THREE.Vector2(0, 0);
  window.addEventListener("mousemove", onPointerMove, false);
  window.addEventListener("touchmove", onTouchMove, { passive: true });
}


function updatePointer(clientX, clientY) {
  if (!webgl.renderer || !webgl.particlesMesh) return;
  const dom = webgl.renderer.domElement;
  webgl.mouse.x = (clientX / dom.clientWidth) * 2 - 1;
  webgl.mouse.y = -(clientY / dom.clientHeight) * 2 + 1;
  webgl.raycaster.setFromCamera(webgl.mouse, webgl.camera);
  const intersects = webgl.raycaster.intersectObjects([webgl.hoverPlate]);
  webgl.particlesMesh.rotation.y = webgl.mouse.x / 8;
  webgl.particlesMesh.rotation.x = -webgl.mouse.y / 8;
  if (intersects[0] && tail.on) buildTail(intersects[0].uv);
}

function onPointerMove(event) {
  updatePointer(event.clientX, event.clientY);
}

function onTouchMove(event) {
  if (event.touches && event.touches.length > 0) {
    updatePointer(event.touches[0].clientX, event.touches[0].clientY);
  }
}


function buildTail(uv) {
  let force = 0;
  const last = tail.array[tail.array.length - 1];
  if (last) {
    const dx = last.x - uv.x;
    const dy = last.y - uv.y;
    const dd = dx * dx + dy * dy;
    force = Math.min(dd * 10000, 1);
  }
  tail.array.push({ x: uv.x, y: uv.y, age: 0, force });
}


function changeTexture(e) {
  if (!webgl.ready) return;
  if (e && e.target && e.target.closest && e.target.closest("#fullscr")) return;

  if (Date.now() - webgl.lastClick < 600) return;
  webgl.lastClick = Date.now();

  const transitionId = ++webgl.transitionId;

  if (webgl.texturaAnimation0) webgl.texturaAnimation0.kill();
  if (webgl.texturaAnimation1) webgl.texturaAnimation1.kill();
  if (webgl.texturaAnimation2) webgl.texturaAnimation2.kill();
  if (webgl.texturaAnimation5) webgl.texturaAnimation5.kill();
  if (webgl.delayedSwapCall) webgl.delayedSwapCall.kill();
  if (webgl.quoteTimeline) webgl.quoteTimeline.kill();
  gsap.killTweensOf(webgl.quoteText);
  gsap.killTweensOf(webgl.text);
  gsap.killTweensOf(".palavra-animada");
  webgl.particlesMesh.rotation.z = 0.0;
  webgl.particlesMesh.position.z = 0.0;

  const currentIdx = webgl.textureIndex;
  const opt = webgl.texturesOptions[currentIdx];

  if (currentIdx === 1) {
    if (webgl.firstAnimation1) webgl.firstAnimation1.kill(null, "z");
    if (webgl.firstAnimation2) webgl.firstAnimation2.kill();
    gsap.fromTo(webgl.particlesMesh.rotation, 0.3, { z: 0.5 }, { z: 0 });
    clearTimeout(webgl.timeoutClickInfo);
    gsap.to(document.querySelector(".clickInfo"), 1, { top: -80, ease: "power4.out" }, 0);
  }

  tail.on = true;
  webgl.currentOpt = opt;
  webgl.currentBaseSize = opt.size;

  const uniforms = webgl.particlesMesh.material.uniforms;
  uniforms.uRandom.value = opt.random;
  uniforms.uDepth.value = opt.depth;
  uniforms.uCircleORsquare.value = opt.square;

  if (opt.texture === "video") {
    webgl.isVideoActive = true;
    const video = webgl.videoEl;

    // Remove listener anterior caso o usuário avance rápido entre vídeos.
    if (webgl.onVideoReady) {
      video.removeEventListener("loadeddata", webgl.onVideoReady);
      video.removeEventListener("canplay", webgl.onVideoReady);
    }

    video.loop = !opt.a8;
    video.muted = true;
    video.playsInline = true;

    webgl.onVideoReady = () => {
      video.removeEventListener("loadeddata", webgl.onVideoReady);
      video.removeEventListener("canplay", webgl.onVideoReady);
      if (webgl.transitionId !== transitionId) return;
      applyVideoParticles(video.videoWidth, video.videoHeight);
      if (video.paused) {
        const p = video.play();
        if (p && typeof p.catch === "function") p.catch(() => {});
      }
      webgl.videoTexture.needsUpdate = true;
    };

    if (video.getAttribute("data-src") !== opt.url) {
      // Limpa o frame anterior sem enviar vídeo vazio para texImage2D antes do primeiro frame decodificar.
      if (!webgl.blankTexture) {
        webgl.blankTexture = configureTexture(new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, THREE.RGBAFormat));
      }
      setActiveTexture(webgl.blankTexture);
      video.addEventListener("loadeddata", webgl.onVideoReady, { once: true });
      video.addEventListener("canplay", webgl.onVideoReady, { once: true });
      video.setAttribute("data-src", opt.url);
      video.src = opt.url;
      video.load();
    } else if (video.readyState >= video.HAVE_CURRENT_DATA) {
      try { video.currentTime = 0; } catch (_) {}
      applyVideoParticles(video.videoWidth, video.videoHeight);
    } else {
      video.addEventListener("loadeddata", webgl.onVideoReady, { once: true });
      video.addEventListener("canplay", webgl.onVideoReady, { once: true });
    }

    // Chamado sincronamente dentro do evento de clique para o Safari/mobile liberar autoplay inline.
    const playPromise = video.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {});
    }
  } else {
    webgl.isVideoActive = false;
    if (webgl.videoEl && !webgl.videoEl.paused) {
      webgl.videoEl.pause();
    }

    loadImageTexture(opt.url)
      .then(tex => {
        if (webgl.transitionId !== transitionId) return;
        applyImageParticles(tex, opt.threshold);
      })
      .catch(err => {
        console.warn("Falha ao carregar textura de imagem:", opt.url, err);
      });
  }

  webgl.textureIndex = (currentIdx + 1) % webgl.texturesOptions.length;
  preloadAhead(webgl.textureIndex);

  const maxDepth = opt.maxDepth != null ? opt.maxDepth : 30;
  const stagger = opt.stagger != null ? opt.stagger : 0.3;

  const tl = gsap.timeline();
  webgl.quoteTimeline = tl;
  tl.fromTo(webgl.quoteText, 0.45, { opacity: 1 }, { opacity: 0 }, 0);
  tl.fromTo(webgl.text, 0.9, { rotation: 0, scale: 1 }, { rotation: 180, transformOrigin: "center", ease: "power2.out" }, 0);
  tl.call(() => {
    webgl.quoteText.innerHTML = opt.quote;
    gsap.set(webgl.quoteText, { rotation: 180, opacity: 1, transformOrigin: "center" });
    const split = dividirEmPalavras(webgl.quoteText);
    if (opt.a4) {
      webgl.texturaAnimation5 = gsap.from(split.words, { duration: 0.5, y: 80, opacity: 0, rotationX: -60, stagger: stagger });
    } else {
      gsap.set(".quoteText", { perspective: 400 });
      gsap.from(split.words, { duration: 0.5, opacity: 0, rotationX: -60, force3D: true, transformOrigin: "0 center -150", stagger: stagger });
    }
  }, null, 0.45);

  if (opt.a1) {
    webgl.texturaAnimation1 = gsap.fromTo(uniforms.uDepth, 1, { value: -20 }, { value: 20, ease: "power2.out", repeat: -1, yoyo: true });
  } else if (opt.a2) {
    webgl.texturaAnimation1 = gsap.fromTo(uniforms.uRandom, 1, { value: 0 }, { value: -40, ease: "power2.out", repeatDelay: 0.5, repeat: -1, yoyo: true });
  } else if (opt.a3) {
    webgl.texturaAnimation1 = gsap.fromTo(uniforms.uDepth, 1, { value: 20 }, { value: 50, ease: "power2.out", repeat: -1, repeatDelay: 0.5, yoyo: true });
    webgl.texturaAnimation2 = gsap.fromTo(uniforms.uSize, 1, { value: 0 }, { value: getAdjustedParticleSize(opt.size), ease: "power2.out", repeatDelay: 0.5, repeat: -1, yoyo: true });
  } else if (opt.a5) {
    webgl.texturaAnimation1 = gsap.fromTo(uniforms.uDepth, 4, { value: opt.depth }, { value: maxDepth, ease: "power3.out", delay: 2 });
    webgl.texturaAnimation5 = gsap.fromTo(webgl.particlesMesh.rotation, 5, { z: 0.0 }, { z: THREE.Math.degToRad(360), ease: "bounce.out", delay: 5 });
    webgl.texturaAnimation2 = gsap.fromTo(webgl.particlesMesh.position, 5, { z: 0.0 }, { z: -80, ease: "bounce.out", delay: 5 });
  } else if (opt.a6) {
    webgl.texturaAnimation5 = gsap.fromTo(uniforms.uDepth, 6, { value: 20 }, { value: -200, ease: "power3.out", yoyoEase: "bounce.out", delay: 2, yoyo: true, repeat: 1 });
  } else if (opt.a7) {
    webgl.texturaAnimation1 = gsap.fromTo(uniforms.uDepth, 4, { value: opt.depth }, { value: 10, ease: "bounce.out", delay: 2, yoyo: true, repeat: 1 });
    webgl.texturaAnimation2 = gsap.fromTo(webgl.particlesMesh.position, 2, { z: 0.0 }, { z: 60.0, ease: "elastic.in(1, 0.3)" });
  } else if (opt.a8) {
    // loop já configurado como false acima
  } else if (opt.a11) {
    webgl.texturaAnimation1 = gsap.fromTo(uniforms.uDepth, 1, { value: 4 }, { value: 40, ease: "power2.out", repeat: -1, yoyo: true, repeatDelay: 0.5 });
  } else {
    webgl.texturaAnimation0 = tl.fromTo(webgl.text, 1, { scale: 1 }, { scale: 1.15, transformOrigin: "center", ease: "elastic.in(1, 0.3)", yoyo: true, repeat: 1 }, 2.8);
    webgl.texturaAnimation1 = gsap.fromTo(webgl.particlesMesh.position, 4, { z: 0.0 }, { z: 15.0, ease: "elastic.in(1, 0.3)", yoyo: true, repeat: 1, repeatDelay: 5 });

    if (opt.texture === "video") {
      webgl.texturaAnimation2 = gsap.fromTo(uniforms.uDepth, 4, { value: opt.depth }, { value: maxDepth / 2, ease: "elastic.in(1, 0.3)", repeatDelay: 5, repeat: 1, yoyo: true });
    } else {
      webgl.texturaAnimation2 = gsap.fromTo(uniforms.uDepth, 4, { value: opt.depth }, { value: maxDepth, ease: "elastic.in(1, 0.3)", repeatDelay: 5, repeat: 1, yoyo: true });
    }

    if (opt.a10) {
      webgl.delayedSwapCall = gsap.delayedCall(4, () => {
        if (webgl.transitionId !== transitionId) return;
        loadImageTexture("https://i.ibb.co/0qhkwkd/20cc.jpg")
          .then(tex => {
            if (webgl.transitionId !== transitionId) return;
            setActiveTexture(tex);
          })
          .catch(() => {});
      });
    }
  }
}


function animate() {
  const dt = webgl.clock.getDelta();
  webgl.particlesMesh.material.uniforms.uTime.value += dt;
  if (webgl.ambientMesh && webgl.ambientMesh.visible) {
    webgl.ambientMesh.material.uniforms.uTime.value = webgl.particlesMesh.material.uniforms.uTime.value;
  }

  if (tail.on) {
    drawTail();
    tail.texture.needsUpdate = true;
  }

  if (webgl.isVideoActive && webgl.videoEl && webgl.videoEl.readyState >= webgl.videoEl.HAVE_CURRENT_DATA) {
    webgl.videoTexture.needsUpdate = true;
  }

  webgl.renderer.render(webgl.scene, webgl.camera);
  webgl.raf = requestAnimationFrame(animate);
}


function drawTail() {
  tail.ctx.fillStyle = "black";
  tail.ctx.fillRect(0, 0, tail.canvas.width, tail.canvas.height);
  for (let i = tail.array.length - 1; i >= 0; i--) {
    const point = tail.array[i];
    point.age++;
    if (point.age > tail.maxAge) {
      tail.array.splice(i, 1);
    } else {
      const pos = {
        x: point.x * tail.size,
        y: (1 - point.y) * tail.size
      };

      let intensity = 1;
      if (point.age < tail.maxAge * 0.3) {
        intensity = easeOutSine(point.age / (tail.maxAge * 0.3), 0, 1, 1);
      } else {
        intensity = easeOutSine(1 - (point.age - tail.maxAge * 0.3) / (tail.maxAge * 0.7), 0, 1, 1);
      }
      intensity *= point.force;
      const radius = tail.size * tail.radius * intensity;
      const grd = tail.ctx.createRadialGradient(pos.x, pos.y, radius * 0.25, pos.x, pos.y, radius);
      grd.addColorStop(0, "rgba(" + tail.red + ", 255, 255, 0.2)");
      grd.addColorStop(1, "rgba(0, 0, 0, 0.0)");

      tail.ctx.beginPath();
      tail.ctx.fillStyle = grd;
      tail.ctx.arc(pos.x, pos.y, radius, 0, Math.PI * 2);
      tail.ctx.fill();
    }
  }
}

const easeOutSine = (t, b, c, d) => {
  return c * Math.sin((t / d) * (Math.PI / 2)) + b;
};


function getAdjustedParticleSize(baseSize) {
  const scale = webgl.currentScale || 1.15;
  // Mantém o tamanho das partículas proporcional ao espaçamento da grade em qualquer tela
  // (inclusive no zoom reduzido do celular, preservando a nitidez de rostos e detalhes).
  const factor = Math.max(0.42, Math.min(2.0, scale / 1.15));
  return baseSize * factor;
}

function updateMeshScale() {
  if (!webgl.camera || !webgl.particlesMesh || !webgl.width || !webgl.height) return;
  const vFov = (webgl.camera.fov * Math.PI) / 180;
  const fovHeight = 2 * Math.tan(vFov / 2) * webgl.camera.position.z;
  const fovWidth = fovHeight * webgl.camera.aspect;

  const containScale = Math.min(fovWidth / webgl.width, fovHeight / webgl.height);
  const coverScale = Math.max(fovWidth / webgl.width, fovHeight / webgl.height);
  const texAspect = webgl.width / webgl.height;
  const aspectGap = texAspect / Math.max(webgl.camera.aspect, 0.1);

  const opt = webgl.currentOpt || {};
  const focusX = opt.focusX != null ? opt.focusX : 0.5;
  const mobileZoom = opt.mobileZoom != null ? opt.mobileZoom : 1.95;

  // Em telas verticais (celular) exibindo mídia paisagem, reduz o zoom extremo para
  // preservar o rosto/assunto principal e preenche 100% da tela com extensão atmosférica suave.
  const isPortraitWideMedia = aspectGap > 1.45;
  const scale = isPortraitWideMedia
    ? Math.min(coverScale, containScale * mobileZoom)
    : coverScale;

  const safeScale = Math.max(0.05, scale);
  webgl.currentScale = safeScale;
  webgl.particlesMesh.scale.set(safeScale, safeScale, 1);

  const meshW = webgl.width * safeScale;
  const meshH = webgl.height * safeScale;
  const maxShiftX = Math.max(0, (meshW - fovWidth) * 0.5);
  const desiredShiftX = -(focusX - 0.5) * meshW;
  const clampedShiftX = isPortraitWideMedia
    ? Math.max(-maxShiftX, Math.min(maxShiftX, desiredShiftX))
    : 0;

  webgl.particlesMesh.position.x = clampedShiftX;
  webgl.particlesMesh.material.uniforms.uSize.value = getAdjustedParticleSize(webgl.currentBaseSize || 1.5);

  const useAmbient = isPortraitWideMedia && meshH < fovHeight * 0.98;
  webgl.particlesMesh.material.uniforms.uEdgeFeather.value = useAmbient ? 1.0 : 0.0;

  if (webgl.ambientMesh) {
    webgl.ambientMesh.visible = useAmbient;
    if (useAmbient) {
      const bgDist = webgl.camera.position.z - webgl.ambientMesh.position.z;
      const bgFovHeight = 2 * Math.tan(vFov / 2) * bgDist;
      const bgFovWidth = bgFovHeight * webgl.camera.aspect;
      webgl.ambientMesh.scale.set(bgFovWidth * 1.02, bgFovHeight * 1.02, 1);

      const ambUniforms = webgl.ambientMesh.material.uniforms;
      ambUniforms.uFocalScaleX.value = fovWidth / Math.max(meshW, 0.001);
      ambUniforms.uFocalOffsetX.value = 0.5 - clampedShiftX / Math.max(meshW, 0.001);
      ambUniforms.uCenterBand.value = Math.min(1.0, meshH / fovHeight);
    }
  }

  if (webgl.hoverPlate) {
    webgl.hoverPlate.scale.set(meshW, meshH, 1);
    webgl.hoverPlate.position.x = clampedShiftX;
  }
}

function resize() {
  const w = webgl.container.clientWidth || window.innerWidth;
  const h = webgl.container.clientHeight || window.innerHeight;
  webgl.camera.aspect = w / h;
  webgl.camera.updateProjectionMatrix();
  webgl.renderer.setSize(w, h);
  webgl.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  updateMeshScale();
}


const fsEnter = document.getElementById("fullscr");

if (fsEnter) {
  fsEnter.addEventListener("click", async e => {
    e.preventDefault();
    e.stopPropagation();
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch (erro) {
      console.warn("Não foi possível alterar o modo de tela cheia:", erro);
    }
  });
}


function vertexShader() {
    return `
        precision highp float;
        attribute float pindex;
        attribute vec3 position;
        attribute vec3 offset;
        attribute vec2 uv;
        attribute float angle;
        uniform mat4 modelViewMatrix;
        uniform mat4 projectionMatrix;
        uniform float uTime;
        uniform float uRandom;
        uniform float uDepth;
        uniform float uSize;
        uniform vec2 uTextureSize;
        uniform sampler2D uTexture;
        uniform sampler2D uTouch;
        varying vec2 vPUv;
        varying vec2 vUv;
        
        vec3 mod289(vec3 x) {
            return x - floor(x * (1.0 / 289.0)) * 289.0;
        }
        
        vec2 mod289(vec2 x) {
            return x - floor(x * (1.0 / 289.0)) * 289.0;
        }
        
        vec3 permute(vec3 x) {
            return mod289(((x*34.0)+1.0)*x);
        }
        
        float snoise(vec2 v)
            {
            const vec4 C = vec4(0.211324865405187, 
                                0.366025403784439, 
                            -0.577350269189626,  
                                0.024390243902439); 
            vec2 i  = floor(v + dot(v, C.yy) );
            vec2 x0 = v -   i + dot(i, C.xx);
        
            vec2 i1;
            i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
            vec4 x12 = x0.xyxy + C.xxzz;
            x12.xy -= i1;
        
            i = mod289(i); // Avoid truncation effects in permutation
            vec3 p = permute( permute( i.y + vec3(0.0, i1.y, 1.0 ))
            + i.x + vec3(0.0, i1.x, 1.0 ));
        
            vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0);
            m = m*m ;
            m = m*m ;
        
            vec3 x = 2.0 * fract(p * C.www) - 1.0;
            vec3 h = abs(x) - 0.5;
            vec3 ox = floor(x + 0.5);
            vec3 a0 = x - ox;
            m *= 1.79284291400159 - 0.85373472095314 * ( a0*a0 + h*h );
        
            vec3 g;
            g.x  = a0.x  * x0.x  + h.x  * x0.y;
            g.yz = a0.yz * x12.xz + h.yz * x12.yw;
            return 130.0 * dot(m, g);
        }

        float random(float n) {
            return fract(sin(n) * 43758.5453123);
        }
        
        void main() {
            vUv = uv;
            
            vec2 puv = offset.xy / uTextureSize;
            vPUv = puv;
        
            vec4 colA = texture2D(uTexture, puv);
            float grey = colA.r * 0.21 + colA.g * 0.71 + colA.b * 0.07;
        
            vec3 displaced = offset;     
            displaced.xy += vec2(random(pindex) - 0.5, random(offset.x + pindex) - 0.5) * uRandom;
            float rndz = (random(pindex) + snoise(vec2(pindex * 0.1, uTime * 0.1)));  
            displaced.z += rndz * (random(pindex) * 2.0 * uDepth);               
            displaced.xy -= uTextureSize * 0.5;
        
            float t = texture2D(uTouch, puv).r;
            displaced.z += t * -40.0 * rndz;
            displaced.x += cos(angle) * t * 40.0 * rndz;
            displaced.y += sin(angle) * t * 40.0 * rndz;     //20
        
            float psize = (snoise(vec2(uTime, pindex) * 0.5) + 2.0);
            psize *= max(grey, 0.2);
            psize *= uSize;
        
            vec4 mvPosition = modelViewMatrix * vec4(displaced, 1.0);
            mvPosition.xyz += position * psize;
            gl_Position = projectionMatrix * mvPosition;
        }
    `
}

function fragmentShader() {
    return `
        precision highp float;
        uniform sampler2D uTexture;
        uniform float uAlphaCircle;
        uniform float uAlphaSquare;
        uniform float uCircleORsquare;
        uniform float uEdgeFeather;
        varying vec2 vPUv;
        varying vec2 vUv;
        void main() {
            vec2 uv = vUv;
            vec2 puv = vPUv;
            vec4 colA = texture2D(uTexture, puv);
            float border = 0.3;
            float radius = 0.5;
            float dist = radius - distance(uv, vec2(0.5));
            float t = smoothstep(uCircleORsquare, border, dist);
            float edgeY = smoothstep(0.0, 0.18, puv.y) * smoothstep(1.0, 0.82, puv.y);
            float alpha = max(0.0, t - uAlphaCircle) * mix(1.0, edgeY, uEdgeFeather);
            gl_FragColor = vec4(colA.rgb, alpha);
        }
    `
}

function ambientVertexShader() {
    return `
        varying vec2 vUv;
        void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
    `
}

function ambientFragmentShader() {
    return `
        precision highp float;
        uniform sampler2D uTexture;
        uniform float uTime;
        uniform float uFocalScaleX;
        uniform float uFocalOffsetX;
        uniform float uCenterBand;
        varying vec2 vUv;

        void main() {
            // Alinha horizontalmente com as partículas principais e estende suavemente as cores
            // das bordas superior e inferior até o limite da tela do celular sem linhas verticais.
            float focalX = (vUv.x - 0.5) * uFocalScaleX + uFocalOffsetX;
            float focalY = (vUv.y - 0.5) / max(uCenterBand, 0.15) + 0.5;

            float excess = max(0.0, max(-focalY, focalY - 1.0));
            float tExcess = smoothstep(0.0, 0.85, excess);
            float softX = mix(focalX, uFocalOffsetX, tExcess * 0.32);
            vec2 sampleUv = vec2(clamp(softX, 0.03, 0.97), clamp(focalY, 0.08, 0.92));

            // Desfoque progressivo mais amplo na horizontal conforme se afasta do foco central.
            vec2 r = vec2((0.045 + tExcess * 0.24) * uFocalScaleX, 0.04 + tExcess * 0.09);
            vec2 r2 = r * 1.9;

            vec3 col = texture2D(uTexture, sampleUv).rgb * 0.18;
            col += texture2D(uTexture, clamp(sampleUv + vec2( r.x,  0.0), 0.01, 0.99)).rgb * 0.11;
            col += texture2D(uTexture, clamp(sampleUv + vec2(-r.x,  0.0), 0.01, 0.99)).rgb * 0.11;
            col += texture2D(uTexture, clamp(sampleUv + vec2( 0.0,  r.y), 0.01, 0.99)).rgb * 0.09;
            col += texture2D(uTexture, clamp(sampleUv + vec2( 0.0, -r.y), 0.01, 0.99)).rgb * 0.09;
            col += texture2D(uTexture, clamp(sampleUv + vec2( r.x,  r.y), 0.01, 0.99)).rgb * 0.07;
            col += texture2D(uTexture, clamp(sampleUv + vec2(-r.x,  r.y), 0.01, 0.99)).rgb * 0.07;
            col += texture2D(uTexture, clamp(sampleUv + vec2( r.x, -r.y), 0.01, 0.99)).rgb * 0.07;
            col += texture2D(uTexture, clamp(sampleUv + vec2(-r.x, -r.y), 0.01, 0.99)).rgb * 0.07;
            col += texture2D(uTexture, clamp(sampleUv + vec2( r2.x,  0.0), 0.01, 0.99)).rgb * 0.04;
            col += texture2D(uTexture, clamp(sampleUv + vec2(-r2.x,  0.0), 0.01, 0.99)).rgb * 0.04;
            col += texture2D(uTexture, clamp(sampleUv + vec2( 0.0,  r2.y), 0.01, 0.99)).rgb * 0.03;
            col += texture2D(uTexture, clamp(sampleUv + vec2( 0.0, -r2.y), 0.01, 0.99)).rgb * 0.03;

            // Vinheta suave e respiração sutil para manter profundidade sem duplicar o rosto.
            float distCenter = abs(vUv.y - 0.5) * 2.0;
            float outerGlow = smoothstep(uCenterBand * 0.62, uCenterBand * 0.98, distCenter);
            float topBottomFade = 1.0 - smoothstep(0.55, 1.0, distCenter) * 0.52;
            float shimmer = 0.96 + 0.04 * sin(uTime * 0.8 + vUv.y * 4.0);
            float intensity = mix(0.20, 0.68 * topBottomFade, outerGlow) * shimmer;

            gl_FragColor = vec4(col * intensity, 1.0);
        }
    `
}
document.addEventListener("fullscreenchange", () => {
  webgl.fullscreen = !!document.fullscreenElement;
});
