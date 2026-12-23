# Changelog

Todas as mudanças importantes do Kixel ficam aqui. O formato segue o [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e as versões seguem o [Versionamento Semântico](https://semver.org/lang/pt-BR/). Os commits seguem o [Conventional Commits](https://www.conventionalcommits.org/pt-br/v1.0.0/).

## [Não lançado]

### Adicionado
- **Docas:** cada painel vai para a esquerda, direita, cima, baixo, vira aba de outro ou fica solto; as barras de ferramentas, opções e zoom também se movem. Menu "Painéis" com "Trocar os lados" e "Redefinir para o padrão".
- **Linha do tempo nova:** lista de animações e quadros numa régua de tempo, com a largura seguindo a duração.
- **Janela de prévia** sempre à vista, com quadro anterior, tocar e próximo.
- Botões e tecla Tab para esconder os painéis.

### Alterado
- Visual novo no computador: barra única em cima, objetos agrupados com busca, cor aberta no painel, barra "No quadro", camadas compactas e xadrez escuro. Quadro, Animação e Exportar abrem sob demanda.
- Projeto novo começa com o broto de exemplo (animações Parado e Pulo), uma moeda, um coração, uma pedra, um esboço de referência e uma nota.
- No computador, os outros quadros da animação em edição ficam menores, apagados e sem xadrez (um clique escolhe o quadro e a tela acompanha), e o contorno da animação só aparece quando ela é escolhida.
- A régua da linha do tempo marca de 125 em 125 ms.
- Ícone do onion skin.

## [1.0.0] - 2026-11-24

Primeira versão estável. Reúne tudo o que o editor faz até aqui.

### Adicionado
- **Tela infinita:** quadros, contêineres, camadas, imagens de referência e notas, com desfazer, seleção múltipla, alinhar e linhas-guia.
- **Desenho:** lápis, borracha, balde (com tolerância e modo global), sombra, pontilhado, pincel redondo, espelho horizontal e vertical, modo tile, pixel perfect e opacidade.
- **Formas e degradê:** retângulo, linha, elipse, polígono, curva e degradê pontilhado ou em faixas.
- **Seleção de pixels:** retângulo, laço e varinha mágica, com esticar, espelhar, girar (inclusive em ângulo livre), copiar e usar como pincel.
- **Cores:** ajuste de matiz, saturação e brilho, inverter, contorno automático, rampa de tons, cores do quadro e paletas de consoles.
- **Camadas:** opacidade, mesclagem (multiplicar, tela, sobrepor, somar), travar transparência e mesclar para baixo.
- **Animação:** player na tela, velocidade de 0,1× a 10×, tags de ação, modos de reprodução, onion skin e janela para organizar a ordem dos frames.
- **Arquivos:** projeto `.kixel` com salvamento automático; exporta PNG, SVG, GIF, `.aseprite`, sprite sheet (com margem e corte do vazio) e Godot 4; importa `.aseprite`, sprite sheet e paletas.
- **Interface:** barra com ferramentas agrupadas, menu do botão direito, layout para celular, tela inicial com espaços de trabalho.
- **Idiomas:** português, inglês e espanhol.

[Não lançado]: https://github.com/isaac-const/kixel/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/isaac-const/kixel/releases/tag/v1.0.0
