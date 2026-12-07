# Reprogrammed — Guia para Agentes

Jogo web educacional (TCC) que ensina **lógica de programação** via gamificação.
O jogador controla uma androide que desperta num mundo dominado por uma IA e resolve
desafios lógicos. Autores: Vitor Fongaro e Ryan Ramos.

> Projeto de TCC com dois desenvolvedores e prazo. Priorize soluções **simples e diretas**;
> evite over-engineering. O idioma do projeto (UI, textos, commits) é **português**.

## Arquitetura

Monorepo com dois pacotes independentes (não há `package.json` na raiz):

- **`client/`** — frontend do jogo em **Phaser 4** + **Vite**.
- **`server/`** — API **Node.js + Express** (ESM), com **Supabase/PostgreSQL** e **Google Gemini** (puzzles gerados por IA).

### Cliente (`client/`)
- `main.js` — config do Phaser (1280×720, `pixelArt`, physics `arcade`) e registro das cenas.
- `scenes/` — cenas do Phaser:
  - `GameScene` (`"game-scene"`) — menu principal, cards arrastáveis (drag-and-drop para executar). O FUNDO é a animação da Artemis segurando o cubo (`assets/video/menu_artemis.webm`, 1920x1080, original sem reencode, + pôster do 1º quadro), tocada por `ui/MenuVideo` num `<video>` ATRÁS do canvas — não dentro do Phaser, porque o canvas de 1280x720 é ampliado com `image-rendering: pixelated` e estragaria a arte; por isso o jogo roda com `transparent: true` e o menu deixa a câmera transparente (as outras cenas pintam o próprio fundo). O espaço de encaixe é o CUBO que ela segura (`DROP_ZONE`, medido no vídeo: trocou o vídeo, meça de novo). **O cubo é parte da animação e é INTOCÁVEL**: nada é desenhado em cima dele (moldura, brilho, rótulo ou efeito); ele é só a área onde o bloco é solto. A interface são os BLOCOS, módulos eletrônicos desenhados no código (corpo quase preto, cantos em degrau, borda cinza que vira ciano em uso, linha interna ciano, sombra dura deslocada, tela com scanlines e ícone em pixel art, plaqueta do nome, conector na base, LED rosa e friso roxo), nas laterais (jogo à esquerda, sistema à direita); a ETIQUETA EXECUTAR logo abaixo do cubo, que acende quando um bloco está sobre ele; e as duas plaquetas do alto (wordmark e status), no mesmo estilo. Todo o retorno fica nos blocos: sobem com o cursor (`LIFT`), inclinam e jogam a sombra ao serem arrastados, dão um tranco ao serem pegos, assentam no cubo com a borda piscando branca e o LED verde, e voltam ao lugar com `Back.easeOut`. As outras telas do menu mantêm a identidade: a seleção de CAPÍTULOS e as OPÇÕES (quando abertas pelo menu, não pela pausa) mostram a MESMA animação atrás, desfocada e escurecida (`setMenuVideoDim` / `showMenuVideo(canvas, { dim: true })`, um filtro CSS no próprio `<video>`).
  - `OptionsScene` (`"options-scene"`) — opções (Tela, Controles, Áudio, Legenda, Créditos); sliders de volume integrados à API. A aba LEGENDA ajusta a VELOCIDADE (lenta/normal/rápida/instantânea) e o TAMANHO (pequeno/médio/grande) das falas, com prévia ao vivo; fica só no navegador (`state/subtitles.js`, `reprogrammed.subtitles`), e a `DialogueBox` lê a cada roteiro novo (a caixa cresce para cima no tamanho grande). A aba TELA tem o TAMANHO DO HUD (normal/grande/maior, `state/hud.js`, `reprogrammed.hudSize`), separado da legenda: barra de HP, status, prompts `[E]`, dicas do `[R]`, nome do item pego e o HUD/menu da batalha. HUD novo usa `hudPx(n)` no lugar de `"npx"`; textos presos ao cenário (etiquetas de caixa, plaquinhas, moldes) têm layout fixo e NÃO escalam. Nos consoles de puzzle, escalam o ENUNCIADO, a coluna TESTES/NO MAPA, a mensagem de saída, a [DICA], o tempo e o rodapé; o CÓDIGO e os BLOCOS ficam no tamanho original (o conferidor da IA mede a largura das linhas com ele). No `ConditionalConsole`, `layoutCode()` desce o código conforme a altura do enunciado e encolhe o espaço entre linhas até `MIN_LINE_H`; se nem assim couber, a fonte do enunciado volta a diminuir. No `BlockProgrammingConsole`, o enunciado quebra antes do medidor (`briefingWidth`) e diminui até não encostar nos encaixes. Vale a partir da próxima sala/batalha. A aba CRÉDITOS destaca a artista da animação do menu, **Susane Ramos**, com o cartão dela (`assets/images/creditos/susane_ramos_jogo.png`, já no tamanho da tela) e a autoria do jogo embaixo; ela também entra, com o cartão, nos créditos finais do `cap3-observatorio` (entrada `image` da lista `CREDITS`); ver docs/ASSETS.md.
  - `IntroScene` (`"intro-scene"`) — cena de abertura no porão; diálogo com efeito máquina de escrever; a androide acorda e segue para o capítulo 1.
  - `SpritTestScene` (`"sprit-test-scene"`) — sala de teste jogável (WASD; ESC volta ao menu), usada como sandbox de dev.
  - `PauseMenuScene` (`"pause-menu"`) — overlay de ESC (continuar / configurações / sair, com aviso de progresso não salvo). Aberta pelo `BaseRoomScene` via `launch` + `pause`; só enquanto o jogador anda (`canPause()` barra durante diálogo, console e transição).
  - `scenes/chapter1/` — capítulo 1 (variáveis; porão → saguão): `PoraoScene` (int), `SalaArquivosScene` (`"cap1-arquivos"` — tematizada como SALA DE SERVIDORES (props via `tools/servidores.py`, feixe de laser do pack); é o TUTORIAL da reprogramação remota `[R]`: uma unidade de segurança (biped parado, guardião, só faz o slam) fica atrás de uma barreira de laser IMPASSÁVEL (parede sólida só contra a Artemis, do teto ao piso); o jogador não alcança para golpear, então usa `[R]` para desviar das bolas de energia e reprogramar à distância; ao ser desligado, o robô revela o nome dela ("Artemis... você nos traiu"), a barreira cai e a porta abre — é também onde entra a ideia de variável (`nome = "Artemis"`)), `SalaControleScene` (string/float), `TreinamentoScene` (`"cap1-treinamento"` — barreira de laser cíclica (painel `lasers = false`) + INIMIGOS; porta abre com a barreira desligada e todos os robôs desativados; cenário por `tools/treinamento_bg.py` + props no Tiled, com o nome da sala PINTADO na parede em vez de título de HUD e o painel do puzzle com arte própria por `tools/painel_laser.py`), `SentinelaScene` (`"cap1-sentinela"` — arena pré-boss: uma DUPLA de sentinelas (recolor do biped por rotação de matiz — teal + violeta, não-vermelhas; ver `tools/biped_recolor.py`) que lutam JUNTAS numa só `BattleScene` (config `combatants`, HP combinado → mais difícil); o turno delas cicla 3 padrões de bullet hell (`spiral`/`splitBounce`/`touhouCross`); reaproveita o mapa da sala de arquivos como cenário), `SalaSegurancaScene` (antessala do boss: `[E]` no núcleo abre a batalha), `BattleScene` (`"cap1-batalha"` — combate por turnos estilo Undertale: ATACAR causa dano igual à variável `forca`, REPROGRAMAR cria/dobra a `forca` no console de blocos (limitado a `config.maxReprograms` — default 2 no cap. 1, cresce nos próximos — por embate: o núcleo da Artemis sobrecarrega e trava, evitando o snowball da força dobrando; `[ESC]` antes de montar a instrução volta ao menu de ações **sem** gastar o turno), ANALISAR descreve o boss; o HP do ENIAC (`BOSS_MAX_HP = 80`) é calibrado para o embate durar uns 5-6 turnos mesmo na estratégia mais rápida possível (2 turnos de REPROGRAMAR até o teto + 4 ataques de 20 dano); o turno do inimigo é bullet hell na caixa com WASD (dominante) e, OCASIONALMENTE, uma sequência de defesa em blocos com tempo limite (`DEFENSE_CHANCE`; nunca no 1º turno nem duas seguidas); aberta via `scene.launch("cap1-batalha", { config })` + `pause` — o `config` parametriza nome, `maxHp`, `returnScene`, defesa on/off, projéteis e o(s) padrão(ões) de bullet hell (`dodgePattern` único ou `dodgePatterns[]` que CICLA a cada turno: `"rain"` chuva vertical do ENIAC, `"sweep"` varredura lateral com brecha, `"spiral"` orbe central girando e cuspindo balas, `"splitBounce"` bolas grandes que quicam e se dividem a cada quicada, `"touhouCross"` cruz de balas em volta da alma com aberturas nas diagonais, `"lightning"` colunas telegrafadas que caem como relâmpagos (zona de dano vertical, desvio horizontal), `"warpMines"` portais sci-fi que se abrem e EXPLODEM em zonas de dano circulares, `"nova"` o núcleo carrega e dispara um anel de balas com uma abertura giratória (linha-guia verde marca o corredor seguro) — os três últimos usam os efeitos do Super Pixel Effects Gigapack (ver docs/ASSETS.md) e o ENIAC (boss final) CICLA `["rain","lightning","warpMines","nova"]`; `"lightning"`/`"warpMines"` são ZONAS de perigo (não projéteis físicos): telegrafo → `hazards[]` ativo por um instante, checado em `updateHazards`); os padrões da **WITCH** (cap. 2) trocam velocidade por REGRA nova: `"rewind"` (lâminas nascem nas QUATRO bordas e convergem até o centro — cada uma com velocidade = distância / `CONVERGE_MS`, então chegam juntas e o centro é mortal na chegada —, deixando um rastro verde ao vivo da borda até ela (`drawBladeTrails`); o relógio GRANDE e lento do pack surge no meio e o tempo PARA por `REWIND_HOLD_MS`; um turno REBOBINA — voltam do meio para as bordas pelo mesmo caminho, o rastro encolhendo atrás delas, o relógio tocando de trás para frente (`spawnFx({ reverse })`) e os passos dados com o tempo parado virando MINAS (`freezeTrail` → `armTrailMines`) —, o seguinte ACELERA — atravessam o meio para a borda oposta e a própria ALMA acelera, `SOUL_HASTE`; simulado: ~37% da caixa fica fora de todos os raios, só ~8% perto do centro), `"hands"` (a caixa vira um mostrador quadrado e duas foices giram como ponteiros; a dos minutos treme e VOLTA duas vezes por turno e vai largando lâminas PARADAS por onde passa (`dropFromHand`), então seguir colado atrás dela não resolve), `"mirror"` (a caixa se parte em duas metades e uma SEGUNDA alma copia a sua espelhada no vão — e também leva dano; a chuva cai nas duas sem combinar) e `"sentence"` (a caixa anda e um 死 do pack é escrito sob a alma a cada 0,6 s, metade deles onde ela VAI estar; o ideograma avisa, a caveira fere). Para isso a caixa em uso é `this.box`, uma cópia da constante `BOX` (que virou a posição de CASA): `boxRects()` devolve a caixa ou as duas metades, `applyBox()` redesenha e move as paredes da alma (o Arcade guarda o retângulo por referência, então as paredes que se mexem EMPURRAM a alma), o corte dos projéteis vale para qualquer metade, e o `stopDodge` devolve a caixa para casa e limpa ponteiros, alma espelho, pressa e rastro. Todo acerto passa por `hurtSoul()` (i-frames + piscar + dano, também para a alma espelho). Padrão em etapas agenda com `later(ms, fn)`, que o `stopDodge` cancela — senão uma etapa atrasada de um turno disparava no seguinte; `config.combatants[]` (`{ key, walkUrl, disabledUrl?, attackUrl?, frameSize?, walkFrames?, attackFrames?, x, y, scale }`) troca o boss único do ENIAC por VÁRIOS sprites no topo com HP combinado (a dupla de sentinelas; `frameSize`/`walkFrames` servem a folhas maiores em grade, como a da WITCH, e com `attackUrl` a animação de ataque vira o telegrafo do turno); `config.reward` é o ESPÓLIO da vitória (id do catálogo de itens, default `"cache"`) — ver "Espólio de boss" abaixo — e devolve com `scene.resume(returnScene, { victory: true })`), `ReprogramScene` (`"cap1-reprograma"` — batalha de reprogramação de um inimigo: telinha "HACKING EFETUADO", depois o robô revida com um ataque de ESQUIVA estilo Undertale (`DodgeBox`, WASD; cada acerto tira HP), então o jogador monta com tempo a instrução que o desliga, erro/tempo esgotado = nova esquiva; `config.stages` (default 1) define quantas CAMADAS o robô aguenta — cada acerto quebra uma (com barra de integridade do núcleo; o HP do jogador é o GLOBAL do `state/vitals`, sem escala por estágio) e só a última desativa (o biped-guardião da `SalaArquivosScene` usa 3); aberta pelo modo `[R]` da sala via `launch` + `pause`, devolve com `scene.resume(returnScene, { enemyReprogram: { index, disabled } })`), `CorredorScene` (transmissão da Lua) e `SaguaoScene` (cutscene final). Todas estendem `BaseRoomScene`, exceto a `SaguaoScene`, a `BattleScene` e a `ReprogramScene`. Chaves de cena: `"cap1-*"`.
  - `scenes/chapter2/` — capítulo 2 (**condicionais**), no **TÉRREO** da Elysium. Ordem planejada do mapa: recepção (`se`) → jardim de inverno (`se-senão`) → depósito (puzzles de mundo das caixas, faxineiro) → expedição/correio (`senão se`, mensageiro) → hall do relógio (WITCH) → corredor/elevador (o refeitório da LEO ainda não existe e, por ora, fica fora do fluxo). A **`RecepcaoScene`** (`"cap2-recepcao"`) é a PRIMEIRA sala do mapa definitivo e a entrada do capítulo (o ESPAÇO do card final do `cap1-saguao` leva a ela; mostra o card "CAPÍTULO 2 :: TÉRREO" na chegada): a Artemis sai do elevador à esquerda; floreiras e uma fileira de CATRACAS dividem o salão entre a área pública (balcão, espera, totem, `SaveComputer`) e a restrita (posto da segurança, uma `vigia` e a porta). O sistema do balcão é o `PuzzleDevice` `recepcao-catracas` (`catracaPuzzle()` em `data/puzzleVariants.js`: `se cracha >= N : catraca = true`, N sorteado entre 2 e 4, porque o crachá do Cosmo é nível 4); ao resolver, as catracas trocam para `catraca_aberta` e as abas de vidro (colisores `FLAPS`) desligam. As catracas são colocadas no CÓDIGO, não no Tiled, porque trocam de estado. A porta abre com as catracas liberadas E a vigia neutralizada e leva ao jardim. Arte: `tools/recepcao_props.lua` (Aseprite) e `tools/recepcao_bg.py`. A **`JardimScene`** (`"cap2-jardim"`) é a segunda: a estufa de vidro com neve lá fora, o `se / senão` do capítulo e o **primeiro puzzle GERADO POR IA** (`jardim-irrigacao`, ver "Puzzles gerados por IA" abaixo). A irrigação rega todo canteiro igual; o jogador reescreve a regra para regar só quem precisa. É puzzle de MUNDO: cada caso de teste é um CANTEIRO (`objects/GardenBeds.js`) com planta (samambaia, cacto ou orquídea) e a umidade na plaquinha, e ao rodar o bico de cada um abre ou não e a planta fica saudável, SECA (precisava e não recebeu) ou ENCHARCADA (recebeu sem precisar). Como a IA decide quantos canteiros há e o que tem em cada um, eles só são montados quando o puzzle chega — o diálogo de entrada cobre a espera, e se veio da IA o Cosmo estranha a mudança e acha que é pane (de propósito: no jardim, no depósito e na expedição ele nota o padrão sem concluir, e quem revela que era a ADA estudando a Artemis é a Lua, no corredor do térreo). Save com o jardim resolvido não pede nada à IA. O que dá SENTIDO ao puzzle abrir caminho: a irrigação quebrada rega tudo sem parar e a água alagou a frente da porta, com um cabo de força faiscando na poça (`objects/FloodedExit.js`, um colisor) — androide não atravessa; com a regra certa a água para de sobrar, a poça seca e a porta abre. Leva ao depósito. Arte: `tools/jardim_props.lua` (Aseprite: canteiro, as 3 plantas nos 3 estados, painel, bico e decoração) e `tools/jardim_bg.py`. A **`DepositoScene`** (`"cap2-deposito"`) é a terceira: o almoxarifado, com os dois **PUZZLES DE MUNDO** das caixas, os dois **GERADOS POR IA** (`deposito-corredor` e `deposito-ponte`, fichas em `data/aiSpecs.js`, reservas locais `corredorPuzzle()`/`pontePuzzle()`). O programa do jogador mexe no mapa em vez de pintar cartão de teste, em sequência da esquerda para a direita: um bloco de ESTANTES com o corredor travado por caixas (se/senão com limite numérico: leve vai para o vão vazio de cima, pesada para o de baixo; a caixa que pesa exatamente o limite separa `<=` de `<`), depois um FOSSO onde o guindaste monta a ponte com as caixas da esteira (`ou` entre o material e o "cheia"; o `e` vem de isca), e do outro lado um `faxineiro` guardando a porta (dá para reprogramá-lo com `[R]` por cima do fosso). A porta abre com a ponte montada E o faxineiro neutralizado. Como a IA decide quantas caixas há, estantes, fosso e esteira são montados a partir dos `tests`: a sala pede os dois puzzles na chegada (em paralelo), o diálogo cobre a espera e, se acabar antes, a Artemis fica parada com o aviso "ADA REORGANIZANDO O ESTOQUE..." — andar antes deixaria ela onde um colisor vai nascer. Pelo mesmo motivo o faxineiro só nasce depois do fosso (`spawnGuard`). Corredor centrado em `CORREDOR.cx` (3 a 5 caixas cabem entre x 230 e 610) e fosso ancorado pela margem direita (`x1`, 2 ou 3 vãos). A porta leva à expedição. Arte: `tools/deposito_props.lua` (Aseprite: vãos de estante, esteira, compactador, terminais e mobília) e `tools/deposito_bg.py`. A **`ExpedicaoScene`** (`"cap2-expedicao"`) é a quarta: a triagem do correio, o `senão se` do capítulo, também GERADA POR IA (`expedicao-triagem`). Uma esteira corta a sala ao meio e três rampas separam os pacotes — CARGA (caminhão, leva peso), EXPRESSO (moto, só leve e urgente) e NORMAL; o pacote pesado E urgente é a lição de ORDEM (testar urgente primeiro manda ele para a moto), e a ficha exige que ele exista. Os dois `se`/`senão se` têm o MESMO formato de linha, então quem escolhe a ordem é o jogador. Puzzle de MUNDO (`objects/ParcelSorter.js`): cada pacote é um caso (tamanho da caixa pelo peso, etiqueta e carimbos URGENTE/FRÁGIL escritos no código), desce a esteira até a rampa que o programa escolheu e o empurrador joga lá dentro (verde/vermelho); valor que não é rampa leva o pacote para a pilha. Por que abre caminho: a triagem quebrada mandou tudo para o fim da esteira e a PILHA entupiu a passarela, o único jeito de atravessar (esteira + pilha dividem a sala); a triagem certa esvazia a passarela (`clearPile`). Como a esteira e a pilha só ganham colisor quando o puzzle chega, a sala segura a Artemis com o aviso "ADA REORGANIZANDO A TRIAGEM..." se o diálogo acabar antes da IA responder (igual ao depósito). Do outro lado dorme um `mensageiro`: a porta só abre com ele neutralizado (dá para reprogramá-lo de longe, dormindo). Leva ao hall. Arte: `tools/expedicao_props.lua` e `tools/expedicao_bg.py`. O **`HallScene`** (`"cap2-hall"`) é a quinta: o saguão central, a ARENA da **WITCH** (a luta em duas fases descrita na `SalaWitchScene` abaixo, agora no fluxo de verdade). A mesma pedra e as mesmas janelas da recepção, mas vazio e aberto, com o relógio grande parado perto da meia-noite na parede e um mostrador de mosaico no chão marcando a arena; os poucos móveis (vasos, sofás, bebedouro) são props da recepção encostados nas bordas, no Tiled (`assets/maps/hall.json`). O embate por turnos é `witchBattle()`, exportado daqui (a sala de teste usa o mesmo com outro `returnScene` e sem espólio); aqui a vitória larga o `cache` (boss de capítulo) e abre a porta, que leva ao corredor do térreo. A **`CorredorTerreoScene`** (`"cap2-corredor"`) fecha o capítulo no mesmo papel do `cap1-corredor`: sem puzzle, com um `SaveComputer` e, no meio, a segunda transmissão da Lua ("bloqueio de sinal: nível 2 de 4 removido"): os sistemas que mudavam a cada visita eram a ADA ESTUDANDO a Artemis — a IA dos puzzles virando história — e a Artemis era a AUDITORA dela, a única máquina com acesso ao núcleo, por isso foi apagada no porão (e os robôs dizem que ela os traiu). Fundo por `tools/corredor_terreo_bg.py`. O elevador no fim leva à **`ElevadorScene`** (`"cap2-elevador"`), a cutscene de encerramento no papel do `cap1-saguao`: a cabine subindo com o visor contando os andares e a luz das frestas ficando vermelha, o diálogo de gancho e o cartão "FIM DO CAPÍTULO 2" com o resumo das condicionais; o ESPAÇO segue para `cap3-montagem`. Fundo por `tools/hall_bg.py`. As demais ainda são SALAS DE TESTE PROVISÓRIAS: três, ligadas por painéis `[E]` (`objects/ServicePanel`). A `SalaWitchScene` (`"cap2-sala-witch"`) é a sala de TESTE da **WITCH** (a luta de verdade é no `cap2-hall`, de onde ela importa o embate e os roteiros), a boss FINAL do capítulo (a LEO virou pré-boss), com luta em DUAS FASES: no mapa, em tempo real, o núcleo dela é blindado: o `[R]` entra na câmara lenta (serve para desviar) e a mostra como BLINDADA, mas não a reprograma (`witchTarget`, no `HallScene`) — é preciso CANSÁ-LA (barra de fôlego no topo, no lugar do título da sala); sem fôlego ela fica tonta uns segundos e aí o `[R]` abre a fase 2, o combate por turnos da `BattleScene` com os padrões dela (`"rewind"`, `"hands"`, `"mirror"`, `"sentence"`, cada um com a sua duração em `patternDurations`). O relógio do pack só aparece na fase 2. Morrer em qualquer das duas fases reinicia a sala, com ela de volta ao começo da fase 1 (ver "Morte reinicia a sala"). A `LaboratorioScene` (`"cap2-laboratorio"`) junta as peças novas lado a lado: 3 puzzles de condicional em ordem de dificuldade (`se` / `se-senão` / `se-senão se-senão`, este último ensinando que a ORDEM dos testes importa) e os inimigos `vigia`, `faxineiro` e `mensageiro`. A `SalaLeoScene` (`"cap2-sala-leo"`) tem só a pré-boss **LEO** (governanta robô, inspirada no LEO I de 1951, o primeiro computador de escritório, feito por uma rede de casas de chá; arte provisória = recolor rosa do biped, `biped_maid`) — sala própria porque o embate é longo e não tem por que disputar espaço com a bancada de testes. A LEO reusa a `BattleScene` (`"cap1-batalha"` serve aos dois capítulos) com `maxReprograms: 3`, HP 120 (mesma calibragem de 5-6 turnos do ENIAC, recalculada para força 40), `defensePuzzles` próprias (condicionais com tempo) e o padrão `"ifElse"`. Fora do fluxo de propósito: sem porta, `autoSave: false` (não pode virar o CONTINUAR de ninguém), `music: null`, `reward: null` e puzzles SEM `id` (slug novo precisa entrar no `seed.sql` antes de a telemetria gravar). Cada sala tem um painel `[E] REINICIAR SALA` para repetir. Acesso no dev: `__game.scene.start("cap2-laboratorio")` no console do navegador. Quando o mapa sair, cada peça vai para a sala definitiva.
  - `scenes/chapter3/` — capítulo 3 (**repetições**), o **NÚCLEO**, último andar e território da ADA (paleta preto e vermelho). Ordem planejada: linha de montagem (`repita N vezes`) → refrigeração (`enquanto`) → data center (contador/acumulador, `se` dentro do laço) → ponte de luz (`para cada`) → antessala (laço infinito, condição de parada) → núcleo (ADA). Todas as salas têm combate (`combat: true`) e 1 ou 2 inimigos, criados em `spawnEnemies()` no começo do `onRoomCreate`: carro (montagem), varredor (refrigeração), mech de impacto + varredor (data center), semeador (ponte de luz) e carro + semeador (antessala). A porta NÃO depende deles. A **`LinhaMontagemScene`** (`"cap3-montagem"`) é a primeira e mostra o card "CAPÍTULO 3 :: NÚCLEO" (`showChapterCard(numero, nome, cb)`, que subiu da recepção para o `BaseRoomScene`). Puzzle de MUNDO **GERADO POR IA** (`montagem-prensa`, reserva local `montagemPuzzle()`): cada caso é um MOLDE na esteira com `vao` colunas e `faixas` fileiras de encaixes (`objects/AssemblyLine.js`); a prensa bate UMA PLACA POR VEZ, então o jogador vê cada volta do laço acontecer (cheio na medida = verde, faltou = buracos vermelhos, sobrou = a prensa trava). O programa é `repita vao vezes : placas = placas + faixas`, com `placas` começando em 0 (`defaults` da ficha); os moldes têm tamanhos diferentes, então um número fixo de repetições não serve. Por que abre caminho: um FOSSO corta a sala de cima a baixo e os moldes cheios voam para ele e viram a ponte (`buildBridge`, que desliga o colisor do vão). Esteira e fosso são fixos, então a Artemis anda enquanto a IA responde (só o terminal espera, com o aviso "ADA RECALCULANDO OS MOLDES..."). A porta leva à refrigeração; acesso no dev, com o menu aberto: `__game.scene.getScene("game-scene").scene.start("cap3-montagem")` (o mesmo caminho do CONTINUAR; parar as cenas à mão pelo console deixou a tela escura). Fundo por `tools/montagem_bg.py`; prensa, moldes e ponte desenhados no código. A **`RefrigeracaoScene`** (`"cap3-refrigeracao"`) é a segunda, o `enquanto`, também **GERADA POR IA** (`refrigeracao-racks`, reserva local `refrigeracaoPuzzle()`): cada caso é um RACK de servidor (`objects/CoolingRacks.js`) com a temperatura no visor e a potência do resfriador (`passo`) na plaquinha; o programa é `enquanto temp > N : temp = temp - passo`, e cada volta do laço é um ciclo da ventoinha com o visor caindo. Parou no ponto = verde; parou cedo = QUENTE; passou do ponto = CONGELOU (compara com o `expect`, que é a solução executada). A ficha exige um rack que já começa no limite (o laço roda ZERO vezes, o que o `repita` não ensina), um que cai exatamente no limite (separa `>` de `>=`) e um que precisa de várias voltas. Por que abre caminho: o calor sai pela GRADE do piso, que corta a sala cuspindo vapor (`SteamDuct`, um colisor); com todos os racks no ponto, o vapor para. Os racks ficam em 4 posições FIXAS e nascem desligados ("OFFLINE") na entrada, então os colisores existem antes de a IA responder e a Artemis anda enquanto espera (só o terminal aguarda, com "ADA AQUECENDO OS SERVIDORES..."). A porta leva ao data center. Fundo por `tools/refrigeracao_bg.py` (a fonte do letreiro ganhou o F lá); o terminal reusa o `painel_prensa`. O **`DataCenterScene`** (`"cap3-datacenter"`) é a terceira: CONTADOR com um `se` DENTRO do laço, **GERADO POR IA** (`datacenter-backup`, reserva local `datacenterPuzzle()`, que sorteia até passar no `checkSolvable`). A ADA vai apagar o arquivo de memórias das pessoas ligadas aos chips; cada caso é uma ESTAÇÃO DE BACKUP (`objects/BackupStations.js`): fila de `arquivos` iguais de `tamanho` GB e um drive com `espaco` GB livres (um quadradinho por GB). O programa é `repita arquivos vezes : se espaco >= tamanho : espaco = espaco - tamanho / salvos = salvos + 1` (`salvos` começa em 0 pelos `defaults`); cada volta é um arquivo voando para o drive ou piscando e ficando na fila. Na medida = verde; salvou o que não cabia = ESTOUROU (os GB além da barra em vermelho); deixou um que cabia = COUBE MAIS. A ficha exige uma estação onde tudo cabe, uma que fica sem espaço no meio da fila e uma que enche o drive na medida (separa `>=` de `>`), e proíbe o briefing de dizer qual comparação usar. Por que abre caminho: QUARENTENA — uma blindagem desenhada por cima da porta de saída só sobe com o backup completo. As 4 bancadas ficam em linhas fixas e nascem OFFLINE (colisor de bloco já na entrada). A porta leva à ponte de luz. A **`PonteLuzScene`** (`"cap3-ponte"`) é a quarta: o `para cada`, **GERADO POR IA** (`ponte-luz`, reserva local `ponteLuzPuzzle()`). Um ABISMO corta a sala e a travessia é uma ponte de luz feita de FAIXAS (`objects/LightBridge.js`); cada caso é uma faixa, a LISTA `placas` com a energia de cada placa. O programa é `para cada placa em placas : energia = energia + placa` (`energia` começa em 0), e a conta do corpo é ENCAIXE (`arithmeticSlot` da ficha: `+` contra `-`); as iscas de nome são a lista inteira no lugar do item e o próprio acumulador. No mapa, o emissor da faixa recebe a energia calculada e um pulso passa de placa em placa — uma volta por placa —: cada placa gasta a sua e acende; faltou, as últimas piscam e ficam apagadas (FALTOU); sobrou, a faixa sobrecarrega (SOBRECARGA). Com todas certas, a ponte inteira FIRMA (`solidify`) e o colisor do pedaço da ponte no abismo desliga. As 4 faixas ficam em linhas fixas e nascem OFFLINE. A porta leva à antessala. Fundo por `tools/ponte_bg.py` (letreiro ABISMO); o terminal reusa o `painel_prensa`. A **`AntessalaScene`** (`"cap3-antessala"`) é a quinta, a última antes do núcleo: CONDIÇÃO DE PARADA e laço infinito, **GERADA POR IA** (`antessala-selo`, reserva local `antessalaPuzzle()`). A porta do núcleo (no MEIO da parede, com o halo da ADA) está lacrada por TRAVAS (`objects/SealLocks.js`), e a ADA escreveu o laço delas para nunca terminar: enquanto a IA não responde, as colunas de carga sobem, estouram e recomeçam. Cada caso é uma trava com `nivel` inicial e `passo`; o programa é `enquanto nivel < PONTO : nivel = nivel + passo`, com a conta como encaixe (`arithmeticSlot`). As iscas são os jeitos de um laço não parar — `!=` (o passo pula o ponto) e `-` (o nível desce) — e o `<=` (um ciclo a mais). A ficha exige uma trava que cai exatamente no ponto, uma que passa dele sem cair e uma de várias voltas. O LAÇO INFINITO aparece NO MAPA, não no console: `runTests` marca `infinite` no erro do `enquanto` que estoura o `MAX_REPEAT`, e com `puzzle.worldErrors` (a sala liga, inclusive no puzzle da IA) o `ConditionalConsole` entrega esse caso ao `onRun` em vez de parar com a mensagem; a trava gira cada vez mais rápido até o alarme. Parou no ponto = verde; antes = NÃO ABRIU; um ciclo a mais = SOBRECARGA. Com todas abertas, o lacre da porta se desfaz (`breakSeal`). A porta leva ao núcleo. Fundo por `tools/antessala_bg.py`; travas e lacre desenhados no código; o terminal reusa o `painel_prensa`. O **`NucleoScene`** (`"cap3-nucleo"`) é a sexta e última sala do jogo, a da ADA. O MAPA é daqui; a luta tem DUAS FASES, como a da WITCH: pisou no anel, depois da fala da ADA, começa a **FASE 1 no mapa** (`characters/AdaBoss`, ver abaixo); sobrecarregada, o `[R]` chama `startFight()` (abre a `BattleScene` com `adaBattle(profile)`, exportado daqui, via `launch` + `pause`; numa nova tentativa a fala do anel é pulada) e `winFight()` (a vitória volta por `onBattleResume`; a derrota reinicia a sala como sempre). **A LUTA FINAL** (projeto em `docs/batalha_final_ada.md`) mora em `scenes/chapter3/AdaFight.js`, ligada pela `BattleScene` quando o config traz `adaFight: true` (ganchos `startPattern`, `update`, `moveSoul`, `stopPattern`, `afterBossTurn`, `attackGate`, `beforeMenu`, `analysisLines`, `runRoutine`, `clampHp`; nas outras lutas nada muda). A ideia: a ADA EDITA O CÓDIGO DA LUTA. Um painel CÓDIGO-FONTE à esquerda da caixa mostra as regras e toda mudança passa por `assign(linha, texto, aoValer)`: a linha pisca em âmbar `CODE_TELEGRAPH_MS` e só então vale (é o telegrafo da luta inteira). Quatro fases pela integridade, trocadas no fim de um turno dela e só depois de mostrar todos os ataques da fase (`clampHp` segura a vida no limite até lá, e o status avisa "ela segurou o resto"): 1 VARIÁVEIS (`assignSize`: `caixa.largura`/`caixa.x` mudam e a chuva é para a caixa estreita; `wallsOff`: `paredes = false`, a alma sai da caixa, fileiras atravessam a tela e a caixa volta em OUTRO lugar com contagem, quem ficar fora leva o empurrão; `decimalSpeed`: `alma.velocidade = 120.5`, depois 360); 2 CONDICIONAIS (`ifElseHalves`: a caixa dividida, só o RAMO onde a alma está executa, chuva ou raios, a ponte abre de tempos em tempos e a ADA troca `<` por `>=`; `ruleOrder`: o primeiro teste verdadeiro decide qual faixa queima e ela reordena as linhas; cada faixa mostra o nome e a posição na ordem (`1 :: se`, `2 :: senão se`, `fora`), que trocam junto; `imposedRule`: uma condição no botão ATACAR do próximo turno, `se dano == 0`, com o `dano` ao vivo no painel durante o turno dela e o resultado (`VERDADEIRO`/`FALSO`) no botão antes da escolha; falsa, o ATACAR não executa mas o turno NÃO é gasto; o rótulo do HP vira `AUDITORA :: HP` sem aviso); 3 REPETIÇÕES (a sala vai para `setPhase(2)`; `repeatRotate`: repita 4 vezes, a caixa gira 90° por volta (giro visual + troca de largura/altura, porque o Arcade só tem retângulos alinhados; a alma NÃO gira junto: fica onde está e só é empurrada, durante o giro, se a caixa nova não a cobrir) com onda do lado que virou o topo, e na 3ª volta os CONTROLES giram junto (`inputTurn`, com W/A/S/D nas bordas); `ring`: a caixa vira um ANEL, a alma corre em coordenadas polares (`moveSoul`), raios saem do centro e a SAÍDA verde no anel externo é a condição de parada, que acaba o turno; no meio do turno entram, escritos no painel antes, um ARCO de bloqueio na metade de fora (passa-se por dentro, com W) e a saída pulando para o lado oposto; `forEachMemory`: para cada lembrança, ENIAC (com as colunas de raio dele, `spawnLightning`), WITCH (a SENTENÇA dela, `markSentence`: o 死 do pack onde a alma está e vai estar, com o relógio do pack no eixo), catraca (a brecha é a catraca liberada, em verde) e planta revivem um padrão curto, com o nome e a sala no alto da caixa, e acendem na sala; `circuit`: o modo da aranha do Undertale numa placa de circuito: a alma fica PRESA em três trilhas (A/D anda, W/S troca de trilha só nas pontes/vias, sorteadas por turno; `moveOnCircuit`), pulsos de corrente correm pelas mesmas trilhas e sobem e descem nas pontes, e alcançar a SAÍDA verde no canto oposto encerra o turno; e a ADA instala a ROTINA DELA (canto de cima, `se integridade < 35 : reparo = 8` ou `se dano == 0`, no espelho da do jogador, com reserva de 16), conferida junto com a do jogador); 4 PARADA (a música corta, o ATACAR trava com "laço ativo" e o REPROGRAMAR vira REESCREVER: abre o console do laço dela, `enquanto conectados [op] 0 : conectados = conectados - lote`, SEM pausar a luta, com a caixa pequena à direita do código e por cima do console (profundidade > 1000), desviando com o WASD enquanto arrasta com o mouse; com `!=` o lote pula o zero e só `>` termina os dois casos). Fim: o laço novo roda, o contador zera, a ADA e o Cosmo conversam ("Zero." ... "Era isso que você queria medir, auditora?") e a batalha devolve a vitória. As CONVERSAS (abertura, cada troca de fase e o fim; roteiros `INTRO_TALK`, `PHASE_TALK`, `FINALE_TALK`) usam a `DialogueBox` por cima da batalha, e a fala curta de cada ataque continua no `say()`, num painel no alto à esquerda com a fonte da LEGENDA (+2) e tempo na tela proporcional ao texto; numa nova tentativa a abertura é pulada (`skipIntro`, do `retrying` da sala). Blindagem contra tela congelada: exceção dentro de timer/tween/quadro derruba o laço do Phaser, então os callbacks da luta passam por `safe()` (só avisa no console) e o `later`, o fim do turno e o `handleAction` da `BattleScene` têm `try/catch` que sempre devolvem o fluxo ao menu. Os ataques reaproveitam a caixa (`this.box`/`applyBox`), as metades (`split`), as zonas (`hazards`), `later`, `spawnRadial` e `soulNearSegment`; tudo que fica na tela vai para `patternFx`, então o `stopDodge` limpa. A `BattleScene` ganhou `soulSpeed`, `inputTurn` e `wallsOff` (zerados no `stopDodge`), e o `BattleMenu`, `setLabel`/`setCaption`. Sala aberta, como o hall da WITCH: no CENTRO, a arena é o halo dela deitado no chão (`ARENA`, exportado); na parede, o painel do meio tem o contador `conectados` e o laço dela (`enquanto conectados > 0 : controlar`), e das quatro telas dos lados três mostram o PERFIL DE APRENDIZAGEM de verdade (`GET /game/performance`: acerto e erros de variáveis, condicionais e repetições; sem API, "SEM SINAL") e a quarta é o olho dela. Ao entrar no anel, a ADA cita o tema em que o jogador mais errou. Em volta do anel, LEMBRANÇAS dos andares em holograma (ENIAC, WITCH, catraca, samambaia seca; examináveis), e perto da entrada o último `SaveComputer` do jogo. Três ESTADOS por `setPhase(1|2|3)`: normal, danificada (o anel faiscando, contador caindo) e vencida (luz ciano, contador zerado, ADA some no `defeat`, porta abre). Extras para o combate: `lightMemory(chave)`, `setConnected(n)`, `rewriteLoop(linhas)` e `this.ada`. Depois da vitória, a porta leva ao **`ObservatorioScene`** (`"cap3-observatorio"`), o FIM DO JOGO: cutscene desenhada no código (sem `BaseRoomScene`), a janela panorâmica com a cidade à noite e a Lua (o ponto verde é a colônia). As janelas dos prédios começam vermelhas piscando todas JUNTAS (o ritmo da ADA); na fala "chips neurais: desconectados" (`onEnter` do roteiro) elas apagam e voltam cada uma no seu tempo, em cores quentes. Depois, a última transmissão da Lua, o cartão "FIM DO CAPÍTULO 3" e os CRÉDITOS (lista `CREDITS` no topo do arquivo, tirada do docs/ASSETS.md; segurar ESPAÇO acelera), que voltam ao menu. Grava o save ao entrar, então o CONTINUAR de quem terminou traz o final de volta em vez da luta. Testar o fim sem a luta: `__game.scene.getScene("cap3-nucleo").winFight()`. Fundo por `tools/nucleo_bg.py`. A `SalaAdaScene` (`"cap3-sala-ada"`) é a sala de TESTE da **ADA**, a boss final do capítulo, para ver a arte no jogo. Ela fica parada respirando e, a cada `ATTACK_EVERY_MS`, solta um dos quatro ataques da ficha em ciclo (julgamento, hexágonos, foice de energia e pilares): os grandes (julgamento e pilares) com o especial de dois braços erguidos (`ultimate.png`), os outros com a magia de uma mão (`cast.png`), só visuais, com os efeitos do `ui/Effects` tingidos de vermelho. `[H]` mostra o dano (`hurt.png`) e `[J]` a derrota (`defeat.png`: ela se curva, o halo estoura e ela some em glitch, voltando sozinha). Sprites gerados na PixelLab (ver docs/ASSETS.md), em `assets/sprites/boss/ada/`. Sem porta e sem save; acesso por `__game.scene.start("cap3-sala-ada")`.
- `ui/` — consoles de puzzle e `DialogueBox` (diálogo reutilizável com máquina de escrever):
  - `ProgrammingConsole` — puzzle de variável por **texto**: o jogador digita `nome = valor`; valida nome, tipo e valor (int/float/string/boolean).
  - `BlockProgrammingConsole` — mesmo puzzle em **blocos**: o jogador arrasta blocos para encaixes em sequência (`[variável] [=] [valor]`), no estilo dos cards do menu (`GameScene`). Deriva a solução do mesmo objeto `puzzle`; blocos extras (distratores) vêm em `puzzle.blockDistractors = { nome[], op[], valor[] }`. Sequências customizadas (ex. `forca = forca * 2`, 5 encaixes) vêm em `puzzle.blockSequence = [{ category, label }]`; `options.singleAttempt: true` congela e fecha no primeiro erro (modo combate — errar consome o turno); `options.timeLimitMs` adiciona contagem regressiva (estourar o tempo = falha). `options.onCancel` distingue **cancelar** de **tentar**: sair pelo `[ESC]` ANTES de submeter uma tentativa (tabuleiro cheio avaliado ou tempo esgotado) chama `onCancel` em vez de `onClose` e NÃO conta como tentativa — na batalha, o REPROGRAMAR usa isso para voltar ao menu de ações sem perder o turno. Convenção de texto: o `briefing` descreve só o OBJETIVO (diegético, sem a estrutura `nome = valor`); a estrutura sai no botão **[DICA]** (mostra `puzzle.hint` na voz do Cosmo, sob demanda). Chame `BlockProgrammingConsole.preload(scene)` no `preload` da cena (carrega o sheet `assets/sprites/blocks/`).
  - `ConditionalConsole` (+ `utils/condicional.js`) — puzzles de **condicional** do cap. 2, com **várias linhas** de código. Subclasse do `BlockProgrammingConsole` (herda arraste, timer, `[DICA]`, `[ESC]`/`onCancel` e telemetria), mas em vez de comparar com uma resposta fixa ele **EXECUTA** o programa montado contra casos de teste e mostra cada caso passando/falhando — `cracha >= 3` e `cracha > 2` valem igual. Formato: `lines` (template; `[nome]`/`[op]`/`[valor]` são encaixes, o resto é texto fixo; 4 espaços = 1 nível de recuo), `blocks: { nome[], op[], valor[] }` (TODAS as peças, certas + iscas; repita o rótulo para ter duas cópias — a categoria só escolhe a COR do bloco e qual encaixe aceita, então `e`/`ou` entram como `op` quando o puzzle é sobre conectivo, como o do `mensageiro`), `defaults` (estado antes de rodar) e `tests: [{ given, expect }]`. O interpretador é um recorte de Python em português (`se`/`senão se`/`senão`, `e`/`ou`/`não`, comparações, aritmética e, no cap. 3, `repita <n> vezes :`, `enquanto <condição> :` e `para cada <item> em <lista> :` (a lista só vem das entradas do caso, ex. `placas = [2, 3, 1]`; não há literal de lista no código, e somar a lista inteira dá erro explicando para passar item por item), com teto de `MAX_REPEAT` voltas para um número errado ou um laço que não termina não travar o jogo — o `enquanto` que estoura explica que o corpo tem de mudar a variável da condição) com semântica que ENSINA: `"3" == 3` é false, `"3" > 2` é erro explicado, `=` na condição e `==` na atribuição dão erro com a diferença entre os dois. Errar NÃO devolve as peças (é depuração: o jogador lê qual caso falhou). **Sempre abra via `createConsole(scene, puzzle, options)`**: ele escolhe este console quando o puzzle tem `lines`, e o de variável quando não — o `PuzzleDevice`, a `ReprogramScene` (puzzle de desligar do inimigo) e a defesa da `BattleScene` (`config.defensePuzzles`) já passam por ele, e `puzzle.timeLimitMs` sobrescreve o tempo padrão (condicional de várias linhas pede mais). Limite de layout: cabem ~6 linhas e ~4 encaixes por linha (uma condição com `e`/`ou` de 7 encaixes não cabe). `utils/condicional.js` não depende do Phaser: dá para testar puzzles no Node. **Modo MUNDO** (`options.onRun(results)`, ligado pelo `PuzzleDevice` com `config.onRun`): cada caso de teste é um OBJETO NO MAPA, a coluna da direita vira "NO MAPA" (só o `given` de cada objeto, com `test.label` como nome, SEM o "espera") e, ao completar o programa, o console fecha e entrega um resultado por caso para a sala animar. Não há mensagem de erro de LÓGICA — o jogador vê a caixa que travou; erro de SINTAXE/tipo (o programa nem roda) continua avisado no console, como um compilador. O mapa dos puzzles de mundo é GERADO a partir dos `tests`, então o que o jogador vê e o que o jogo confere não têm como discordar. **Modo PROGRAMA** (`options.onProgram(lines)`): sem resposta certa — o console só confere que o programa RODA nos estados de amostra (`tests` só com `given`, mostrados como "AGORA") e entrega as linhas montadas; peça com espaço no rótulo (`forca * 2`) vira vários tokens. É o que as rotinas do Cache usam, com `validateProgram(lines)` (recusa com explicação o que roda mas não faz sentido), `confirmProgram` + `describeProgram` (prévia antes de instalar) e `puzzle.slotRules` (uma regra por encaixe: só a categoria certa e o que a regra deixar; os compatíveis acendem durante o arraste). O `run` do interpretador aceita `{ onAssign(nome, valor) }`, avisado a cada atribuição executada.
  - As peças **lembram o encaixe** entre uma abertura e outra (nos dois consoles de blocos): o console vive a sala inteira e o `createPiece` recria a peça DENTRO do encaixe onde ela estava. Antes ela voltava para a prateleira mas continuava ocupando o encaixe por dentro — um programa que parecia vazio e o jogo considerava montado. É o que permite errar, olhar o resultado e voltar para trocar UMA peça.
  - `BattleMenu` — menu de ações do combate por turnos (botões estilo Undertale; A/D ou setas + E/Enter, ou mouse). Usado na `BattleScene`.
  - `DodgeBox` — mini-jogo de esquiva estilo Undertale reutilizável (caixa + alma WASD + projéteis + duração; `start({ onHit, onEnd })`). Autossuficiente (gera texturas, escuta o `update` da cena). Usado na `ReprogramScene` como o ataque do inimigo. Padrões do cap. 2: `"watchLight"` (vigia) — a luz no topo fica vermelha de tempos em tempos e quem se MEXER no vermelho leva tiro mirado; `"laserLane"` (mensageiro) — UMA OU DUAS faixas horizontais acendem em âmbar com o canhão carregando na ponta de cada uma e, passado o aviso, o LASER dispara e preenche a faixa inteira por um instante. Nada atravessa o quadro: o aviso diz onde vai queimar e basta não estar ali. Duas faixas nunca nascem a menos de `LANE_MIN_GAP` uma da outra, senão fechariam a saída. A área que dá dano é exatamente a avisada — o miolo do feixe afina no fim só como brilho, o dano não encolhe junto. Os três efeitos (carga na boca, clarão do tiro, estouro na parede oposta) vêm do pack via `ui/Effects`, então **quem usa a caixa precisa chamar `DodgeBox.preload(scene)` no `preload`**.
  - `Effects` — os efeitos dos packs da unTied Games (Super Pixel Effects Gigapack e Fantasy FX Pack 3; os da WITCH saem de `tools/fx_sheets.py`) num lugar só: `Effects.preload(scene)` no `preload`, `Effects.createAnimations(scene)` no `create` (as duas idempotentes) e `Effects.play(scene, chave, x, y, opts)` para soltar um que se destrói sozinho ao terminar; `Effects.frameMs(chave, quadro)`/`durationMs(chave)` para cronometrar golpe pelo quadro da arte em vez de um número mágico. Usam-no a `BattleScene` (padrões do ENIAC e da LEO), o `DodgeBox` (laser do mensageiro) e os puzzles de mundo do depósito (faísca da caixa batendo/rachando) — a lista de quadros/fps de cada sheet mora **aqui**, não nas telas, porque duas cópias dela é receita de uma ficar para trás.
  - `Juice` — **game juice**, os efeitos de resposta que dão peso à ação, todos desenhados no código (sem preload): `hitStop(scene, ms)` congela física e tweens por um instante (em tempo real; se o modo `[R]` mexer na escala do tempo nesse meio, ele vence), `punch` (escala de soco que volta à escala original), `impact` (clarão + lascas), `ring`, `popText` (número que salta e sobe sumindo) e `celebrate(scene, alvos, onDone)` — cada objeto pulsa em sequência com o tom SUBINDO (`Sfx.play` aceita `{ detune }`). Usos: o encaixe de peça nos consoles de blocos amassa a peça e pisca o encaixe (`snapJuice`, com o tom do encaixe variando um pouco); o `[F]` CONECTA no fim do avanço da Artemis com hitstop, faísca, tranco de câmera e o robô recuando (`takeMeleeHit` devolve se conectou: a guarda da WITCH aparando devolve `false` e fica sem impacto); o ATACAR da batalha tem hitstop, faísca e o dano saltando sobre o alvo (âmbar com o Overclock); os puzzles de mundo (todos os `play(results, done)` de `objects/`) chamam `celebrate` antes do `done(true)`.
  - `HpMeter` — barra de HP com DANO ATRASADO: o trecho perdido fica branco e esvazia depois, e o número ao lado dá um pulo; cura enche na hora. A barra da Artemis nas salas e as duas da `BattleScene` usam. Na batalha ele é criado no `drawHud`, a cada embate (a instância da cena é reaproveitada).
  - `SaveConsole` — tela do ponto de salvamento (SIM/NÃO). Sem um `onSave`, avisa que o nó de arquivo ainda não está conectado em vez de fingir que salvou.
  - `DialogueBox` — **a** caixa de diálogo do jogo. Roteiro = `[{ speaker, text, color?, onEnter? }]`; avança com ESPAÇO/ENTER/clique e pula tudo com `[P]`. Não escreva outra caixa de diálogo: a `IntroScene` tinha uma cópia e foi justamente ela que criou um bug de profundidade que só aparecia lá.
  - Objeto `puzzle` esperado por ambos os consoles: `{ title, briefing[], hint, variable, expected, type?, successMessage?, wrongValueMessage?, blockDistractors?, blockSequence?, gauge? }` (o `type` é inferido de `expected` quando omitido). `gauge` (só no `BlockProgrammingConsole`) liga um MEDIDOR VISUAL que reage AO VIVO ao valor no encaixe `valor`, para o puzzle ser resolvido por RACIOCÍNIO em vez de o texto entregar a resposta. Tipos (`kind`): `"battery"` (`{ label, max }` — enche até `max`; cheia = correto), `"thermometer"` (`{ label, min, max, target }` — mercúrio sobe até o valor, marcador verde no alvo), `"sector"` (`{ label, rows[], cols[] }` — grade/mapa com o ponto "você está aqui" no `expected`; escolha a célula certa) e `"toggle"` (`{ label }` — barreira de feixes que liga/desliga conforme o booleano). Com `gauge`, um encaixe errado NÃO devolve a peça (sem punição) — o jogador ajusta olhando o medidor; o briefing descreve só o objetivo visual. Aplicado nos 4 puzzles de sala do cap. 1 (energia/bateria, temperatura/termômetro, setor/mapa, lasers/barreira).
- `objects/` — coisas interagíveis da sala:
  - `PuzzleDevice.js` — máquina interagível que abre o console com um puzzle e acende a luz indicadora ao resolver. Por padrão usa o console de texto; `config.blocks: true` usa o `BlockProgrammingConsole`; `config.introScript` toca um diálogo (Cosmo explicando a mecânica) uma única vez antes da primeira abertura. Para máquinas que já vêm desenhadas na arte/nos props: `drawBody: false` (não desenha o corpo procedural) e `indicator: false` (não desenha a luz, quando o sprite já tem sinalização própria). `config.onRun(results, done)` faz dela um **puzzle de mundo**: o console entrega os resultados, a sala anima no mapa e chama `done(resolvido)`; só então a máquina acende. A Artemis fica parada assistindo, e é liberada ANTES do `onSolved` (se a sala abrir um diálogo ali, é ele que a segura).
  - `CrateCorridor.js` / `CrateBridge.js` (+ `crates.js`, a caixa desenhada no código com as variáveis escritas nela) — os dois puzzles de mundo do depósito, cada um com `play(results, done)` para plugar no `onRun`. **Corredor**: bloco de estantes (props `estante_*`, uma coluna por caixa, fileiras até as paredes) com um corredor travado por caixas; encostado em cada caixa há um vão VAZIO (`estante_vazia`) em cima ou embaixo (o `expect` dela), que é o nicho para onde ela vai; o colisor de cada caixa ocupa a CÉLULA inteira, senão a Artemis passa espremida. **Ponte**: um guindaste leva as caixas da esteira uma a uma — "ponte" encaixa no próximo vão (forte vira chão, fraca racha e perde o vão), "descarte" joga no buraco; os vãos são as caixas que DEVEM ir para a ponte. Caixa mandada para a ponte com os vãos já cheios cai em cima do ÚLTIMO e, se for fraca, racha junto com ele — por isso a ordem da esteira é LIVRE (antes uma fraca no fim deixava "tudo para a ponte" passar; com os testes vindo da IA, não dava para exigir ordem). Conferido por simulação: em todas as 1302 combinações de até 5 caixas, o mapa aceita se e só se todas foram para o lugar certo. `x1` ancora o fosso pela margem direita (a quantidade de vãos muda). Os dois têm `showSolved()` para o save. Os dois desfazem tudo depois de um erro — a próxima tentativa testa TODAS as caixas de novo, senão dava para acertar uma por vez com regras diferentes. Colisores que somem e voltam (caixa que sai, vão que vira chão) usam o retorno de `addColliders` (agora devolve as zonas) e `zone.body.enable`.
  - `SaveComputer.js` — ponto de salvamento estilo máquina de escrever do Resident Evil: sprite de 2 quadros com LED piscando, `[E] SALVAR` e o `SaveConsole`. O `onSave` liga a estação ao save da sala (`saveGame()` do porão
    e do corredor); é o salvamento MANUAL, ao lado do checkpoint automático de entrada de sala
    (ver a seção Save).
- `utils/tiledMap.js` — leitura dos `.json` do Tiled: `preloadProps` (carrega `assets/images/*/props/*.png` como `prop-<nome>`), `placeTiledObjects` (instancia a camada de objetos com y-sort; cada imagem sai com `propName`), `tiledColliders` e `tiledPropNames`.
- `data/examine.js` — **EXAMINAR** (estilo Undertale): comentários curtos e engraçados do Cosmo sobre o cenário. `PROP_EXAMINE` é indexado pelo NOME DO PROP (o PNG que o Tiled usa), então todo prop com entrada vira examinável em qualquer sala sozinho, sem código na cena; `ENEMY_EXAMINE` (por `type` do `Enemy`) vale para robôs DESLIGADOS. Cada entrada é uma lista que cicla a cada `[E]`. No `BaseRoomScene` (`registerExaminable`): SEM prompt na tela, de propósito (o Cosmo avisa UMA vez, no roteiro de entrada do porão, que dá para examinar as coisas com `[E]`, e explorar fica a critério do jogador); só com a sala calma (nenhum inimigo ativo) e sempre PERDENDO para um interagível de verdade no mesmo alcance (`nearestAvailable` tenta os normais primeiro) — assim nunca rouba o `[E]` de um puzzle montado sobre um prop. Máquinas de puzzle ficam fora do catálogo. A fonte VCR não tem o travessão longo: use `-`, `:` ou `...` nesses textos. Na `BattleScene`, o equivalente é `config.analysisQuips` (falas do Cosmo no ANALISAR, em ciclo) — cada embate passa as suas.
- `data/puzzleVariants.js` — **variações de puzzle**: cada puzzle é uma FUNÇÃO que devolve um
  objeto novo no formato de sempre, com números, temas e iscas sorteados. Cobre os 4 medidores do
  cap. 1 (capacidade da bateria — acima dela o medidor acusa SOBRECARGA —, alvo do termostato,
  célula do setor e tema da barreira, que troca a POLARIDADE via `gauge.offValue`: em `lasers` o
  false apaga, em `manutencao` é o true), o desligar de cada inimigo (`ENEMY_DISABLE[tipo]`,
  referenciado pelo `disablePuzzle` do `TYPES`) e as defesas do ENIAC, da LEO e da WITCH. As salas
  sorteiam no `onRoomCreate` (uma vez por entrada); inimigo e defesa, a cada abertura, via
  `resolvePuzzle` (função = gera, lista = sorteia, objeto = usa). O `id`/slug não muda com a
  variação. Nas condicionais, o LIMITE sorteado sempre entra num teste (caso de borda), senão `>` e
  `>=` passariam os dois. Sem Phaser: ao mexer nas tabelas, gere variações no Node e rode todas as
  montagens possíveis no `utils/condicional.js` — ao menos uma tem de passar e nem todas podem.
- **Puzzles gerados por IA** (cap. 2 em diante) — o servidor pede o puzzle ao **Gemini** e só
  devolve o que passar no MESMO interpretador do jogo. Peças:
  - `data/aiSpecs.js` — a FICHA de cada puzzle gerado (por slug): as entradas que a sala sabe
    mostrar (tipo e faixa), as saídas que ela sabe animar, o conceito a exercitar, palavras
    obrigatórias/proibidas, quantos casos, `rules` (o que precisa fazer SENTIDO no mundo),
    `sanity(tests)` (a mesma regra em código) e `variety` (o servidor sorteia uma sugestão por
    pedido, senão o modelo devolve quase sempre o mesmo puzzle). A IA decide o resto. Entrada pode ser `{ type: "list", minLen, maxLen, min, max }` (lista de inteiros, para o `para cada`; o schema do Gemini vira ARRAY de INTEGER). Saída pode
    ser lista de valores ou faixa numérica (`{ type: "int", min, max }`, as placas do cap. 3), e
    `defaults` pode ser o estado inicial da sala (`{ placas: 0 }`): entra antes de cada caso, e o
    prompt avisa o modelo para não escrever essa linha. Ficha com `repita` em `requires` ganha a
    parte da linguagem sobre laços no prompt.
  - **A IA escreve a SOLUÇÃO como código; o jogo recorta os encaixes.** O modelo devolve título,
    briefing, `solution` (o programa certo, linha a linha), `decoys` (as iscas) e os casos só com
    `given`. `buildFromSolution` (em `utils/puzzleCheck.js`) transforma a solução no molde — até 4
    encaixes por linha, por prioridade: valor, comparação, conectivo, nome; o resto vira texto fixo
    —, junta solução + iscas nas peças (consertando aspas que faltam), CALCULA o `expect` de cada
    caso executando a solução e monta a dica a partir dela. Foi o que fez a taxa de aceite sair de
    ~1 em 3 para quase todas na 1ª chamada: pedir ao modelo o molde com encaixes, a lista de
    valores na ordem e o resultado de cada caso era pedir três coisas que ele erra e que precisam
    concordar entre si.
  - `utils/puzzleCheck.js` — o conferidor: forma contra a ficha, cabe no console (6 linhas, 4
    encaixes por linha, 14 peças, briefing de até 4 linhas), executa TODAS as montagens das peças (alguma passa, nem todas
    passam), recusa limite fora dos casos (`<` e `<=` passando juntos), briefing que não diz o
    número da regra (só os que DECIDEM: condição de `se` e contagem de `repita`; o passo de uma
    conta, como o `+ 1`, não precisa estar escrito), briefing com termo técnico (`TECH_WORDS`: "string", "booleano", "condicional", "repita"), briefing que ENTREGA a comparação quando a ficha
    a deixa para o jogador descobrir (`briefingForbids`, hoje só no data center), briefing que contraria a regra da sala (`briefingRequires`/`briefingRejects`, hoje só na antessala: passar do ponto também abre a trava), `hint` cujos operadores e números não são os de uma montagem que passa e
    linha mais larga que a área de código do console (`maxLineWidth`: 3 encaixes já enchem uma linha
    com dois nomes escritos). Conectivo de `requires` pode vir como PEÇA em vez de texto fixo; aí
    TODA solução tem de usá-lo (é o caso do `ou` da ponte). As mensagens de recusa voltam para o modelo como correção, então escreva-as
    dizendo COMO consertar.
  - `server/services/aiService.js` (`POST /ai/puzzle { slug }`, com login) — perfil de
    aprendizado → dificuldade (`estimateDifficulty`: sobe com acerto ≥ 80% e ≤ 1 erro por
    tentativa, desce com < 50% ou ≥ 3 erros, parado com menos de 3 tentativas no tópico ou sem
    tentativa nova desde a última geração aceita — `attempts_snapshot` do log —; o nível
    vai para `user_topic_performance.estimated_skill_level`), prompt + `responseSchema` montados da
    ficha, até 4 chamadas em ~16 s, reenviando os problemas do conferidor. Modelos em ordem:
    `GEMINI_MODEL` (`gemini-3.5-flash-lite`, o único com cota de jogo no plano gratuito: 500
    pedidos/dia contra 20 dos Flash cheios) → `gemini-3.8-flash` (escreve melhor, cota curta) →
    `gemini-flash-lite-latest`. Modelo que deu 429 fica 10 min de fora, e 503/tempo esgotado, 30 s
    (`cooldownUntil`, em memória); com todos de fora, a rota falha na hora e o cliente usa o local. Toda geração, aceita ou recusada, entra em
    `ai_analysis_logs` (puzzle, modelo, motivo, latência) — é a prova, no TCC, do que a IA gerou
    para cada jogador. O servidor importa a ficha e o conferidor de `client/` (o Render clona o
    repo inteiro). `GEMINI_API_KEY` só no `.env`/Render, nunca com prefixo `VITE_`.
  - `state/aiPuzzles.js` — `requestAiPuzzle(slug, fallback)` SEMPRE resolve: o puzzle da IA
    (`source: "ai"`, o console mostra "REGRA GERADA PELA IA") ou, se a API cair/demorar/recusar,
    o gerador local da mesma ficha em `data/puzzleVariants.js` (`source: "local"`). A IA nunca
    trava o jogo.
  - Testar no terminal, sem banco nem login: `cd server && node ../tools/ia_teste.mjs
    jardim-irrigacao hard 3` (pede, confere e imprime o puzzle e o rastro de tentativas). Ao criar
    ficha nova, rode também o gerador local dela pelo `checkPuzzle` no Node.
- `characters/` — entidades do jogo:
  - `PlayerCharacter` — protagonista jogável (movimento WASD 4-direções; corrida segurando Shift — mesma animação de passos acelerada + velocidade maior). Sprite em `assets/sprites/artemis/` (template Eris Esra 16x32, quadros 32×32): caminhada sul/leste/norte, oeste espelhado em runtime (`flipX`); parada usa o quadro 0 e corrida reusa a caminhada acelerada (até haver ciclos de idle/run dedicados). `PlayerCharacter.idleTexture(dir)` dá a textura de repouso para cutscenes.
  - `CosmoCompanion` — companheiro que flutua no ombro da protagonista; sprite de 4 direções
    (`assets/sprites/cosmo/`) que acompanha a direção da Artemis, com fallback para um
    placeholder gerado em runtime caso a textura não seja pré-carregada.
  - `Enemy` — inimigos dos caps. 1, 2 e 3 (packs SteamRobotsPack + biped_robot + carro, quadros 32×32: `exploding`/`pistol`/`shotgun`/`biped`/`car`). Patrulha/persegue a Artemis e ataca (contato/tiro → HP da sala); os robôs à distância empunham uma **arma** (`pistol`/`shotgun`, folha própria sobreposta 1:1, mira e dispara). O `biped` anda **aleatório** (não persegue) e periodicamente **pula soltando 4 bolas de energia** que quicam nas paredes até sumirem (`scene.spawnEnergyBall`). O `car` dirige pelo mapa (patrulha) e, ao **avistar** a Artemis, toca a animação de **ativar a arma** (torreta sobe, uma vez) e passa a **manter distância** (kite: recua se perto, aproxima se longe) **atirando** um projétil animado próprio; máquina de estados em `updateCar` (arma embutida na animação, sem folha de arma sobreposta). Neutraliza-se por REPROGRAMAR (`[R]` mira com o mouse → `ReprogramScene`) ou MELEE (`[F]`, placeholder até a animação de ataque). `new Enemy(scene, x, y, { type, overrides })` — `overrides` ajusta as flags do tipo por instância sem tocar no `TYPES` (ex.: `{ wander: false, speed: 0 }` faz um biped guardião, parado, que só executa o slam — usado na `SalaArquivosScene`). Auto-registra-se via `scene.registerEnemy`/`registerReprogrammable`. `Enemy.preload(scene)`. Assets em `assets/sprites/enemies/` (biped é CC BY-SA 4.0, Silver Ink — ver docs/ASSETS.md). **Cap. 2** (fim do `TYPES`): cada comportamento é uma condicional que o jogador lê olhando o robô, e o puzzle de desligar é um `ConditionalConsole`. `vigia` (pistola com tint âmbar) não sai do lugar e só atira ENQUANTO a Artemis se move (`updateSentry`; fica vermelha em alerta) — parar é seguro; `faxineiro` (explosivo com tint menta) anda à toa e, se a Artemis chega perto, trava piscando, dá uma INVESTIDA reta e fica tonto um instante (`updateDash`, janela para golpear); `mensageiro` (pack "Bot Wheel", o único do capítulo com ARTE PRÓPRIA, então sem tint) fica DORMENTE num canto — não anda, não atira, dá para reprogramar de graça — até a Artemis entrar no `wakeRange`, e aí desdobra (`wake`) e passa a manter distância atirando um tiro CARREGADO (para, acende o braço, dispara na mira travada); e, a certa distância (`gasDash.rangeMin/rangeMax`, com recarga), vem POR CIMA dela na INVESTIDA A GÁS: trava piscando branco com a mira presa na posição de então (`startDash`), sai em disparada naquele ângulo (`launchDash`) e chega OFEGANTE, parado e sem atirar — é a janela para golpear ou reprogramar, e o que impede a investida de virar atropelamento em looping. `updateCourier`/`chargedShot`/`startDash`/`launchDash`, estados `asleep`/`waking`/`active`/`charging`/`revving`/`dashing`/`winded`, e bater nele dormindo também o acorda. O rastro é um **sprite à parte** (`dash.png`, quadro de 117 de largura) com `setOrigin(DASH_ANCHOR_X, 0.5)`, largado no MUNDO e **não** preso ao robô (gás não anda junto com quem o soltou): fica ancorado no ponto de CHEGADA, porque o desenho do pack tem o robô na ponta do risco — ancorar no fim faz o rastro cair em cima do trajeto e o quadro original se recompor quando ele chega. **Ancorar na chegada obriga a revelar por partes:** o sprite nasce com `setCrop` e o corte é reaberto conforme a investida avança (`revealTrail`), acompanhando exatamente a posição do robô; sem isso o risco inteiro aparece antes de ele sair do lugar, que foi o bug da primeira versão. Gira com o ângulo da investida, e o `setFlipY(cos < 0)` devolve o gás para baixo nos ângulos em que a rotação o jogaria para cima. Arte provisória dos dois primeiros por `tint`/`applyBaseTint` (o SteamRobotsPack é cinza: girar matiz não muda nada, o tint colore) — trocar pela arte própria é só apontar `walkKey`/`disabledKey`. As folhas não são todas 32×32: o `SHEETS` aceita `fw`/`fh` (tamanho do quadro) e `fps`, e a `ReprogramScene` pega o retrato do próprio `TYPES` (`Enemy.look(tipo)`: `walkKey` + `tint`), porque vigia e faxineiro reusam folhas de outros tipos — montar a chave pelo nome do tipo dava textura faltando. **Cap. 3** (repetições): cada comportamento é um LAÇO lido no robô e o puzzle de desligar é um laço (`ENEMY_DISABLE` em `data/puzzleVariants.js`: `car` com `repita`, `varredor` com `enquanto`, `semeador` com `para cada` e `mech` com `repita`, todos conferidos pelo `checkSolvable`). O `car` (guardado desde o cap. 1, só aparece aqui) mantém distância com tiros soltos e, de tempos em tempos, faz o **LAÇO** (o laço literal): trava um círculo em volta da Artemis e dá uma volta completa nele "nos trilhos", sem física, deixando um rastro em brasa que queima quem encosta; quando a volta fecha, o círculo inteiro dá choque, então a saída é pela parte ainda não desenhada; depois o motor superaquece e ele fica parado (`startLasso`/`updateLasso`/`closeLasso`, estados `lasso` e `overheat`). O **varredor** (drone 1 do Free Drones Pack, folhas de 48) gira um CONE desenhado no chão que é um FEIXE TRATOR: enquanto a Artemis está dentro, ele para e a PUXA (mexendo na posição dela, com riscos correndo para dentro do cone), e encostada nele ela leva choque; o cone vira atrás dela mais devagar do que ela corre (`updateScanner`). O **semeador** (drone 6) percorre a `route` que a sala passa plantando uma cápsula NUMERADA em cada ponto; ao fechar a rota, detona a lista na ordem, uma por vez (anel crescendo e explosão; a próxima só começa quando a anterior explode), descansa e recomeça (`plantCapsule`/`detonateChain`); desligá-lo desarma a lista. O **mech de impacto** é o `biped` com `overrides` (`leaps: 3`): salta ATRÁS da Artemis três vezes seguidas, com a contagem regressiva na cabeça e a sombra no chão marcando a queda (mira travada no aviso), solta as 4 bolas na última e fica exausto soltando vapor (`leapAttack`/`leapLand`). Folhas maiores que 32 usam `body` (hitbox sobre o desenho) e `portraitScale` (retrato da `ReprogramScene`).
  - `WitchBoss` — a WITCH, boss final do cap. 2, na FASE 1 (no mapa). Inspirada no WITCH (Harwell Dekatron, 1951), o computador digital mais velho do mundo que ainda funciona — os golpes brincam com o tempo. Folhas de **144×144** em `assets/sprites/boss/witch/` (`walk` 5×4, `attack` 10×4), uma linha por direção na ordem **norte, sul, leste, oeste**; a personagem ocupa uns 30×50 do quadro, então a origem fica no meio do CORPO e a hitbox nos pés. Se registra via `registerEnemy` (colisão sólida, `[F]` em `takeMeleeHit`, update pelo loop da sala) com `contactDamage: 0` — o `registerEnemy` ignora contato zero em vez de chamar `damagePlayer(0)`. Golpes, todos com telegrafo e a mira TRAVADA no aviso (o "!" do pack nos que ferem de perto): **ceifada** + **ECO** (uma sombra violeta repete o golpe no mesmo lugar logo depois, DENTRO da guarda aberta — bater nela é escolher a hora), **sentença** (死 do pack onde a Artemis está e onde ESTEVE há 0,45 e 0,9 s — o rastro fica em `trail`; o ideograma avisa e a caveira fere, nos quadros `DEATH_SKULL`, cronometrados por `Effects.frameMs`), **badalada** (anéis de lâminas com UMA brecha que gira 90° de um anel para o outro) e **passo no tempo** (se a Artemis fica longe: some em fumaça, um portal abre ATRÁS dela e a Witch sai ceifando). Como ela anda pouco, tem também a **investida** (de média distância: a mira trava no "!" onde a Artemis estava e ela avança em disparada até lá e um pouco além, com o golpe da foice esticado para durar o trajeto e um rastro branco; quem estiver no caminho leva, e enfurecida termina soltando uma onda — `DASH_*`, estado `dash`. A folha do pack não tem corrida: o `walk.png` é o Idle e o `attack.png` é o "Maid Run.png" gratuito, que na verdade traz o ATAQUE; ver docs/ASSETS.md), a **onda**: a foice solta uma MEIA-LUA de energia que viaja reto na mira travada (`WAVE_*`) — toda ceifada solta uma, e de longe ela se reveza com a sentença (enfurecida, três em leque). E a **meia-noite**, o golpe do TEMPO que usa a própria sala: é a PRIMEIRA especial (4º golpe, alternando depois com a badalada) e vem também na hora em que ela enfurece — batendo na guarda aberta ela cansa em poucos golpes, e numa especial mais tardia o jogador nunca a via: ela some e reaparece no eixo do mostrador do chão (`arena`), o relógio da parede (`wallClock`) volta a andar e dois PONTEIROS de energia varrem o mostrador (dentro dele, só cruzando perto do eixo, onde o ponteiro é lento), com BULLET HELL junto: uma espiral de lâminas sai do eixo e rajadas saem da ponta do minuto para fora (`SPIRAL_*`/`TIP_*`, com velocidade própria via `fireBlade`), então fugir do mostrador também tem o que desviar. Alterna REBOBINAR (ponteiros e espiral voltam no meio do golpe) e ACELERAR (ponteiros e cadência sobem, e ela sai do golpe acelerada por `HASTE_MS`); enfurecida, um braço de espiral e duas lâminas por rajada a mais. Os ponteiros do relógio da parede são desenhados pelo `WitchBoss` (o `hall_bg.py` não os pinta mais; `--com-ponteiros` só para olhar o fundo) e ficam onde o golpe os deixou. O relógio do pack de efeitos continua só na fase 2. Os avisos de status da luta saem de `wireWitchStatus` (HallScene), usado também pela sala de teste. Na metade do fôlego ela ENFURECE: eco duplo, sentença que marca também onde a Artemis VAI estar, três anéis. As DUAS formas de cansá-la valem, cada uma com a sua constante: sobreviver (`TIRE_PER_ATTACK`) e bater na guarda aberta (`TIRE_PER_HIT`; fora dela a foice apara) — zerar uma deixa só a outra. Sem fôlego, `state === "tired"` por `TIRED_MS`, com as estrelinhas de tonta do pack e a barra virando a contagem da janela do `[R]`. **Direção com histerese** (`FACE_BIAS`): só troca de eixo quando o novo domina com folga — sem isso, perseguindo na diagonal, a direção trocava ~25 vezes em 3 s, cada troca reiniciava a caminhada no quadro 0 e ela deslizava parada. Timers usam `scene.time.now` (desaceleram no `[R]`), e cada golpe tem uma FICHA (`attackToken`) para um golpe interrompido não contar em dobro. `WitchBoss.BATTLE_SPRITE` é o combatente da fase 2.
  - `AdaBoss` — a ADA na FASE 1 da luta final (no mapa do `cap3-nucleo`), no mesmo esquema da WITCH. Ela não anda: FLUTUA sobre o anel e, entre um golpe e outro, recalibra e desliza para outro ponto (com rastro). Cada golpe é uma ROTINA declarada como um spell card do Touhou (o nome entra pela direita no alto) e é bullet hell de verdade, com as animações dela (`cast` nas de uma mão, `ultimate` nas grandes): **JULGAMENTO** (anéis se fecham onde a Artemis está, raio, e o impacto solta dois anéis de balas defasados), **HEXÁGONOS RECURSIVOS** (hexágonos orbitam e cada um cospe uma corrente que varre a sala; no fim estouram em anéis), **FOICE DE ENERGIA** (meias-luas na mira deixam balas PARADAS no rastro, que depois miram e disparam), **PILARES DO NÚCLEO** (anéis de pilares com UMA brecha que gira, e flores lentas de balas) a **SOBRESCRITA** (uma grade 5x3 cobre a arena e linhas/colunas aparecem TODAS de uma vez, numeradas e com o "código" `2 :: coluna[3] = 0`, e disparam na ordem: ler a ordem é achar a rota) e, na FÚRIA (metade da barra), o **LAÇO INFINITO** (quatro braços de espiral que trocam de sentido no meio, com leques mirados). A fúria EVOLUI as rotinas em vez de só acelerar: o julgamento termina numa **FRAGMENTAÇÃO** (setores da arena apagados por um instante), os hexágonos ganham um **ECO** que refaz o caminho da Artemis com 1,5 s de atraso (o trecho futuro aparece antes) e a foice ganha o **REFERENCIAL** (o campo de balas paradas gira em volta da ADA, avisado por arco e seta, antes de mirar). Ela **observa** a Artemis (`MovementTracker`, em `utils/adaPatterns.js`, lógica pura testada por `node tools/ada_padroes_teste.mjs`): o setor onde ela mais fica, só enquanto a ADA ataca ou desliza, entra na mira da sobrescrita e da fragmentação, sempre com uma varredura vermelha no setor antes; o resumo (`movementProfile()`) vai para a fase 2 em `config.movement`. Zonas de dano podem ser círculo ou retângulo (`hazard`/`hazardRect`). Os golpes usam os efeitos do pack (`ui/Effects`): portais em laço como emissores dos hexágonos e do eco (`loopFx`), o corte `fx-impact` como meia-lua da foice, o relâmpago esticado na faixa da sobrescrita e explosões nos setores apagados; só os AVISOS (tracejados, varredura, etiquetas) são desenhados no código. Balas no estilo Touhou (`ada-orb`, `ada-rice`) com hitbox menor que o desenho e sem o rastro de faíscas da sala (`noTrail`). Barra de ESTABILIDADE no topo; cansa sobrevivendo (`TIRE_PER_SPELL`) e com `[F]` na RECALIBRAGEM depois de cada rotina (`TIRE_PER_HIT`; fora dela o campo apara); zerada, fica SOBRECARREGADA por `TIRED_MS`, a janela do `[R]`. Colisor nos pés (`sprite` é uma zona física; o desenho é `view`), `disabled` até o `start()` para a sala continuar calma antes da luta, e tudo no relógio da cena (o `[R]` a desacelera).
  - `EniacBoss` — boss da `SalaSegurancaScene`: unidade-sentinela do ENIAC, sprite animado
    (`assets/sprites/boss/`, sheet horizontal de 6 quadros 60×60) em idle contínuo; expõe
    `hit()` (reação ao perder um estágio), `attackAnim(cb)` (telegrafa o turno de ataque)
    e `powerDown()` (derrota). `EniacBoss.preload(scene)`.
- `config.js` — `API_BASE_URL`, o endereço do backend. **Único lugar** que define isso;
  vem de `VITE_API_URL` (ver Deploy) e cai em `localhost:3000` no desenvolvimento.
- `state/progress.js` — save do jogador: sala atual e puzzles resolvidos, gravados em
  `PUT /game/progress` e espelhados no `localStorage` (o jogo continua salvando se a API
  cair). Estilo Resident Evil: vale o último save no `SaveComputer`.
- `state/vitals.js` — **HP da Artemis: UMA vida só** (`MAX_HP = 20`), compartilhada entre
  exploração e combate — a mesma vida dentro e fora de batalha. Persiste ao trocar de sala
  (passar de sala **não cura**); o **único** meio de cura são os **itens** (usáveis em qualquer
  contexto) e a exceção é a **troca de capítulo**, que restaura tudo (`fullHeal`, disparado por
  `enterChapterScene` quando o prefixo `capN` da cena muda). **Entra no SAVE**
  (`applySavedHp`, chamado pelo `applySnapshot` do `progress.js`): carregar um save devolve a
  vida que a Artemis tinha ao gravar. O `localStorage` (`reprogrammed.vitals`) continua, mas
  como ESPELHO DE SESSÃO — segura o HP num F5 no meio da jogatina; num load, quem manda é o
  save. `adoptChapter` marca o capítulo do save SEM curar, senão o `enterChapterScene` logo em
  seguida veria "mudou de capítulo" e apagaria o HP restaurado. Novo jogo (`resetVitals`) e
  troca de capítulo restauram. O
  `BaseRoomScene` (dano/cura/`resyncHp` ao voltar de sub-cenas; `playHealFx` toca um coração verde
  do pack de efeitos sobre a Artemis ao usar item de cura na sala) e a `BattleScene` (`getHp`/`setHp`)
  leem daqui; a "derrota" (morte na sala, na batalha ou no `[R]`) reinicia a sala e faz `fullHeal` — é
  reset de checkpoint, não cura de jogo (ver "Morte reinicia a sala"). A `ReprogramScene` (`[R]`) também usa o HP global: entra
  com o HP atual, **sem** escala por estágio (chegar ferida torna reprogramar mais arriscado).
- `state/inventory.js` + `data/items.js` — **inventário** (itens coletados: `id -> qtd`).
  **Entra no SAVE** (`snapshotInventory`/`applyInventory`, via `progress.js`): carregar devolve
  os itens que o jogador tinha ao gravar. O `localStorage` (`reprogrammed.inventory`) continua
  como espelho de sessão, para sobreviver a um F5 sem exigir uma ida ao ponto de salvamento.
  Ressalva para o futuro: os itens de categoria `upgrade` (chips lógicos de fim de capítulo)
  são melhorias PERMANENTES — quando forem distribuídos de verdade, provavelmente pertencem ao
  perfil monotônico e não ao save, senão um load os desfaz. `data/items.js` é o catálogo (categorias
  `cura`/`reprogramacao`/`upgrade`/`chave`); o inventário começa VAZIO e as fontes de item são o **espólio de boss** (ver abaixo) e o **drop de
  inimigo**: robô neutralizado (reprogramado ou no `[F]`) tem 45% de chance de largar uma peça de CURA
  no chão (`objects/ItemDrop.js`, tabela por peso: RAM é comum, fonte de alimentação raríssima), que a
  Artemis pega passando por cima, com o nome subindo em cima dela. O drop é DESTACADO no estilo Hades/Resident Evil (tudo desenhado no código): salta do robô num arco e quica, fica dentro de um FEIXE DE LUZ na cor da raridade (`tier` na `DROP_TABLE`: comum ciano, incomum verde, raro azul, lendário dourado), com faíscas subindo e um REFLEXO de estrela que pisca de tempos em tempos; o nome aparece quando ela chega perto (`LABEL_RANGE`) e, mais perto, o item vem até ela (`MAGNET_RANGE`). O `Enemy.disable()` chama
  `scene.onEnemyDisabled`, e o `BaseRoomScene` sorteia; sala de teste que se reinicia passa
  `itemDrops: false`, senão vira farm. Drop deixado no chão não entra no save. Abre pela `InventoryScene` (`"inventory"`):
  tecla `[I]` nas salas e ação **ITENS** na `BattleScene`, ambas via `launch` + `pause`. Layout em
  DUAS ABAS na paleta AZUL-CIANO do jogo: **INVENTÁRIO** (itens usáveis; grade de slots + cursor de
  seleção ANIMADO no item escolhido; coluna de ações USAR/DESCARTAR/FECHAR — USAR chama
  `config.useItem(item)` da sala/batalha: curar mexe no HP daquele contexto e, na batalha, consome o
  turno) e **MELHORIAS** (upgrades permanentes — os itens de categoria `upgrade`, as melhorias fixas
  que a Artemis ganha nas fases). Slots (azul/ciano) e a animação de seleção vêm do Complete UI
  Essential Pack (Crusenho, CC BY 4.0, ver docs/ASSETS.md); painel/abas/botões são desenhados no
  código e os ícones de item são PNGs de 32×32 em `assets/sprites/itens/` (campo `icon` do
  catálogo), exibidos em 2x — sem ícone, o desenho procedural por categoria entra como reserva.

  **Espólio de boss.** `config.reward` da `BattleScene` é o id do item que a vitória entrega
  (`dropReward`: entra no inventário e é anunciado na tela — item que o jogador não vê cair é
  item que ele nunca usa). Só o boss final de cada capítulo larga algo, e é sempre a MELHORIA
  permanente do capítulo (categoria `upgrade`, aba MELHORIAS): o ENIAC larga o **Cache** (o
  default), a WITCH o **chip de repetições**. Melhoria já instalada não cai de novo, então
  refazer o boss não acumula nada. Todo embate que não seja boss de capítulo passa
  `reward: null` (é o caso da dupla de sentinelas, que é arena de treino).

  **O Cache e as ROTINAS.** O Cache é a melhoria das CONDICIONAIS (substituiu o antigo
  consumível de +1 reprogramação e o "Chip lógico :: condicionais"). Com ele, o REPROGRAMAR da
  `BattleScene` abre FORÇA, **ROTINA**, **APAGAR** e VOLTAR. A rotina é um programinha
  `se <sensor> <op> <valor> : <ação> = <valor>` montado num `ConditionalConsole` em modo programa,
  e fica **INSTALADA o combate inteiro**: no começo de cada turno do jogador, logo depois do turno
  do inimigo (UMA vez por turno do inimigo, marcada pelo `turnStartHp`), ela é conferida;
  condição verdadeira = a ação acontece SEM gastar o turno, e disparando ou não ela continua lá
  até ser trocada (custa o turno) ou apagada (não custa). Começa vazia a cada embate.
  - **Sensores:** `hp`, `integridade` (do inimigo, em **%**, para a mesma condição servir a
    qualquer boss), `dano` (o que ela levou no último turno do inimigo; `dano == 0` é o desafio
    de não apanhar) e `forca`.
  - **Ações e o que aceitam** (a matriz, `ACTION_VALUES`): `forca =` `forca * 2` ou número (conta
    no limite de reprogramações e no máximo DOBRA); `reparo =` número (cura até
    `ROUTINE_REPAIR_MAX` por vez, de uma RESERVA de `ROUTINE_REPAIR_POOL` por luta, porque uma
    rotina persistente de reparo curaria todo turno); `usar =` item do inventário entre aspas
    (cura ou efeito de batalha pelo mesmo `applyItemInBattle` do menu ITENS; efeito novo de item
    entra sozinho via `applyBattleEffect`, que recusa efeito já armado).
  - **Combinação sem efeito não é instalada:** o console tem regras POR ENCAIXE (`slotRules`:
    arrastando, os encaixes que aceitam a peça acendem; soltar no errado devolve a peça com o
    motivo) e o `validateRoutine` confere de novo antes de instalar. Ao completar, o console
    mostra a PRÉVIA do que a rotina faz e espera o [ENTER]/[INSTALAR].
  - **Efeito barrado = EXECUÇÃO BLOQUEADA** (sobrecarga, HP cheio, item acabou, reserva vazia):
    a rotina fica e o HUD diz o motivo. O HUD mostra `ROTINA [INSTALADA | SUBSTITUÍDA | EM ESPERA |
    DISPAROU | BLOQUEADA]` acima da força; o ANALISAR descreve a rotina em uma frase.
  - **Código:** a lógica mora em `utils/rotinas.js` (sem Phaser): sensores, matriz, regras de
    encaixe, validação, `evaluateRoutine` (roda as linhas no MESMO interpretador dos puzzles, com
    o `onAssign` do `run` listando as ações pedidas, até `MAX_ACTIONS_PER_TURN`) e
    `applyRoutineRequest`, que mexe na batalha por um anfitrião (`BattleScene.routineHost`).
    A rotina é guardada como linhas de tokens + resumo estruturado (`parseRoutine`). Testes:
    `node tools/rotinas_teste.mjs`. O fim do `rotinas.js` traz a proposta para LAÇOS nas
    rotinas (uma execução por turno com todas as voltas, teto de voltas do interpretador e de
    ações por turno, sensores fixos durante a execução), ainda não ligada.
- `state/settings.js` — volumes na API (`/game/settings`). O valor LOCAL manda: a `OptionsScene` abre com ele,
  a mudança vale na hora e o envio espera o jogador parar de mexer, um pedido por vez. O que não chegou ao
  servidor fica guardado por conta e é reenviado; leitura do servidor nunca sobrescreve valor não enviado. O menu busca os volumes do servidor uma vez por sessão (aba anônima ou outro computador começariam no padrão).
- `state/audio.js` + `ui/Sfx.js` — **efeitos sonoros** (packs Kenney Interface Sounds e SweetSounds,
  em `assets/audio/*.ogg`; ver docs/ASSETS.md). `Sfx.preload(scene)` no `preload` (já embutido em
  `BlockProgrammingConsole.preload` e `Enemy.preload`) e `Sfx.play(scene, nome, volumeScale?)` no
  evento — UI: `"select"` (bloco encaixado), `"confirm"` (código correto), `"error"` (código errado /
  tempo esgotado), `"hack"` (robô invadido, na `ReprogramScene`); inimigos: `"gun"` (tiro de
  pistol/shotgun), `"laser"` (tiro do carro) e `"bump"` (o biped atingindo o chão no slam) — os tiros
  usam `volumeScale` menor para não dominarem; menu/inventário: `"crunch"` (card iniciar/continuar
  encaixado no espaço EXECUTAR, na `GameScene`) e `"menuIn"`/`"menuOut"` (inventário abre/fecha). O
  volume vem do slider de EFEITOS SONOROS da
  `OptionsScene`, espelhado em `state/audio.js` (`getSfxVolume`), então os sons tocam de qualquer cena
  sem consultar a API.
- `ui/Music.js` — **música de fundo** (`assets/audio/music/`: `menu.mp3` no menu principal,
  `cap1_subsolo.mp3` no capítulo 1, `cap2_terreo.mp3` no térreo (capítulo 2, a partir da recepção), `cap3_nucleo.mp3` no núcleo (capítulo 3) `boss.mp3` no embate com o boss e `ada.mp3` na luta final, que volta para o meio da faixa pelo `loop` do `ui/Music.js`). A faixa de cada sala vem de
  `config.music` do `BaseRoomScene` (default `"cap1"`; `null` = silêncio, usado no laboratório do cap. 2). `Music.preload(scene, nome)`
  carrega UMA faixa — são vários MB cada, o menu não deve baixar as outras antes de abrir. Como o menu é a primeira tela e o
  navegador só libera áudio na primeira interação, o `play` detecta o contexto travado
  (`scene.sound.locked`) e adia a faixa para o evento `unlocked`, em vez de perder o play. O
  `SoundManager` do Phaser é GLOBAL (criado pelo Game, não pela cena), então a faixa **atravessa as
  trocas de cena sozinha**: ela começa na `IntroScene`, no fim do diálogo de abertura, junto do card
  "CAPÍTULO 1 :: SUBSOLO" (estilo Katana Zero), e segue tocando por todas as salas. `Music.play` é
  IDEMPOTENTE — o `BaseRoomScene` chama a cada sala só para cobrir quem entrou direto pelo CONTINUAR,
  sem passar pela intro, e isso NÃO reinicia a faixa. O embate do boss troca para o TEMA PRÓPRIO
  dele (`config.theme` da `BattleScene`, default `"boss"`) via `Music.playTheme`, que lembra a faixa
  anterior; o `Music.restore` no `shutdown` devolve essa faixa ao sair — assim a `BattleScene` não
  precisa saber em que capítulo está. A arena de treino das sentinelas passa `theme: null` e mantém
  a faixa do capítulo.
  Voltar ao menu troca de volta para o tema do menu (`Music.play` troca a faixa sozinho); a
  `IntroScene` dá `Music.stop()` no `create`, porque a abertura corre em SILÊNCIO até o card.
  Volume pelo slider de MÚSICA da `OptionsScene`
  (`getMusicVolume` em `state/audio.js`; `Music.applyVolume()` aplica na faixa que já está tocando).
- `assets/` — `fonts/` (VCR_OSD_MONO), `cursors/`, `sprites/`, `audio/` (SFX soltos + `music/`), `icons/`, `images/`, `ui/`.
- `pages/`, `scripts/`, `styles/` — páginas HTML auxiliares e auth fora do canvas Phaser. A identidade visual do site é a do menu do jogo e mora em `styles/identidade.css`, carregada por último nas três páginas: módulos quase pretos com borda cinza, linha interna ciano e sombra dura deslocada, LED rosa e friso roxo, botões que sobem com o cursor e afundam ao clicar, fundo noturno roxo e, no topo da página inicial, a animação da Artemis na versão SEM o cubo (`assets/video/site_artemis.webm`) desfocada atrás do logotipo (`.hero-bg-video`, src no `scripts/index.js`). A animação é de **Susane Ramos**, creditada em destaque na seção CRÉDITOS da página inicial (`#creditos`, com o cartão dela e, embaixo, os autores do jogo) e na janela EQUIPE. Todo seletor dela começa com `html ` de propósito: no build o Vite junta essa folha com a `global.css` num CSS compartilhado que carrega ANTES do CSS de cada página, e sem o ponto extra de especificidade ela perderia.

### Servidor (`server/`)
- `server.js` — app Express; CORS manual; monta `/auth`, `/game`, `/ai`.
- `routes/` → `controllers/` → `services/`. `middlewares/authMiddleware.js` valida JWT.
- `config/supabase.js` — cliente Supabase. Segredos via `.env` (não commitar).
- Rotas: `/auth` (register, login, refresh, logout, me), `/game` (status, settings GET/PATCH,
  progress GET/PUT, ai-history GET: a aba HISTÓRICO DA IA do `user.html`, lida de `ai_analysis_logs` sem a solução), `/ai` (status; `POST /ai/puzzle`, o gerador de puzzles por IA).

**Auth:** JWT Bearer; no cliente fica em `localStorage` como `reprogrammed.auth`
(`accessToken` + `refreshToken` + `user`), com refresh automático.

## Como rodar

```bash
# Frontend (porta 5173, ou a próxima livre)
cd client && npm install && npm run dev

# Backend (porta 3000 por padrão; precisa de .env com Supabase e GEMINI_API_KEY)
cd server && npm install && npm run dev
```

Não há suíte de testes nem linter configurados.

> **Não teste o jogo pelo navegador** (nem via ferramentas de preview/automação de browser).
> Quem valida rodando o jogo são os próprios desenvolvedores. Entregue a mudança pronta,
> descreva o que precisa ser testado e deixe o teste manual para o Vitor e o Ryan.
> O Vite tem HMR; um F5 recarrega a cena.

## Deploy

Três peças, todas com deploy automático a cada push na `main`:

| peça | onde | endereço |
|---|---|---|
| cliente | Vercel (projeto `reprogrammed`) | https://reprogrammed.vercel.app |
| API | Render (web service `reprogrammed-api`, plano free, Virginia) | https://reprogrammed-api.onrender.com |
| banco | Supabase (projeto `Reprogrammed`, sa-east-1) | — |

**Cliente.** O build é declarado no [`vercel.json`](vercel.json) **da raiz do repositório**, não
no painel: `cd client && npm run build`, servindo `client/dist`. Ele existe porque não há
`package.json` na raiz — com o Root Directory vazio, a Vercel não detecta framework nenhum,
cai no detector de servidor Node e falha com *"No entrypoint found in /vercel/path0"*. Deixar
a configuração no repositório faz funcionar com o Root Directory vazio e continuar
funcionando se alguém apontá-lo para `client/` (aí o arquivo é ignorado e o Vite é detectado
sozinho).

**Endereço da API.** Vem de `VITE_API_URL`, fixada em `client/.env.production` — versionada
de propósito: é endereço público, não segredo, e assim o build não depende de ninguém lembrar
de configurar variável no painel. **É assada no bundle durante o build**, não lida em tempo de
execução: trocar o endereço exige um novo deploy do cliente.

**API.** Comandos `cd server && npm install` e `cd server && npm start` (o Render clona o repo
inteiro; não há Root Directory). Variáveis no painel do Render: `SUPABASE_URL`,
`SUPABASE_ANON_KEY` e `CLIENT_ORIGIN` (a URL da Vercel — sem ela o CORS libera `*`). O `PORT`
quem injeta é o Render.

> **O plano free do Render dorme depois de 15 min parado** e leva ~30–50s para acordar. Como o
> login passa pela API, com o serviço dormindo não dá nem para entrar no jogo. Antes de
> qualquer apresentação, abra o site alguns minutos antes.

**Banco.** `database/schema.sql` e `database/seed.sql` são a fonte da verdade e refletem o que
está aplicado no Supabase; migração nova entra nos dois (arquivo + banco). O `.env` nunca é
commitado — o que cada host precisa está nos `.env.example` do cliente e do servidor.

O canvas Phaser vive em `pages/game.html`, atrás de um `authGuard` que exige login
(token em `localStorage` como `reprogrammed.auth`). Fluxo de entrada: menu (`GameScene`)
→ `IntroScene` → `cap1-porao`. O capítulo 1 termina no `cap1-saguao`, que segue para `cap2-recepcao`.

## Convenções

- **ESM** em todo o projeto (`import`/`export`, `"type": "module"`).
- **Estética visual:** fundo `#050505`, fonte `"VCR"`, paleta monocromática com acentos
  (ciano `#4ad6ff`, vermelho `#ff4545`), scanlines. Mantenha cenas novas nesse estilo.
- **Cenas Phaser:** uma classe por arquivo, `super("nome-da-cena")` em kebab-case;
  registre a cena no array `scene` de `main.js`.
- **Salas de capítulo:** estendem `BaseRoomScene` e implementam `onRoomCreate`/`onRoomUpdate`
  (não sobrescreva `create`/`update`). Objetos interagíveis se registram via
  `registerInteractable(...)` (o `[E]` age no mais próximo em alcance); a porta de saída
  abre com `unlockDoor()` e leva à `nextScene` da config. O modo de **reprogramação
  remota** (`[R]`, estilo câmara lenta de Luna Nights) desacelera o tempo (física, timers,
  tweens e animações), destaca os alvos registrados via `registerReprogrammable(...)`
  (`{ x, y, w, h, label, isAvailable, onReprogram }`; com `isLocked()` + `lockedLabel`/`lockedMessage` o alvo é BLINDADO: aparece em vermelho e já deixa entrar na câmara lenta, mas confirmar só avisa — é a boss que ainda não cansou, WITCH e ADA) e permite MIRAR o alvo com o mouse
  (o mais próximo do ponteiro) e confirmar com clique/E sem ir até a máquina; a Artemis
  segue em tempo normal (WASD compensado),
  deixando um rastro de imagens residuais; o modo tem duração limitada e recarga
  (`REPROGRAM_DURATION`/`REPROGRAM_COOLDOWN`, em ms reais) — o `PuzzleDevice` se
  registra automaticamente.
- **Entidades** (personagens/companheiros): classe própria em `characters/`, expondo
  `update(time, delta)` e limpando recursos em `scene.events.once("shutdown", ...)`.
- Parâmetros ajustáveis (velocidade, offsets, etc.) ficam como **constantes no topo do
  arquivo** e aceitam override via `options` no construtor.
- Mensagens de commit em português (ver histórico do git).

### Profundidade (`setDepth`)

Nas salas, props e personagens usam **y-sort**: `depth = y` (a base do sprite). Como a sala
tem 720px de altura, isso significa que um caixote lá embaixo chega a `depth ≈ 630`. Regra
prática: **o que tem que ficar sempre por cima do cenário usa depth ≥ 700.**

| faixa | o quê |
|---|---|
| −10 … −4 | fundo, letreiros/emblemas pintados na parede, luz, scanlines |
| `= y` | props do Tiled, Artemis (`player.feetY`), sombra do player (`depth − 1`) |
| 750 | Cosmo |
| 790 / 800 | luz do `PuzzleDevice` / prompts `[E]` |
| 900 | `DialogueBox`, HUD de HP |
| 940 / 950 | overlay de reprogramação remota / `BattleMenu` |
| 1000 | consoles de puzzle e o `SaveConsole` |

A `BattleScene` é uma cena separada por cima da sala, então tem escala própria (25–30 +
HUD) e não se compara com a tabela acima.

### Escrita (diálogos e enunciados)

O guia de escrita do jogo está em [docs/revisao_narrativa.md](docs/revisao_narrativa.md) (Etapa 2), junto do diagnóstico que motivou a revisão. Em resumo:
- **Cosmo** reage antes de explicar, entra numa sala com 0 a 3 falas e NÃO entrega a estrutura do puzzle antes de o jogador tentar. O conceito novo é nomeado uma vez, de preferência depois do puzzle, como reação. Quando algo toca no passado da Artemis, ele muda de assunto rápido demais (nunca diz que esconde algo).
- **ADA** fala pouco (uma fala por sala, quando mexe no mundo), fria e pessoal: trata a Artemis como a antiga auditora, sem explicar. Não é vilã de ameaça: acredita que o controle absoluto é o bem maior (o livre-arbítrio só traz dor) e, na luta final, tenta CONVENCER a Artemis em vez de hostilizá-la.
- **Enunciado**: o que está acontecendo, o resultado que conta como certo (conferível no mapa ou no medidor) e as restrições, com as MESMAS palavras das variáveis (`vao` = "vão", `nivel` = "nível"). Sem nomear estrutura nem tipo de dado; o nome da variável aparece quando há nomes-isca. O prompt da IA (`aiService`) tem as mesmas regras.
- Fala que só confirma o que a tela já mostrou ("Caminho livre. Vamos.") sai: a porta abrindo já diz isso.

### Morte reinicia a sala

HP zerado em qualquer lugar — na sala, na `BattleScene` (boss) ou na `ReprogramScene` (`[R]`) —
reinicia a SALA inteira do jeito que ela estava na ENTRADA (`BaseRoomScene.restartRoom`):
inimigos, bosses e puzzles resolvidos lá dentro voltam, e os itens pegos ou gastos também
(`progress.roomEntryState`/`restoreRoomEntry`, um retrato tirado no `create` que não vai para a
API). O HP volta cheio. A batalha e o `[R]` não reiniciam sozinhos: fecham e devolvem a sala com
`{ defeat: true }`, que o `resyncHp` (listener de `resume` de toda sala) transforma em restart.
A nova tentativa entra com `create({ retry: true })`: `this.retrying` faz o `playEntryDialogue`
pular o diálogo de entrada (o `onComplete` roda na hora, porque é nele que algumas salas começam
a luta), o card do capítulo não reaparece e o checkpoint automático não grava de novo. Depósito
e expedição reaproveitam o MESMO puzzle da IA na nova tentativa (`lastPuzzles`/`lastPuzzle`, que
sobrevivem ao restart porque a instância da cena é a mesma) — sem outra ida ao Gemini e sem
espera. Sala nova com diálogo de entrada: use `playEntryDialogue`, e zere no `onRoomCreate`
todo campo que a montagem testa (`this.x ?? montar`), porque o restart reaproveita a instância.
O perfil de aprendizagem não volta: tentativa é registro, não estado de sala.

### Armadilhas do Phaser (já custaram bug aqui)

- **`launch`/`start` sem dados mantém os dados anteriores.** O `Systems.start` só sobrescreve
  `settings.data` se você passar algo, então uma segunda abertura sem dados reusa os da
  primeira. Sempre passe o objeto explícito — inclusive vazio, como
  `scene.launch("cap1-batalha", { config: {} })`.
- **`events.once("resume")` não sobrevive ao menu de pausa.** O menu de ESC também dá
  `resume` na sala, consumindo o listener de uso único e quebrando o retorno da batalha.
  Use `events.on(...)` + `events.off(...)` no `shutdown` (ver `SalaSegurancaScene`).
- **Cena pausada continua sendo DESENHADA, na ordem do array `scene` do `main.js`.** Uma sala
  registrada depois da `BattleScene`/`ReprogramScene` (como as do cap. 2) cobre o combate por
  inteiro: ele roda invisível por baixo e o jogo parece travado. Por isso toda cena aberta por
  cima de outra chama `this.scene.bringToTop()` no `create` (batalha, reprogramação, pausa,
  opções, inventário). Cena nova desse tipo: faça o mesmo.
- Ao retomar de um `pause`, o Phaser guarda o estado das teclas; o `PauseMenuScene` chama
  `input.keyboard.resetKeys()` antes do `resume` para a Artemis não sair andando sozinha.

## Save (progresso do jogador)

### A regra que não pode ser quebrada

Existem **dois estados com ciclos de vida diferentes**, e misturá-los estraga o jogo:

| | onde mora | comportamento |
|---|---|---|
| **Save** | `user_game_state` | **reversível** — carregar volta para o ponto salvo |
| **Perfil de aprendizado** | `puzzle_attempts`, `user_level_progress`, `user_topic_performance` | **monotônico** — gravado quando acontece, nunca revertido |

Tentativas, acertos e a dificuldade adaptativa da IA **não entram no save**. Carregar um save
não escreve nessas tabelas: é só isso que impede o jogador de zerar o ajuste de dificuldade
saindo e voltando do jogo. Se um dia alguém colocar `current_difficulty` dentro do save "para
restaurar direitinho", o sistema adaptativo do TCC morre em silêncio.

### O modelo é Resident Evil

Vale **o último save**. O jogador resolve puzzles à vontade, mas se sair sem passar pelo
computador de salvamento, o que resolveu depois do último save é pedido de novo. Foi decisão
consciente — o `solved_puzzles` grava a lista de puzzles resolvidos *no momento* em que o
jogador salva, não conforme ele resolve.

### `slug` é o contrato

O cliente nunca conhece id gerado do banco. A ponte é o slug:

- `levels.slug` = a chave da cena no Phaser (`"cap1-porao"`), gravada em `current_scene`
- `puzzles.slug` = o `id` passado ao `PuzzleDevice` (`"porao-gerador"`), e o que entra na
  lista `solved_puzzles`

**Renomear um slug invalida os saves existentes.** O servidor resolve `current_level_id` e
`current_chapter_id` a partir da cena; cena de transição (corredor, saguão) não tem fase, e
nesse caso o save guarda só a cena e deixa a fase nula.

### No cliente

- `state/progress.js` — `markSolved`/`isSolved`, `snapshot`, `save()` e `load()`. Grava na API
  e espelha no `localStorage`, para o jogo continuar salvando se o backend cair; `save()`
  devolve `{ ok, remote }` para a tela dizer se o "nó de arquivo" recebeu. O snapshot leva
  `scene`, `solvedPuzzles`, `hp` e `inventory` — os dois últimos moram em `state/vitals.js` e
  `state/inventory.js`, e aqui só entram e saem do save, para não haver dois donos da mesma
  verdade. `startNewGame()` zera os quatro. O espelho é POR CONTA (`reprogrammed.save.<id>`) e o
  menu decide CONTINUAR/INICIAR por ele, então ao abrir chama `syncRemoteSave()`, que traz o save
  do servidor quando ele é mais novo (aba anônima, outro computador) e redesenha os blocos; o
  INICIAR espera essa conferência, senão o jogo novo sobrescreveria o save remoto no primeiro
  checkpoint.
- `BaseRoomScene.create()` chama `enterScene(...)` sozinho — sala nova não precisa fazer nada
  para o save saber onde o jogador está.
- `PuzzleDevice` com `id` nasce resolvido quando o save diz que foi, e aí chama `onRestore`.
- `SaveComputer` com `onSave` é o ponto de salvamento MANUAL. Hoje são dois: o **porão**
  (começo do capítulo) e o **corredor do elevador** (depois do boss — o embate com o ENIAC é o
  trecho mais longo do capítulo, e fica antes do elevador de propósito, porque passar de
  capítulo cura por completo e gravar deste lado guarda o estado real em que o jogador terminou
  o andar).
- **Checkpoint automático:** `BaseRoomScene.saveCheckpoint()` grava sozinho ao ENTRAR numa sala,
  depois do `onRoomCreate` (é lá que os puzzles restaurados reaplicam o estado — gravar antes
  salvaria um retrato pela metade). Fogo e esquece, como a telemetria: a ida à API não segura a
  sala nem estoura se o Render estiver dormindo. Um aviso discreto some no canto superior
  direito, porque checkpoint que o jogador não vê é checkpoint em que ele não confia. Sala que
  precise ficar de fora passa `autoSave: false` na config.

  > Isso ABRANDA o modelo Resident Evil, de propósito: o jogador ainda perde o que resolveu
  > desde que entrou na sala atual, mas não perde mais salas inteiras. Duas consequências que
  > valem saber: o puzzle resolvido na sala N só é gravado ao entrar na sala N+1, e o botão
  > INICIAR do menu (que some quando há save) passa a sumir logo na primeira sala de uma
  > partida nova — para recomeçar do zero, é o ZERAR PROGRESSO do painel do jogador.

### Seleção de capítulos

O card **CAPÍTULOS** do menu (`GameScene` + `ui/ChapterSelect.js`) aparece depois do primeiro
capítulo concluído. Dá para escolher os capítulos CONCLUÍDOS e o seguinte ao último concluído (onde o
jogador chegou: depois de um ZERAR PROGRESSO, volta direto para ele); os outros aparecem trancados.

- **Escolher um capítulo SUBSTITUI o save** (decisão de design: é um "jogo novo a partir dali"), com
  confirmação quando há save. `progress.startFromChapter` zera puzzles e HP e entra com o inventário
  de quem chega ali — só as MELHORIAS dos capítulos anteriores (`startInventory`, a partir do
  `reward` de cada um em `data/chapters.js`) —, e o menu grava na hora, para o CONTINUAR já apontar
  para o começo do capítulo.
- **Capítulo concluído é MONOTÔNICO**, como o perfil de aprendizagem, e por isso NÃO mora no save:
  tabela `user_chapter_progress` (só leitura e inserção; migração `0008`), rotas `GET/POST
  /game/chapters` (o cliente fala em número de capítulo = `chapters.order_index`) e
  `state/chapters.js`, com espelho local POR CONTA (`reprogrammed.chapters.<id>`) que é reenviado
  ao servidor na sincronização — compartilhado, passaria os capítulos de um jogador para outro no
  mesmo navegador. Carregar save antigo ou ZERAR PROGRESSO não tranca nada.
- **Onde um capítulo é concluído:** no card de fim de cada um: o cap. 1 no `cap1-saguao`, o cap. 2
  no `cap2-elevador`, o cap. 3 na vitória sobre a ADA (`cap3-nucleo`, `winFight`). Quem jogou
  antes da seleção existir ganha o registro deduzido do save (`backfillFromScene`: save no
  capítulo N = anteriores vencidos).
- Capítulo novo entra em `data/chapters.js` só quando tiver começo e fim no fluxo do jogo.

> **`onRestore` NÃO cai para `onSolved`, de propósito.** O `onSolved` das salas com mais de um
> painel lê os outros painéis, que ainda não existem quando o primeiro é construído — cair no
> `onSolved` daria crash ao carregar um save. Sala com vários dispositivos reaplica o estado
> num passo próprio, depois de construir todos (ver `SalaControleScene.restoreFromSave`).

## Assets (pixel art)

Sprites/tilesets são pixel art gerada no **Aseprite**. O executável é específico de cada
máquina — **cada dev configura o próprio caminho** (não há caminho fixo no repo). O fluxo
usado até agora é gerar por script Lua em modo batch:

```bash
# <aseprite> = caminho local do Aseprite na sua máquina
<aseprite> -b -script-param out=nome -script gera.lua   # exporta nome.png + nome.aseprite
```

> **Script que gera arte mora em `tools/`, versionado.** Os geradores originais dos fundos
> do porão foram escritos em pasta temporária e se perderam — por isso `tools/porao_piso.lua`
> e `tools/porao_parede.lua` são cirúrgicos: compõem por cima do PNG existente em vez de
> regerar a sala inteira. Não repita o erro; um fundo sem gerador versionado só pode ser
> editado por remendo.

> **Pegadinha do Aseprite:** arquivo cujo nome termina em dígito é aberto como **sequência de
> quadros** (`tileset x2.png` vira uma animação de 3 frames junto com `x1`/`x3`, e `--crop`
> passa a recortar a região errada). Copie para um nome sem dígito final antes de usar
> (`demo_tileset.png`, `obj_010_p.png`).

Convenção de sprite de personagem/companheiro: **sheet horizontal**, quadros de 32×32, uma
direção por quadro (ex: Cosmo = frente/costas/esquerda/direita). Versione o `.aseprite`
fonte junto do `.png` em `assets/sprites/<nome>/`.

Boa parte da arte de cenário vem de **packs de terceiros**, não do Aseprite. Origem e
licença de cada pack estão em [docs/ASSETS.md](docs/ASSETS.md) — leia antes de mexer neles,
porque as licenças não são todas iguais.

**Blocos do puzzle:** `assets/sprites/blocks/` tem o sheet `blocks.png` (3 quadros de 152×48:
nome/ciano, operador/âmbar, valor/azul). O chassi do bloco é desenhado no Aseprite
(`chassi.aseprite`, fonte editável do dev); `gera.py` parte do `chassi-fonte.png` (export do
chassi), **remove o texto pintado**, **recolore em 3 tons** por categoria (troca só a matiz,
preserva a sombra) e usa **9-slice** para esticar o chassi 32×32 até 152×48 sem distorcer os
cantos. O **rótulo** de cada bloco é sobreposto em runtime pelo `BlockProgrammingConsole` com
a fonte VCR, então o mesmo chassi serve a qualquer texto. Fluxo:
`<aseprite> -b chassi.aseprite --save-as chassi-fonte.png && python gera.py`. Para trocar
o desenho do bloco, edite `chassi.aseprite`; para as cores das categorias, ajuste
`CATEGORY_HUES` no `gera.py`.

**Mapas e colisões (Tiled):** cada sala com mapa em imagem tem um `.json` do Tiled em
`assets/maps/` com três camadas — imagem `fundo`, objetos `objetos` (os props, como tile
objects) e objetos `colisao` (retângulos). Edite tudo isso abrindo o `.json` no Tiled; a
cena carrega via `addObjectsFromTiled(mapJson, "objetos", offset)` e
`addCollidersFromTiled(mapJson, "colisao", offset)` do `BaseRoomScene`. Objetos avulsos da
sala (caixotes, barris, etc.) ficam em `assets/images/<sala>/props/`.

Detalhes que mordem ao posicionar props:

- O fundo tem **1280×704** e é centralizado no canvas de 720, então o mapa vai para a tela
  com `mapOffset = { x: 0, y: 8 }`. Coordenada do Tiled ≠ coordenada de tela.
- Tile object no Tiled tem origem no **canto inferior esquerdo**: o `y` do objeto é a base
  do móvel (é ele que alimenta o y-sort). Para encostar um objeto na parede do fundo, o que
  importa é o **topo** (`y − altura`) chegar na base da parede — no porão, `y = 128`.

## Não commitar

`.env`, segredos de Supabase/Gemini, `node_modules/`.
