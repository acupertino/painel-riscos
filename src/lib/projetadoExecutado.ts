// Projetado x executado por rubrica, mês a mês (pedido da Isa em 03/12/2026).
//
// Projetado no mês = ações com fim projetado no mês; executado no mês = ações concluídas, no mês do fim real
// (sem fim real, no mês do prazo). Mesma conta do físico-financeiro (evolucao em src/lib/fisico.ts).
//
// Universo: quadros da Monday com coluna RUBRICA (Implementação, Conteúdo, Avaliação, Articulação). Contam os
// subelementos e os elementos sem subelementos; subelemento sem rubrica usa a do elemento-mãe.
// Ficam de fora:
// - o Calendário Detalhado ("nesse primeiro momento", Isa, 03/12/2026);
// - os quadros sem coluna RUBRICA: Avaliações_GAV (os tópicos dele já estão nos quadros AVALIAÇÃO CP e SE e no
//   de Advocacy; o resto são avaliações de Edufin e Pé-de-Meia), Comunicação e Credenciamento IA no MEC;
// - a avaliação de Educação Financeira / Edufin, inclusive devolutivas (no quadro de Advocacy, o policy paper
//   Edufin está com rubrica Avaliação);
// - canceladas e "Previsto para 2027". As esteiras de produção entram, como no físico-financeiro.
//
// Programas (pedido de 03/12/2026): mesma divisão do físico-financeiro (programasDaLinha em src/lib/fisico.ts):
// Coordenação Pedagógica = CP + Vice-Direção; Diretores Escolares = DE + Gestores Municipais (GM); a avaliação de CP
// conta também em Socioemocional. O Advocacy de SE não vira Eixo Público aqui: segue rubricaDoAdvocacy.

import {
  comAvaliacaoCpEmSe,
  programasDaLinha,
  evolucao,
  ficaFora,
  fimPrevisto,
  fimReal,
  rubricaDaLinha,
  status,
  type AcaoFisica,
  type EvolucaoFisica,
  type LinhaBruta,
  type Programa,
  type Rubrica,
} from '@/lib/fisico'

export const QUADROS_COM_RUBRICA = [
  'AVALIAÇÃO CP',
  'AVALIAÇÃO SE',
  'EIXO ADVOCACY + POLICY PAPERS',
  'CURSOS DE EXTENSÃO, GM E ENTREGÁVEIS COM SEDUC',
  'CURSOS DE EXTENSÃO, PLANO DE AÇÃO REGULARES E MEC',
]

// Ordem do pedido. "Formação e Implementação" é como o físico-financeiro chama a rubrica IMPLEMENTAÇÃO.
export const RUBRICAS_PE: { rubrica: Rubrica; rotulo: string }[] = [
  { rubrica: 'Formação e Implementação', rotulo: 'Implementação' },
  { rubrica: 'Conteúdo', rotulo: 'Conteúdo' },
  { rubrica: 'Avaliação', rotulo: 'Avaliação' },
  { rubrica: 'Articulação', rotulo: 'Articulação' },
]

const EDUFIN = /edufin|educa[cç][aã]o financeira|ed\.? financeira/i

// Quadro de Advocacy (Isa, 03/12/2026): tudo é Articulação, menos o grupo Policy Papers (produção, plano de
// comunicação, release e hotsite dos policy papers), que é Avaliação. Vale por cima da coluna RUBRICA.
const ADVOCACY = 'EIXO ADVOCACY + POLICY PAPERS'
const rubricaDoAdvocacy = (grupo: string): Rubrica => (/policy paper/i.test(grupo) ? 'Avaliação' : 'Articulação')

export interface ResultadoPE {
  acoes: AcaoFisica[]
  semRubrica: AcaoFisica[] // nos quadros com rubrica, linha e mãe sem a coluna preenchida
  avaliacaoEdufin: number // linhas retiradas por serem avaliação de Educação Financeira
}

export function acoesPorRubrica(linhas: LinhaBruta[]): ResultadoPE {
  const chave = (quadro: string, grupo: string, nome: string) => `${quadro}|${grupo}|${nome}`
  const maes = new Map(linhas.filter(l => !l.mae).map(l => [chave(l.quadro, l.grupo, l.nome), l]))
  const acoes: AcaoFisica[] = []
  const semRubrica: AcaoFisica[] = []
  let avaliacaoEdufin = 0
  for (const l of linhas) {
    if (!QUADROS_COM_RUBRICA.includes(l.quadro) || l.temSubelementos) continue
    if (ficaFora(l.nome) || (l.mae && ficaFora(l.mae)) || ficaFora(l.grupo)) continue
    const st = status(l.colunas)
    if (st && /cancel|previsto para 2027/i.test(st)) continue
    const mae = l.mae ? maes.get(chave(l.quadro, l.grupo, l.mae)) : undefined
    const rubrica = l.quadro === ADVOCACY ? rubricaDoAdvocacy(l.grupo) : (rubricaDaLinha(l.colunas) ?? (mae ? rubricaDaLinha(mae.colunas) : null))
    if (rubrica === 'Avaliação' && EDUFIN.test([l.nome, l.mae, l.grupo].join(' · '))) {
      avaliacaoEdufin++
      continue
    }
    const acao: AcaoFisica = {
      quadro: l.quadro,
      grupo: l.grupo,
      mae: l.mae,
      nome: l.nome,
      // Mesma divisão do físico-financeiro; linhas sem sigla de programa só entram em "Todos os programas".
      programas: comAvaliacaoCpEmSe(programasDaLinha(l, mae).programas, rubrica),
      rubrica,
      status: st,
      fimPrevisto: fimPrevisto(l.colunas),
      fimReal: fimReal(l.colunas),
      concluida: !!st && /conclu|realizad/i.test(st),
    }
    if (RUBRICAS_PE.some(r => r.rubrica === rubrica)) acoes.push(acao)
    else semRubrica.push(acao)
  }
  return { acoes, semRubrica, avaliacaoEdufin }
}

export const evolucaoDaRubrica = (acoes: AcaoFisica[], rubrica: Rubrica, ano: string, hoje: string, programa: Programa | null = null): EvolucaoFisica =>
  evolucao(acoes.filter(a => a.rubrica === rubrica && (!programa || a.programas.includes(programa))), ano, hoje)
