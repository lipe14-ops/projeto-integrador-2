// Seção "Mapa do Brasil" das Estatísticas: um só mapa que mostra o clima médio
// (temperatura, chuva, umidade) ou os eventos "fora do normal" (anomalias) de
// cada cidade, escrito para o público leigo. Os números vêm de /api/estatisticas/mapa (clima) e de
// /api/analysis/coropletico (anomalias, métrica "taxa").
import { useEffect, useMemo, useState } from 'react'
import { MapaCoropletico, type DadosMapa, type NomeMunicipio } from '../Analise/MapaCoropletico'
import { classesDe, PONTILHADO_CSS } from '../Analise/cores'
import { Estado, Segmentos } from '../Editorial/Editorial'
import { useRecurso } from '../Editorial/useRecurso'
import { carregarMunicipios } from '../../data/api'
import { carregarCoropletico, carregarDefinicoes, carregarGeometrias, type Definicoes, type Geometrias, type Variavel } from '../../data/analise'
import { carregarMapaClima, fmt, RAMPA, RECORTE_PADRAO, type VariavelClima } from '../../data/estatisticas'
import './SecaoMapa.css'

/** Os eventos fora do normal só são contados a partir de 2017 (2015–2016 servem para aprender o "normal"). */
const INICIO_EVENTOS = 2017
/** A API dá eventos por 1.000 dias; × 0,365 vira "vezes por ano", mais fácil de entender. */
const POR_ANO = 365 / 1000

type Clima = VariavelClima
type Evento = Extract<Variavel, 'precipitacao' | 'temperatura_alta' | 'temperatura_baixa' | 'umidade_baixa'>
type Indicador = Clima | `evento_${Evento}`

interface Info {
  titulo: string
  unidade: string
  casas: number
  rampa: string[]
  /** frase sobre o município: "Em X, " + frase(valor) */
  frase: (v: string) => string
}

const SECA = ['#f6ecd9', '#ecd5ad', '#dfb97c', '#cf9a50', '#b57a31', '#8f5b1f', '#653d12']
const FRIO = ['#e3e6fa', '#c3c9f2', '#9ea7e6', '#7a84d6', '#5a64c2', '#3f48a3', '#29307a']

const INFO: Record<Indicador, Info> = {
  temperatura: { titulo: 'Temperatura média', unidade: '°C', casas: 1, rampa: RAMPA.temperatura, frase: (v) => `a temperatura média é de ${v} °C.` },
  precipitacao: { titulo: 'Chuva por mês', unidade: 'mm por mês', casas: 0, rampa: RAMPA.precipitacao, frase: (v) => `chovem em média ${v} mm por mês.` },
  umidade: { titulo: 'Umidade do ar', unidade: '%', casas: 0, rampa: RAMPA.umidade, frase: (v) => `a umidade do ar fica em média em ${v}%.` },
  evento_precipitacao: { titulo: 'Chuva muito acima do normal', unidade: 'vezes por ano', casas: 1, rampa: RAMPA.precipitacao, frase: (v) => `choveu muito acima do normal cerca de ${v} vezes por ano.` },
  evento_temperatura_alta: { titulo: 'Calor fora do normal', unidade: 'vezes por ano', casas: 1, rampa: RAMPA.temperatura, frase: (v) => `fez calor fora do normal cerca de ${v} vezes por ano.` },
  evento_temperatura_baixa: { titulo: 'Frio fora do normal', unidade: 'vezes por ano', casas: 1, rampa: FRIO, frase: (v) => `fez frio fora do normal cerca de ${v} vezes por ano.` },
  evento_umidade_baixa: { titulo: 'Ar seco fora do normal', unidade: 'vezes por ano', casas: 1, rampa: SECA, frase: (v) => `o ar ficou seco fora do normal cerca de ${v} vezes por ano.` },
}

const OPCOES_CLIMA = [['temperatura', 'Temperatura'], ['precipitacao', 'Chuva'], ['umidade', 'Umidade do ar']] as const
const OPCOES_EVENTO = [
  ['evento_precipitacao', 'Chuva forte'], ['evento_temperatura_alta', 'Calor'],
  ['evento_temperatura_baixa', 'Frio'], ['evento_umidade_baixa', 'Ar seco'],
] as const

const escapar = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

/** Mapa de todas as cidades; os anos vêm do filtro da página (o filtro de região não se aplica: o mapa mostra o país todo). */
export function SecaoMapa({ inicio, fim, regiao }: { inicio: number; fim: number; regiao: string | null }) {
  const [indicador, setIndicador] = useState<Indicador>('temperatura')
  const [selecionado, setSelecionado] = useState<string | null>(null)

  // malha, nomes e definições: baixados uma vez
  const [geometrias, setGeometrias] = useState<Geometrias | null>(null)
  const [erroMalha, setErroMalha] = useState<string | null>(null)
  const [nomes, setNomes] = useState<Map<string, NomeMunicipio>>(new Map())
  const [definicoes, setDefinicoes] = useState<Definicoes | null>(null)
  useEffect(() => {
    carregarGeometrias().then(setGeometrias).catch((e: unknown) => setErroMalha(e instanceof Error ? e.message : 'erro'))
    carregarMunicipios().then((l) => setNomes(new Map(l.map((m) => [m.ibge, { nome: m.nome, uf: m.uf }])))).catch(() => { /* sem nomes: código IBGE */ })
    carregarDefinicoes().then(setDefinicoes).catch(() => { /* sem definições: todas as opções ficam ativas */ })
  }, [])

  const evento = indicador.startsWith('evento_') ? (indicador.slice(7) as Evento) : null
  const info = INFO[indicador]
  const inicioEv = Math.max(INICIO_EVENTOS, inicio)
  const fimEv = Math.max(INICIO_EVENTOS, fim)

  const mapaClima = useRecurso(evento ? null : JSON.stringify([indicador, inicio, fim]),
    (s) => carregarMapaClima(indicador as Clima, { ...RECORTE_PADRAO, inicio, fim }, s))
  const mapaEvento = useRecurso(evento ? JSON.stringify([evento, inicioEv, fimEv]) : null,
    (s) => carregarCoropletico('taxa', {
      variable: evento!, event_class: 'todas', start_year: inicioEv, end_year: fimEv, season: null, enso_phase: null,
    }, 'el_nino', s))
  const recurso = evento ? mapaEvento : mapaClima

  // as duas respostas no mesmo formato; eventos convertidos para "vezes por ano"
  const dados: DadosMapa | null = useMemo(() => {
    if (evento) {
      const m = mapaEvento.dados
      if (!m) return null
      return {
        scale: 'sequential', metric: 'vezes_por_ano', breaks: m.breaks.map((b) => b * POR_ANO),
        values: m.values.map((v) => ({ ...v, value: v.value === null ? null : v.value * POR_ANO })),
      }
    }
    const m = mapaClima.dados
    if (!m) return null
    return {
      scale: 'sequential', breaks: m.quebras, metric: m.variavel,
      values: m.valores.map((v) => ({
        codigo_ibge: v.codigo_ibge, value: v.valor, category: null, n: v.meses, days: 0,
        status: v.valor === null ? 'sem_dados' : 'ok',
      })),
    }
  }, [evento, mapaClima.dados, mapaEvento.dados])

  const classes = dados ? classesDe('sequential', dados.breaks, undefined, info.rampa) : []
  const tooltip = (v: { value: number | null } | undefined) => (
    !v || v.value === null
      ? ['Sem dados']
      : [`${escapar(info.titulo)}: <b>${fmt(v.value, info.casas)} ${escapar(info.unidade)}</b>`]
  )

  // valor da cidade típica (mediana) para comparar com a cidade escolhida
  const tipico = evento
    ? (mapaEvento.dados?.summary.median ?? null) === null ? null : mapaEvento.dados!.summary.median! * POR_ANO
    : mapaClima.dados?.resumo.mediana ?? null
  const valorSel = selecionado ? dados?.values.find((v) => String(v.codigo_ibge) === selecionado) : undefined
  const nomeSel = selecionado ? nomes.get(selecionado) : undefined

  const aviso = !geometrias && !erroMalha
    ? 'Carregando o mapa das cidades…'
    : recurso.carregando
      ? (evento ? 'Contando os eventos em todas as cidades… pode levar alguns segundos.' : 'Calculando os valores de cada cidade…')
      : null

  const indisponivel = (id: string) => definicoes ? !definicoes.variables[id.slice(7) as Variavel]?.available : false

  return (
    <div className="mapa-simples">
      <p className="ed-bloco__intro">
        {evento
          ? <>Quantas vezes por ano, em média, cada cidade teve {info.titulo.toLowerCase()}, de {inicioEv} a {fimEv}.
            {inicio < INICIO_EVENTOS && <> Esses eventos só começam a ser contados em {INICIO_EVENTOS}, porque os anos anteriores servem para aprender o que é normal em cada cidade.</>}</>
          : <>{info.titulo} de cada cidade, de {inicio === fim ? inicio : `${inicio} a ${fim}`}.</>}
        {regiao && <> O mapa sempre mostra o Brasil inteiro, mesmo com a região {regiao} escolhida no filtro.</>}
        {' '}Quanto mais escura a cor, maior o valor. Clique em um estado para ver as cidades dele e depois em uma cidade para ver o número dela.
      </p>
      <div className="ed-controles mapa-simples__filtros">
        <div className="ed-campo">
          <span>Como é o clima</span>
          <Segmentos rotulo="Como é o clima" valor={indicador} onChange={setIndicador} opcoes={OPCOES_CLIMA} />
        </div>
        <div className="ed-campo">
          <span>Quando o clima fugiu do normal</span>
          <Segmentos rotulo="Quando o clima fugiu do normal" valor={indicador} onChange={setIndicador}
            opcoes={OPCOES_EVENTO.filter(([id]) => !indisponivel(id))} />
        </div>
      </div>
      <div className="ed-grade ed-grade--mapa">
        <div className="mapa-simples__mapa">
          <MapaCoropletico
            geometrias={geometrias} dados={dados} nomes={nomes} selecionado={selecionado} onSelecionar={setSelecionado}
            aviso={aviso} erro={recurso.erro || erroMalha ? 'Não foi possível carregar o mapa. Tente de novo em instantes.' : null}
            rampa={info.rampa} tooltip={tooltip} onVoltar={() => setSelecionado(null)}
          />
        </div>
        <aside className="mapa-simples__lateral" aria-label="Legenda e cidade escolhida">
          <div>
            <h3 className="ed-figura__titulo">O que as cores querem dizer</h3>
            <p className="ed-figura__unidade">{info.unidade}</p>
            {dados
              ? (
                <ul className="mapa-simples__legenda">
                  {classes.map((c) => (
                    <li key={c.rotulo}><i style={{ background: c.cor }} />{faixa(c.min, c.max, info.casas)}</li>
                  ))}
                  <li><i style={{ background: PONTILHADO_CSS }} />Sem dados para esta cidade</li>
                </ul>
              )
              : recurso.erro ? <Estado tipo="erro">Não foi possível carregar a legenda.</Estado> : <Estado tipo="carregando" altura={180} />}
          </div>

          <div className="mapa-simples__cidade" aria-live="polite">
            {selecionado
              ? <>
                <p className="ed-figura__titulo">{nomeSel ? `${nomeSel.nome} (${nomeSel.uf})` : 'Cidade escolhida'}</p>
                <p>{valorSel && valorSel.value !== null
                  ? <>Em {nomeSel?.nome ?? 'esta cidade'}, {info.frase(fmt(valorSel.value, info.casas))}</>
                  : 'Não há dados para esta cidade.'}</p>
                {valorSel?.value != null && tipico !== null && <Comparacao valor={valorSel.value} tipico={tipico} info={info} />}
                <button type="button" className="ed-link" onClick={() => setSelecionado(null)}>Escolher outra cidade</button>
              </>
              : <p>Clique em um estado e depois em uma cidade para ver o número dela aqui.</p>}
          </div>

          {tipico !== null && (
            <p className="ed-kpi__criterio">
              Cidade típica do Brasil: <b>{fmt(tipico, info.casas)} {info.unidade}</b> — metade das cidades fica acima desse valor e metade abaixo.
            </p>
          )}
        </aside>
      </div>
    </div>
  )
}

/** Rótulo de faixa em palavras: "menos de 19", "de 19 a 21", "26,6 ou mais". */
function faixa(min: number | null, max: number | null, casas: number) {
  if (min === null && max !== null) return `menos de ${fmt(max, casas)}`
  if (max === null && min !== null) return `${fmt(min, casas)} ou mais`
  return `de ${fmt(min, casas)} a ${fmt(max, casas)}`
}

function Comparacao({ valor, tipico, info }: { valor: number; tipico: number; info: Info }) {
  const dif = valor - tipico
  const limite = info.casas === 0 ? 0.5 : 0.05
  if (Math.abs(dif) < limite) return <p className="ed-figura__unidade">Igual à cidade típica do Brasil.</p>
  return (
    <p className="ed-figura__unidade">
      {fmt(Math.abs(dif), info.casas)} {info.unidade} {dif > 0 ? 'acima' : 'abaixo'} da cidade típica do Brasil ({fmt(tipico, info.casas)}).
    </p>
  )
}
