'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useSemana } from '@/components/semana/ContextoSemana'
import { Vazio } from '@/components/semana/Etiquetas'
import BarraMonday from '@/components/restrito/BarraMonday'
import { PROGRAMAS, type LinhaBruta, type Programa } from '@/lib/fisico'
import { QUADROS_COM_RUBRICA, RUBRICAS_PE, acoesPorRubrica, evolucaoDaRubrica } from '@/lib/projetadoExecutado'

// Projetado x executado por rubrica, mês a mês (pedido de 03/12/2026). Regras em src/lib/projetadoExecutado.ts.
// Mesmas cores do físico-financeiro: projetado (prazo) azul claro, executado (conclusão) azul escuro.

const COR_PROJETADO = '#86b6ef'
const COR_EXECUTADO = '#1c5cab'
const EIXO = { fontSize: 12, fill: '#64748b' }
const MESES = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']

// Pedido de 03/12/2026: em % acumulado do total da rubrica (100% = todas as ações da rubrica com prazo no ano).
type Ponto = {
  mes: string
  projetado: number // % acumulado
  executado: number | null // % acumulado; null nos meses que ainda não chegaram
  noMesProjetadas: number
  noMesExecutadas: number
  acumProjetadas: number
  acumExecutadas: number
}
const pct = (parte: number, total: number) => (total ? Math.round((parte / total) * 100) : 0)

export default function ProjetadoExecutado() {
  const { hoje } = useSemana()
  const ano = hoje.slice(0, 4)
  const mesHoje = Number(hoje.slice(5, 7)) - 1
  const [linhas, setLinhas] = useState<LinhaBruta[] | null>(null)
  const [geradoEm, setGeradoEm] = useState<string | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState<string | null>(null)

  const buscar = useCallback((forcar: boolean) => {
    setCarregando(true)
    fetch(`/api/fisico${forcar ? '?refresh=1' : ''}`)
      .then(r => r.json())
      .then(j => {
        if (j.error) throw new Error(j.error)
        setLinhas(j.linhas)
        setGeradoEm(j.geradoEm)
        setErro(null)
      })
      .catch(e => setErro(String(e.message ?? e)))
      .finally(() => setCarregando(false))
  }, [])

  useEffect(() => buscar(false), [buscar])

  const resultado = useMemo(() => (linhas ? acoesPorRubrica(linhas) : null), [linhas])
  // Divisão por programa do físico-financeiro (pedido de 03/12/2026); null = todos os programas.
  const [programa, setPrograma] = useState<Programa | null>(null)
  const series = useMemo(
    () =>
      resultado
        ? RUBRICAS_PE.map(({ rubrica, rotulo }) => {
            const e = evolucaoDaRubrica(resultado.acoes, rubrica, ano, hoje, programa)
            let acumP = 0
            let acumE = 0
            const pontos: Ponto[] = e.meses.map((m, i) => {
              acumP += m.esperadas
              acumE += m.realizadas
              return {
                mes: `${MESES[i]}/${ano.slice(2)}`,
                projetado: pct(acumP, e.total),
                executado: i <= mesHoje ? pct(acumE, e.total) : null, // meses futuros: ainda não há o que executar
                noMesProjetadas: m.esperadas,
                noMesExecutadas: m.realizadas,
                acumProjetadas: acumP,
                acumExecutadas: acumE,
              }
            })
            return { rotulo, e, pontos }
          })
        : [],
    [resultado, ano, hoje, mesHoje, programa],
  )
  const semPrograma = resultado ? resultado.acoes.filter(a => !a.programas.length && a.fimPrevisto?.startsWith(ano)).length : 0

  return (
    <div className="space-y-4">
      <BarraMonday quadros={`${QUADROS_COM_RUBRICA.length} quadros com coluna de rubrica`} geradoEm={geradoEm} carregando={carregando} erro={erro} aoAtualizar={() => buscar(true)} />
      {!resultado ? (
        <Vazio texto={erro ? `Não foi possível ler a Monday: ${erro}` : 'Lendo os quadros…'} />
      ) : (
        <>
          <div className="flex flex-wrap gap-1.5">
            {[null, ...PROGRAMAS].map(p => (
              <button
                key={p ?? 'todos'}
                onClick={() => setPrograma(p)}
                className={
                  'rounded-full px-3 py-1 text-xs ring-1 transition-colors ' +
                  (p === programa ? 'bg-marca-marinho text-white ring-marca-marinho' : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50')
                }
              >
                {p ?? 'Todos os programas'}
              </button>
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            {series.map(s => (
              <GraficoRubrica key={s.rotulo} rotulo={s.rotulo} pontos={s.pontos} total={s.e.total} previstas={s.e.previstasAteHoje} executadas={s.e.realizadasAteHoje} ano={ano} mesHoje={mesHoje} />
            ))}
          </div>
          <TabelaMeses series={series} ano={ano} mesHoje={mesHoje} />
          <p className="text-xs text-slate-500">
            Percentuais acumulados sobre o total de cada rubrica (100% = todas as ações da rubrica com fim projetado em {ano}). Projetado = ações com
            fim projetado até o fim do mês. Executado = ações concluídas até o fim do mês, contadas no mês do fim real (sem fim real, no mês do fim projetado).
            Entram as ações com fim projetado em {ano} dos quadros {QUADROS_COM_RUBRICA.join(', ')}. Contam os subelementos e os elementos sem
            subelementos; o subelemento sem rubrica usa a do elemento-mãe. No quadro de Advocacy, tudo conta como Articulação, menos o grupo Policy Papers,
            que conta como Avaliação. Ficam de fora o Calendário Detalhado, os quadros sem coluna de rubrica
            (Avaliações_GAV, Comunicação e Credenciamento IA no MEC), as canceladas, as com status “Previsto para 2027” e a avaliação de Educação
            Financeira/Edufin, inclusive devolutivas ({resultado.avaliacaoEdufin} {resultado.avaliacaoEdufin === 1 ? 'linha' : 'linhas'}, do policy paper Edufin).
            {resultado.semRubrica.length > 0 && ` ${resultado.semRubrica.length} linhas desses quadros estão sem rubrica e não entram.`} Programas: mesma
            divisão do físico-financeiro, pelas siglas no nome, na ação-mãe, no grupo e nas colunas. Coordenação Pedagógica = CP + Vice-Direção (VD, VDP,
            VDE); Diretores Escolares = DE + Gestores Municipais (GM); a avaliação de CP conta também em Socioemocional; linhas do Advocacy sem sigla
            entram em Socioemocional. Uma ação com mais de um programa (ex.: “CP e SE”) conta nos dois.
            {semPrograma > 0 && ` ${semPrograma} ${semPrograma === 1 ? 'ação sem sigla de programa entra' : 'ações sem sigla de programa entram'} só em “Todos os programas”.`}
          </p>
        </>
      )}
    </div>
  )
}

function GraficoRubrica({ rotulo, pontos, total, previstas, executadas, ano, mesHoje }: { rotulo: string; pontos: Ponto[]; total: number; previstas: number; executadas: number; ano: string; mesHoje: number }) {
  const atual = pontos[mesHoje]
  if (!total)
    return (
      <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4">
        <h2 className="text-base font-semibold text-slate-800">{rotulo}</h2>
        <p className="mt-2 text-sm text-slate-500">Nenhuma ação desta rubrica com fim projetado em {ano} neste programa.</p>
      </section>
    )
  return (
    <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4">
      <header>
        <h2 className="text-base font-semibold text-slate-800">{rotulo}</h2>
        <div className="mt-1 flex items-end gap-2">
          <p className="text-3xl font-bold text-marca-marinho tabular-nums">{atual?.executado ?? 0}%</p>
          <p className="pb-1 text-xs text-slate-600">
            executado · projetado até {atual?.mes.slice(0, 3).toLowerCase()}: <b className="text-slate-800">{atual?.projetado ?? 0}%</b>
          </p>
        </div>
        <p className="text-xs text-slate-500">
          100% = {total} {total === 1 ? 'ação' : 'ações'} com fim projetado em {ano} · {executadas} executadas de {previstas} projetadas até hoje
        </p>
      </header>
      <div className="mt-2 overflow-x-auto">
        <div className="h-64 min-w-[520px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={pontos} margin={{ top: 8, right: 8, left: -16, bottom: 0 }} barGap={2} barCategoryGap="22%">
              <CartesianGrid vertical={false} stroke="#e2e8f0" />
              <XAxis dataKey="mes" interval={0} tick={EIXO} tickLine={false} axisLine={{ stroke: '#cbd5e1' }} tickFormatter={(v: string) => v.slice(0, 3)} />
              <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={v => `${v}%`} tick={EIXO} tickLine={false} axisLine={false} />
              <Tooltip content={<Dica rotulo={rotulo} total={total} />} cursor={{ fill: '#f1f5f9' }} />
              <Legend itemSorter={null} verticalAlign="top" align="right" height={28} iconType="square" wrapperStyle={{ fontSize: 12 }} formatter={v => <span className="text-slate-600">{v}</span>} />
              <Bar dataKey="projetado" name="Projetado" fill={COR_PROJETADO} radius={[4, 4, 0, 0]} animationDuration={450} animationEasing="ease-out" />
              <Bar dataKey="executado" name="Executado" fill={COR_EXECUTADO} radius={[4, 4, 0, 0]} animationDuration={450} animationEasing="ease-out" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </section>
  )
}

function Dica({ active, payload, rotulo, total }: { active?: boolean; payload?: { payload: Ponto }[]; rotulo: string; total: number }) {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return (
    <div className="rounded-lg bg-white border border-slate-200 shadow-md px-3 py-2 text-xs text-slate-700">
      <p className="font-semibold text-slate-800">
        {rotulo} · até {d.mes}
      </p>
      <p>
        <span className="inline-block h-2 w-2 rounded-sm mr-1" style={{ backgroundColor: COR_PROJETADO }} />
        Projetado: <b>{d.projetado}%</b> ({d.acumProjetadas} de {total}; {d.noMesProjetadas} no mês)
      </p>
      <p>
        <span className="inline-block h-2 w-2 rounded-sm mr-1" style={{ backgroundColor: COR_EXECUTADO }} />
        Executado: {d.executado === null ? 'mês ainda não chegou' : <><b>{d.executado}%</b> ({d.acumExecutadas} de {total}; {d.noMesExecutadas} no mês)</>}
      </p>
    </div>
  )
}

// Os mesmos números em tabela, para conferir e copiar.
function TabelaMeses({ series, ano, mesHoje }: { series: { rotulo: string; pontos: Ponto[]; e: { total: number } }[]; ano: string; mesHoje: number }) {
  const celula = 'px-2 py-1.5 text-right tabular-nums'
  return (
    <section className="rounded-xl bg-white border border-slate-200 shadow-sm p-4">
      <h2 className="text-base font-semibold text-slate-800">Números mês a mês</h2>
      <p className="text-xs text-slate-500">% acumulado do total de cada rubrica. Passe o mouse num número para ver a quantidade de ações.</p>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full min-w-[820px] text-xs text-slate-700">
          <thead>
            <tr className="border-b border-slate-200 text-slate-500">
              <th className="px-2 py-1.5 text-left font-semibold">Rubrica</th>
              <th className="px-2 py-1.5 text-left font-semibold" />
              {MESES.map(m => (
                <th key={m} className="px-2 py-1.5 text-right font-semibold">
                  {m}/{ano.slice(2)}
                </th>
              ))}
              <th className="px-2 py-1.5 text-right font-semibold">Total</th>
            </tr>
          </thead>
          <tbody>
            {series.map(s => {
              const ultimo = s.pontos[Math.min(mesHoje, 11)]
              return [
                <tr key={s.rotulo + 'p'} className="border-t border-slate-100">
                  <td rowSpan={2} className="px-2 py-1.5 font-semibold text-slate-800 align-top">
                    {s.rotulo}
                  </td>
                  <td className="px-2 py-1.5 text-slate-500">Projetado</td>
                  {s.pontos.map(p => (
                    <td key={p.mes} className={celula} title={`${p.acumProjetadas} de ${s.e.total} ações`}>
                      {p.projetado}%
                    </td>
                  ))}
                  <td className={celula + ' font-semibold'}>100% ({s.e.total})</td>
                </tr>,
                <tr key={s.rotulo + 'e'}>
                  <td className="px-2 py-1.5 text-slate-500">Executado</td>
                  {s.pontos.map((p, i) => (
                    <td key={p.mes} className={celula + ' text-marca-marinho font-semibold'} title={i > mesHoje ? undefined : `${p.acumExecutadas} de ${s.e.total} ações`}>
                      {i > mesHoje ? '' : `${p.executado}%`}
                    </td>
                  ))}
                  <td className={celula + ' font-semibold text-marca-marinho'}>
                    {ultimo.executado}% ({ultimo.acumExecutadas})
                  </td>
                </tr>,
              ]
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
