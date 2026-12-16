// =============================================
// ESCALA RESPONSIVA DO GARFIELD
// =============================================
function initEscalaResponsiva() {
    function ajustarEscala() {
        const inner = document.querySelector('.garfield-inner');
        if (!inner) return;
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        let escala;
        if (vw < 600) {
            escala = Math.min(vw / 360, vh / 420);
        } else {
            escala = Math.min(vw / 1050, vh / 520);
        }
        inner.style.transform = `scale(${escala})`;
        inner.style.transformOrigin = 'center center';
    }
    ajustarEscala();
    window.addEventListener('resize', ajustarEscala);
}


// =============================================
// CURSOR PERSONALIZADO — PATINHA
// =============================================
function initCursor() {
    const cursorPata = document.getElementById('cursor-pata');
    cursorPata.innerHTML = `
<svg viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg">
  <!-- Palma -->
  <ellipse cx="20" cy="26" rx="11" ry="9" fill="#1a0a00"/>
  <!-- Dedos -->
  <ellipse cx="10" cy="16" rx="5" ry="6.5" fill="#1a0a00"/>
  <ellipse cx="17" cy="12" rx="5" ry="6.5" fill="#1a0a00"/>
  <ellipse cx="24" cy="12" rx="5" ry="6.5" fill="#1a0a00"/>
  <ellipse cx="31" cy="16" rx="5" ry="6.5" fill="#1a0a00"/>
</svg>`;

    document.addEventListener('mousemove', e => {
        cursorPata.style.left = e.clientX + 'px';
        cursorPata.style.top = e.clientY + 'px';
    });
}


// =============================================
// GARFIELD TE IGNORA — mouse rápido demais
// =============================================
function initMouseSpeed(estadoEmocional, segredos, favicon) {
    let ultimoX = 0, ultimoY = 0;
    let velocidadeTimer = null;
    let dormindo = false;

    document.addEventListener('mousemove', e => {
        const dx = e.clientX - ultimoX;
        const dy = e.clientY - ultimoY;
        const vel = Math.sqrt(dx * dx + dy * dy);
        ultimoX = e.clientX;
        ultimoY = e.clientY;

        if (vel > 40 && !dormindo && !estadoEmocional.dormindoAFK) {
            dormindo = true;
            const olhos = document.querySelectorAll('.eye.left, .eye.right');
            olhos.forEach(o => o.classList.add('dormindo'));
            favicon.setEstado('dormindo');
            segredos.descobrir('mouse_rapido');
            clearTimeout(velocidadeTimer);
            velocidadeTimer = setTimeout(() => {
                if (!estadoEmocional.dormindoAFK) {
                    olhos.forEach(o => o.classList.remove('dormindo'));
                    if (!estadoEmocional.ocupado) favicon.setEstado('normal');
                }
                dormindo = false;
            }, 2000);
        }
    });
}


// =============================================
// PISCAR PREGUIÇOSO
// =============================================
function initPiscar(estadoEmocional) {
    function piscarOlhos() {
        if (estadoEmocional.ocupado || estadoEmocional.dormindoAFK) return;
        const olhos = document.querySelectorAll('.eye.left, .eye.right');
        if ([...olhos].some(olho => olho.classList.contains('dormindo'))) return;
        olhos.forEach(olho => olho.classList.add('piscando'));
        setTimeout(() => {
            olhos.forEach(olho => olho.classList.remove('piscando'));
        }, 420);
    }

    function agendarPiscar() {
        const espera = Math.random() * 5000 + 3000;
        setTimeout(() => {
            piscarOlhos();
            agendarPiscar();
        }, espera);
    }
    agendarPiscar();
}


// =============================================
// HORA ATUAL EM TEMPO REAL
// =============================================
function initClock() {
    const relogios = ['🕛', '🕐', '🕑', '🕒', '🕓', '🕔', '🕕', '🕖', '🕗', '🕘', '🕙', '🕚'];
    const relogioEmojiEl = document.getElementById('relogio-emoji');
    const horaTextoEl = document.getElementById('hora-texto');

    function frasePorHora(hora, min) {
        if (hora === 0 && min === 0)   return `Meia-noite cravada. Hora oficial da lasanha clandestina.`;
        if (hora === 4 && min === 20)  return `04:20. Nem vou comentar, só tô com larica de lasanha.`;
        if (hora === 11 && min === 11) return `11:11 — faz um pedido. Pede lasanha.`;
        if (hora === 12 && min === 0)  return `12:00 CRAVADO. SOLTA A LASANHA!`;

        if (hora >= 0 && hora < 6)   return `São ${hora}h da manhã?! Isso é ilegal.`;
        if (hora >= 6 && hora < 9)   return `Só ${hora}h?! De jeito nenhum.`;
        if (hora >= 9 && hora < 12)  return `${hora}h. Ainda não é hora do almoço. Inaceitável.`;
        if (hora >= 12 && hora < 13) return `${hora}h — FINALMENTE. Hora da lasanha!`;
        if (hora >= 13 && hora < 15) return `${hora}h. Perfeito pra uma soneca.`;
        if (hora >= 15 && hora < 18) return `${hora}h. Tô contando pra acabar o dia.`;
        if (hora >= 18 && hora < 20) return `${hora}h. Hora do jantar. Não me perturbe.`;
        if (hora >= 20 && hora < 23) return `${hora}h. Meu horário favorito. Não faço nada.`;
        return `${hora}h. Deveria estar dormindo há horas.`;
    }

    function atualizarHora() {
        const agora = new Date();
        const hora = agora.getHours();
        const minNum = agora.getMinutes();
        const min = String(minNum).padStart(2, '0');
        const seg = String(agora.getSeconds()).padStart(2, '0');

        relogioEmojiEl.textContent = relogios[hora % 12];
        horaTextoEl.textContent =
            ` ${hora}:${min}:${seg} — ${frasePorHora(hora, minNum)}`;
    }
    atualizarHora();
    setInterval(atualizarHora, 1000);
}


// =============================================
// SOM DO MIADO (sintetizado — sem depender de arquivo externo)
// =============================================
function tocarMiado() {
    try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.connect(gain);
        gain.connect(ctx.destination);

        const agora = ctx.currentTime;
        // Contorno de "miado": sobe rápido e desce suave
        osc.frequency.setValueAtTime(300, agora);
        osc.frequency.exponentialRampToValueAtTime(700, agora + 0.12);
        osc.frequency.exponentialRampToValueAtTime(380, agora + 0.35);

        gain.gain.setValueAtTime(0.0001, agora);
        gain.gain.exponentialRampToValueAtTime(0.25, agora + 0.08);
        gain.gain.exponentialRampToValueAtTime(0.0001, agora + 0.4);

        osc.start(agora);
        osc.stop(agora + 0.42);
    } catch (err) {
        // Web Audio indisponível (ex: navegador bloqueou autoplay) — falha silenciosa
    }
}


// =============================================
// CONFETE
// =============================================
function dispararConfete() {
    const cores = ['#fba919', '#fff', '#ff6b6b', '#1DB954', '#4ecdc4', '#ffe66d'];
    const total = 80;
    for (let i = 0; i < total; i++) {
        const el = document.createElement('div');
        el.style.cssText = `
            position: fixed;
            top: -10px;
            left: ${Math.random() * 100}vw;
            width: ${6 + Math.random() * 8}px;
            height: ${6 + Math.random() * 8}px;
            background: ${cores[Math.floor(Math.random() * cores.length)]};
            border-radius: ${Math.random() > 0.5 ? '50%' : '2px'};
            z-index: 999999;
            pointer-events: none;
            transform: rotate(${Math.random() * 360}deg);
            animation: confete-cair ${1.5 + Math.random() * 2}s ease-in forwards;
            animation-delay: ${Math.random() * 0.5}s;
        `;
        document.body.appendChild(el);
        setTimeout(() => el.remove(), 4000);
    }
}

function initConfeteKeyframes() {
    // Injeta keyframes do confete dinamicamente (ângulo final aleatório)
    const styleConfete = document.createElement('style');
    styleConfete.textContent = `
@keyframes confete-cair {
    0%   { transform: translateY(0) rotate(0deg); opacity: 1; }
    100% { transform: translateY(105vh) rotate(${Math.floor(Math.random() * 720)}deg); opacity: 0; }
}`;
    document.head.appendChild(styleConfete);
}


// =============================================
// BALÃO DE FALA — DICA DO NARIZ + FRASES DO GARFIELD
// =============================================
function initSpeechBubble() {
    const frasesBase = [
        "Me alimenta. Agora.",
        "Segunda-feira? Que ódio.",
        "Lasanha é o único motivo de eu existir.",
        "Dieta é uma palavra feia.",
        "Não sou gordo. Sou volumoso.",
        "Acordar cedo é crime.",
        "A cama é meu lugar sagrado.",
        "Trabalhar? Não, obrigado.",
        "Se o amor fosse lasanha, eu seria o cara mais apaixonado do mundo.",
        "Eu não odeio manhãs. Só prefiro não estar acordado nelas.",
        "Sentar e não fazer nada é uma arte. E eu sou artista.",
        // Novas clássicas / preguiça e comida
        "Não estou procrastinando. Estou em modo de economia de energia.",
        "Minha dieta é simples: se eu vejo comida, eu como.",
        "O segredo da felicidade é uma soneca depois da soneca.",
        "Você chama de preguiça, eu chamo de gerenciamento eficiente de calorias.",
        "Se o exercício fosse bom mesmo, os gatos fariam.",
        "Eu até ajudaria, mas meu sofá está me segurando como refém.",
        "Café não resolve meus problemas, mas me ajuda a ignorá-los mais rápido.",
        "Meu plano de hoje é o mesmo de ontem: sobreviver até a próxima refeição.",
        "A vida é curta demais pra comer salada.",
        "Não me julgue. Você também queria estar deitado agora.",
        // Meta / quebrando a quarta parede
        "Você realmente clicou no nariz de um gato feito de CSS.",
        "Tem dois menus ali nos cantos, mas tudo bem, pode ficar me apertando.",
        "O dono desse site passou horas me desenhando e você só fica clicando no meu nariz.",
        "Se você continuar clicando, não vai desbloquear nada. Ou vai?",
        "Sim, eu tô te olhando. E não, eu não vou fazer nada sobre isso.",
    ];

    function obterFrasesAtuais() {
        const agora = new Date();
        const dia = agora.getDay();
        const hora = agora.getHours();
        const extras = [];

        if (dia === 1) {
            extras.push(
                "É segunda-feira de verdade. Por que você abriu o navegador?",
                "Segunda deveria ser opcional."
            );
        } else if (dia === 5) {
            extras.push("Sexta-feira. O único dia da semana que tem meu respeito.");
        } else if (dia === 0 && hora >= 18) {
            extras.push("Já tô sentindo o cheiro da segunda-feira. Que nojo.");
        }

        if (hora >= 0 && hora < 5) {
            extras.push("O que você tá fazendo acordado a essa hora? Vai dormir, eu mando.");
        }

        return [...frasesBase, ...extras];
    }

    const dicaNariz = document.getElementById('dica-nariz');
    const nariz = document.getElementById('nariz');
    const balao = document.getElementById('balao-fala');
    const textoBalao = document.getElementById('texto-balao');

    let dicaSumiu = false;
    let balaoTimeout;
    let ultimaFrase = null;

    function esconderDica() {
        if (!dicaSumiu) {
            dicaSumiu = true;
            dicaNariz.classList.add('sumiu');
            setTimeout(() => dicaNariz.style.display = 'none', 500);
        }
    }
    // A dica aparece ao carregar a página e some sozinha depois de 5s
    setTimeout(esconderDica, 5000);

    function mostrarFrase(frase, duracao = 3500) {
        esconderDica();
        textoBalao.textContent = frase;
        balao.classList.remove('escondido');
        balao.classList.add('aparecendo');
        clearTimeout(balaoTimeout);
        balaoTimeout = setTimeout(() => {
            balao.classList.remove('aparecendo');
            balao.classList.add('escondido');
        }, duracao);
    }

    nariz.addEventListener('click', () => {
        esconderDica();
        tocarMiado();
        const pool = obterFrasesAtuais();
        let frase;
        do {
            frase = pool[Math.floor(Math.random() * pool.length)];
        } while (pool.length > 1 && frase === ultimaFrase);
        ultimaFrase = frase;
        mostrarFrase(frase);
    });

    // Exposto para outras interações usarem o mesmo balão
    return { textoBalao, balao, mostrarFrase, esconderDica };
}


// =============================================
// WHATSAPP (easter egg — clique no emoji do relógio)
// =============================================
function initWhatsapp(segredos) {
    const relogioEmoji = document.getElementById('relogio-emoji');
    const wppOverlay = document.getElementById('wpp-overlay');
    const wppPopup = document.getElementById('wpp-popup');
    const fecharWpp = document.getElementById('fechar-wpp');

    function abrirWpp() {
        dispararConfete();
        segredos.descobrir('wpp');
        wppOverlay.classList.remove('escondido');
        wppPopup.classList.remove('escondido');
        wppPopup.classList.add('aparecendo');
    }
    function fecharWppFn() {
        wppOverlay.classList.add('escondido');
        wppPopup.classList.remove('aparecendo');
        wppPopup.classList.add('escondido');
    }

    relogioEmoji.addEventListener('click', abrirWpp);
    fecharWpp.addEventListener('click', fecharWppFn);
    wppOverlay.addEventListener('click', fecharWppFn);
}


// =============================================
// SPOTIFY
// =============================================
function initSpotify() {
    const SPOTIFY_URL = 'https://spotify-github-profile.kittinanx.com/api/view?uid=tpnafc14jlu52tv13awuftc0w&cover_image=true&theme=default&show_offline=false&background_color=121212&interchange=false&profanity=false&hide_remaster=false&bar_color=53b14f&bar_color_cover=false';

    const overlay = document.getElementById('spotify-overlay');
    const popup = document.getElementById('spotify-popup');
    const fecharPopup = document.getElementById('fechar-popup');
    const spotifyImg = document.getElementById('spotify-img');
    let intervaloSpotify = null;

    function recarregarImagem() {
        spotifyImg.src = SPOTIFY_URL + '&t=' + Date.now();
    }

    function abrirPopup() {
        recarregarImagem();
        overlay.classList.remove('escondido');
        popup.classList.remove('escondido');
        popup.classList.add('aparecendo');
        intervaloSpotify = setInterval(recarregarImagem, 10000);
    }

    function fecharPopupFn() {
        overlay.classList.add('escondido');
        popup.classList.remove('aparecendo');
        popup.classList.add('escondido');
        clearInterval(intervaloSpotify);
        spotifyImg.src = '';
    }

    fecharPopup.addEventListener('click', fecharPopupFn);
    overlay.addEventListener('click', fecharPopupFn);

    // Exposto para o Menu Flutuante poder abrir o popup
    return { abrirPopup };
}


// =============================================
// JOGO DA VELHA
// =============================================
function initTicTacToe(speechBubble, segredos) {
    const velhaOverlay = document.getElementById('velha-overlay');
    const velhaPopup = document.getElementById('velha-popup');
    const fecharVelha = document.getElementById('fechar-velha');
    const velhaStatus = document.getElementById('velha-status');
    const velhaCells = document.querySelectorAll('.velha-cell');
    const velhaReiniciar = document.getElementById('velha-reiniciar');
    const velhaTrocarModo = document.getElementById('velha-trocar-modo');
    const velhaModoEl = document.getElementById('velha-modo');
    const velhaJogoEl = document.getElementById('velha-jogo');

    let velhaBoard = Array(9).fill(null);
    let velhaAtivo = true;
    let velhaModo = 'ia'; // 'ia' ou '2p'
    let velhaVez = 'X'; // para 2 jogadores
    let empatesSeguidos = 0;
    let garfieldComPreguica = false;
    let jogadasIA = 0;

    const combinacoes = [
        [0, 1, 2], [3, 4, 5], [6, 7, 8],
        [0, 3, 6], [1, 4, 7], [2, 5, 8],
        [0, 4, 8], [2, 4, 6]
    ];

    function verificarVencedor(board) {
        for (const [a, b, c] of combinacoes) {
            if (board[a] && board[a] === board[b] && board[a] === board[c])
                return { vencedor: board[a], linha: [a, b, c] };
        }
        if (board.every(c => c)) return { vencedor: 'empate', linha: [] };
        return null;
    }

    function minimax(board, isMax) {
        const res = verificarVencedor(board);
        if (res) {
            if (res.vencedor === 'O') return 10;
            if (res.vencedor === 'X') return -10;
            return 0;
        }
        const scores = [];
        for (let i = 0; i < 9; i++) {
            if (!board[i]) {
                board[i] = isMax ? 'O' : 'X';
                scores.push(minimax(board, !isMax));
                board[i] = null;
            }
        }
        return isMax ? Math.max(...scores) : Math.min(...scores);
    }

    function melhorJogadaIA() {
        let melhor = -Infinity, idx = -1;
        for (let i = 0; i < 9; i++) {
            if (!velhaBoard[i]) {
                velhaBoard[i] = 'O';
                const score = minimax(velhaBoard, false);
                velhaBoard[i] = null;
                if (score > melhor) { melhor = score; idx = i; }
            }
        }
        return idx;
    }

    function piorJogadaIA() {
        let pior = Infinity, idx = -1;
        for (let i = 0; i < 9; i++) {
            if (!velhaBoard[i]) {
                velhaBoard[i] = 'O';
                const score = minimax(velhaBoard, false);
                velhaBoard[i] = null;
                if (score < pior) { pior = score; idx = i; }
            }
        }
        return idx;
    }

    function renderVelha() {
        velhaCells.forEach((cell, i) => {
            cell.textContent = velhaBoard[i] || '';
            cell.className = 'velha-cell';
            if (velhaBoard[i]) { cell.classList.add('ocupada', velhaBoard[i].toLowerCase()); }
        });
    }

    function jogarVelha(i) {
        if (!velhaAtivo || velhaBoard[i]) return;

        if (velhaModo === 'ia') {
            velhaBoard[i] = 'X';
            renderVelha();
            const res = verificarVencedor(velhaBoard);
            if (res) { encerrarVelha(res); return; }
            velhaAtivo = false;
            velhaStatus.textContent = garfieldComPreguica && jogadasIA >= 1
                ? '😼 bocejando...'
                : 'Garfield pensando...';
            setTimeout(() => {
                const usarJogadaPreguicosa = garfieldComPreguica && jogadasIA >= 1;
                const ia = usarJogadaPreguicosa ? piorJogadaIA() : melhorJogadaIA();
                jogadasIA++;
                if (ia !== -1) velhaBoard[ia] = 'O';
                renderVelha();
                const res2 = verificarVencedor(velhaBoard);
                if (res2) { encerrarVelha(res2); return; }
                velhaAtivo = true;
                if (usarJogadaPreguicosa) {
                    velhaStatus.textContent = '😼 cansei de pensar, joga aí';
                    if (jogadasIA === 2) {
                        speechBubble.mostrarFrase('Cansei de pensar. Joga aí.', 3500);
                    }
                } else {
                    velhaStatus.textContent = 'sua vez — você é o ✕';
                }
            }, 500);
        } else {
            velhaBoard[i] = velhaVez;
            renderVelha();
            const res = verificarVencedor(velhaBoard);
            if (res) { encerrarVelha(res); return; }
            velhaVez = velhaVez === 'X' ? 'O' : 'X';
            velhaStatus.textContent = `vez do ${velhaVez === 'X' ? '✕' : '○'}`;
        }
    }

    function encerrarVelha(res) {
        velhaAtivo = false;
        if (velhaModo === 'ia') {
            if (res.vencedor === 'X') {
                empatesSeguidos = 0;
                garfieldComPreguica = false;
                velhaStatus.textContent = '🎉 você ganhou! (só porque eu deixei)';
                dispararConfete();
                speechBubble.mostrarFrase('Eu deixei você ganhar. Agora me traz uma lasanha.', 4500);
                segredos.descobrir('velha');
            } else if (res.vencedor === 'O') {
                empatesSeguidos = 0;
                garfieldComPreguica = false;
                velhaStatus.textContent = '😼 Garfield ganhou. Claro.';
            } else {
                empatesSeguidos++;
                if (empatesSeguidos >= 3) {
                    velhaStatus.textContent = '😐 3 empates seguidos... tô ficando com preguiça.';
                } else {
                    velhaStatus.textContent = '😐 empate. satisfatório pra ninguém.';
                }
            }
        } else {
            if (res.vencedor === 'empate') velhaStatus.textContent = '😐 empate!';
            else velhaStatus.textContent = `🎉 ${res.vencedor === 'X' ? '✕' : '○'} ganhou!`;
        }
        res.linha.forEach(i => velhaCells[i].classList.add('vencedora'));
    }

    function reiniciarVelha() {
        velhaBoard = Array(9).fill(null);
        velhaAtivo = true;
        velhaVez = 'X';
        jogadasIA = 0;
        if (velhaModo === 'ia') {
            garfieldComPreguica = empatesSeguidos >= 3;
            velhaStatus.textContent = garfieldComPreguica
                ? '😼 ok, joga logo... tô com sono'
                : 'sua vez — você é o ✕';
        } else {
            velhaStatus.textContent = 'vez do ✕';
        }
        renderVelha();
    }

    function mostrarModoVelha() {
        velhaModoEl.classList.remove('escondido');
        velhaJogoEl.classList.add('escondido');
    }

    function iniciarModo(modo) {
        velhaModo = modo;
        velhaModoEl.classList.add('escondido');
        velhaJogoEl.classList.remove('escondido');
        reiniciarVelha();
    }

    function abrirVelha() {
        mostrarModoVelha();
        velhaOverlay.classList.remove('escondido');
        velhaPopup.classList.remove('escondido');
        velhaPopup.classList.add('aparecendo');
    }
    function fecharVelhaFn() {
        velhaOverlay.classList.add('escondido');
        velhaPopup.classList.remove('aparecendo');
        velhaPopup.classList.add('escondido');
    }

    velhaCells.forEach(cell => cell.addEventListener('click', () => jogarVelha(+cell.dataset.i)));
    velhaReiniciar.addEventListener('click', reiniciarVelha);
    velhaTrocarModo.addEventListener('click', mostrarModoVelha);
    document.getElementById('modo-ia').addEventListener('click', () => iniciarModo('ia'));
    document.getElementById('modo-2p').addEventListener('click', () => iniciarModo('2p'));
    fecharVelha.addEventListener('click', fecharVelhaFn);
    velhaOverlay.addEventListener('click', fecharVelhaFn);

    // Exposto para o Menu Flutuante poder abrir o popup
    return { abrirVelha };
}


// =============================================
// MENU FLUTUANTE
// =============================================
function initFloatingMenu({ abrirSpotify, abrirVelha, alternarRelax } = {}) {
    const wrapper = document.getElementById('menu-flutuante');
    const toggle = document.getElementById('menu-toggle');
    const painel = document.getElementById('menu-painel');
    const itens = painel.querySelectorAll('.menu-item');
    const btnSpotify = document.getElementById('menu-btn-spotify');
    const btnVelha = document.getElementById('menu-btn-velha');
    const btnRelax = document.getElementById('menu-btn-relax');

    let aberto = false;

    function abrirMenu() {
        if (aberto) return;
        aberto = true;
        wrapper.classList.add('aberto');
        toggle.setAttribute('aria-expanded', 'true');
        painel.classList.remove('escondido');

        gsap.fromTo(toggle,
            { rotate: 0 },
            { rotate: 180, duration: 0.35, ease: 'back.out(2)' }
        );

        gsap.fromTo(painel,
            { opacity: 0, y: 14, scale: 0.9 },
            { opacity: 1, y: 0, scale: 1, duration: 0.5, ease: 'elastic.out(1, 0.65)' }
        );

        gsap.fromTo(itens,
            { opacity: 0, y: 10 },
            { opacity: 1, y: 0, duration: 0.3, stagger: 0.045, delay: 0.08, ease: 'power2.out' }
        );
    }

    function fecharMenu() {
        if (!aberto) return;
        aberto = false;
        wrapper.classList.remove('aberto');
        toggle.setAttribute('aria-expanded', 'false');

        gsap.to(toggle, { rotate: 0, duration: 0.3, ease: 'power2.out' });

        gsap.to(painel, {
            opacity: 0,
            y: 10,
            scale: 0.92,
            duration: 0.22,
            ease: 'power2.in',
            onComplete: () => painel.classList.add('escondido')
        });
    }

    function alternarMenu() {
        aberto ? fecharMenu() : abrirMenu();
    }

    toggle.addEventListener('click', alternarMenu);

    // Fecha clicando fora
    document.addEventListener('click', e => {
        if (aberto && !wrapper.contains(e.target)) fecharMenu();
    });

    // Fecha com ESC
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && aberto) fecharMenu();
    });

    // Itens que abrem popups internos também fecham o menu
    if (btnSpotify && typeof abrirSpotify === 'function') {
        btnSpotify.addEventListener('click', () => {
            abrirSpotify();
            fecharMenu();
        });
    }
    if (btnVelha && typeof abrirVelha === 'function') {
        btnVelha.addEventListener('click', () => {
            abrirVelha();
            fecharMenu();
        });
    }
    if (btnRelax && typeof alternarRelax === 'function') {
        btnRelax.addEventListener('click', () => {
            alternarRelax();
            fecharMenu();
        });
    }

    // Links externos (Instagram, Refract, stats.fm, Discord) apenas fecham o menu
    itens.forEach(item => {
        if (item.tagName === 'A') {
            item.addEventListener('click', fecharMenu);
        }
    });
}


// =============================================
// REAÇÃO A CLIQUES NO CORPO DO GARFIELD
// =============================================
function initGarfieldInteracoes(speechBubble, estadoEmocional, segredos, favicon) {
    const garfieldInner = document.querySelector('.garfield-inner');

    const frasesIrritado = [
        'PARA. DE. ME. COÇAR.',
        'Já entendi, você tem dedos. Chega.',
        'Mais um clique e eu mordo.',
        'Eu não sou bola de estresse.'
    ];

    let cliquesRapidos = 0;
    let ultimoCliqueTs = 0;
    const JANELA_CLIQUE_MS = 700; // tempo máx. entre cliques pra contar como sequência
    const LIMITE_IRRITADO = 10;

    function reagirIrritado() {
        if (estadoEmocional.ocupado) return;
        estadoEmocional.ocupado = true;

        garfieldInner.classList.add('careta');
        favicon.setEstado('bravo');
        const frase = frasesIrritado[Math.floor(Math.random() * frasesIrritado.length)];
        speechBubble.mostrarFrase(frase, 2200);
        segredos.descobrir('irritado');

        setTimeout(() => {
            garfieldInner.classList.remove('careta');
            estadoEmocional.ocupado = false;
            if (!estadoEmocional.dormindoAFK) favicon.setEstado('normal');
        }, 1600);
    }

    garfieldInner.addEventListener('click', () => {
        const agora = Date.now();
        if (agora - ultimoCliqueTs > JANELA_CLIQUE_MS) {
            cliquesRapidos = 0;
        }
        ultimoCliqueTs = agora;
        cliquesRapidos++;

        if (cliquesRapidos >= LIMITE_IRRITADO) {
            cliquesRapidos = 0;
            reagirIrritado();
        }
    });
}


// =============================================
// FAVICON VIVO DO GARFIELD
// =============================================
function initFaviconVivo() {
    const link = document.getElementById('favicon-garfield');
    if (!link) return { setEstado: () => {} };

    const baseInicio = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="34" r="26" fill="#fba919" stroke="#010101" stroke-width="3"/><polygon points="10,20 14,4 26,14" fill="#fba919" stroke="#010101" stroke-width="3" stroke-linejoin="round"/><polygon points="54,20 50,4 38,14" fill="#fba919" stroke="#010101" stroke-width="3" stroke-linejoin="round"/>`;
    const nariz = `<ellipse cx="32" cy="41" rx="5" ry="3.5" fill="#fbbfcb" stroke="#010101" stroke-width="2"/>`;

    const SVGS = {
        normal: `${baseInicio}<ellipse cx="24" cy="30" rx="8" ry="11" fill="#fff" stroke="#010101" stroke-width="2.5"/><ellipse cx="40" cy="30" rx="8" ry="11" fill="#fff" stroke="#010101" stroke-width="2.5"/><path d="M15 26 Q24 30 32 28 L32 18 L15 18 Z" fill="#fba919"/><path d="M32 28 Q40 30 49 26 L49 18 L32 18 Z" fill="#fba919"/><path d="M16 28 Q24 31 32 29" fill="none" stroke="#010101" stroke-width="2.5"/><path d="M32 29 Q40 31 48 28" fill="none" stroke="#010101" stroke-width="2.5"/><circle cx="28" cy="33" r="2.5" fill="#010101"/><circle cx="36" cy="33" r="2.5" fill="#010101"/>${nariz}<path d="M25 48 Q32 53 39 48" fill="none" stroke="#010101" stroke-width="2.5" stroke-linecap="round"/></svg>`,
        dormindo: `${baseInicio}<ellipse cx="24" cy="30" rx="8" ry="11" fill="#fba919" stroke="#010101" stroke-width="2.5"/><ellipse cx="40" cy="30" rx="8" ry="11" fill="#fba919" stroke="#010101" stroke-width="2.5"/><path d="M17 34 Q24 38 31 34" fill="none" stroke="#010101" stroke-width="2.5" stroke-linecap="round"/><path d="M33 34 Q40 38 47 34" fill="none" stroke="#010101" stroke-width="2.5" stroke-linecap="round"/>${nariz}<path d="M27 49 Q32 51 37 49" fill="none" stroke="#010101" stroke-width="2.5" stroke-linecap="round"/><text x="46" y="18" font-family="sans-serif" font-weight="700" font-size="14" fill="#010101">Z</text></svg>`,
        bravo: `${baseInicio}<ellipse cx="24" cy="30" rx="8" ry="11" fill="#fff" stroke="#010101" stroke-width="2.5"/><ellipse cx="40" cy="30" rx="8" ry="11" fill="#fff" stroke="#010101" stroke-width="2.5"/><path d="M15 23 L32 32 L32 18 L15 18 Z" fill="#fba919"/><path d="M32 32 L49 23 L49 18 L32 18 Z" fill="#fba919"/><line x1="16" y1="24" x2="32" y2="32" stroke="#010101" stroke-width="3" stroke-linecap="round"/><line x1="48" y1="24" x2="32" y2="32" stroke="#010101" stroke-width="3" stroke-linecap="round"/><circle cx="27" cy="34" r="2.5" fill="#010101"/><circle cx="37" cy="34" r="2.5" fill="#010101"/>${nariz}<path d="M25 51 Q32 46 39 51" fill="none" stroke="#010101" stroke-width="2.5" stroke-linecap="round"/></svg>`
    };

    let estadoAtual = 'normal';

    function setEstado(estado) {
        if (!SVGS[estado] || estado === estadoAtual) return;
        estadoAtual = estado;
        link.href = 'data:image/svg+xml,' + encodeURIComponent(SVGS[estado]);
    }

    return { setEstado };
}


// =============================================
// OLHOS SEGUEM O CURSOR EM TEMPO REAL
// =============================================
function initOlhosSeguemCursor(estadoEmocional) {
    const eyesContainer = document.getElementById('eyes');
    const eyeball1 = document.querySelector('.eyeball1');
    const eyeball2 = document.querySelector('.eyeball2');
    if (!eyesContainer || !eyeball1 || !eyeball2) return;

    function moverPupilas(clientX, clientY) {
        if (estadoEmocional.dormindoAFK) return;
        const rect = eyesContainer.getBoundingClientRect();
        const centroX = rect.left + rect.width / 2;
        const centroY = rect.top + rect.height / 2;

        const nx = Math.max(-1, Math.min(1, (clientX - centroX) / (window.innerWidth * 0.42)));
        const ny = Math.max(-1, Math.min(1, (clientY - centroY) / (window.innerHeight * 0.42)));

        const tx = (nx + 1) / 2;
        const ty = (ny + 1) / 2;

        const left1 = 44 + tx * 38;
        const left2 = 2 + tx * 38;
        const top = 164 + ty * 9;

        eyeball1.style.left = `${left1.toFixed(1)}px`;
        eyeball2.style.left = `${left2.toFixed(1)}px`;
        eyeball1.style.top = `${top.toFixed(1)}px`;
        eyeball2.style.top = `${top.toFixed(1)}px`;
    }

    document.addEventListener('mousemove', e => {
        moverPupilas(e.clientX, e.clientY);
    }, { passive: true });

    document.addEventListener('touchstart', e => {
        if (e.touches && e.touches[0]) {
            moverPupilas(e.touches[0].clientX, e.touches[0].clientY);
        }
    }, { passive: true });

    document.addEventListener('touchmove', e => {
        if (e.touches && e.touches[0]) {
            moverPupilas(e.touches[0].clientX, e.touches[0].clientY);
        }
    }, { passive: true });
}


// =============================================
// CARINHO NA TESTA (RONRONADO SINTETIZADO)
// =============================================
function tocarRonronar(duracaoSeg = 2.6) {
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        const ctx = new AudioCtx();
        const agora = ctx.currentTime;

        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        osc1.type = 'triangle';
        osc2.type = 'sine';
        osc1.frequency.setValueAtTime(26, agora);
        osc2.frequency.setValueAtTime(52, agora);

        const filtro = ctx.createBiquadFilter();
        filtro.type = 'lowpass';
        filtro.frequency.setValueAtTime(160, agora);

        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        lfo.frequency.setValueAtTime(0.45, agora);
        lfoGain.gain.setValueAtTime(0.08, agora);

        const masterGain = ctx.createGain();
        masterGain.gain.setValueAtTime(0.001, agora);
        masterGain.gain.linearRampToValueAtTime(0.18, agora + 0.35);
        masterGain.gain.setValueAtTime(0.18, agora + duracaoSeg - 0.5);
        masterGain.gain.linearRampToValueAtTime(0.0001, agora + duracaoSeg);

        lfo.connect(lfoGain);
        lfoGain.connect(masterGain.gain);

        osc1.connect(filtro);
        osc2.connect(filtro);
        filtro.connect(masterGain);
        masterGain.connect(ctx.destination);

        osc1.start(agora);
        osc2.start(agora);
        lfo.start(agora);

        osc1.stop(agora + duracaoSeg + 0.05);
        osc2.stop(agora + duracaoSeg + 0.05);
        lfo.stop(agora + duracaoSeg + 0.05);
        setTimeout(() => ctx.close().catch(() => {}), (duracaoSeg + 0.2) * 1000);
    } catch (err) {
        // Web Audio indisponível — falha silenciosa
    }
}

function initCarinhoTesta(speechBubble, estadoEmocional, segredos, favicon) {
    const zona = document.getElementById('zona-carinho');
    const garfieldInner = document.querySelector('.garfield-inner');
    const face = document.querySelector('.face');
    if (!zona || !garfieldInner || !face) return;

    const frasesCarinho = [
        'ok… não para. só mais cinco minutos.',
        'purrrr… você acabou de ganhar pontos comigo.',
        'tá aprovado. pode continuar fazendo carinho.',
        'se continuar assim eu até esqueço que tô com fome. quase.'
    ];

    let ultimoX = null;
    let ultimaDirecao = 0;
    let trocasDirecao = 0;
    let distanciaAcumulada = 0;
    let resetTimer = null;
    let emCooldown = false;

    function soltarCoracoes() {
        const icones = ['🧡', '✨', '💛'];
        for (let i = 0; i < 4; i++) {
            setTimeout(() => {
                const el = document.createElement('span');
                el.className = 'coracao-carinho';
                el.textContent = icones[i % icones.length];
                el.style.left = `${95 + Math.random() * 150}px`;
                el.style.top = `${25 + Math.random() * 45}px`;
                el.style.setProperty('--dx', `${Math.round((Math.random() - 0.5) * 45)}px`);
                face.appendChild(el);
                setTimeout(() => el.remove(), 1500);
            }, i * 240);
        }
    }

    function ativarCarinho() {
        if (emCooldown || estadoEmocional.ocupado) return;
        emCooldown = true;
        estadoEmocional.ocupado = true;

        garfieldInner.classList.add('carinho');
        favicon.setEstado('dormindo');
        tocarRonronar(2.6);
        soltarCoracoes();

        const frase = frasesCarinho[Math.floor(Math.random() * frasesCarinho.length)];
        speechBubble.mostrarFrase(frase, 3600);
        segredos.descobrir('carinho');

        setTimeout(() => {
            garfieldInner.classList.remove('carinho');
            estadoEmocional.ocupado = false;
            if (!estadoEmocional.dormindoAFK) favicon.setEstado('normal');
        }, 2600);

        setTimeout(() => {
            emCooldown = false;
        }, 4200);
    }

    function processarMovimento(clientX) {
        if (emCooldown || estadoEmocional.ocupado) return;
        if (ultimoX !== null) {
            const dx = clientX - ultimoX;
            const absDx = Math.abs(dx);
            if (absDx > 1 && absDx < 35) {
                distanciaAcumulada += absDx;
                const dir = dx > 0 ? 1 : -1;
                if (ultimaDirecao !== 0 && dir !== ultimaDirecao) {
                    trocasDirecao++;
                }
                ultimaDirecao = dir;

                if (distanciaAcumulada >= 160 && trocasDirecao >= 1) {
                    distanciaAcumulada = 0;
                    trocasDirecao = 0;
                    ultimoX = null;
                    ativarCarinho();
                    return;
                }
            }
        }
        ultimoX = clientX;
        clearTimeout(resetTimer);
        resetTimer = setTimeout(() => {
            ultimoX = null;
            ultimaDirecao = 0;
            trocasDirecao = 0;
            distanciaAcumulada = 0;
        }, 1200);
    }

    zona.addEventListener('mousemove', e => processarMovimento(e.clientX), { passive: true });
    zona.addEventListener('mouseleave', () => { ultimoX = null; });
    zona.addEventListener('touchmove', e => {
        if (e.touches && e.touches[0]) processarMovimento(e.touches[0].clientX);
    }, { passive: true });
    zona.addEventListener('touchend', () => { ultimoX = null; });
}


// =============================================
// MODO SONECA RELAX (CHUVA + RONRONADO AMBIENTE)
// =============================================
function initModoRelax(speechBubble) {
    const btnMenu = document.getElementById('menu-btn-relax');
    const labelMenu = document.getElementById('relax-label');
    const indicador = document.getElementById('relax-indicador');

    let ativo = false;
    let ctx = null;
    let masterGain = null;

    function atualizarUI() {
        if (btnMenu) btnMenu.classList.toggle('ativo', ativo);
        if (labelMenu) labelMenu.textContent = ativo ? 'Modo Relax: ON' : 'Modo Relax';
        if (indicador) indicador.classList.toggle('escondido', !ativo);
    }

    function iniciarAudio() {
        try {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            ctx = new AudioCtx();
            const agora = ctx.currentTime;

            masterGain = ctx.createGain();
            masterGain.gain.setValueAtTime(0.0001, agora);
            masterGain.gain.linearRampToValueAtTime(1, agora + 0.8);
            masterGain.connect(ctx.destination);

            // 1. Chuva suave (ruído rosa filtrado em loop)
            const sampleRate = ctx.sampleRate;
            const bufferLen = sampleRate * 3;
            const noiseBuffer = ctx.createBuffer(1, bufferLen, sampleRate);
            const data = noiseBuffer.getChannelData(0);
            let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
            for (let i = 0; i < bufferLen; i++) {
                const white = Math.random() * 2 - 1;
                b0 = 0.99886 * b0 + white * 0.0555179;
                b1 = 0.99332 * b1 + white * 0.0750759;
                b2 = 0.96900 * b2 + white * 0.1538520;
                b3 = 0.86650 * b3 + white * 0.3104856;
                b4 = 0.55000 * b4 + white * 0.5329522;
                b5 = -0.7616 * b5 - white * 0.0168980;
                data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.04;
                b6 = white * 0.115926;
            }

            const rainSource = ctx.createBufferSource();
            rainSource.buffer = noiseBuffer;
            rainSource.loop = true;

            const rainFilter = ctx.createBiquadFilter();
            rainFilter.type = 'lowpass';
            rainFilter.frequency.setValueAtTime(950, agora);

            const rainGain = ctx.createGain();
            rainGain.gain.setValueAtTime(0.32, agora);

            rainSource.connect(rainFilter);
            rainFilter.connect(rainGain);
            rainGain.connect(masterGain);
            rainSource.start(agora);

            // 2. Ronronado ritmado suave
            const purrOsc1 = ctx.createOscillator();
            const purrOsc2 = ctx.createOscillator();
            purrOsc1.type = 'triangle';
            purrOsc2.type = 'sine';
            purrOsc1.frequency.setValueAtTime(25, agora);
            purrOsc2.frequency.setValueAtTime(50, agora);

            const purrFilter = ctx.createBiquadFilter();
            purrFilter.type = 'lowpass';
            purrFilter.frequency.setValueAtTime(140, agora);

            const purrGain = ctx.createGain();
            purrGain.gain.setValueAtTime(0.08, agora);

            const lfo = ctx.createOscillator();
            const lfoGain = ctx.createGain();
            lfo.frequency.setValueAtTime(0.38, agora);
            lfoGain.gain.setValueAtTime(0.05, agora);

            lfo.connect(lfoGain);
            lfoGain.connect(purrGain.gain);

            purrOsc1.connect(purrFilter);
            purrOsc2.connect(purrFilter);
            purrFilter.connect(purrGain);
            purrGain.connect(masterGain);

            purrOsc1.start(agora);
            purrOsc2.start(agora);
            lfo.start(agora);
        } catch (err) {
            // Web Audio indisponível — falha silenciosa
        }
    }

    function pararAudio() {
        if (!ctx) return;
        const contextoAtual = ctx;
        const ganhoAtual = masterGain;
        ctx = null;
        masterGain = null;
        try {
            const agora = contextoAtual.currentTime;
            if (ganhoAtual) {
                ganhoAtual.gain.cancelScheduledValues(agora);
                ganhoAtual.gain.setValueAtTime(ganhoAtual.gain.value, agora);
                ganhoAtual.gain.linearRampToValueAtTime(0.0001, agora + 0.45);
            }
            setTimeout(() => contextoAtual.close().catch(() => {}), 500);
        } catch (err) {
            // falha silenciosa
        }
    }

    function alternarRelax() {
        ativo = !ativo;
        atualizarUI();
        if (ativo) {
            iniciarAudio();
            speechBubble.mostrarFrase('Modo soneca ativado. Só chuva, ronronado e zero obrigações.', 4000);
        } else {
            pararAudio();
        }
    }

    if (indicador) {
        indicador.addEventListener('click', () => {
            if (ativo) alternarRelax();
        });
    }

    atualizarUI();
    return { alternarRelax };
}


// =============================================
// CONTADOR SECRETO DE EASTER EGGS
// =============================================
function initSegredos() {
    const STORAGE_KEY = 'garfield_segredos';
    const CATALOGO = [
        { id: 'wpp', icone: '🕐', nome: 'Relógio secreto' },
        { id: 'irritado', icone: '😾', nome: 'Garfield irritado' },
        { id: 'mouse_rapido', icone: '💨', nome: 'Ignorado no vácuo' },
        { id: 'soneca', icone: '💤', nome: 'Soneca interrompida' },
        { id: 'aba', icone: '👀', nome: 'Abandonou a aba' },
        { id: 'velha', icone: '🏆', nome: 'Venceu o imbatível' },
        { id: 'chacoalhar', icone: '📱', nome: 'Terremoto no Garfield' },
        { id: 'bateria', icone: '🪫', nome: 'Bateria no fim' },
        { id: 'carinho', icone: '🧡', nome: 'Carinho na testa' }
    ];

    const btn = document.getElementById('segredos-contador');
    const texto = document.getElementById('segredos-texto');
    const overlay = document.getElementById('segredos-overlay');
    const popup = document.getElementById('segredos-popup');
    const fecharBtn = document.getElementById('fechar-segredos');
    const subtitulo = document.getElementById('segredos-subtitulo');
    const lista = document.getElementById('segredos-lista');

    const descobertos = new Set();
    try {
        const salvos = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
        if (Array.isArray(salvos)) {
            salvos.forEach(id => {
                if (CATALOGO.some(item => item.id === id)) descobertos.add(id);
            });
        }
    } catch (err) {
        // localStorage indisponível — segue apenas em memória
    }

    function salvar() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify([...descobertos]));
        } catch (err) {
            // falha silenciosa
        }
    }

    function renderizar() {
        const total = CATALOGO.length;
        const qtd = descobertos.size;
        texto.textContent = `🐾 ${qtd}/${total} segredos`;
        subtitulo.textContent = qtd === total
            ? `todos os ${total} segredos descobertos! 🍝`
            : `${qtd} de ${total} descobertos`;

        if (qtd > 0) {
            btn.classList.remove('escondido');
        }

        lista.innerHTML = CATALOGO.map(item => {
            const achou = descobertos.has(item.id);
            return `<li class="segredo-item${achou ? '' : ' bloqueado'}">
                <span class="segredo-icone">${achou ? item.icone : '🔒'}</span>
                <span>${achou ? item.nome : '???'}</span>
            </li>`;
        }).join('');
    }

    function descobrir(id) {
        if (!CATALOGO.some(item => item.id === id) || descobertos.has(id)) return;
        descobertos.add(id);
        salvar();
        renderizar();

        if (typeof gsap !== 'undefined') {
            gsap.fromTo(btn,
                { scale: 1 },
                { scale: 1.14, duration: 0.18, yoyo: true, repeat: 1, ease: 'power2.out' }
            );
        }
    }

    function abrirPopup() {
        renderizar();
        overlay.classList.remove('escondido');
        popup.classList.remove('escondido');
        popup.classList.add('aparecendo');
    }

    function fecharPopup() {
        overlay.classList.add('escondido');
        popup.classList.remove('aparecendo');
        popup.classList.add('escondido');
    }

    btn.addEventListener('click', abrirPopup);
    fecharBtn.addEventListener('click', fecharPopup);
    overlay.addEventListener('click', fecharPopup);
    document.addEventListener('keydown', e => {
        if (e.key === 'Escape' && !popup.classList.contains('escondido')) fecharPopup();
    });

    renderizar();
    return { descobrir };
}


// =============================================
// MODO SONECA (AFK)
// =============================================
function initModoSoneca(speechBubble, estadoEmocional, segredos, favicon) {
    const TEMPO_AFK_MS = 25000;
    const zzzContainer = document.getElementById('zzz-container');
    const face = document.querySelector('.face');
    let afkTimer = null;
    let zzzInterval = null;

    function criarZzz() {
        if (!zzzContainer) return;
        const letra = document.createElement('span');
        letra.className = 'zzz-letra';
        letra.textContent = Math.random() > 0.4 ? 'Z' : 'z';
        letra.style.fontSize = `${18 + Math.floor(Math.random() * 12)}px`;
        letra.style.left = `${10 + Math.floor(Math.random() * 25)}px`;
        zzzContainer.appendChild(letra);
        setTimeout(() => letra.remove(), 2500);
    }

    function dormirAFK() {
        if (estadoEmocional.dormindoAFK) return;
        estadoEmocional.dormindoAFK = true;
        const olhos = document.querySelectorAll('.eye.left, .eye.right');
        olhos.forEach(o => o.classList.add('dormindo'));
        favicon.setEstado('dormindo');
        criarZzz();
        zzzInterval = setInterval(criarZzz, 950);
    }

    function acordarAFK() {
        if (!estadoEmocional.dormindoAFK) return;
        estadoEmocional.dormindoAFK = false;
        clearInterval(zzzInterval);
        zzzInterval = null;
        if (zzzContainer) zzzContainer.innerHTML = '';

        const olhos = document.querySelectorAll('.eye.left, .eye.right');
        olhos.forEach(o => o.classList.remove('dormindo'));
        if (!estadoEmocional.ocupado) favicon.setEstado('normal');

        if (face && typeof gsap !== 'undefined') {
            gsap.fromTo(face,
                { y: 0 },
                { y: -12, duration: 0.12, yoyo: true, repeat: 1, ease: 'power2.out' }
            );
        }

        speechBubble.mostrarFrase('EU TAVA ACORDADO! Só descansando as pálpebras.', 4000);
        segredos.descobrir('soneca');
    }

    function registrarAtividade() {
        if (estadoEmocional.dormindoAFK) {
            acordarAFK();
        }
        clearTimeout(afkTimer);
        afkTimer = setTimeout(dormirAFK, TEMPO_AFK_MS);
    }

    ['mousemove', 'mousedown', 'touchstart', 'keydown', 'scroll'].forEach(evt => {
        document.addEventListener(evt, registrarAtividade, { passive: true });
    });

    afkTimer = setTimeout(dormirAFK, TEMPO_AFK_MS);
}


// =============================================
// CHACOALHAR O CELULAR (devicemotion)
// =============================================
function initChacoalhar(speechBubble, estadoEmocional, segredos, favicon) {
    if (typeof window.DeviceMotionEvent === 'undefined') return;

    const garfieldInner = document.querySelector('.garfield-inner');
    let ultimoX = null, ultimoY = null, ultimoZ = null;
    let emCooldown = false;
    const LIMITE_CHACOALHO = 22;

    window.addEventListener('devicemotion', event => {
        const acc = event.accelerationIncludingGravity || event.acceleration;
        if (!acc || acc.x === null || acc.y === null || acc.z === null) return;

        if (ultimoX !== null) {
            const delta = Math.abs(acc.x - ultimoX) + Math.abs(acc.y - ultimoY) + Math.abs(acc.z - ultimoZ);
            if (delta > LIMITE_CHACOALHO && !emCooldown) {
                emCooldown = true;
                garfieldInner.classList.add('tremendo', 'careta');
                favicon.setEstado('bravo');
                speechBubble.mostrarFrase('PARA DE BALANÇAR, EU ACABEI DE COMER!', 3800);
                segredos.descobrir('chacoalhar');

                setTimeout(() => {
                    garfieldInner.classList.remove('tremendo');
                    if (!estadoEmocional.ocupado) {
                        garfieldInner.classList.remove('careta');
                        if (!estadoEmocional.dormindoAFK) favicon.setEstado('normal');
                    }
                }, 1200);

                setTimeout(() => {
                    emCooldown = false;
                }, 3000);
            }
        }

        ultimoX = acc.x;
        ultimoY = acc.y;
        ultimoZ = acc.z;
    });
}


// =============================================
// TROCA DE ABA (visibilitychange)
// =============================================
function initTrocaAba(speechBubble, segredos, favicon) {
    const tituloOriginal = document.title || 'regiss.me';
    const titulosSaida = [
        'ei, volta com a lasanha 🍝',
        'tá me ignorando? ok.'
    ];
    let saiuDaAba = false;

    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            saiuDaAba = true;
            document.title = titulosSaida[Math.floor(Math.random() * titulosSaida.length)];
            favicon.setEstado('bravo');
        } else if (saiuDaAba) {
            saiuDaAba = false;
            document.title = tituloOriginal;
            favicon.setEstado('normal');
            speechBubble.mostrarFrase('Achei que tinha ido buscar comida. Decepcionado.', 4000);
            segredos.descobrir('aba');
        }
    });
}


// =============================================
// MEMÓRIA DE VISITAS (localStorage)
// =============================================
function initMemoriaVisitas(speechBubble) {
    const STORAGE_KEY = 'garfield_visitas';
    let visitas = 1;
    try {
        visitas = (parseInt(localStorage.getItem(STORAGE_KEY), 10) || 0) + 1;
        localStorage.setItem(STORAGE_KEY, String(visitas));
    } catch (err) {
        return;
    }

    if (visitas <= 1) return;

    let mensagem;
    if (visitas === 2) {
        mensagem = 'Você de novo?';
    } else if (visitas === 3) {
        mensagem = 'Terceira vez aqui. Já tá virando rotina.';
    } else if (visitas === 5) {
        mensagem = 'Já pode dividir o aluguel.';
    } else if (visitas === 10) {
        mensagem = 'A gente já é oficialmente colegas de sofá.';
    } else {
        mensagem = `Visita #${visitas}. Ainda não tem lasanha.`;
    }

    setTimeout(() => {
        if (speechBubble.balao.classList.contains('escondido')) {
            speechBubble.mostrarFrase(mensagem, 4000);
        }
    }, 1800);
}


// =============================================
// BATERIA BAIXA (navigator.getBattery)
// =============================================
function initBateriaBaixa(speechBubble, segredos) {
    if (typeof navigator.getBattery !== 'function') return;

    let alertou = false;

    function verificarBateria(battery) {
        if (alertou) return;
        if (battery.level < 0.2 && !battery.charging) {
            alertou = true;
            speechBubble.mostrarFrase('Sua bateria tá acabando. Igual minha vontade de levantar.', 4500);
            segredos.descobrir('bateria');
        }
    }

    navigator.getBattery().then(battery => {
        setTimeout(() => verificarBateria(battery), 3500);
        battery.addEventListener('levelchange', () => verificarBateria(battery));
        battery.addEventListener('chargingchange', () => verificarBateria(battery));
    }).catch(() => {
        // API indisponível — falha silenciosa
    });
}


// =============================================
// MENU DE PROJETOS
// =============================================
function initProjetosPopup() {
    const container = document.getElementById('projetos-flutuante');
    const toggle = document.getElementById('projetos-toggle');
    const painel = document.getElementById('projetos-painel');
    const itens = painel.querySelectorAll('.menu-item');

    let aberto = false;

    function abrir() {
        if (aberto) return;
        aberto = true;

        container.classList.add('aberto');
        toggle.setAttribute('aria-expanded', 'true');
        painel.classList.remove('escondido');

        gsap.fromTo(toggle,
            { rotate: 0 },
            { rotate: 180, duration: 0.35, ease: 'back.out(2)' }
        );

        gsap.fromTo(painel,
            { opacity: 0, y: 14, scale: 0.9 },
            { opacity: 1, y: 0, scale: 1, duration: 0.5, ease: 'elastic.out(1, 0.65)' }
        );

        gsap.fromTo(itens,
            { opacity: 0, y: 10 },
            { opacity: 1, y: 0, duration: 0.3, stagger: 0.045, delay: 0.08, ease: 'power2.out' }
        );
    }

    function fechar() {
        if (!aberto) return;
        aberto = false;

        container.classList.remove('aberto');
        toggle.setAttribute('aria-expanded', 'false');

        gsap.to(toggle, {
            rotate: 0,
            duration: 0.3,
            ease: 'power2.out'
        });

        gsap.to(painel, {
            opacity: 0,
            y: 10,
            scale: 0.92,
            duration: 0.22,
            ease: 'power2.in',
            onComplete: () => painel.classList.add('escondido')
        });
    }

    toggle.addEventListener('click', () => {
        aberto ? fechar() : abrir();
    });

    document.addEventListener('click', event => {
        if (aberto && !container.contains(event.target)) fechar();
    });

    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && aberto) fechar();
    });

    itens.forEach(item => {
        if (item.tagName === 'A') item.addEventListener('click', fechar);
    });
}


// =============================================
// INICIALIZAÇÃO
// =============================================
initEscalaResponsiva();
initCursor();
initClock();
initConfeteKeyframes();

// Estado compartilhado entre reações que mexem na expressão do Garfield
// (evita interações simultâneas com a expressão do Garfield)
const estadoEmocional = { ocupado: false, dormindoAFK: false };

initPiscar(estadoEmocional);

const favicon = initFaviconVivo();
const segredos = initSegredos();
const speechBubble = initSpeechBubble();
initOlhosSeguemCursor(estadoEmocional);
initMouseSpeed(estadoEmocional, segredos, favicon);
initWhatsapp(segredos);
const spotify = initSpotify();
const ticTacToe = initTicTacToe(speechBubble, segredos);
const modoRelax = initModoRelax(speechBubble);

initFloatingMenu({
    abrirSpotify: spotify.abrirPopup,
    abrirVelha: ticTacToe.abrirVelha,
    alternarRelax: modoRelax.alternarRelax
});

initProjetosPopup();
initGarfieldInteracoes(speechBubble, estadoEmocional, segredos, favicon);
initCarinhoTesta(speechBubble, estadoEmocional, segredos, favicon);
initModoSoneca(speechBubble, estadoEmocional, segredos, favicon);
initChacoalhar(speechBubble, estadoEmocional, segredos, favicon);
initTrocaAba(speechBubble, segredos, favicon);
initMemoriaVisitas(speechBubble);
initBateriaBaixa(speechBubble, segredos);
