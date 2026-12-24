// Material de exemplo: notas curtas de síntese sonora, dois áudios gerados aqui e traços feitos sobre o texto.
import { writeFile } from 'node:fs/promises'
import path from 'node:path'

const t = (texto, ...marcas) => ({ type: 'text', text: texto, ...(marcas.length ? { marks: marcas.map((m) => (typeof m === 'string' ? { type: m } : m)) } : {}) })
const conteudo = (partes) => partes.map((p) => (typeof p === 'string' ? t(p) : p))
const p = (...partes) => (partes.length ? { type: 'paragraph', content: conteudo(partes) } : { type: 'paragraph' })
const h = (level, texto) => ({ type: 'heading', attrs: { level }, content: [t(texto)] })
const li = (...itens) => ({ type: 'bullet_list', content: itens.map((x) => ({ type: 'list_item', content: [p(x)] })) })
const material = (id) => ({ type: 'material', attrs: { id } })
const v = (id) => ({ type: 'vinculo', attrs: { id } })
const colunas = (...cs) => ({ type: 'colunas', content: cs.map((c) => ({ type: 'coluna', attrs: { largura: 1 }, content: c })) })
const doc = (titulo, ...blocos) => ({ type: 'doc', content: [{ type: 'titulo', content: [t(titulo)] }, ...blocos, ...(blocos.at(-1).type === 'paragraph' ? [] : [p()])] })
const momento = (audio, seg, fim = null) => ({ type: 'momento', attrs: { audio, t: seg, fim, exato: true } })

let n = 0
const base = (extra) => ({
  id: `exemplo-${++n}`, angle: 0, strokeColor: '#1e1e1e', backgroundColor: 'transparent', fillStyle: 'solid', strokeWidth: 2, strokeStyle: 'solid', roughness: 0, opacity: 100, groupIds: [], frameId: null,
  index: null, roundness: null, seed: 1000 + n, version: 1, versionNonce: 1000 + n, isDeleted: false, boundElements: null, updated: 1, link: null, locked: false, ...extra,
})
const linha = (x, y, points, cor, espessura = 2) => base({
  type: 'line', x, y, points, strokeColor: cor, strokeWidth: espessura, width: Math.max(...points.map((q) => q[0])) - Math.min(...points.map((q) => q[0])), height: Math.max(...points.map((q) => q[1])) - Math.min(...points.map((q) => q[1])),
  lastCommittedPoint: null, startBinding: null, endBinding: null, startArrowhead: null, endArrowhead: null,
})
const texto = (x, y, s, cor) => base({ type: 'text', x, y, width: s.length * 8.6, height: 21.25, strokeColor: cor, text: s, originalText: s, fontSize: 17, fontFamily: 2, textAlign: 'left', verticalAlign: 'top', containerId: null, autoResize: true, lineHeight: 1.25 })
const CINZA = '#868e96', AZUL = '#1864ab', VERMELHO = '#c92a2a', VERDE = '#2b8a3e'
const espaco = (altura, ...tracos) => ({ type: 'espaco', attrs: { altura, tracos } })

function wav(ataque) {
  const taxa = 22050, total = Math.floor(taxa * 2.2), dados = Buffer.alloc(44 + total * 2)
  dados.write('RIFF', 0); dados.writeUInt32LE(36 + total * 2, 4); dados.write('WAVEfmt ', 8); dados.writeUInt32LE(16, 16)
  dados.writeUInt16LE(1, 20); dados.writeUInt16LE(1, 22); dados.writeUInt32LE(taxa, 24); dados.writeUInt32LE(taxa * 2, 28)
  dados.writeUInt16LE(2, 32); dados.writeUInt16LE(16, 34); dados.write('data', 36); dados.writeUInt32LE(total * 2, 40)
  const decaimento = 0.12, sustentacao = 0.6, soltura = 1.6, cauda = 0.5
  for (let i = 0; i < total; i++) {
    const s = i / taxa
    let env = s < ataque ? s / ataque : s < ataque + decaimento ? 1 - (1 - sustentacao) * ((s - ataque) / decaimento) : sustentacao
    if (s > soltura) env = sustentacao * Math.max(0, 1 - (s - soltura) / cauda) ** 2
    let x = 0
    for (const f of [110, 164.81, 220, 277.18]) for (let k = 1; k <= 7; k++) x += Math.sin(2 * Math.PI * f * k * s + k) / k ** 1.4
    dados.writeInt16LE(Math.round(Math.max(-1, Math.min(1, (x * env) / 9)) * 30000), 44 + i * 2)
  }
  return dados
}

export async function criarExemplo({ itens, midia, estudos }) {
  const agora = new Date().toISOString()
  const item = (id, tipo, titulo, valor) => ({ id, tipo, titulo, criado: agora, alterado: agora, conteudo: valor })
  const nota = (id, titulo, ...blocos) => ({ ...item(id, 'nota', titulo, doc(titulo, ...blocos)), em: { exemplo: id === 'compressor' ? 'Mixagem' : 'Síntese' } })
  const lista = [
    nota('ataque', 'Ataque da nota',
      p('O envelope descreve como o volume muda desde o toque até a nota sumir. Aqui interessa só o ', t('ataque', 'strong'), ', o tempo até o volume chegar ao pico.'),
      espaco(300,
        linha(6, 268, [[0, 0], [600, 0]], CINZA, 1), linha(6, 268, [[0, 0], [0, -250]], CINZA, 1),
        linha(6, 268, [[0, 0], [8, -212], [76, -128], [428, -128], [544, 0]], AZUL), linha(6, 268, [[0, 0], [186, -212], [256, -128], [428, -128], [544, 0]], VERMELHO),
        texto(26, 34, '5 ms', AZUL), texto(200, 34, '300 ms', VERMELHO), texto(552, 274, 'tempo', CINZA)),
      h(2, 'O mesmo acorde, dois ataques'),
      colunas(
        [p(t('Rápido, 5 ms', 'strong')), material('audio-rapido'), p(t('O som entra de uma vez.', momento('audio-rapido', 0)), ' Bom para baixo e percussão.')],
        [p(t('Lento, 300 ms', 'strong')), material('audio-lento'), p(t('O som cresce aos poucos', momento('audio-lento', 0, 0.6)), ' e parece tocado com arco.')]),
      h(2, 'O que ficou claro'),
      p('O ataque lento esconde o começo da nota. Isso se parece com abrir um filtro devagar, como em ', v('filtros'), '.'),
      p('Falta testar com 80 ms.')),
    nota('filtros', 'Filtros',
      p('Um passa-baixas deixa passar o que está abaixo da frequência de corte e atenua o que está acima.'),
      espaco(210,
        linha(6, 180, [[0, 0], [600, 0]], CINZA, 1), linha(6, 60, [[0, 0], [300, 0], [352, -26], [396, 24], [510, 120]], VERDE),
        texto(300, 4, 'ressonância no corte', VERDE), texto(520, 186, 'frequência', CINZA)),
      h(2, 'Corte e ressonância'),
      p('A ressonância reforça a região do corte. Com muita ressonância, mover o corte vira quase uma melodia.'),
      h(2, 'Envelope no filtro'),
      p('Um envelope pode controlar o corte em vez do volume. O ataque lento, nesse caso, faz o brilho aparecer depois da nota. Ver ', v('ataque'), '.')),
    nota('osciladores', 'Osciladores',
      p('O oscilador gera a onda de partida. O resto da síntese subtrativa retira ou modula o que ele produz.'),
      h(2, 'Formas de onda'),
      li('Senoidal: só a fundamental.', 'Dente de serra: todos os harmônicos, som cheio.', 'Quadrada: só harmônicos ímpares, som oco.', 'Triangular: harmônicos ímpares que caem depressa.'),
      p('Duas ondas levemente desafinadas entre si produzem batimento, que engrossa o som.')),
    nota('compressor', 'Compressor na caixa',
      p('No compressor, ataque é outra coisa: o tempo que ele leva para começar a reduzir o volume depois que o sinal passa do limiar.'),
      h(2, 'Ataque do compressor'),
      p('Um ataque lento deixa passar a pancada da baqueta e segura o corpo. Um ataque rápido achata a pancada.'),
      p('Não confundir com o ataque do envelope, descrito em ', v('ataque'), '.')),
    nota('lfo', 'LFO',
      p('Um LFO é um oscilador lento demais para ser ouvido como nota. Ele serve para mover outro parâmetro.'),
      li('No volume: trêmolo.', 'Na afinação: vibrato.', 'No corte do filtro: o vai e vem conhecido como wah.')),
    nota('sintese', 'Síntese subtrativa',
      p('Visão geral do caminho do som. Cada parte abaixo continua sendo uma nota própria, mostrada aqui.'),
      material('osciladores'), material('filtros')),
    item('audio-rapido', 'audio', 'Acorde com ataque de 5 ms', { arquivo: 'audio-rapido.wav', duracao: 2.2 }),
    item('audio-lento', 'audio', 'Acorde com ataque de 300 ms', { arquivo: 'audio-lento.wav', duracao: 2.2 }),
  ]
  await writeFile(path.join(midia, 'audio-rapido.wav'), wav(0.005))
  await writeFile(path.join(midia, 'audio-lento.wav'), wav(0.3))
  for (const i of lista) await writeFile(path.join(itens, `${i.id}.json`), JSON.stringify(i))
  await writeFile(estudos, JSON.stringify([{ id: 'exemplo', nome: 'Envelopes (exemplo)', proximo: 'Gravar o acorde com ataque de 80 ms e comparar', alterado: agora, abertas: ['ataque'], ativa: 0, rolagem: {} }]))
}
