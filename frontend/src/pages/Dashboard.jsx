import { useMemo, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  UserX,
  CalendarClock,
  Clock,
  Filter,
  RotateCcw,
  AlertTriangle,
  Stethoscope,
  RefreshCw
} from 'lucide-react';
import {
  formatarPercentualBR,
  obterFaixaAbsenteismo,
  formatarAgendamentoResumo
} from '../utils/formatters';
import { formatarCNS, formatarCPF } from '../utils/validarCNS';
import { StatusBadge, PrioridadeBadge, ReincidenteBadge } from '../components/common/Badges';

export default function Dashboard({
  acompanhamentos = [],
  procedimentos = [],
  onIrParaFila,
  onVerDetalhes,
  onReagendar
}) {
  const [procedimentoSelecionado, setProcedimentoSelecionado] = useState('TODOS');

  // Lista única de procedimentos extraída do catálogo + acompanhamentos cadastrados
  const opcoesProcedimentos = useMemo(() => {
    const mapa = new Map();
    procedimentos.forEach((p) => {
      mapa.set(String(p.id), {
        id: String(p.id),
        nome: p.nome,
        especialidade: p.especialidade || 'Geral'
      });
    });
    acompanhamentos.forEach((a) => {
      if (a.procedimento_id && !mapa.has(String(a.procedimento_id))) {
        mapa.set(String(a.procedimento_id), {
          id: String(a.procedimento_id),
          nome: a.procedimento_nome || 'Procedimento',
          especialidade: a.especialidade || 'Geral'
        });
      }
    });
    return Array.from(mapa.values()).sort((a, b) => a.nome.localeCompare(b.nome));
  }, [procedimentos, acompanhamentos]);

  // Filtra os acompanhamentos pelo procedimento escolhido
  const dadosFiltrados = useMemo(() => {
    if (procedimentoSelecionado === 'TODOS') return acompanhamentos;
    return acompanhamentos.filter(
      (a) => String(a.procedimento_id) === String(procedimentoSelecionado)
    );
  }, [acompanhamentos, procedimentoSelecionado]);

  const infoProcedimentoAtual = useMemo(() => {
    if (procedimentoSelecionado === 'TODOS') return null;
    return (
      opcoesProcedimentos.find((p) => String(p.id) === String(procedimentoSelecionado)) || null
    );
  }, [opcoesProcedimentos, procedimentoSelecionado]);

  // Cálculo dos indicadores clínicos e taxa de absenteísmo real
  const stats = useMemo(() => {
    const total = dadosFiltrados.length;
    const novos = dadosFiltrados.filter((a) => a.status === 'NOVO').length;
    const pendentes = dadosFiltrados.filter((a) => a.status === 'PENDENTE').length;
    const marcados = dadosFiltrados.filter((a) => a.status === 'MARCADO').length;
    const realizados = dadosFiltrados.filter((a) => a.status === 'REALIZADO').length;
    const faltaram = dadosFiltrados.filter((a) => a.status === 'FALTOU').length;

    const concluidosAvaliados = realizados + faltaram;
    const taxaAbsenteismo =
      concluidosAvaliados > 0 ? (faltaram / concluidosAvaliados) * 100 : 0;
    const taxaComparecimento =
      concluidosAvaliados > 0 ? (realizados / concluidosAvaliados) * 100 : 0;

    return {
      total,
      novos,
      pendentes,
      marcados,
      realizados,
      faltaram,
      concluidosAvaliados,
      taxaAbsenteismo,
      taxaComparecimento
    };
  }, [dadosFiltrados]);

  // Estatística agrupada por procedimento (mostra o comparativo completo ou o selecionado)
  const resumoPorProcedimento = useMemo(() => {
    const grupos = new Map();

    dadosFiltrados.forEach((item) => {
      const chave = String(item.procedimento_id || item.procedimento_nome || 'SEM_PROC');
      if (!grupos.has(chave)) {
        grupos.set(chave, {
          id: chave,
          nome: item.procedimento_nome || 'Procedimento não especificado',
          especialidade: item.especialidade || 'Geral',
          total: 0,
          novos: 0,
          pendentes: 0,
          marcados: 0,
          realizados: 0,
          faltaram: 0
        });
      }
      const g = grupos.get(chave);
      g.total += 1;
      if (item.status === 'NOVO') g.novos += 1;
      if (item.status === 'PENDENTE') g.pendentes += 1;
      if (item.status === 'MARCADO') g.marcados += 1;
      if (item.status === 'REALIZADO') g.realizados += 1;
      if (item.status === 'FALTOU') g.faltaram += 1;
    });

    return Array.from(grupos.values())
      .map((g) => {
        const avaliados = g.realizados + g.faltaram;
        const taxaAbs = avaliados > 0 ? (g.faltaram / avaliados) * 100 : 0;
        return { ...g, avaliados, taxaAbs };
      })
      .sort((a, b) => b.total - a.total);
  }, [dadosFiltrados]);

  // Lista de pacientes faltosos no recorte atual para ação rápida de reagendamento
  const pacientesFaltosos = useMemo(
    () =>
      dadosFiltrados
        .filter((a) => a.status === 'FALTOU')
        .sort((a, b) => (b.total_faltas || 1) - (a.total_faltas || 1)),
    [dadosFiltrados]
  );

  const faixaAbsenteismo = obterFaixaAbsenteismo(stats.taxaAbsenteismo);

  return (
    <div className="space-y-6">
      {/* Barra Superior com Filtro por Procedimento */}
      <div className="bg-slate-900/85 border border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xl">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Stethoscope className="w-5 h-5 text-[#1D9E75]" />
            <h2 className="text-base sm:text-lg font-bold text-white">
              {infoProcedimentoAtual
                ? `Indicadores: ${infoProcedimentoAtual.nome}`
                : 'Panorama Geral de Todos os Procedimentos'}
            </h2>
          </div>
          <p className="text-xs text-slate-400">
            {infoProcedimentoAtual
              ? `Especialidade: ${infoProcedimentoAtual.especialidade} • Exibindo ${stats.total} registro(s) vinculados`
              : `Selecione um procedimento ao lado para filtrar todos os indicadores e taxas de absenteísmo`}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative min-w-[260px] sm:min-w-[320px]">
            <Filter className="w-4 h-4 text-[#1D9E75] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <select
              value={procedimentoSelecionado}
              onChange={(e) => setProcedimentoSelecionado(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950 border border-slate-700 hover:border-[#1D9E75]/60 text-xs sm:text-sm font-medium text-white focus:outline-none focus:border-[#1D9E75] cursor-pointer"
            >
              <option value="TODOS">
                Todos os Procedimentos ({acompanhamentos.length})
              </option>
              {opcoesProcedimentos.map((proc) => {
                const qtd = acompanhamentos.filter(
                  (a) => String(a.procedimento_id) === String(proc.id)
                ).length;
                return (
                  <option key={proc.id} value={proc.id}>
                    {proc.nome} ({qtd})
                  </option>
                );
              })}
            </select>
          </div>

          {procedimentoSelecionado !== 'TODOS' && (
            <button
              type="button"
              onClick={() => setProcedimentoSelecionado('TODOS')}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-semibold text-slate-200 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#f0cc82]" />
              Limpar Filtro
            </button>
          )}
        </div>
      </div>

      {/* Cards de KPIs Principais */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        <button
          type="button"
          onClick={() => onIrParaFila && onIrParaFila('TODOS')}
          className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 hover:border-slate-700 text-left transition-all cursor-pointer shadow-lg"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-medium">Total na Fila</span>
            <BarChart3 className="w-4 h-4 text-[#1D9E75]" />
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-white mt-2">{stats.total}</p>
          <p className="text-[11px] text-slate-400 mt-1">
            {stats.novos} novo(s) • {stats.pendentes} pendência(s)
          </p>
        </button>

        <button
          type="button"
          onClick={() => onIrParaFila && onIrParaFila('MARCADO')}
          className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 hover:border-sky-500/40 text-left transition-all cursor-pointer shadow-lg"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-medium">Agendados (Marcados)</span>
            <CalendarClock className="w-4 h-4 text-sky-400" />
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-sky-300 mt-2">{stats.marcados}</p>
          <p className="text-[11px] text-slate-400 mt-1">Aguardando data do atendimento</p>
        </button>

        <button
          type="button"
          onClick={() => onIrParaFila && onIrParaFila('REALIZADO')}
          className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 hover:border-emerald-500/40 text-left transition-all cursor-pointer shadow-lg"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-medium">Realizados</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-emerald-300 mt-2">
            {stats.realizados}
          </p>
          <p className="text-[11px] text-emerald-400/90 mt-1">
            Comparecimento: {formatarPercentualBR(stats.taxaComparecimento)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onIrParaFila && onIrParaFila('FALTOU')}
          className="p-4 rounded-2xl bg-slate-900/80 border border-slate-800 hover:border-rose-500/40 text-left transition-all cursor-pointer shadow-lg"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-medium">Faltosos</span>
            <UserX className="w-4 h-4 text-rose-400" />
          </div>
          <p className="text-2xl sm:text-3xl font-extrabold text-rose-300 mt-2">{stats.faltaram}</p>
          <p className="text-[11px] text-slate-400 mt-1">
            De {stats.concluidosAvaliados} atendimento(s) concluído(s)
          </p>
        </button>

        <div
          className={`p-4 rounded-2xl border ${faixaAbsenteismo.bg} ${faixaAbsenteismo.borda} shadow-lg`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-200">Absenteísmo Real</span>
            <span
              className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${faixaAbsenteismo.bg} ${faixaAbsenteismo.text} ${faixaAbsenteismo.borda}`}
            >
              {faixaAbsenteismo.label}
            </span>
          </div>
          <p className={`text-2xl sm:text-3xl font-extrabold mt-2 ${faixaAbsenteismo.text}`}>
            {formatarPercentualBR(stats.taxaAbsenteismo)}
          </p>
          <div className="w-full h-1.5 rounded-full bg-slate-950/80 mt-2 overflow-hidden">
            <div
              className={`h-full rounded-full ${faixaAbsenteismo.barra}`}
              style={{ width: `${Math.min(stats.taxaAbsenteismo, 100)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Tabela Analítica por Procedimento */}
      <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden shadow-xl">
        <div className="px-5 py-4 border-b border-slate-800 bg-slate-950/60 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-white">
              Desempenho Estatístico por Procedimento
            </h3>
            <p className="text-xs text-slate-400">
              Clique em um procedimento na tabela para filtrar todo o painel por ele
            </p>
          </div>
          <span className="text-xs text-slate-400">
            {resumoPorProcedimento.length} procedimento(s) com movimentação
          </span>
        </div>

        {resumoPorProcedimento.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Nenhum atendimento registrado para este filtro.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 bg-slate-950/70 text-[11px] uppercase tracking-wider text-slate-400">
                  <th className="py-3 px-4 font-semibold">Procedimento / Especialidade</th>
                  <th className="py-3 px-3 font-semibold text-center">Total</th>
                  <th className="py-3 px-3 font-semibold text-center">Novos / Pend.</th>
                  <th className="py-3 px-3 font-semibold text-center">Marcados</th>
                  <th className="py-3 px-3 font-semibold text-center">Realizados</th>
                  <th className="py-3 px-3 font-semibold text-center">Faltas</th>
                  <th className="py-3 px-4 font-semibold text-right">Taxa Absenteísmo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-xs sm:text-sm">
                {resumoPorProcedimento.map((item) => {
                  const faixa = obterFaixaAbsenteismo(item.taxaAbs);
                  const selecionado = String(procedimentoSelecionado) === String(item.id);
                  return (
                    <tr
                      key={item.id}
                      onClick={() =>
                        setProcedimentoSelecionado(selecionado ? 'TODOS' : String(item.id))
                      }
                      className={`transition-colors cursor-pointer ${
                        selecionado
                          ? 'bg-[#085041]/25 hover:bg-[#085041]/35'
                          : 'hover:bg-slate-800/45'
                      }`}
                    >
                      <td className="py-3.5 px-4">
                        <p className="font-semibold text-white">{item.nome}</p>
                        <p className="text-[11px] text-slate-400">{item.especialidade}</p>
                      </td>
                      <td className="py-3.5 px-3 text-center font-bold text-white">
                        {item.total}
                      </td>
                      <td className="py-3.5 px-3 text-center text-slate-300">
                        {item.novos + item.pendentes}
                      </td>
                      <td className="py-3.5 px-3 text-center font-semibold text-sky-300">
                        {item.marcados}
                      </td>
                      <td className="py-3.5 px-3 text-center font-semibold text-emerald-300">
                        {item.realizados}
                      </td>
                      <td className="py-3.5 px-3 text-center font-semibold text-rose-300">
                        {item.faltaram}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-2 justify-end">
                          <div className="w-16 h-1.5 rounded-full bg-slate-950 overflow-hidden hidden sm:block">
                            <div
                              className={`h-full rounded-full ${faixa.barra}`}
                              style={{ width: `${Math.min(item.taxaAbs, 100)}%` }}
                            />
                          </div>
                          <span
                            className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${faixa.bg} ${faixa.text} ${faixa.borda}`}
                          >
                            {formatarPercentualBR(item.taxaAbs)}
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Painel Inferior: Distribuição por Status + Faltosos para Reagendamento */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Distribuição por Etapa */}
        <div className="lg:col-span-5 bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-4 shadow-xl">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#C8963C]" />
            <h3 className="text-sm font-bold text-white">Distribuição por Etapa da Fila</h3>
          </div>

          <div className="space-y-3">
            {[
              { label: 'Novos (Triagem)', valor: stats.novos, cor: 'bg-slate-400', st: 'NOVO' },
              {
                label: 'Com Pendência',
                valor: stats.pendentes,
                cor: 'bg-[#C8963C]',
                st: 'PENDENTE'
              },
              { label: 'Marcados', valor: stats.marcados, cor: 'bg-sky-400', st: 'MARCADO' },
              {
                label: 'Realizados',
                valor: stats.realizados,
                cor: 'bg-emerald-400',
                st: 'REALIZADO'
              },
              { label: 'Faltaram', valor: stats.faltaram, cor: 'bg-rose-400', st: 'FALTOU' }
            ].map((etapa) => {
              const pct = stats.total > 0 ? (etapa.valor / stats.total) * 100 : 0;
              return (
                <div
                  key={etapa.st}
                  onClick={() => onIrParaFila && onIrParaFila(etapa.st)}
                  className="space-y-1 cursor-pointer group"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300 group-hover:text-white">{etapa.label}</span>
                    <span className="font-semibold text-white">
                      {etapa.valor} ({formatarPercentualBR(pct)})
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-950 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${etapa.cor}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Alerta de Absenteísmo / Pacientes Faltosos */}
        <div className="lg:col-span-7 bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-4 shadow-xl">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400" />
              <h3 className="text-sm font-bold text-white">
                Pacientes com Falta Registrada ({pacientesFaltosos.length})
              </h3>
            </div>
            {pacientesFaltosos.length > 0 && onIrParaFila && (
              <button
                type="button"
                onClick={() => onIrParaFila('FALTOU')}
                className="text-xs font-semibold text-rose-300 hover:text-rose-200 cursor-pointer"
              >
                Ver todos →
              </button>
            )}
          </div>

          {pacientesFaltosos.length === 0 ? (
            <div className="p-8 rounded-xl bg-slate-950/60 border border-dashed border-slate-800 text-center text-xs text-slate-500">
              Nenhuma falta pendente de reagendamento para o filtro selecionado.
            </div>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {pacientesFaltosos.map((pac) => (
                <div
                  key={pac.id}
                  onClick={() => onVerDetalhes && onVerDetalhes(pac.id)}
                  className="p-3 rounded-xl bg-slate-950/80 hover:bg-slate-800/70 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs sm:text-sm font-bold text-white truncate">
                        {pac.nome_paciente}
                      </span>
                      <PrioridadeBadge prioridade={pac.prioridade} />
                      <ReincidenteBadge totalFaltas={pac.total_faltas} />
                    </div>
                    <p className="text-[11px] text-slate-400 truncate">
                      {pac.procedimento_nome} •{' '}
                      {pac.cns ? `CNS ${formatarCNS(pac.cns)}` : `CPF ${formatarCPF(pac.cpf)}`}
                    </p>
                    {pac.motivo_falta && (
                      <p className="text-[11px] text-rose-300/90 truncate">
                        Motivo: {pac.motivo_falta}
                      </p>
                    )}
                    {pac.data_agendamento && (
                      <p className="text-[10px] text-slate-500">
                        Última data: {formatarAgendamentoResumo(pac.data_agendamento, pac.hora_agendamento)}
                      </p>
                    )}
                  </div>

                  {onReagendar && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onReagendar(pac.id);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#085041] hover:bg-[#1D9E75] text-white text-xs font-semibold shrink-0 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Reagendar
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}