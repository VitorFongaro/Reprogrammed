# Perguntas prováveis da banca — TCC II

Cada pergunta traz uma sugestão de resposta curta, montada a partir do texto do TCC, do roteiro e
do código. As marcadas com ⚠ são as mais prováveis ou as que mais podem complicar.

---

## 1. Validação e métricas (a parte mais atacável)

**⚠ 1.1 "96% aprovados pelo conferidor" — mas o conferidor é de vocês. Não é avaliar a si mesmo?**
> O conferidor não dá opinião: ele EXECUTA o desafio no mesmo interpretador do jogo e testa todas
> as combinações de peças. As regras são objetivas: alguma combinação resolve, nem todas resolvem,
> existe um caso exatamente no limite e o enunciado cita o número da regra. Ou seja, ele mede se o
> desafio é **resolvível e não trivial**. Ele não mede se o desafio é **bom pedagogicamente**. Essa
> avaliação depende de alunos e de professores, e está nos trabalhos futuros.

**⚠ 1.2 Então vocês não sabem se o jogo ensina?**
> Correto, e o texto diz isso na seção de limitações. O que medimos foi a viabilidade técnica:
> gerar desafios corretos, rápidos e sem travar o jogo. O efeito na aprendizagem tem apoio na
> literatura (Kapp, aprendizagem ativa), mas não foi medido. O próximo passo é um estudo antes e
> depois com turmas de lógica, e o sistema já guarda os dados para isso (`puzzle_attempts`,
> `ai_analysis_logs`).

**1.3 As 95 tentativas e os 82% de resolvidas são de quem?**
> São de testes dos próprios autores, então há viés: conhecemos os puzzles. O número mostra que o
> fluxo funciona de ponta a ponta (a tentativa é gravada e o painel atualiza). Ele não indica
> dificuldade real.

**1.4 Como foi montada a bateria de 216 gerações?**
> 9 fichas (os 9 tipos de desafio com IA) × 3 níveis × 8 rodadas, chamando o Gemini de verdade pelo
> mesmo caminho do servidor (`tools/ia_teste.mjs`), em novembro de 2026. Para cada geração
> registramos se foi aprovada, em qual tentativa, o tempo e o motivo da recusa.

**1.5 Por que 8 foram recusadas? O que acontece com o jogador nesse caso?**
> Os motivos foram, por exemplo, enunciado longo demais para o console e falta de um caso no
> valor-limite. Nenhuma recusa chega ao jogador: depois de até 4 chamadas (~16 s), o cliente usa o
> gerador local da mesma ficha (`source: "local"`) e a partida segue.

**1.6 O que significam "67% na 1ª chamada" e "até 4 chamadas"?**
> Quando o conferidor recusa, o motivo volta para o modelo como correção ("falta um caso no limite,
> acrescente um"). 67% passaram de primeira; o restante passou depois da correção. Isso mostra o
> ciclo autor–revisor funcionando.

**1.7 Vocês verificaram manualmente algum desafio aprovado?**
> *(Respondam com o que fizeram de fato.)* Mesmo sem um protocolo formal, o histórico de cada
> geração fica no banco e aparece na aba HISTÓRICO DA IA do painel, com enunciado, regra e
> resultado, o que permite uma auditoria manual.

**1.8 Testes de software: vocês têm testes automatizados?**
> Não há uma suíte formal com framework. Os testes foram funcionais e manuais, por capítulo. Temos
> scripts de verificação no Node: a bateria da IA, os testes das rotinas (`tools/rotinas_teste.mjs`)
> e a checagem dos geradores locais pelo conferidor (todas as montagens). O interpretador não
> depende do Phaser, então dá para testá-lo isoladamente. Uma suíte automatizada é melhoria futura.

---

## 2. IA generativa

**⚠ 2.1 Por que a IA não gera a resposta direto? Por que "escrever a solução"?**
> No começo pedíamos o molde com os encaixes, as peças e o resultado de cada caso, e a taxa de
> aceite ficava em ~1 de cada 3: eram três coisas que precisavam concordar e o modelo errava.
> Passamos a pedir só a solução em código. O jogo recorta os encaixes e calcula a resposta de cada
> caso executando essa solução, então resposta e enunciado não têm como divergir.

**2.2 O que é a "ficha" do desafio?**
> Um objeto em `client/data/aiSpecs.js` que diz o que a sala sabe mostrar e animar:
> - as entradas, com tipo e faixa, e as saídas possíveis;
> - o conceito exigido e as palavras obrigatórias ou proibidas;
> - o número de casos;
> - regras de coerência com o mundo, também em código (`sanity`).
>
> Isso limita a IA ao que o cenário consegue desenhar. A IA decide o resto: tema, números e iscas.

**2.3 Por que Gemini e não GPT ou Claude?**
> Pela cota gratuita (o modelo flash-lite permite ~500 pedidos por dia), pela saída estruturada em
> JSON com schema e pela latência baixa (mediana de 1,8 s). O conferidor não depende do modelo:
> trocar de provedor muda só a chamada no `aiService`. Já existe uma ordem de reserva entre modelos,
> e um modelo que dá erro 429 fica 10 minutos de fora.

**2.4 E se a IA gerar conteúdo inadequado ou "alucinar"?**
> A saída é restrita por schema JSON: título, enunciado curto, solução, iscas e casos só com as
> entradas. O enunciado tem no máximo 4 linhas, e há palavras proibidas (termos técnicos e, na
> antessala, frases que contradizem a regra). O jogador não envia texto livre ao modelo, então não
> há porta de entrada para prompt injection. O risco de um enunciado estranho não é zero, mas um
> desafio incorreto não passa.

**2.5 Por que a IA só entra no capítulo 2?**
> No capítulo 1 (variáveis), o desafio é sempre guardar o valor certo na variável certa, e não há
> regra nem limite para variar. Condicionais e repetições têm limites, ordem de testes e número de
> voltas, e aí a geração e a adaptação fazem sentido.

**2.6 Na referência há "Deep Learning" (Goodfellow). Vocês treinaram algum modelo?**
> Não. Usamos um modelo pré-treinado por API. A referência fundamenta o funcionamento dos modelos de
> linguagem e explica por que eles produzem texto plausível sem garantia de correção, que é o
> motivo de existir o conferidor.

**2.7 Quanto custa? Escala para uma turma?**
> Hoje o custo é zero (planos gratuitos). São ~500 gerações por dia, e cada jogador pede uns 7
> desafios de IA por partida completa, o que dá algumas dezenas de alunos por dia. Numa escala maior
> seria preciso um plano pago. Com a cota esgotada, o jogo continua com o gerador local.

---

## 3. Adaptação da dificuldade

**⚠ 3.1 Como exatamente a dificuldade muda?**
> São três níveis (fácil, médio, difícil) por tópico (`estimateDifficulty`):
> - **sobe** um nível com acerto ≥ 80% e no máximo 1 erro por tentativa;
> - **desce** com acerto < 50% ou 3 erros ou mais por tentativa;
> - **fica** com menos de 3 tentativas no tópico, ou sem tentativa nova desde a última geração
>   (senão bastaria recarregar a página para subir de nível).

**3.2 O que muda no desafio entre fácil e difícil?**
> O nível entra no prompt como orientação:
> - **fácil:** uma comparação, limite redondo e iscas óbvias;
> - **médio:** limite quebrado, iscas que exigem atenção (o número entre aspas, `<` contra `<=`, uma
>   variável irrelevante) e mais casos perto do limite;
> - **difícil:** iscas fortes, conectivo `e`/`ou` quando a sala permite, e um enunciado por extenso
>   que não entrega a ordem das peças.

**⚠ 3.3 Três níveis com limites fixos é "adaptação ao nível de cada aluno"?**
> É uma adaptação simples, e reconhecemos isso nas limitações. A escolha foi proposital: uma regra
> transparente e auditável, que o próprio painel mostra ao aluno. O próximo passo é considerar o
> tipo de erro mais comum (por exemplo, confundir `<` com `<=`) para gerar iscas focadas nele.

**3.4 Os limiares 80% e 50% vieram de onde?**
> Foram definidos empiricamente pela equipe, sem calibração com alunos. Calibrá-los é parte do
> estudo futuro com turmas.

**3.5 O aluno não pode simplesmente testar todas as combinações até acertar?**
> Pode tentar de novo, mas cada erro é registrado e entra no perfil, o que baixa a dificuldade em
> vez de premiar o chute. O caso no valor-limite também impede que "quase certo" passe. Não
> punimos o erro de propósito: o ambiente seguro para errar é um princípio da aprendizagem ativa.

**3.6 Carregar um save não zera a dificuldade?**
> Não. Separamos dois estados:
> - o **save** é reversível: sala, puzzles, vida e inventário;
> - o **perfil de aprendizagem** é monotônico: as tentativas e o nível nunca voltam.
>
> Assim ninguém zera o ajuste de dificuldade recomeçando o jogo.

---

## 4. Engenharia de software e arquitetura

**4.1 Por que Phaser e não Unity ou Godot?**
> Roda no navegador sem instalação, tem build leve com o Vite e usa JavaScript, a mesma linguagem do
> backend. Isso permitiu reaproveitar o conferidor e o interpretador do cliente dentro da API: o
> mesmo código valida no servidor e executa no jogo.

**4.2 Por que a API chama a IA e não o navegador?**
> Por segurança: a chave do Gemini fica só no servidor. Também por controle: o servidor lê o perfil
> do banco, valida antes de entregar e registra cada geração.

**4.3 Como funciona a autenticação? E a segurança dos dados?**
> Login com JWT Bearer, com refresh token. O banco no Supabase tem Row Level Security, então cada
> jogador só acessa os próprios dados. O `.env` com as chaves nunca vai para o repositório.

**4.4 LGPD: que dados pessoais vocês guardam?**
> E-mail e nome de usuário, as tentativas e o progresso. Nada é enviado à IA além do desempenho
> agregado por tópico, sem dados que identifiquem o aluno. O jogador pode zerar o progresso no
> painel. *(Se perguntarem por exclusão de conta ou termo de consentimento, digam que é algo para
> o uso com turmas.)*

**4.5 O que é a "dependência de planos gratuitos" na prática?**
> A API no Render dorme depois de 15 minutos sem uso e leva ~30–50 s para acordar. Mitigamos com um
> monitor (UptimeRobot) que mantém a API acordada. O outro limite é a cota diária do Gemini, que é
> coberta pelo gerador local.

**4.6 O que acontece se a internet ou a API cair no meio da partida?**
> O save é espelhado no navegador (por conta) e reenviado depois. A IA tem a reserva local. O
> checkpoint automático não trava a sala esperando a API.

**4.7 A implementação seguiu a modelagem UML do TCC I? O que mudou?**
> *(Preparem 1 ou 2 exemplos reais.)* A estrutura de casos de uso, classes e DER se manteve. Durante
> os ciclos, surgiram tabelas e campos que a prática pediu, como o registro das gerações da IA
> (`ai_analysis_logs`), o progresso por capítulo e a separação entre save e perfil.

**4.8 Como foi a divisão de trabalho entre a dupla?**
> *(Respondam de fato: quem fez o quê no front, back, IA, arte e texto.)*

**4.9 Vocês usaram ferramentas de IA para programar?**
> *(Se perguntarem, sejam transparentes.)* Uma resposta honesta e defensável: ferramentas de
> assistência foram usadas como apoio. As decisões de arquitetura, o desenho do conferidor e a
> validação foram nossos, e sabemos explicar cada parte.

---

## 5. Jogo e gamificação

**5.1 O que diferencia isso de gamificação "de pontos e medalhas"?**
> O conceito de programação faz parte da regra do jogo:
> - nos puzzles de mundo, o resultado do programa aparece no cenário (planta seca ou encharcada,
>   caixa travada);
> - na batalha, a força é uma variável que o jogador reprograma;
> - a morte só reinicia a sala.

**5.2 Por que não mostrar mensagem de erro?**
> Para transformar o erro em depuração: o aluno lê o resultado no mapa e descobre o que corrigir. Os
> blocos ficam no lugar para ele trocar só a peça errada. Erros de sintaxe e de tipo continuam
> avisados, como um compilador avisaria.

**5.3 Por que blocos e não digitar código?**
> Blocos tiram a barreira da sintaxe e mantêm o foco na lógica, como no Scratch, que é a referência.
> O interpretador é um recorte de Python em português, então a transição para código digitado é
> natural.

**5.4 Qual o público-alvo e o tempo de jogo?**
> Alunos de disciplinas introdutórias de lógica de programação. *(Digam o tempo médio de uma partida
> completa, se tiverem medido.)*

**5.5 E acessibilidade e celular?**
> Há opções de tamanho e velocidade da legenda e de tamanho do HUD. Não há suporte a celular, nem
> tema claro. Ambos estão nas limitações.

**5.6 E os assets? Vocês têm direito de uso?**
> A arte de terceiros vem de packs com licença registrada em `docs/ASSETS.md` (por exemplo, CC BY e
> CC BY-SA, com atribuição nos créditos). O restante foi feito por nós no Aseprite ou desenhado em
> código.

---

## 6. Perguntas de fechamento

**6.1 Se tivessem mais 6 meses, o que fariam primeiro?**
> O estudo com uma turma (antes e depois, com questionários de usabilidade e engajamento), porque
> ele valida a hipótese principal. Depois, a adaptação pelo tipo de erro.

**6.2 Qual foi a maior dificuldade técnica?**
> Fazer a IA gerar desafios corretos com consistência. A virada foi tratar a saída da IA como
> proposta a ser verificada: a IA escreve a solução e o jogo executa e confere.

**6.3 Em uma frase, qual a contribuição do trabalho?**
> Mostrar que dá para usar IA generativa em exercícios, que precisam estar certos, colocando a IA
> como autora e o próprio jogo como revisor.

---

### Pontos de atenção no roteiro e nos slides
- O slide 8 diz "9 tipos de desafio". Saibam listar os 9 na hora:
  - jardim;
  - depósito: corredor e ponte;
  - expedição;
  - montagem;
  - refrigeração;
  - data center;
  - ponte de luz;
  - antessala.
- O roteiro fala em "segurança por linha" (RLS). Saibam explicar em uma frase o que é.
- A banca tem dois examinadores mestres e o orientador. É provável que perguntem por metodologia
  (como validaram) e por engenharia (testes, requisitos). Os blocos 1 e 4 merecem mais ensaio.
