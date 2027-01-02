# atlas-guard-03

Bot de tanques em JavaScript para o battle.training, em um único arquivo e sem chamar IA durante a partida.

[![Licença: MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-blue)](LICENSE)
[![Espelho](https://github.com/WallanDavid/atlas-guard-03/actions/workflows/mirror.yml/badge.svg)](https://gitlab.com/WallanDavid/atlas-guard-03)

## Demo

As partidas do bot podem ser revistas na [página dele no battle.training](https://battle.training/bots/atlas_guard_03).

Resultados da versão `v6` em 27/12/2026:

| Medida | Valor |
|---|---|
| Rating | 1275 (o bot inicial da casa tem 843) |
| Partidas ranqueadas | 35 vitórias, 38 derrotas e 30 empates |
| 64 partidas locais contra os bots da casa | 63 vitórias e 1 derrota |

Vencer os bots da casa é bem mais fácil do que subir no ranking: contra adversários reais, o bot fica perto do equilíbrio.

## Instalação

```bash
git clone https://github.com/WallanDavid/atlas-guard-03
```

O bot é o arquivo [`bot_v6_critic.js`](bot_v6_critic.js), sem dependências. É o mesmo código enviado ao site.

## Uso

Para jogar, envie o arquivo a um bot seu no battle.training.

Para experimentar no seu computador, use o [battle-bots](https://github.com/WallanDavid/battle-bots), que traz este bot com o nome `guard`. O simulador de lá é mais simples que o jogo oficial, e os resultados não são comparáveis.

## Arquitetura

O jogo limita o processamento de cada turno. Por isso, o trabalho pesado acontece uma vez, no início.

1. **`hello()`** calcula a distância de cada ponto do mapa até o centro e até cada objetivo.
2. **`tick()`** escolhe o objetivo e o alvo, move o tanque e decide se atira. Se o inimigo chega perto demais, recua de frente para ele.
3. **Cinco regras** revisam a decisão antes da ordem final:

| Regra | O que faz |
|---|---|
| Linha de visão | Mira atrás de obstáculos, mas não atira |
| Fogo amigo | Não atira se houver um aliado no caminho |
| Parar para atirar | Para o tanque pouco antes do tiro, para ganhar precisão |
| Munição | Com até 2 projéteis, evita tiros de longe |
| Tanque preso | Muda a direção se ficar parado longe do objetivo |

O processo está contado [neste artigo](https://dev.to/wallandavid/building-atlasguard03-a-defensive-deterministic-tank-commander-on-battletraining-4g4), em inglês.

## Limitações conhecidas

- Sempre escolhe três tanques do tipo `mbt`, sem se adaptar ao adversário.
- Cada tanque decide sozinho: não há ataque combinado.
- Não há testes automatizados neste repositório.

## Licença

[MIT](LICENSE)
