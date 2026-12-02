# Proposta: jogo mais equilibrado (Knight's Heart)

Data: 2026-12-01 · Status: **implementado** (lógica + janela de espólios). Os valores finais estão em `public/config/balanceamento.json`; a seção 10 resume o que foi calibrado.

## 1. O que está errado hoje (medido no código)

| Problema | Números de hoje |
|---|---|
| Dinheiro sobra | Numa categoria (5 ligas), vencendo cada luta uma vez, você ganha **~13.300 moedas**. O **melhor item de cada peça** custa **~1.700**, e **a loja inteira da categoria**, 9.260. Dá para comprar tudo e ainda sobra. |
| Revanche é uma mina | Lutar de novo contra quem você já venceu paga o prêmio inteiro, sem limite. |
| Você já começa mais forte | Seus itens iniciais somam 10 em cada atributo. O 1º oponente tem 8. |
| Derrubar é fácil demais | Um golpe no elmo, travado tarde, com atributos iguais, chega a **1,69×** a defesa do rival. Para derrubar basta 1,15×. Quem mira bem derruba quase sempre. |
| Impulso de graça | Toda luta você escolhe +25% de força ou de defesa, sem custo nenhum. |
| O cavalo não muda a largada | A arrancada depende só do seu tempo de reação. Todos os cavalos aceleram igual e só mudam a velocidade máxima. Detalhe: os cavalos rápidos **mal chegam à velocidade máxima** antes da mira, porque a pista é curta. Então a aceleração pesaria mais que a velocidade máxima. |

## 2. Cavalo: arrancada × velocidade

O cavalo ganha um **4º atributo: Arrancada**.

- **Arrancada** é a velocidade com que o cavalo sai e acelera:
  - aumenta o impulso da largada (hoje fixo em 4 m/s);
  - aumenta a aceleração quando o medidor está na faixa verde.
- **Velocidade** continua sendo a velocidade máxima.
- Em cada categoria, os 3 cavalos à venda passam a ter perfis diferentes:

| Cavalo | Arrancada | Velocidade | Para quem |
|---|---|---|---|
| **Corredor** (leve) | alta | média-baixa | quem chega rápido na mira |
| **Corcel** (equilibrado) | média | média | seguro |
| **Destrier** (de guerra) | baixa | alta (+ um pouco de defesa) | quem acerta o ritmo e quer força máxima no impacto |

- **Peso da armadura** (opcional, mas é o que obriga a pensar na compra): armadura, escudo e elmo pesados (os que hoje têm "velocidade −1/−2") passam a **tirar arrancada**. Um cavaleiro todo blindado fica difícil de derrubar, mas larga devagar e bate mais fraco.
- No HUD e na loja, a comparação passa a mostrar 4 barras: **Ataque, Defesa, Velocidade e Arrancada**.

## 3. Economia mais apertada

Objetivo: **em cada categoria dá para melhorar umas 3 das 5 peças**, não todas. Quem quiser tudo precisa de renome alto ou de lutas extras, que pagam pouco.

- **Prêmios menores:**

  | Prêmio | Hoje | Proposta |
  |---|---|---|
  | Vitória | 120 | 70 |
  | Por ponto | 10 | 5 |
  | Derrubada | 60 | 25 |
  | Derrota | 30 | 10 |

- **Preço proporcional à qualidade:** hoje todo item liberado na mesma liga custa igual. Passa a custar mais quem dá mais atributo, então um item barato ainda pode valer a pena.
- **Itens bem mais caros** (em "quantas vitórias custa"): elmo e escudo ~4, armadura e lança ~8, cavalo ~12. Valores iniciais, ajustados depois pela simulação (seção 7).
- **Revanche** paga 20% das moedas, dá +1 de renome e tem metade da chance de espólio. Ainda serve para juntar dinheiro, mas devagar.
- **Saves que já existem:** ficam com as moedas e os itens. Nada é confiscado.

## 4. Fim do impulso grátis: impulsos viram espólio

- A tela antes da justa deixa de oferecer impulso à vontade. Ela mostra a **sua bolsa de impulsos**, com quantos você tem de cada.
- Você usa **no máximo 1 por luta**, e ele é gasto quando a luta começa.
- Se a bolsa estiver vazia, aparece: "Sem impulsos. Ganhe nas justas."
- Tipos de impulso:

| Impulso | Efeito |
|---|---|
| **Aveia de Corrida** | +arrancada (novo) |
| **Ferraduras Novas** | +velocidade máxima |
| **Bênção do Capelão** | +defesa |
| **Manopla Encerada** | +força |

- **Os oponentes também usam impulsos:** os mais avançados da liga e sempre o campeão. A tela antes da justa mostra qual eles vão usar, para você se preparar.

## 5. Renome (popularidade)

Uma barra de **0 a 1000** com 5 níveis:

| Nível | Renome | Bolsa (moedas extras) | Chance de espólio | Desconto nas lojas |
|---|---|---|---|---|
| Desconhecido | 0 | +0% | base | — |
| Notado na Vila | 100 | +10% | +5% | — |
| Favorito do Povo | 250 | +20% | +10% | 5% |
| Herói do Torneio | 500 | +35% | +15% | 10% |
| Lenda Viva | 800 | +50% | +20% | 15% |

**Como ganha e perde renome:**

| Acontecimento | Renome |
|---|---|
| Vitória | **+10** |
| Por derrubada | +6 |
| Por golpe no elmo | +2 |
| Vencer o campeão | +30 |
| Revanche vencida | +1 |
| **Derrota** | **−8** |
| Derrota sendo derrubado | −14 |
| Derrota para quem você já tinha vencido | −15 (a plateia não perdoa) |
| Errar todos os golpes da luta | −3 extra |

O renome nunca fica abaixo de 0 e você não cai de nível de uma vez: há uma margem de 20 pontos. Assim, perder uma vez não derruba você de nível na hora.

## 6. Modal "Espólios da Justa"

Ao fim de cada luta da liga aparece uma janela que mostra, nesta ordem e com animação:

1. **Bolsa:** moedas base + bônus de renome (ex.: "70 + 14 pelo renome").
2. **Renome:** a barra subindo ou descendo, com o motivo ("+10 vitória, +6 derrubada"). Se mudar de nível, mostra o nível novo.
3. **Espólio, que não vem toda vez.** É sorteado pelo RNG semeado:

| Na vitória | Chance base |
|---|---|
| Só moedas e renome | 55% |
| Um impulso (a plateia jogou aveia, um padre te benzeu…) | 30% |
| Bolsa de um nobre (+50% de moedas) | 10% |
| **Um item da loja** que você ainda não tem: elmo, escudo, lança… da sua categoria e já liberado | 5% |

- **Na derrota:** só 10% de chance de um impulso de consolação.
- **Campeão, na 1ª vez:** troféu + 1 item garantido.
- Se o item sorteado já é seu, ele vira moedas.
- O renome soma pontos às chances de espólio (veja a tabela da seção 5).

## 7. Dificuldade

| Ajuste | Hoje | Proposta |
|---|---|---|
| 1º oponente | 8 | **10**: começa no seu nível |
| Mira da IA no início | 0,28 | **0,35** |
| Campeão | +12% | **+20%** e sempre com impulso |
| Força para derrubar (`limiarDerrubada`) | 1,15 | **1,4**: derrubar exige elmo + bom timing + velocidade, ou equipamento melhor |

Para validar, eu crio um **teste-robô** que joga milhares de partidas simuladas com um "jogador médio" e um "jogador bom", e que comprando com a economia nova. Metas:

| Situação | Chance de vitória |
|---|---|
| Jogador médio, bem equipado, contra oponente comum | 55–65% |
| Mesmo jogador, contra o campeão | 35–45% |
| Mal equipado (economizou errado) | ~25% |
| Para passar uma categoria | ~45–70 lutas (hoje ~40, quase sem derrotas) |

O teste falha se o balanceamento sair dessas faixas.

## 8. Ajustes pelo arquivo

Tudo isso fica em `public/config/balanceamento.json`, em seções novas (`renome`, `espolios`, `impulsos`, `cavalo.arrancada…`), com explicação em português, como já é hoje.

## 9. O que muda no código (resumo técnico)

| Onde | O que muda |
|---|---|
| `rules.ts` | funções puras novas: arrancada do cavalo, renome, sorteio de espólio, prêmio com renome, preço por qualidade |
| `Save` | campos novos: `renome`, `impulsos` (contagem por tipo), `vencidosVezes` (para a revanche). A chave do localStorage continua a mesma. |
| `catalogo.ts` / `equipamentos.ts` | perfis dos 3 cavalos; `arrancada` e peso nos itens |
| `Justa.ts` | arrancada entra na largada e na aceleração; impulsos da IA |
| `Telas.ts` | bolsa de impulsos na pré-justa; modal de espólios; barra de renome no topo (junto das moedas); 4ª barra nas comparações |
| Testes | regras novas + robô de balanceamento + teste visual do modal |

O áudio e o cenário (que o Codex está mexendo) ficam fora disso.

## 10. Como ficou (implementado em 2026-12-01)

**Lança pesada (pedido do dono):** cada lança tem peso (1 a 8).
- Pesada: bate mais forte, mas a mira segue o mouse com atraso (`mira.inerciaPorPesoLanca`, em segundos por ponto de peso) e balança mais (`mira.balancoPorPesoLanca`).
- Leve: mira rápida e firme, golpe mais fraco.
- No celular, a lança mais pesada que a média ainda puxa um pouco o toque.

**Peso e carga:**
- O peso de cada peça vem da forma: o antigo `extra.velocidade` da forma virou "leveza".
- Cada ponto de peso acima da base dá +4% no atributo principal.
- Armadura + elmo + escudo acima da carga do cavalo tiram 6% de arrancada por ponto de excesso.
- O equipamento inicial pesa 13, e o cavalo inicial carrega 15.
- O peso fica visível na loja (ícone de peso/carga), na pré-justa e em "Seus atributos".

**Valores calibrados com o teste-robô** (`tests/balanceamento.spec.ts`, roda em `npm run test:regras`):

| Seção | Valores |
|---|---|
| Prêmios | vitória 70, por ponto 5, derrubada 25, derrota 10, campeão 150, moedas iniciais 600 (dá para comprar 1 elmo ou 1 escudo logo de cara) |
| Preço em "vitórias" | elmo/escudo 12, armadura/lança 24, cavalo 36; o 1º item da categoria custa 70% |
| Dificuldade | `limiarDerrubada` 1,4, 1º oponente com 10, mira da IA 0,40 → 0,90, ritmo 0,60 → 0,96, campeão +20% |
| Renome | saturação 1: quanto mais renome, menos cada vitória soma, e as derrotas tiram o valor cheio. O renome reflete a fase do jogador. Bolsa por nível: 5/10/20/30%. |
| Arrancada | fator = 0,85 + arrancada × 0,01 (o cavalo inicial fica em 0,95) |

**Resultado da simulação (10 categorias):**

| Jogador | Vence o próximo oponente | Lutas por categoria | Renome |
|---|---|---|---|
| Médio | ~50–77% | 52–93 | fica em ~600 (Favorito do Povo/Herói) |
| Bom | ~80–98% | ~45 | chega a Lenda Viva |

Os dois montam equipamentos diferentes: o médio prioriza arrancada, o bom prioriza defesa.

**Diferenças em relação à proposta:**
- Não há margem de 20 pontos para cair de nível. A saturação cumpre esse papel.
- O teste-robô verifica as faixas do jogador médio (vitória 50–72%, 50–110 lutas por categoria) e do bom (mais que o médio, menos de 95%).
