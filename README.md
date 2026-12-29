# Notas

Ambiente pessoal de estudo para Linux, em que texto, desenho e áudio ficam na mesma página, sem parecer partes coladas.

Por enquanto só existem protótipos. O aplicativo definitivo ainda não começou.

| Pasta                                                                            | O que tem                                                   |
| -------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| [Prototipos/Sessao-de-estudo](Prototipos/Sessao-de-estudo/README.md)             | O protótipo da página, em TypeScript, que abre no navegador |
| [Prototipos/Ensaio-da-base](Prototipos/Ensaio-da-base/README.md)                 | Núcleo e janela em Rust, para medir a base do definitivo    |
| [Prototipos/Ensaio-da-base/bancada](Prototipos/Ensaio-da-base/bancada/LEIAME.md) | Testes automáticos dos dois, no Chromium e no Firefox       |

As notas de quem usa ficam em `dados/`, dentro de cada protótipo, e não entram no repositório.

## Alterar o código

Na raiz do repositório, `npm install` instala o ESLint e o Prettier e ativa o hook que confere os arquivos de cada commit.

```bash
npm run lint
```

```bash
npm run format
```

O `main` só recebe mudanças por pull request, com as duas verificações aprovadas.
