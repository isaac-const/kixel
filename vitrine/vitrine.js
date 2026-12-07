// Vitrine do Kixel: textos em três idiomas, abas de funções com vídeo, modal e galeria.
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // arquivo de mídia de cada função (media/<arquivo>.mp4|webm|gif)
  var FUNCOES = [
    ['desenhar', 'desenhar'], ['selecao', 'selecao'], ['camadas', 'camadas'], ['animacao', 'animacao'],
    ['exportar', 'exportar'], ['infinita', 'tela-infinita'], ['idiomas', 'idiomas'], ['celular', 'celular']
  ];
  var PRINTS = [['editor', 's7'], ['celular', 's5 tall'], ['animacao', 's4'], ['camadas', 's4'], ['exportar', 's4'], ['mosaico', 's7'], ['ingles', 's5']];

  var T = {
    pt: {
      skip: 'Ir para o conteúdo', gh: 'GitHub', pausar: 'Pausar', tocar: 'Tocar', ampliar: 'Ampliar', gif: 'Baixar GIF', copiar: 'Copiar', copiado: 'Copiado', full: 'Tela cheia', fechar: 'Fechar',
      tema: ['Mudar para o tema claro', 'Mudar para o tema escuro'],
      nav: { funcoes: 'Funções', galeria: 'Galeria', jogos: 'Para jogos', rodar: 'Rodar' },
      hero: { kicker: 'Editor de pixel art · no navegador', titulo: 'Pixel art em uma tela infinita.', texto: 'O Kixel junta vários quadros, camadas, animação com player e exportação para Aseprite, GIF e Godot. Sem conta, e tudo fica salvo no seu computador.', ver: 'Ver funcionando', rodar: 'Rodar no meu computador' },
      tag: { camadas: 'Camadas', anim: 'Animação', sheet: 'Sprite sheet' },
      n: { formatos: 'formatos de exportação', idiomas: 'idiomas na interface', fps: 'FPS no player de animação', px: 'px no maior lado de um quadro' },
      f: { titulo: 'Veja cada função funcionando', sub: 'Todas as gravações são do app de verdade, com dados de exemplo.' },
      g: { titulo: 'A interface, de perto', sub: 'Clique em uma imagem para ampliar.' },
      j: { titulo: 'Do desenho ao jogo', sub: 'O mesmo arquivo segue do quadro em branco até o motor, sem passos manuais no meio.', s1t: 'Desenhe', s1: 'Lápis, formas, degradê e paletas clássicas, em quadros de até 2048 × 2048 px.', s2t: 'Anime', s2: 'Frames em um contêiner viram animação. Grupos como andar e atacar viram tags.', s3t: 'Exporte', s3: 'Cada tag vai para o GIF, o .aseprite e o Godot como uma animação separada.' },
      x: { png: 'de 1× a 16×, com ou sem fundo, ou copiado para a área de transferência', gif: 'animado, com a tag escolhida', ase: 'camadas, mesclagem, frames e tags; também importa', sheet: 'PNG + JSON no formato do Aseprite; também importa em grade', godot: 'nome.png e nome.tres (SpriteFrames), uma animação por tag', svg: 'vetor do quadro, sem borrar' },
      r: { titulo: 'Rode no seu computador', texto: 'Precisa de Node 22 ou mais novo. O editor abre em localhost:5190 e salva tudo no próprio navegador.', codigo: 'Ver o código no GitHub', log: 'Histórico de mudanças' },
      d1: 'Núcleo em TypeScript puro, sem framework de interface.', d2: 'Renderização em WebGL2: os quadros de uma página saem em uma só chamada de desenho.', d3: 'Desfazer por diferença: guarda só a área alterada de cada traço.', d4: 'Tudo salvo no navegador (IndexedDB). O arquivo .kixel leva o projeto para outro lugar.',
      foot: 'Gravações e capturas feitas no app real, com dados de exemplo.',
      funcoes: {
        desenhar: ['Desenhe com precisão', 'Lápis, espelho e balde', 'O lápis tira os cantos em L sozinho (pixel perfect). Com o espelho ligado, só um lado é desenhado e o outro aparece junto.', ['Pincel de 1 a 32 px e opacidade de 1 a 100%', 'Espelho horizontal e vertical, balde, sombra e pontilhado', '11 paletas prontas, como Game Boy, NES e PICO-8']],
        selecao: ['Selecione e transforme', 'Varinha, retângulo e laço', 'Escolha pixels por retângulo, laço ou varinha mágica, arraste para mover e espelhe ou gire sem borrar.', ['Varinha por cores parecidas, com tolerância ajustável', 'Esticar pelas 8 alças sem borrar os pixels', 'Shift+H e Shift+V espelham, Shift+R gira 90°']],
        camadas: ['Camadas de verdade', 'Mesclagem e opacidade', 'Cada quadro tem camadas próprias, com opacidade e modos de mesclagem. Aqui, um chapéu em outra camada, em Multiplicar.', ['Multiplicar, tela, sobrepor e somar', 'Duplicar, subir, descer, ocultar e mesclar', 'Travar transparência para só trocar a cor']],
        animacao: ['Anime em segundos', 'Sprite sheet vira animação', 'Importe uma sprite sheet e ela vira uma animação com player na tela. Separe grupos de frames em tags, como andar e atacar.', ['FPS até 120 e velocidade de 0,1× a 10×', 'Onion skin com 1 a 3 frames de cada lado', 'Janela para reordenar frames e criar tags']],
        exportar: ['Exporte para onde for', 'PNG, GIF, Aseprite e Godot', 'Do mesmo quadro saem PNG ampliado, SVG, GIF, sprite sheet com JSON, arquivo .aseprite e SpriteFrames do Godot 4.', ['PNG de 1× a 16× ou escala automática', 'GIF e .aseprite levam só a tag escolhida', 'Godot: gera nome.png e nome.tres, uma animação por tag']],
        infinita: ['Uma tela infinita', 'Quadros, contêineres e notas', 'Quadros, imagens de referência e notas moram na mesma tela. Selecione vários, agrupe em um contêiner e arraste tudo junto.', ['Quadros de até 2048 × 2048 px', 'Alinhar, distribuir e linhas-guia que grudam', 'Os quadros de uma página saem em uma chamada de desenho no WebGL2']],
        idiomas: ['Em português, inglês e espanhol', 'Troca na hora', 'O idioma segue o do navegador e muda na hora, pelo menu do logo ou pela tela inicial.', ['Menu, painéis, dicas e avisos traduzidos', 'Sem recarregar a página', 'O mesmo editor para quem fala qualquer um dos três']],
        celular: ['Também no celular', 'Layout de ilhas e toque', 'Em telas de até 900 px o editor vira um layout de ilhas. Um dedo desenha, dois dedos movem e dão zoom.', ['Pinça para dar zoom', 'Toque rápido com 2 dedos desfaz', 'Toque longo abre o menu do que está sob o dedo']]
      },
      prints: { editor: 'Editor: lápis, espelho e paleta', celular: 'No celular', animacao: 'Animação com player', camadas: 'Camadas e mesclagem', exportar: 'Exportar sprite sheet', mosaico: '2 mil quadros na mesma tela', ingles: 'Interface em inglês' }
    },
    en: {
      skip: 'Skip to content', gh: 'GitHub', pausar: 'Pause', tocar: 'Play', ampliar: 'Enlarge', gif: 'Download GIF', copiar: 'Copy', copiado: 'Copied', full: 'Full screen', fechar: 'Close',
      tema: ['Switch to light theme', 'Switch to dark theme'],
      nav: { funcoes: 'Features', galeria: 'Gallery', jogos: 'For games', rodar: 'Run it' },
      hero: { kicker: 'Pixel art editor · in the browser', titulo: 'Pixel art on an infinite canvas.', texto: 'Kixel brings many frames, layers, animation with a player and export to Aseprite, GIF and Godot together. No account, and everything stays saved on your computer.', ver: 'See it working', rodar: 'Run it on my computer' },
      tag: { camadas: 'Layers', anim: 'Animation', sheet: 'Sprite sheet' },
      n: { formatos: 'export formats', idiomas: 'interface languages', fps: 'FPS in the animation player', px: 'px on the longest side of a frame' },
      f: { titulo: 'See every feature working', sub: 'Every recording comes from the real app, with sample data.' },
      g: { titulo: 'The interface, up close', sub: 'Click an image to enlarge it.' },
      j: { titulo: 'From drawing to game', sub: 'The same file goes from the blank frame to the engine, with no manual steps in between.', s1t: 'Draw', s1: 'Pencil, shapes, gradients and classic palettes, in frames up to 2048 × 2048 px.', s2t: 'Animate', s2: 'Frames in a container become an animation. Groups like walk and attack become tags.', s3t: 'Export', s3: 'Each tag goes to the GIF, the .aseprite and Godot as a separate animation.' },
      x: { png: 'from 1× to 16×, with or without background, or copied to the clipboard', gif: 'animated, with the chosen tag', ase: 'layers, blending, frames and tags; also imports', sheet: 'PNG + JSON in the Aseprite format; also imports as a grid', godot: 'name.png and name.tres (SpriteFrames), one animation per tag', svg: 'vector of the frame, never blurry' },
      r: { titulo: 'Run it on your computer', texto: 'Needs Node 22 or newer. The editor opens at localhost:5190 and saves everything in the browser itself.', codigo: 'See the code on GitHub', log: 'Changelog' },
      d1: 'Plain TypeScript core, no UI framework.', d2: 'WebGL2 rendering: the frames of a page are drawn in a single draw call.', d3: 'Diff-based undo: it stores only the changed area of each stroke.', d4: 'Everything saved in the browser (IndexedDB). The .kixel file takes a project elsewhere.',
      foot: 'Recordings and screenshots made in the real app, with sample data.',
      funcoes: {
        desenhar: ['Draw with precision', 'Pencil, mirror and bucket', 'The pencil removes L-shaped corners by itself (pixel perfect). With mirror on, you draw one side and the other appears too.', ['Brush from 1 to 32 px and opacity from 1 to 100%', 'Horizontal and vertical mirror, bucket, shade and dithering', '11 ready-made palettes, like Game Boy, NES and PICO-8']],
        selecao: ['Select and transform', 'Wand, rectangle and lasso', 'Pick pixels with a rectangle, lasso or magic wand, drag to move, and flip or rotate without blurring.', ['Wand by similar colors, with adjustable tolerance', 'Stretch with the 8 handles without blurring pixels', 'Shift+H and Shift+V flip, Shift+R rotates 90°']],
        camadas: ['Real layers', 'Blending and opacity', 'Each frame has its own layers, with opacity and blend modes. Here, a hat on another layer, set to Multiply.', ['Multiply, screen, overlay and add', 'Duplicate, move up, move down, hide and merge', 'Lock transparency to only change the color']],
        animacao: ['Animate in seconds', 'A sprite sheet becomes an animation', 'Import a sprite sheet and it becomes an animation with an on-screen player. Group frames into tags, like walk and attack.', ['Up to 120 FPS and speed from 0.1× to 10×', 'Onion skin with 1 to 3 frames on each side', 'A window to reorder frames and create tags']],
        exportar: ['Export anywhere', 'PNG, GIF, Aseprite and Godot', 'From the same frame you get enlarged PNG, SVG, GIF, sprite sheet with JSON, .aseprite file and Godot 4 SpriteFrames.', ['PNG from 1× to 16× or automatic scale', 'GIF and .aseprite carry only the chosen tag', 'Godot: generates name.png and name.tres, one animation per tag']],
        infinita: ['An infinite canvas', 'Frames, containers and notes', 'Frames, reference images and notes live on the same canvas. Select several, group them into a container and drag everything together.', ['Frames up to 2048 × 2048 px', 'Align, distribute and snapping guide lines', 'The frames of a page are drawn in one WebGL2 draw call']],
        idiomas: ['In Portuguese, English and Spanish', 'Switches instantly', 'The language follows the browser and changes instantly, from the logo menu or the start screen.', ['Menu, panels, tips and messages translated', 'No page reload', 'The same editor for speakers of any of the three']],
        celular: ['On your phone too', 'Island layout and touch', 'On screens up to 900 px the editor turns into an island layout. One finger draws, two fingers move and zoom.', ['Pinch to zoom', 'A quick two-finger tap undoes', 'A long press opens the menu for what is under your finger']]
      },
      prints: { editor: 'Editor: pencil, mirror and palette', celular: 'On a phone', animacao: 'Animation with player', camadas: 'Layers and blending', exportar: 'Export sprite sheet', mosaico: '2,000 frames on the same canvas', ingles: 'Interface in English' }
    },
    es: {
      skip: 'Ir al contenido', gh: 'GitHub', pausar: 'Pausar', tocar: 'Reproducir', ampliar: 'Ampliar', gif: 'Descargar GIF', copiar: 'Copiar', copiado: 'Copiado', full: 'Pantalla completa', fechar: 'Cerrar',
      tema: ['Cambiar al tema claro', 'Cambiar al tema oscuro'],
      nav: { funcoes: 'Funciones', galeria: 'Galería', jogos: 'Para juegos', rodar: 'Ejecutar' },
      hero: { kicker: 'Editor de pixel art · en el navegador', titulo: 'Pixel art en un lienzo infinito.', texto: 'Kixel reúne varios cuadros, capas, animación con reproductor y exportación a Aseprite, GIF y Godot. Sin cuenta, y todo queda guardado en tu computadora.', ver: 'Verlo funcionando', rodar: 'Ejecutarlo en mi computadora' },
      tag: { camadas: 'Capas', anim: 'Animación', sheet: 'Sprite sheet' },
      n: { formatos: 'formatos de exportación', idiomas: 'idiomas en la interfaz', fps: 'FPS en el reproductor de animación', px: 'px en el lado mayor de un cuadro' },
      f: { titulo: 'Mira cada función funcionando', sub: 'Todas las grabaciones son de la app real, con datos de ejemplo.' },
      g: { titulo: 'La interfaz, de cerca', sub: 'Haz clic en una imagen para ampliarla.' },
      j: { titulo: 'Del dibujo al juego', sub: 'El mismo archivo va del cuadro en blanco al motor, sin pasos manuales en el medio.', s1t: 'Dibuja', s1: 'Lápiz, formas, degradado y paletas clásicas, en cuadros de hasta 2048 × 2048 px.', s2t: 'Anima', s2: 'Los frames de un contenedor se vuelven una animación. Grupos como caminar y atacar se vuelven tags.', s3t: 'Exporta', s3: 'Cada tag va al GIF, al .aseprite y a Godot como una animación separada.' },
      x: { png: 'de 1× a 16×, con o sin fondo, o copiado al portapapeles', gif: 'animado, con el tag elegido', ase: 'capas, mezcla, frames y tags; también importa', sheet: 'PNG + JSON en el formato de Aseprite; también importa en cuadrícula', godot: 'nombre.png y nombre.tres (SpriteFrames), una animación por tag', svg: 'vector del cuadro, sin borrosidad' },
      r: { titulo: 'Ejecútalo en tu computadora', texto: 'Necesita Node 22 o más nuevo. El editor abre en localhost:5190 y guarda todo en el propio navegador.', codigo: 'Ver el código en GitHub', log: 'Historial de cambios' },
      d1: 'Núcleo en TypeScript puro, sin framework de interfaz.', d2: 'Renderizado en WebGL2: los cuadros de una página se dibujan en una sola llamada.', d3: 'Deshacer por diferencia: guarda solo el área cambiada de cada trazo.', d4: 'Todo guardado en el navegador (IndexedDB). El archivo .kixel lleva el proyecto a otro lugar.',
      foot: 'Grabaciones y capturas hechas en la app real, con datos de ejemplo.',
      funcoes: {
        desenhar: ['Dibuja con precisión', 'Lápiz, espejo y balde', 'El lápiz quita solo las esquinas en L (pixel perfect). Con el espejo activado, dibujas un lado y el otro aparece junto.', ['Pincel de 1 a 32 px y opacidad de 1 a 100%', 'Espejo horizontal y vertical, balde, sombra y punteado', '11 paletas listas, como Game Boy, NES y PICO-8']],
        selecao: ['Selecciona y transforma', 'Varita, rectángulo y lazo', 'Elige píxeles con rectángulo, lazo o varita mágica, arrastra para mover y voltea o gira sin desenfocar.', ['Varita por colores parecidos, con tolerancia ajustable', 'Estirar con las 8 asas sin desenfocar los píxeles', 'Shift+H y Shift+V voltean, Shift+R gira 90°']],
        camadas: ['Capas de verdad', 'Mezcla y opacidad', 'Cada cuadro tiene capas propias, con opacidad y modos de mezcla. Aquí, un sombrero en otra capa, en Multiplicar.', ['Multiplicar, trama, superponer y sumar', 'Duplicar, subir, bajar, ocultar y combinar', 'Bloquear transparencia para cambiar solo el color']],
        animacao: ['Anima en segundos', 'Una sprite sheet se vuelve animación', 'Importa una sprite sheet y se vuelve una animación con reproductor en pantalla. Separa grupos de frames en tags, como caminar y atacar.', ['Hasta 120 FPS y velocidad de 0,1× a 10×', 'Onion skin con 1 a 3 frames a cada lado', 'Ventana para reordenar frames y crear tags']],
        exportar: ['Exporta a donde quieras', 'PNG, GIF, Aseprite y Godot', 'Del mismo cuadro salen PNG ampliado, SVG, GIF, sprite sheet con JSON, archivo .aseprite y SpriteFrames de Godot 4.', ['PNG de 1× a 16× o escala automática', 'GIF y .aseprite llevan solo el tag elegido', 'Godot: genera nombre.png y nombre.tres, una animación por tag']],
        infinita: ['Un lienzo infinito', 'Cuadros, contenedores y notas', 'Cuadros, imágenes de referencia y notas viven en el mismo lienzo. Selecciona varios, agrúpalos en un contenedor y arrastra todo junto.', ['Cuadros de hasta 2048 × 2048 px', 'Alinear, distribuir y guías que se pegan', 'Los cuadros de una página se dibujan en una llamada de WebGL2']],
        idiomas: ['En portugués, inglés y español', 'Cambia al instante', 'El idioma sigue al del navegador y cambia al instante, desde el menú del logo o la pantalla de inicio.', ['Menú, paneles, consejos y avisos traducidos', 'Sin recargar la página', 'El mismo editor para quien hable cualquiera de los tres']],
        celular: ['También en el celular', 'Diseño de islas y toque', 'En pantallas de hasta 900 px el editor pasa a un diseño de islas. Un dedo dibuja, dos dedos mueven y hacen zoom.', ['Pellizco para hacer zoom', 'Toque rápido con 2 dedos deshace', 'Toque largo abre el menú de lo que está bajo el dedo']]
      },
      prints: { editor: 'Editor: lápiz, espejo y paleta', celular: 'En el celular', animacao: 'Animación con reproductor', camadas: 'Capas y mezcla', exportar: 'Exportar sprite sheet', mosaico: '2 mil cuadros en el mismo lienzo', ingles: 'Interfaz en inglés' }
    }
  };

  var lang = 'pt', atual = 'desenhar';
  var get = function (o, path) { return path.split('.').reduce(function (a, k) { return a && a[k]; }, o); };
  var store = function (k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };

  /* ---------- idioma ---------- */
  function aplicarIdioma(l) {
    lang = T[l] ? l : 'pt'; store('kixel-vitrine-lang', lang);
    document.documentElement.lang = lang === 'pt' ? 'pt-BR' : lang;
    document.querySelectorAll('[data-i18n]').forEach(function (el) { var v = get(T[lang], el.dataset.i18n); if (typeof v === 'string') el.textContent = v; });
    document.querySelectorAll('#langs button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.lang === lang)); });
    $('#pausar').textContent = $('#featVideo').paused ? T[lang].tocar : T[lang].pausar;
    var dark = document.documentElement.dataset.theme === 'dark'; $('#tema').setAttribute('aria-label', dark ? T[lang].tema[0] : T[lang].tema[1]);
    montarAbas(); mostrar(atual, true); montarGaleria();
  }

  /* ---------- funções (abas + vídeo) ---------- */
  function montarAbas() {
    var box = $('#tabs'); box.innerHTML = '';
    FUNCOES.forEach(function (f) {
      var d = T[lang].funcoes[f[0]], b = document.createElement('button');
      b.type = 'button'; b.className = 'tab'; b.setAttribute('role', 'tab'); b.id = 'tab-' + f[0]; b.dataset.id = f[0];
      b.setAttribute('aria-selected', String(f[0] === atual)); b.tabIndex = f[0] === atual ? 0 : -1;
      b.innerHTML = '<b></b><span></span>'; b.firstChild.textContent = d[0]; b.lastChild.textContent = d[1];
      b.addEventListener('click', function () { mostrar(f[0]); });
      b.addEventListener('keydown', function (e) {
        var i = FUNCOES.findIndex(function (x) { return x[0] === f[0]; }), n = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0;
        if (!n) return; e.preventDefault(); var alvo = FUNCOES[(i + n + FUNCOES.length) % FUNCOES.length][0]; mostrar(alvo); $('#tab-' + alvo).focus();
      });
      box.appendChild(b);
    });
  }
  function arquivo(id) { return FUNCOES.filter(function (f) { return f[0] === id; })[0][1]; }
  function mostrar(id, soTexto) {
    atual = id; var d = T[lang].funcoes[id], base = 'media/' + arquivo(id), v = $('#featVideo');
    document.querySelectorAll('.tab').forEach(function (b) { var on = b.dataset.id === id; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
    $('#painel').setAttribute('aria-labelledby', 'tab-' + id);
    $('#fTitulo').textContent = d[0]; $('#fTexto').textContent = d[2];
    var ul = $('#fLista'); ul.innerHTML = ''; d[3].forEach(function (t) { var li = document.createElement('li'); li.textContent = t; ul.appendChild(li); });
    v.setAttribute('aria-label', d[0] + ': ' + d[1]);
    var gif = $('#gif'); if (id === 'tela-infinita' || id === 'infinita') { gif.hidden = true; } else { gif.hidden = false; gif.href = base + '.gif'; gif.setAttribute('download', arquivo(id) + '.gif'); }
    if (soTexto && v.dataset.id === id) return;
    v.dataset.id = id; v.poster = base + '-poster.jpg'; v.innerHTML = '<source src="' + base + '.webm" type="video/webm"><source src="' + base + '.mp4" type="video/mp4">'; v.load();
    if (!reduce) v.play().catch(function () {}); $('#pausar').textContent = reduce ? T[lang].tocar : T[lang].pausar;
  }
  $('#pausar').addEventListener('click', function () { var v = $('#featVideo'); if (v.paused) { v.play(); this.dataset.manual = ''; this.textContent = T[lang].pausar; } else { v.pause(); this.dataset.manual = '1'; this.textContent = T[lang].tocar; } });

  /* ---------- janelas de ampliar ---------- */
  var modal = $('#modal'), mv = $('#mVideo'), lb = $('#lightbox');
  $('#ampliar').addEventListener('click', function () {
    var base = 'media/' + arquivo(atual); $('#mTitulo').textContent = T[lang].funcoes[atual][0];
    mv.innerHTML = '<source src="' + base + '.webm" type="video/webm"><source src="' + base + '.mp4" type="video/mp4">'; mv.load(); modal.showModal(); mv.play().catch(function () {});
  });
  function fechar(d) { return function () { d.close(); }; }
  $('#mFechar').addEventListener('click', fechar(modal)); $('#lFechar').addEventListener('click', fechar(lb));
  $('#mFull').addEventListener('click', function () { (mv.requestFullscreen || mv.webkitRequestFullscreen || function () {}).call(mv); });
  [modal, lb].forEach(function (d) { d.addEventListener('click', function (e) { if (e.target === d) d.close(); }); });
  modal.addEventListener('close', function () { mv.pause(); mv.innerHTML = ''; });

  /* ---------- galeria ---------- */
  function montarGaleria() {
    var g = $('#gal'); g.innerHTML = '';
    PRINTS.forEach(function (p) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'shot ' + p[1];
      var legenda = T[lang].prints[p[0]];
      b.innerHTML = '<img loading="lazy" decoding="async" width="1920" height="1200" alt=""><figcaption></figcaption>';
      var img = b.firstChild; img.src = 'media/prints/' + p[0] + '.jpg'; img.alt = legenda; b.lastChild.textContent = legenda;
      b.addEventListener('click', function () { $('#lTitulo').textContent = legenda; var li = $('#lImg'); li.src = img.src; li.alt = legenda; lb.showModal(); });
      g.appendChild(b);
    });
  }

  /* ---------- tema, copiar, vídeo do topo ---------- */
  function tema(t) { document.documentElement.dataset.theme = t; store('kixel-vitrine-theme', t); document.querySelector('meta[name=theme-color]').content = t === 'dark' ? '#14151a' : '#f5f6f3'; $('#tema').setAttribute('aria-label', t === 'dark' ? T[lang].tema[0] : T[lang].tema[1]); }
  $('#tema').addEventListener('click', function () { tema(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'); });
  $('#langs').addEventListener('click', function (e) { var b = e.target.closest('button[data-lang]'); if (b) aplicarIdioma(b.dataset.lang); });
  $('#copiar').addEventListener('click', function () {
    var b = this; navigator.clipboard.writeText($('#cmd').textContent).then(function () { b.textContent = T[lang].copiado; setTimeout(function () { b.textContent = T[lang].copiar; }, 1600); });
  });
  var hero = $('#heroVideo');
  if (!reduce) { new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) hero.play().catch(function () {}); else hero.pause(); }); }, { threshold: 0.25 }).observe(hero); }
  var fv = $('#featVideo');
  if (!reduce) { new IntersectionObserver(function (es) { es.forEach(function (e) { var b = $('#pausar'); if (e.isIntersecting) { if (b.dataset.manual !== '1') fv.play().catch(function () {}); } else fv.pause(); }); }, { threshold: 0.2 }).observe(fv); }

  // início: tema salvo ou o do sistema; idioma salvo ou o do navegador
  var t0 = store('kixel-vitrine-theme') || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark');
  var l0 = store('kixel-vitrine-lang') || (navigator.language || 'pt').slice(0, 2);
  document.documentElement.dataset.theme = t0;
  aplicarIdioma(T[l0] ? l0 : 'pt'); tema(t0);
})();
