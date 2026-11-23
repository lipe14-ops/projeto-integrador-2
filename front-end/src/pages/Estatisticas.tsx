// Estatísticas gerais: um panorama simples do clima no Brasil, pensado para o
// público leigo. Mostra só médias, recordes e comparações diretas (anos,
// estações e regiões). Análises mais técnicas (anomalias, ENSO, mapa por
// município) ficam nas páginas Explorar e Mapa de anomalias.
import { useState, type ReactNode } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, LabelList, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { COR_ESTACAO } from '../components/Analise/cores'
import { Bloco, Estado, Figura, Segmentos } from '../components/Editorial/Editorial'
import { useRecurso, type Recurso } from '../components/Editorial/useRecurso'
import { EIXO, GRADE, tooltipEd } from '../components/Estatisticas/graficos'
import { SecaoMapa } from '../components/Estatisticas/SecaoMapa'
import type { Pagina } from '../components/Header/Header'
import {
  carregarRegioes, carregarResumo, carregarSazonal, carregarSerie, COR_REGIAO, COR_VARIAVEL,
  fmt, fmtInt, MESES_CURTOS, RECORTE_PADRAO, REGIOES,
  type ExtremoMensal, type Indicador, type Recorte, type Regiao, type Regioes, type Sazonal, type Serie, type VariavelClima,
} from '../data/estatisticas'
import { NOMES_ESTACAO } from '../data/seasons'
import { Rodape } from './Inicio'
import '../styles/editorial.css'
import './Inicio.css'
import './Estatisticas.css'

const ANOS = Array.from({ length: 11 }, (_, i) => 2015 + i)

/** Nomes do dia a dia para cada variável. */
const NOME: Record<VariavelClima, string> = { temperatura: 'Temperatura', precipitacao: 'Chuva', umidade: 'Umidade do ar' }
const OPCOES_VARIAVEL = [['temperatura', 'Temperatura'], ['precipitacao', 'Chuva'], ['umidade', 'Umidade do ar']] as const
const UNID: Record<VariavelClima, string> = { temperatura: '°C', precipitacao: 'mm', umidade: '%' }
const casasDe = (v: VariavelClima) => (v === 'precipitacao' ? 0 : 1)

export default function Estatisticas({ onNavegar, visivel = true }: { onNavegar: (p: Pagina) => void; visivel?: boolean }) {
  // só período e região: estação e fase ENSO ficam fixas em "todas"
  const [recorte, setRecorte] = useState<Recorte>(RECORTE_PADRAO)
  const chave = JSON.stringify(recorte)

  const resumo = useRecurso(chave, (s) => carregarResumo(recorte, s))
  const serie = useRecurso(chave, (s) => carregarSerie(recorte, s))
  const sazonal = useRecurso(chave, (s) => carregarSazonal(recorte, s))
  const regioes = useRecurso(JSON.stringify([recorte.inicio, recorte.fim]), (s) => carregarRegioes({ ...recorte, regiao: null }, s))

  function alterar<K extends keyof Recorte>(campo: K, valor: Recorte[K]) {
    setRecorte((r) => {
      const novo = { ...r, [campo]: valor }
      if (campo === 'inicio' && novo.fim < (valor as number)) novo.fim = valor as number
      if (campo === 'fim' && novo.inicio > (valor as number)) novo.inicio = valor as number
      return novo
    })
  }

  const local = recorte.regiao ? `na região ${recorte.regiao}` : 'no Brasil'
  const periodo = recorte.inicio === recorte.fim ? `${recorte.inicio}` : `${recorte.inicio} a ${recorte.fim}`
  const alterado = chave !== JSON.stringify(RECORTE_PADRAO)
  const r = resumo.dados

  // escondida (outra página aberta): mantém filtros e dados em memória, mas não desenha
  // gráficos com 0 px de largura
  if (!visivel) return null

  return (
    <div className="ed estatisticas">
      <header className="ed-faixa">
        <div className="ed-container ed-faixa__inner">
          <div>
            <p className="ed-kicker">Panorama nacional</p>
            <h1>O clima do Brasil em números</h1>
            <p className="ed-faixa__sub">
              Quanto calor faz, quanta chuva cai e quanta água há no ar em cada parte do país — de 2015 a 2025, com dados
              de quase todas as cidades brasileiras. No fim da página, um mapa mostra cada cidade e onde o clima mais fugiu do normal.
            </p>
          </div>
        </div>
      </header>

      <div className="ed-filtros" role="region" aria-label="Filtros">
        <div className="ed-container ed-filtros__inner">
          <div className="ed-campo">
            <span>Anos</span>
            <div className="ed-filtros__periodo">
              <select aria-label="Ano inicial" value={recorte.inicio} onChange={(e) => alterar('inicio', Number(e.target.value))}>
                {ANOS.map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
              <span>a</span>
              <select aria-label="Ano final" value={recorte.fim} onChange={(e) => alterar('fim', Number(e.target.value))}>
                {ANOS.map((a) => <option key={a} value={a}>{a}</option>)}
              </select>
            </div>
          </div>
          <label className="ed-campo">
            <span>Região</span>
            <select value={recorte.regiao ?? ''} onChange={(e) => alterar('regiao', (e.target.value || null) as Regiao | null)}>
              <option value="">Brasil inteiro</option>
              {REGIOES.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
          </label>
          {alterado && <button type="button" className="ed-link" onClick={() => setRecorte(RECORTE_PADRAO)}>Voltar ao Brasil inteiro, 2015–2025</button>}
        </div>
      </div>

      <div className="ed-container">
        {/* ---------- 0. Glossário ---------- */}
        <Bloco id="entenda" titulo="Entenda os números">
          <div className="est-definicoes">
            <Definicao termo="Valor típico (média)">Somamos todas as medições e dividimos pela quantidade de medições. O resultado é um valor que representa o "normal" do grupo.</Definicao>
            <Definicao termo="Temperatura (°C)">O quanto faz de calor, em graus Celsius — a mesma unidade do termômetro de casa.</Definicao>
            <Definicao termo="Chuva (mm)">A altura que a água da chuva alcançaria se ficasse parada no chão. 1 milímetro (mm) é 1 litro de água em um quadrado de 1 metro por 1 metro.</Definicao>
            <Definicao termo="Umidade do ar (%)">Quanta água, em forma de vapor, existe no ar. 100% é o ar cheio de água (neblina); abaixo de 30% o ar está muito seco.</Definicao>
            <Definicao termo="Estações do ano">Verão: dezembro a fevereiro. Outono: março a maio. Inverno: junho a agosto. Primavera: setembro a novembro.</Definicao>
            <Definicao termo="Regiões">Os cinco grupos de estados do Brasil: Norte, Nordeste, Centro-Oeste, Sudeste e Sul.</Definicao>
            <Definicao termo="Fora do normal">Para cada cidade, sabemos o que costuma acontecer em cada época do ano. Quando a chuva, o calor, o frio ou o ar seco passam muito do que é costume, contamos uma vez “fora do normal”. Vários dias seguidos assim contam como uma vez só.</Definicao>
            <Definicao termo="Vezes por ano">Quantas vezes, em média, algo fora do normal aconteceu em um ano naquela cidade. Uma cidade com 4 vezes por ano teve, em média, quatro episódios assim a cada ano.</Definicao>
          </div>
        </Bloco>

        {/* ---------- 1. Médias ---------- */}
        <Bloco id="indicadores" titulo={`Como é o clima ${local}`}
          intro={<>Números de {periodo}. Cada um é um valor típico: juntamos as medições de todas as cidades e de todos os meses e calculamos o valor do meio.</>}>
          {resumo.erro && !r ? <Estado tipo="erro">Não foi possível carregar os números: {resumo.erro}</Estado> : (
            <dl className={`ed-kpis${resumo.carregando ? ' ed-atualizando' : ''}`} aria-busy={resumo.carregando}>
              <Kpi rotulo="Temperatura média" ind={r?.indicadores.temperatura} casas={1}
                explicacao="O quanto faz de calor, juntando dias e noites, verão e inverno." palavras={['mais quente', 'mais fria']} />
              <Kpi rotulo="Chuva por mês" ind={r?.indicadores.precipitacao} casas={0}
                explicacao={r?.indicadores.precipitacao.anual_equivalente
                  ? `Quantos milímetros (mm) de chuva caem em um mês. Cada milímetro é 1 litro de água caindo em um quadrado de 1 metro por 1 metro. No ano todo, são cerca de ${fmtInt(Math.round(r.indicadores.precipitacao.anual_equivalente))} mm.`
                  : 'Quantos milímetros (mm) de chuva caem em um mês. Cada milímetro é 1 litro de água caindo em um quadrado de 1 metro por 1 metro.'}
                palavras={['mais chuvosa', 'mais seca']} />
              <Kpi rotulo="Umidade do ar" ind={r?.indicadores.umidade} casas={0}
                explicacao="Quanta água (em forma de vapor) existe no ar. 100% é o ar cheio de água, como na neblina; abaixo de 30% o ar está muito seco e faz mal à saúde." palavras={['mais úmida', 'mais seca']} />
            </dl>
          )}
          {r && (
            <p className="ed-kpi__criterio" style={{ marginTop: 12 }}>
              Calculado com dados de {fmtInt(r.municipios_com_dados)} cidades ao longo de {r.meses} meses. Cidades maiores em tamanho de território contam mais no cálculo, para que o número represente bem o território.
            </p>
          )}
        </Bloco>

        {/* ---------- 2. Destaques e recordes ---------- */}
        <Bloco id="destaques" titulo="Destaques">
          <div className="ed-grade ed-grade--2">
            <div>
              <h3 className="ed-figura__titulo">Em poucas palavras</h3>
              <Destaques sazonal={sazonal} regioes={regioes} regiao={recorte.regiao} />
            </div>
            <div>
              <h3 className="ed-figura__titulo">Recordes do período</h3>
              <p className="ed-figura__unidade" style={{ marginBottom: 8 }}>Entre todas as cidades e todos os meses, os casos mais fora do comum</p>
              <ul className="est-extremos">
                <Extremo rotulo="Mês mais quente" e={r?.extremos_mensais.temperatura_max} casas={1} />
                <Extremo rotulo="Mês mais frio" e={r?.extremos_mensais.temperatura_min} casas={1} />
                <Extremo rotulo="Mês mais chuvoso" e={r?.extremos_mensais.precipitacao_max} casas={0} />
                <Extremo rotulo="Mês com o ar mais seco" e={r?.extremos_mensais.umidade_min} casas={0} />
              </ul>
            </div>
          </div>
        </Bloco>

        {/* ---------- 3. Anos ---------- */}
        <Bloco id="anos" titulo="Ano a ano"
          intro="Cada ponto é o valor típico de um ano. Serve para ver se algum ano foi mais quente, mais chuvoso ou mais seco que os outros.">
          <GraficoAnos serie={serie} />
        </Bloco>

        {/* ---------- 4. Estações ---------- */}
        <Bloco id="estacoes" titulo="Estações do ano"
          intro="Verão (dezembro a fevereiro), outono (março a maio), inverno (junho a agosto) e primavera (setembro a novembro).">
          <GraficoEstacoes sazonal={sazonal} />
        </Bloco>

        {/* ---------- 5. Regiões ---------- */}
        <Bloco id="regioes" titulo="Regiões do Brasil"
          intro="As cinco regiões lado a lado. A linha tracejada mostra o valor do Brasil inteiro, para comparar.">
          <GraficoRegioes regioes={regioes} destaque={recorte.regiao} />
        </Bloco>

        {/* ---------- 6. Mapa ---------- */}
        <Bloco id="mapa" titulo="Mapa do Brasil">
          <SecaoMapa inicio={recorte.inicio} fim={recorte.fim} regiao={recorte.regiao} />
        </Bloco>

        <Bloco titulo="Quer ver mais?">
          <ul className="inicio-destinos">
            <li><button type="button" className="inicio-destino" onClick={() => onNavegar('explorar')}><b>Explorar minha cidade →</b><span>O clima de um município, dia a dia, com notícias de eventos.</span></button></li>
            <li><button type="button" className="inicio-destino" onClick={() => onNavegar('inicio')}><b>De onde vêm os dados →</b><span>Quem mede, como os números foram calculados.</span></button></li>
            <li><button type="button" className="inicio-destino" onClick={() => onNavegar('sobre')}><b>Sobre →</b><span>Equipe e detalhes do projeto.</span></button></li>
          </ul>
        </Bloco>
      </div>
      <Rodape />
    </div>
  )
}

// ------------------------------------------------------------------ peças

function Definicao({ termo, children }: { termo: string; children: ReactNode }) {
  return (
    <div>
      <p className="est-definicoes__rotulo">{termo}</p>
      <p>{children}</p>
    </div>
  )
}

function Pulso() {
  return <span className="ed-carregando" style={{ display: 'block', height: 36, width: '70%' }} />
}

/** Indicador com explicação em linguagem simples e comparação com 2015–2025 (quando o período é menor). */
function Kpi({ rotulo, ind, casas, explicacao, palavras }: {
  rotulo: string; ind?: Indicador; casas: number; explicacao: string; palavras: [string, string]
}) {
  const dif = ind?.diferenca
  let comparacao: ReactNode = null
  if (ind && dif !== null && dif !== undefined) {
    const limite = casas === 0 ? 0.5 : 0.05
    comparacao = Math.abs(dif) < limite
      ? <>Igual à média de 2015–2025</>
      : <><b>{fmt(Math.abs(dif), casas)} {ind.unidade}</b> {dif > 0 ? palavras[0] : palavras[1]} que a média de 2015–2025</>
  }
  return (
    <div className="ed-kpi">
      <dt className="ed-kpi__rotulo">{rotulo}</dt>
      <dd className="ed-kpi__valor">{ind ? <>{fmt(ind.valor, casas)}<small>{ind.unidade}</small></> : <Pulso />}</dd>
      {comparacao && <dd className="ed-kpi__comp">{comparacao}</dd>}
      <dd className="ed-kpi__criterio">{explicacao}</dd>
    </div>
  )
}

function Extremo({ rotulo, e, casas }: { rotulo: string; e?: ExtremoMensal | null; casas: number }) {
  return (
    <li>
      <span>{rotulo}</span>
      {e
        ? <b>{fmt(e.valor, casas)} {e.unidade} <small>{e.municipio} ({e.uf}), {MESES_CURTOS[e.mes - 1]}/{e.ano}</small></b>
        : e === null ? <b>—</b> : <Pulso />}
    </li>
  )
}

/** Frases automáticas com os pontos principais (estação mais chuvosa, região mais quente…). */
function Destaques({ sazonal, regioes, regiao }: { sazonal: Recurso<Sazonal>; regioes: Recurso<Regioes>; regiao: Regiao | null }) {
  const s = sazonal.dados?.resumo ?? []
  const g = regioes.dados?.regioes ?? []
  if (!sazonal.dados || !regioes.dados) {
    if (sazonal.erro || regioes.erro) return <Estado tipo="erro">{sazonal.erro ?? regioes.erro}</Estado>
    return <Estado tipo="carregando" altura={160} />
  }
  const maior = <T,>(lista: T[], f: (x: T) => number | null) => lista.reduce<T | null>((m, x) => (f(x) !== null && (m === null || f(x)! > f(m)!) ? x : m), null)
  const menor = <T,>(lista: T[], f: (x: T) => number | null) => maior(lista, (x) => (f(x) === null ? null : -f(x)!))

  const chuvosa = maior(s, (e) => e.precipitacao_total.media)
  const seca = menor(s, (e) => e.precipitacao_total.media)
  const quente = maior(s, (e) => e.temperatura.media)
  const fria = menor(s, (e) => e.temperatura.media)
  const regQuente = maior(g, (x) => x.temperatura)
  const regFria = menor(g, (x) => x.temperatura)
  const regChuva = maior(g, (x) => x.precipitacao)
  const regSeca = menor(g, (x) => x.umidade)
  const onde = regiao ? `Na região ${regiao}` : 'No Brasil'

  return (
    <ul className="est-destaques">
      {chuvosa && seca && (
        <li>{onde}, a estação que mais chove é o <b>{NOMES_ESTACAO[chuvosa.estacao].toLowerCase()}</b> (≈ {fmtInt(Math.round(chuvosa.precipitacao_total.media))} mm)
          e a que menos chove é o <b>{NOMES_ESTACAO[seca.estacao].toLowerCase()}</b> (≈ {fmtInt(Math.round(seca.precipitacao_total.media))} mm).</li>
      )}
      {quente && fria && (
        <li>A estação mais quente é o <b>{NOMES_ESTACAO[quente.estacao].toLowerCase()}</b> ({fmt(quente.temperatura.media, 1)} °C) e a mais fria,
          o <b>{NOMES_ESTACAO[fria.estacao].toLowerCase()}</b> ({fmt(fria.temperatura.media, 1)} °C).</li>
      )}
      {regQuente && regFria && (
        <li>Entre as regiões, a mais quente é o <b>{regQuente.regiao}</b> ({fmt(regQuente.temperatura, 1)} °C) e a mais fria é o <b>{regFria.regiao}</b> ({fmt(regFria.temperatura, 1)} °C).</li>
      )}
      {regChuva && <li>A região onde mais chove é o <b>{regChuva.regiao}</b>, com cerca de {fmtInt(Math.round(regChuva.precipitacao ?? 0))} mm por mês.</li>}
      {regSeca && <li>O ar é mais seco no <b>{regSeca.regiao}</b>, com umidade média de {fmt(regSeca.umidade, 0)}%.</li>}
    </ul>
  )
}

function Carregando<T>({ recurso, altura, children }: { recurso: Recurso<T>; altura: number; children: (d: T) => ReactNode }) {
  if (recurso.erro && !recurso.dados) return <Estado tipo="erro" altura={altura}>Não foi possível carregar: {recurso.erro}</Estado>
  if (!recurso.dados) return <Estado tipo="carregando" altura={altura} />
  return <div className={recurso.carregando ? 'ed-atualizando' : undefined}>{children(recurso.dados)}</div>
}

function GraficoAnos({ serie }: { serie: Recurso<Serie> }) {
  const [v, setV] = useState<VariavelClima>('temperatura')
  const unidade = v === 'precipitacao' ? 'mm por mês' : UNID[v]
  return (
    <Figura titulo={`${NOME[v]} média de cada ano`} unidade={unidade}
      controles={<Segmentos rotulo="Variável" valor={v} onChange={setV} opcoes={OPCOES_VARIAVEL} />}
      legenda="Se um ano ainda não terminou, ele usa só os meses que já têm dados.">
      <Carregando recurso={serie} altura={300}>
        {(d) => {
          const pontos = d.anual.map((a) => ({ x: String(a.ano), y: v === 'precipitacao' ? a.precipitacao_mensal : a[v] }))
          return (
            <div className="ed-grafico ed-grafico--medio">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={pontos} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
                  <CartesianGrid {...GRADE} />
                  <XAxis dataKey="x" {...EIXO} />
                  <YAxis {...EIXO} width={48} domain={['auto', 'auto']} tickFormatter={(n: number) => fmt(n, casasDe(v))} />
                  <Tooltip content={tooltipEd({ unidade, casas: casasDe(v), nome: () => NOME[v] })} cursor={{ stroke: '#999', strokeWidth: 1 }} />
                  <Line dataKey="y" stroke={COR_VARIAVEL[v]} strokeWidth={2.5} dot={{ r: 4, strokeWidth: 0, fill: COR_VARIAVEL[v] }}
                    activeDot={{ r: 6, stroke: '#fff', strokeWidth: 2 }} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )
        }}
      </Carregando>
    </Figura>
  )
}

/** Gráfico de barras simples com o valor escrito em cima de cada barra. */
function Barras({ dados, unidade, casas, referencia }: { dados: { x: string; y: number | null; cor: string; apagada?: boolean }[]; unidade: string; casas: number; referencia?: number | null }) {
  return (
    <div className="ed-grafico ed-grafico--medio">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={dados} margin={{ top: 24, right: 12, bottom: 4, left: 0 }}>
          <CartesianGrid {...GRADE} />
          <XAxis dataKey="x" {...EIXO} />
          <YAxis {...EIXO} width={48} tickFormatter={(n: number) => fmt(n, 0)} />
          <Tooltip content={tooltipEd({ unidade, casas, nome: () => 'Valor típico' })} cursor={{ fill: 'rgb(0 0 0 / 4%)' }} />
          {referencia !== undefined && referencia !== null && (
            <ReferenceLine y={referencia} stroke="#5f6b6b" strokeDasharray="4 4"
              label={{ value: `Brasil: ${fmt(referencia, casas)}`, position: 'insideTopRight', fontSize: 12, fill: '#5f6b6b' }} />
          )}
          <Bar dataKey="y" radius={[4, 4, 0, 0]} isAnimationActive={false}>
            {dados.map((b) => <Cell key={b.x} fill={b.cor} fillOpacity={b.apagada ? 0.35 : 1} />)}
            <LabelList dataKey="y" position="top" fontSize={12} fill="#333" formatter={(n: unknown) => fmt(n as number, casas)} />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

function GraficoEstacoes({ sazonal }: { sazonal: Recurso<Sazonal> }) {
  const [v, setV] = useState<VariavelClima>('precipitacao')
  const unidade = v === 'precipitacao' ? 'mm na estação' : UNID[v]
  return (
    <Figura titulo={v === 'precipitacao' ? 'Chuva total em cada estação' : `${NOME[v]} média em cada estação`} unidade={unidade}
      controles={<Segmentos rotulo="Variável" valor={v} onChange={setV} opcoes={OPCOES_VARIAVEL} />}>
      <Carregando recurso={sazonal} altura={300}>
        {(d) => d.resumo.length === 0
          ? <Estado tipo="vazio" altura={300}>Nenhuma estação completa no período escolhido.</Estado>
          : <Barras unidade={unidade} casas={casasDe(v)} dados={d.resumo.map((e) => ({
            x: NOMES_ESTACAO[e.estacao],
            y: (v === 'precipitacao' ? e.precipitacao_total : e[v]).media,
            cor: COR_ESTACAO[e.estacao],
          }))} />}
      </Carregando>
    </Figura>
  )
}

function GraficoRegioes({ regioes, destaque }: { regioes: Recurso<Regioes>; destaque: Regiao | null }) {
  const [v, setV] = useState<VariavelClima>('temperatura')
  const unidade = v === 'precipitacao' ? 'mm por mês' : UNID[v]
  return (
    <Figura titulo={`${NOME[v]} média por região`} unidade={unidade}
      controles={<Segmentos rotulo="Variável" valor={v} onChange={setV} opcoes={OPCOES_VARIAVEL} />}>
      <Carregando recurso={regioes} altura={300}>
        {(d) => <Barras unidade={unidade} casas={casasDe(v)} referencia={d.brasil[v]} dados={d.regioes.map((g) => ({
          x: g.regiao, y: g[v], cor: COR_REGIAO[g.regiao], apagada: destaque !== null && destaque !== g.regiao,
        }))} />}
      </Carregando>
    </Figura>
  )
}
