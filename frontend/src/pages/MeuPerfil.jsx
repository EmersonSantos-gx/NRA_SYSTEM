import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Shield,
  Megaphone,
  Inbox,
  FileText,
  CheckSquare,
  CalendarDays,
  MessageSquare,
  KeyRound,
  Lock,
  Plus,
  Send,
  Search,
  ChevronLeft,
  ChevronRight,
  Bell,
  ArrowUpRight,
  Play,
  RotateCcw,
  CalendarCheck2
} from 'lucide-react';
import api from '../services/api';
import { formatarDataHoraBR, formatarDataBR } from '../utils/formatters';

const DOCUMENTOS_PADRAO_NRA = [
  {
    id: 'doc-1',
    nome: 'POP_01_Regulacao_Ambulatorial_NRA.pdf',
    categoria: 'Protocolo',
    data: '28/11/2026',
    resumo: 'Fluxo padrão de acolhimento, triagem e agendamento ambulatorial no PAM Salgadinho Sede.'
  },
  {
    id: 'doc-2',
    nome: 'Checklist_Documentos_Obrigatorios_SUS.pdf',
    categoria: 'Triagem',
    data: '15/11/2026',
    resumo: 'Relação de documentos obrigatórios (CNS definitivo, CPF, comprovante e guia médica).'
  },
  {
    id: 'doc-3',
    nome: 'Termo_Ciencia_LGPD_PAM_Salgadinho.pdf',
    categoria: 'Normativa',
    data: '01/11/2026',
    resumo: 'Diretrizes de sigilo de dados clínicos e substituição de CPF provisório por CNS.'
  },
  {
    id: 'doc-4',
    nome: 'Manual_Confirmacao_WhatsApp_Absenteismo.pdf',
    categoria: 'Operacional',
    data: '20/10/2026',
    resumo: 'Boas práticas para confirmação de comparecimento 24h antes do procedimento.'
  }
];

export default function MeuPerfil({
  usuarioLogado,
  onIrParaAba,
  onRecarregarSistema,
  onNotificar
}) {
  const [abaInterna, setAbaInterna] = useState('caixa_entrada');
  const [carregando, setCarregando] = useState(true);
  const [dados, setDados] = useState({
    colaborador: usuarioLogado,
    comunicados: [],
    caixa_entrada: [],
    pendencias: [],
    agendas: [],
    equipe: [],
    mensagens: []
  });

  // Ação rápida em demanda recebida no perfil
  const [demandaRespondendoId, setDemandaRespondendoId] = useState(null);
  const [textoDevolutiva, setTextoDevolutiva] = useState('');

  // Ação rápida em tarefa recebida no perfil
  const [tarefaRespondendoId, setTarefaRespondendoId] = useState(null);
  const [parecerTarefa, setParecerTarefa] = useState('');

  // Comunicados
  const [novoComTitulo, setNovoComTitulo] = useState('');
  const [novoComCat, setNovoComCat] = useState('Coordenação');
  const [novoComTexto, setNovoComTexto] = useState('');
  const [exibirFormComunicado, setExibirFormComunicado] = useState(false);

  // Documentos
  const [buscaDoc, setBuscaDoc] = useState('');
  const [catDoc, setCatDoc] = useState('Todas');
  const [docSelecionado, setDocSelecionado] = useState(null);

  // Calendário mensal
  const hoje = new Date();
  const [anoCal, setAnoCal] = useState(hoje.getFullYear());
  const [mesCal, setMesCal] = useState(hoje.getMonth());
  const [diaSelecionado, setDiaSelecionado] = useState(hoje.toISOString().slice(0, 10));

  // Chat interno
  const [contatoAtivoId, setContatoAtivoId] = useState(null);
  const [textoChat, setTextoChat] = useState('');

  // Troca de senha
  const [modalSenha, setModalSenha] = useState(false);
  const [senhaAtual, setSenhaAtual] = useState('');
  const [novaSenha, setNovaSenha] = useState('');

  const isAdmin = usuarioLogado?.perfil === 'ADMIN';

  const carregarPortal = useCallback(async () => {
    setCarregando(true);
    try {
      const { data } = await api.get('/portal/resumo');
      setDados(data);
      if (data.equipe?.length > 0) {
        setContatoAtivoId((atual) => atual || data.equipe[0].id);
      }
    } catch (err) {
      if (onNotificar) {
        onNotificar(err.response?.data?.erro || 'Erro ao carregar Portal do Colaborador.', 'erro');
      }
    } finally {
      setCarregando(false);
    }
  }, [onNotificar]);

  useEffect(() => {
    carregarPortal();
  }, [carregarPortal]);

  const colab = dados.colaborador || usuarioLogado || {};
  const iniciais = (colab.nome || 'CL')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const contadores = useMemo(() => {
    const comNaoLidos = (dados.comunicados || []).filter((c) => !c.lido).length;
    const pendAbertas = (dados.pendencias || []).filter((p) => p.status !== 'CONCLUIDA').length;
    const demandasAbertas = (dados.caixa_entrada || []).filter((d) => d.status !== 'CONCLUIDA').length;
    const msgsNaoLidas = (dados.equipe || []).reduce((acc, u) => acc + (u.nao_lidas || 0), 0);
    return { comNaoLidos, pendAbertas, demandasAbertas, msgsNaoLidas };
  }, [dados]);

  const NAVEGACAO = [
    { id: 'caixa_entrada', label: 'Caixa de entrada (Demandas)', Icon: Inbox, badge: contadores.demandasAbertas },
    { id: 'pendencias', label: 'Minhas pendências (Tarefas)', Icon: CheckSquare, badge: contadores.pendAbertas },
    { id: 'comunicados', label: 'Comunicados', Icon: Megaphone, badge: contadores.comNaoLidos },
    { id: 'documentos', label: 'Documentos', Icon: FileText, badge: 0 },
    { id: 'agenda', label: 'Agenda e calendário', Icon: CalendarDays, badge: 0 },
    { id: 'mensagens', label: 'Mensagens internas', Icon: MessageSquare, badge: contadores.msgsNaoLidas }
  ];

  // Ações rápidas nas demandas recebidas
  async function handleIniciarDemanda(id) {
    try {
      await api.patch(`/demandas/${id}/iniciar`);
      await carregarPortal();
      if (onRecarregarSistema) await onRecarregarSistema();
      if (onNotificar) onNotificar('Atendimento da demanda iniciado.');
    } catch (err) {
      if (onNotificar) onNotificar(err.response?.data?.erro || 'Erro ao iniciar demanda.', 'erro');
    }
  }

  async function handleMarcarDemandaDireto(id) {
    try {
      await api.patch(`/demandas/${id}/marcar`, {
        detalhes_marcacao: textoDevolutiva.trim() || 'Agendamento confirmado pelo colaborador.'
      });
      setDemandaRespondendoId(null);
      setTextoDevolutiva('');
      await carregarPortal();
      if (onRecarregarSistema) await onRecarregarSistema();
      if (onNotificar) onNotificar('Demanda marcada com sucesso!');
    } catch (err) {
      if (onNotificar) onNotificar(err.response?.data?.erro || 'Erro ao marcar demanda.', 'erro');
    }
  }

  async function handleDevolverDemandaDireto(id) {
    if (!textoDevolutiva.trim()) return;
    try {
      await api.patch(`/demandas/${id}/devolver`, {
        parecer_responsavel: textoDevolutiva.trim()
      });
      setDemandaRespondendoId(null);
      setTextoDevolutiva('');
      await carregarPortal();
      if (onRecarregarSistema) await onRecarregarSistema();
      if (onNotificar) onNotificar('Devolutiva enviada para a Coordenação!');
    } catch (err) {
      if (onNotificar) onNotificar(err.response?.data?.erro || 'Erro ao devolver demanda.', 'erro');
    }
  }

  // Ações rápidas nas tarefas privadas recebidas
  async function handleIniciarTarefa(id) {
    try {
      await api.patch(`/tarefas/${id}/iniciar`);
      await carregarPortal();
      if (onRecarregarSistema) await onRecarregarSistema();
      if (onNotificar) onNotificar('Tarefa iniciada.');
    } catch (err) {
      if (onNotificar) onNotificar(err.response?.data?.erro || 'Erro ao iniciar tarefa.', 'erro');
    }
  }

  async function handleDevolverTarefa(id) {
    if (!parecerTarefa.trim()) return;
    try {
      await api.patch(`/tarefas/${id}/devolver`, {
        parecer_colaborador: parecerTarefa.trim()
      });
      setTarefaRespondendoId(null);
      setParecerTarefa('');
      await carregarPortal();
      if (onRecarregarSistema) await onRecarregarSistema();
      if (onNotificar) onNotificar('Devolutiva da tarefa enviada!');
    } catch (err) {
      if (onNotificar) onNotificar(err.response?.data?.erro || 'Erro ao devolver tarefa.', 'erro');
    }
  }

  async function handleLerComunicado(com) {
    if (!com.lido) {
      try {
        await api.post(`/portal/comunicados/${com.id}/ler`);
        setDados((prev) => ({
          ...prev,
          comunicados: prev.comunicados.map((c) => (c.id === com.id ? { ...c, lido: true } : c))
        }));
      } catch {
        // Ignora
      }
    }
  }

  async function handlePublicarComunicado(e) {
    e.preventDefault();
    if (!novoComTitulo.trim() || !novoComTexto.trim()) return;
    try {
      await api.post('/portal/comunicados', {
        titulo: novoComTitulo,
        categoria: novoComCat,
        conteudo: novoComTexto
      });
      setNovoComTitulo('');
      setNovoComTexto('');
      setExibirFormComunicado(false);
      await carregarPortal();
      if (onNotificar) onNotificar('Comunicado publicado para toda a equipe.');
    } catch (err) {
      if (onNotificar) onNotificar(err.response?.data?.erro || 'Erro ao publicar.', 'erro');
    }
  }

  async function handleSelecionarContato(id) {
    setContatoAtivoId(id);
    try {
      await api.patch(`/portal/mensagens/${id}/ler`);
      setDados((prev) => ({
        ...prev,
        equipe: prev.equipe.map((u) => (u.id === id ? { ...u, nao_lidas: 0 } : u))
      }));
    } catch {
      // Ignora
    }
  }

  async function handleEnviarMensagem(e) {
    e.preventDefault();
    if (!contatoAtivoId || !textoChat.trim()) return;
    try {
      const { data } = await api.post('/portal/mensagens', {
        destinatario_id: contatoAtivoId,
        texto: textoChat.trim()
      });
      setTextoChat('');
      setDados((prev) => ({
        ...prev,
        mensagens: [...prev.mensagens, data]
      }));
    } catch (err) {
      if (onNotificar) onNotificar(err.response?.data?.erro || 'Erro ao enviar mensagem.', 'erro');
    }
  }

  async function handleAlterarSenha(e) {
    e.preventDefault();
    try {
      await api.patch('/portal/senha', {
        senha_atual: senhaAtual,
        nova_senha: novaSenha
      });
      setSenhaAtual('');
      setNovaSenha('');
      setModalSenha(false);
      if (onNotificar) onNotificar('Sua senha foi alterada com sucesso!');
    } catch (err) {
      if (onNotificar) onNotificar(err.response?.data?.erro || 'Erro ao alterar senha.', 'erro');
    }
  }

  // Calendário mensal
  const primeiroDiaSemana = new Date(anoCal, mesCal, 1).getDay();
  const diasNoMes = new Date(anoCal, mesCal + 1, 0).getDate();
  const nomeMes = new Date(anoCal, mesCal, 1).toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric'
  });

  const agendasDoDia = useMemo(
    () => (dados.agendas || []).filter((ag) => ag.data_iso === diaSelecionado),
    [dados.agendas, diaSelecionado]
  );

  const docsFiltrados = useMemo(() => {
    return DOCUMENTOS_PADRAO_NRA.filter(
      (d) =>
        d.nome.toLowerCase().includes(buscaDoc.toLowerCase()) &&
        (catDoc === 'Todas' || d.categoria === catDoc)
    );
  }, [buscaDoc, catDoc]);

  const contatoAtivo = (dados.equipe || []).find((u) => u.id === contatoAtivoId) || null;
  const conversaAtiva = useMemo(() => {
    if (!contatoAtivoId) return [];
    return (dados.mensagens || []).filter(
      (m) =>
        (m.remetente_id === colab.id && m.destinatario_id === contatoAtivoId) ||
        (m.remetente_id === contatoAtivoId && m.destinatario_id === colab.id)
    );
  }, [dados.mensagens, colab.id, contatoAtivoId]);

  return (
    <div className="space-y-6">
      {/* Cabeçalho Institucional do Colaborador */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-6 shadow-xl relative overflow-hidden">
        <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-[#1D9E75]/15 blur-3xl pointer-events-none" />
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#085041] to-[#1D9E75] border-2 border-[#C8963C]/60 flex items-center justify-center text-xl font-extrabold text-[#f0cc82] shadow-lg shrink-0">
              {iniciais}
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl font-bold text-white">{colab.nome}</h2>
                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-[#C8963C]/20 text-[#f0cc82] border border-[#C8963C]/45">
                  <Shield className="w-3 h-3" />
                  {colab.perfil === 'ADMIN'
                    ? 'Coordenação'
                    : colab.perfil === 'SOLICITANTE'
                      ? 'Solicitante'
                      : 'Colaborador'}
                </span>
              </div>
              <p className="text-sm font-semibold text-emerald-300">{colab.cargo}</p>
              <p className="text-xs text-slate-300 flex items-center gap-1.5">
                <Building2 className="w-4 h-4 text-[#f0cc82] shrink-0" />
                <span>Núcleo de Regulação Assistencial - Pam Salgadinho Sede</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setModalSenha(true)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 cursor-pointer shrink-0"
          >
            <KeyRound className="w-3.5 h-3.5 text-[#f0cc82]" />
            Alterar Minha Senha
          </button>
        </div>
      </div>

      {/* Menu Horizontal do Portal */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {NAVEGACAO.map(({ id, label, Icon, badge }) => {
          const ativa = abaInterna === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setAbaInterna(id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold border whitespace-nowrap transition-all cursor-pointer ${
                ativa
                  ? 'bg-gradient-to-r from-[#085041] to-[#1D9E75] text-white border-[#1D9E75]/60 shadow-md'
                  : 'bg-slate-900/80 text-slate-300 border-slate-800 hover:border-slate-700'
              }`}
            >
              {Icon && <Icon className={`w-3.5 h-3.5 ${ativa ? 'text-[#f0cc82]' : 'text-[#1D9E75]'}`} />}
              <span>{label}</span>
              {badge > 0 && (
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-[#C8963C] text-slate-950">
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {carregando ? (
        <div className="p-10 text-center text-sm text-slate-400">
          Carregando demandas e informações do colaborador...
        </div>
      ) : (
        <>
          {/* ABA 1: CAIXA DE ENTRADA DE DEMANDAS (RECEBIDAS DA COORDENAÇÃO E OUTROS USUÁRIOS) */}
          {abaInterna === 'caixa_entrada' && (
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div>
                  <h3 className="text-base font-bold text-white">
                    Demandas Recebidas na Minha Caixa de Entrada
                  </h3>
                  <p className="text-xs text-slate-400">
                    Demandas direcionadas pela Coordenação ou abertas por usuários do sistema para você executar e responder.
                  </p>
                </div>
                {onIrParaAba && (
                  <button
                    type="button"
                    onClick={() => onIrParaAba('demandas')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300 hover:underline cursor-pointer"
                  >
                    Abrir Fluxo Completo <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {(dados.caixa_entrada || []).length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500 border border-dashed border-slate-800 rounded-xl">
                  Nenhuma demanda encaminhada para você no momento.
                </div>
              ) : (
                <div className="space-y-3">
                  {(dados.caixa_entrada || []).map((d) => (
                    <div
                      key={d.id}
                      className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-slate-800 text-[#f0cc82]">
                            {d.protocolo}
                          </span>
                          <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-indigo-500/15 text-indigo-200 border border-indigo-400/35">
                            {d.status}
                          </span>
                          {d.prioridade === 'URGENCIA' && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300">
                              URGÊNCIA
                            </span>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-400">
                          {formatarDataHoraBR(d.criado_em)}
                        </span>
                      </div>

                      <div>
                        <h4 className="text-sm font-bold text-white">{d.titulo}</h4>
                        {d.descricao && (
                          <p className="text-xs text-slate-300 mt-1">{d.descricao}</p>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-3 text-[11px] text-slate-400">
                        <span>
                          Enviado por: <strong className="text-slate-200">{d.solicitante_nome}</strong>
                        </span>
                        {d.responsavel_nome && (
                          <span>
                            Responsável: <strong className="text-emerald-300">{d.responsavel_nome}</strong>
                          </span>
                        )}
                      </div>

                      {d.parecer_coordenacao && (
                        <div className="p-2.5 rounded-xl bg-indigo-500/10 border border-indigo-400/30 text-xs text-indigo-200">
                          <strong>Despacho da Coordenação:</strong> {d.parecer_coordenacao}
                        </div>
                      )}

                      {d.detalhes_marcacao && (
                        <div className="p-2.5 rounded-xl bg-teal-500/10 border border-teal-500/30 text-xs text-teal-200">
                          <strong>Informação de Marcação:</strong> {d.detalhes_marcacao}
                        </div>
                      )}

                      {/* Ações diretas do colaborador na demanda recebida */}
                      {d.status !== 'CONCLUIDA' && usuarioLogado?.perfil !== 'SOLICITANTE' && (
                        <div className="pt-2 border-t border-slate-800/80 space-y-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            {d.status === 'ENCAMINHADA' && (
                              <button
                                type="button"
                                onClick={() => handleIniciarDemanda(d.id)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-purple-500/20 text-purple-200 border border-purple-400/40 text-xs font-semibold cursor-pointer"
                              >
                                <Play className="w-3.5 h-3.5" /> Iniciar Execução
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                setDemandaRespondendoId(
                                  demandaRespondendoId === d.id ? null : d.id
                                );
                                setTextoDevolutiva('');
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#085041] hover:bg-[#1D9E75] text-white text-xs font-semibold cursor-pointer"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              Responder / Marcar Demanda
                            </button>
                          </div>

                          {demandaRespondendoId === d.id && (
                            <div className="p-3 rounded-xl bg-slate-900 border border-[#1D9E75]/45 space-y-2">
                              <input
                                type="text"
                                value={textoDevolutiva}
                                onChange={(e) => setTextoDevolutiva(e.target.value)}
                                placeholder="Digite os detalhes da marcação ou parecer para devolver à Coordenação..."
                                className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white"
                              />
                              <div className="flex justify-end gap-2 flex-wrap">
                                <button
                                  type="button"
                                  onClick={() => setDemandaRespondendoId(null)}
                                  className="px-3 py-1.5 rounded-lg bg-slate-800 text-xs text-slate-300 cursor-pointer"
                                >
                                  Cancelar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleMarcarDemandaDireto(d.id)}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-semibold cursor-pointer"
                                >
                                  <CalendarCheck2 className="w-3.5 h-3.5" /> Registrar Marcado
                                </button>
                                <button
                                  type="button"
                                  disabled={!textoDevolutiva.trim()}
                                  onClick={() => handleDevolverDemandaDireto(d.id)}
                                  className="px-3 py-1.5 rounded-lg bg-[#1D9E75] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                                >
                                  Devolver à Coordenação
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ABA 2: MINHAS PENDÊNCIAS (TAREFAS PRIVADAS RECEBIDAS) */}
          {abaInterna === 'pendencias' && (
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-white">Minhas Pendências e Tarefas</h3>
                  <p className="text-xs text-slate-400">
                    Tarefas enviadas diretamente para você pela Coordenação.
                  </p>
                </div>
                {onIrParaAba && usuarioLogado?.perfil !== 'SOLICITANTE' && (
                  <button
                    type="button"
                    onClick={() => onIrParaAba('tarefas')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300 hover:underline cursor-pointer"
                  >
                    Ir para Tarefas <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {(dados.pendencias || []).length === 0 ? (
                <p className="text-xs text-slate-500">Nenhuma pendência atribuída a você.</p>
              ) : (
                <div className="space-y-3">
                  {(dados.pendencias || []).map((t) => (
                    <div
                      key={t.id}
                      className="p-4 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-3 flex-wrap">
                        <div>
                          <p
                            className={`text-sm font-bold ${
                              t.status === 'CONCLUIDA' ? 'line-through text-slate-500' : 'text-white'
                            }`}
                          >
                            {t.titulo}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            Enviada por: <strong className="text-slate-200">{t.coordenador_nome || 'Coordenação'}</strong>
                            {t.prazo_br ? ` • Prazo: ${t.prazo_br}` : ''} • Status: {t.status}
                          </p>
                        </div>
                        <span
                          className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                            t.prioridade === 'URGENCIA'
                              ? 'bg-rose-500/20 text-rose-300'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {t.prioridade}
                        </span>
                      </div>

                      {t.descricao && <p className="text-xs text-slate-300">{t.descricao}</p>}

                      {!isAdmin &&
                        ['ATRIBUIDA', 'RECEBIDA', 'EM_ANDAMENTO'].includes(t.status) && (
                          <div className="pt-2 border-t border-slate-800 space-y-2">
                            <div className="flex gap-2">
                              {t.status !== 'EM_ANDAMENTO' && (
                                <button
                                  type="button"
                                  onClick={() => handleIniciarTarefa(t.id)}
                                  className="px-3 py-1.5 rounded-lg bg-purple-500/20 text-purple-200 border border-purple-400/40 text-xs font-semibold cursor-pointer"
                                >
                                  Iniciar
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setTarefaRespondendoId(
                                    tarefaRespondendoId === t.id ? null : t.id
                                  );
                                  setParecerTarefa('');
                                }}
                                className="px-3 py-1.5 rounded-lg bg-[#085041] text-white text-xs font-semibold cursor-pointer"
                              >
                                Concluir e Devolver
                              </button>
                            </div>

                            {tarefaRespondendoId === t.id && (
                              <div className="flex gap-2">
                                <input
                                  type="text"
                                  value={parecerTarefa}
                                  onChange={(e) => setParecerTarefa(e.target.value)}
                                  placeholder="Descreva a resolução da tarefa..."
                                  className="flex-1 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleDevolverTarefa(t.id)}
                                  className="px-3 py-1.5 rounded-lg bg-[#1D9E75] text-white text-xs font-semibold cursor-pointer"
                                >
                                  Enviar
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ABA 3: COMUNICADOS */}
          {abaInterna === 'comunicados' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <h3 className="text-base font-bold text-white">Comunicados Oficiais do Setor</h3>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setExibirFormComunicado(!exibirFormComunicado)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#085041] hover:bg-[#1D9E75] text-white text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Novo Comunicado
                  </button>
                )}
              </div>

              {isAdmin && exibirFormComunicado && (
                <form
                  onSubmit={handlePublicarComunicado}
                  className="bg-slate-900/90 border border-[#1D9E75]/50 rounded-2xl p-4 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      required
                      value={novoComTitulo}
                      onChange={(e) => setNovoComTitulo(e.target.value)}
                      placeholder="Título do comunicado *"
                      className="sm:col-span-2 px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                    />
                    <select
                      value={novoComCat}
                      onChange={(e) => setNovoComCat(e.target.value)}
                      className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                    >
                      <option value="Coordenação">Coordenação</option>
                      <option value="Fluxo Clínico">Fluxo Clínico</option>
                      <option value="Escala / Plantão">Escala / Plantão</option>
                      <option value="Institucional">Institucional</option>
                    </select>
                  </div>
                  <textarea
                    rows={3}
                    required
                    value={novoComTexto}
                    onChange={(e) => setNovoComTexto(e.target.value)}
                    placeholder="Escreva a mensagem para toda a equipe do NRA..."
                    className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                  />
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setExibirFormComunicado(false)}
                      className="px-3 py-1.5 rounded-lg bg-slate-800 text-xs text-slate-300 cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-1.5 rounded-lg bg-[#1D9E75] text-white text-xs font-semibold cursor-pointer"
                    >
                      Publicar Comunicado
                    </button>
                  </div>
                </form>
              )}

              <div className="space-y-3">
                {(dados.comunicados || []).map((c) => (
                  <div
                    key={c.id}
                    onClick={() => handleLerComunicado(c)}
                    className={`p-4 rounded-2xl border transition-all cursor-pointer space-y-2 ${
                      c.lido
                        ? 'bg-slate-900/75 border-slate-800'
                        : 'bg-[#085041]/25 border-[#1D9E75]/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        {!c.lido && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#C8963C] text-slate-950">
                            <Bell className="w-3 h-3" /> NOVO
                          </span>
                        )}
                        <h4 className="text-sm font-bold text-white">{c.titulo}</h4>
                      </div>
                      <span className="text-[11px] text-slate-400">
                        {c.categoria} • {formatarDataHoraBR(c.criado_em)}
                      </span>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-300 whitespace-pre-line">
                      {c.conteudo}
                    </p>
                    <p className="text-[11px] text-slate-400">Publicado por: {c.autor_nome}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ABA 4: DOCUMENTOS */}
          {abaInterna === 'documentos' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 relative">
                  <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={buscaDoc}
                    onChange={(e) => setBuscaDoc(e.target.value)}
                    placeholder="Buscar documento ou protocolo..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
                  />
                </div>
                <select
                  value={catDoc}
                  onChange={(e) => setCatDoc(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white"
                >
                  <option value="Todas">Todas as categorias</option>
                  <option value="Protocolo">Protocolo</option>
                  <option value="Triagem">Triagem</option>
                  <option value="Normativa">Normativa</option>
                  <option value="Operacional">Operacional</option>
                </select>
              </div>

              <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-slate-800 bg-slate-950/70 text-[11px] uppercase text-slate-400">
                      <th className="py-3 px-4">Documento</th>
                      <th className="py-3 px-4">Categoria</th>
                      <th className="py-3 px-4">Data</th>
                      <th className="py-3 px-4 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {docsFiltrados.map((doc) => (
                      <tr key={doc.id} className="hover:bg-slate-800/40">
                        <td className="py-3 px-4 font-semibold text-white">{doc.nome}</td>
                        <td className="py-3 px-4">
                          <span className="px-2 py-0.5 rounded-full text-[11px] bg-[#085041]/50 text-emerald-300">
                            {doc.categoria}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-400">{doc.data}</td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => setDocSelecionado(doc)}
                            className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-sky-300 cursor-pointer"
                          >
                            Ver resumo
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {docSelecionado && (
                <div className="p-4 rounded-2xl bg-slate-900 border border-[#1D9E75]/50 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold text-[#f0cc82]">{docSelecionado.nome}</p>
                    <p className="text-xs text-slate-300 mt-1">{docSelecionado.resumo}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDocSelecionado(null)}
                    className="px-3 py-1 rounded-lg bg-slate-800 text-xs text-slate-300 cursor-pointer"
                  >
                    Fechar
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ABA 5: AGENDA E CALENDÁRIO */}
          {abaInterna === 'agenda' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      if (mesCal === 0) {
                        setMesCal(11);
                        setAnoCal(anoCal - 1);
                      } else {
                        setMesCal(mesCal - 1);
                      }
                    }}
                    className="p-2 rounded-lg bg-slate-800 text-slate-300 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <b className="text-sm text-white capitalize">{nomeMes}</b>
                  <button
                    type="button"
                    onClick={() => {
                      if (mesCal === 11) {
                        setMesCal(0);
                        setAnoCal(anoCal + 1);
                      } else {
                        setMesCal(mesCal + 1);
                      }
                    }}
                    className="p-2 rounded-lg bg-slate-800 text-slate-300 cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-7 gap-1 text-center text-xs">
                  {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((d, idx) => (
                    <div key={idx} className="py-1.5 font-bold text-slate-400">
                      {d}
                    </div>
                  ))}
                  {Array.from({ length: primeiroDiaSemana }).map((_, idx) => (
                    <div key={`vazio-${idx}`} />
                  ))}
                  {Array.from({ length: diasNoMes }).map((_, idx) => {
                    const dia = idx + 1;
                    const iso = `${anoCal}-${String(mesCal + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
                    const temEvento = (dados.agendas || []).some((ag) => ag.data_iso === iso);
                    const selecionado = iso === diaSelecionado;
                    return (
                      <button
                        key={iso}
                        type="button"
                        onClick={() => setDiaSelecionado(iso)}
                        className={`py-2 rounded-lg relative cursor-pointer ${
                          selecionado
                            ? 'bg-[#1D9E75] text-white font-bold'
                            : 'hover:bg-slate-800 text-slate-200'
                        }`}
                      >
                        {dia}
                        {temEvento && (
                          <span className="w-1.5 h-1.5 rounded-full bg-[#C8963C] absolute bottom-1 left-1/2 -translate-x-1/2" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-5 space-y-3">
                <h3 className="text-sm font-bold text-white">
                  Compromissos em {formatarDataBR(diaSelecionado)}
                </h3>
                {agendasDoDia.length === 0 ? (
                  <p className="text-xs text-slate-500">Sem agendas registradas nesta data.</p>
                ) : (
                  agendasDoDia.map((ag) => (
                    <div
                      key={ag.id}
                      className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 space-y-1"
                    >
                      <p className="text-sm font-bold text-white">{ag.profissional_nome}</p>
                      <p className="text-xs text-slate-300">
                        {ag.procedimento_nome || 'Atendimento Geral'} • {ag.hora_inicio}h
                      </p>
                      <p className="text-[11px] text-emerald-300">
                        {ag.local_atendimento} ({ag.ocupadas}/{ag.limite_vagas} vagas)
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* ABA 6: MENSAGENS INTERNAS */}
          {abaInterna === 'mensagens' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-4 bg-slate-900/80 border border-slate-800 rounded-2xl p-3 space-y-1">
                {(dados.equipe || []).map((u) => (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => handleSelecionarContato(u.id)}
                    className={`w-full p-3 rounded-xl text-left flex items-center justify-between gap-2 cursor-pointer ${
                      contatoAtivoId === u.id ? 'bg-slate-800 text-white' : 'hover:bg-slate-800/40 text-slate-300'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate">{u.nome}</p>
                      <p className="text-[11px] text-slate-400 truncate">{u.cargo}</p>
                    </div>
                    {u.nao_lidas > 0 && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#C8963C] text-slate-950">
                        {u.nao_lidas}
                      </span>
                    )}
                  </button>
                ))}
              </div>

              <div className="lg:col-span-8 bg-slate-900/80 border border-slate-800 rounded-2xl p-4 flex flex-col justify-between min-h-[320px]">
                {contatoAtivo ? (
                  <>
                    <div className="border-b border-slate-800 pb-2.5 mb-3">
                      <p className="text-sm font-bold text-white">{contatoAtivo.nome}</p>
                      <p className="text-[11px] text-slate-400">{contatoAtivo.cargo}</p>
                    </div>

                    <div className="flex-1 space-y-2 overflow-y-auto max-h-64 pr-1">
                      {conversaAtiva.length === 0 ? (
                        <p className="text-xs text-slate-500 text-center py-8">
                          Nenhuma mensagem trocada ainda. Inicie a conversa abaixo.
                        </p>
                      ) : (
                        conversaAtiva.map((m) => {
                          const minha = m.remetente_id === colab.id;
                          return (
                            <div
                              key={m.id}
                              className={`max-w-[78%] p-3 rounded-2xl text-xs ${
                                minha
                                  ? 'ml-auto bg-[#085041] text-white'
                                  : 'bg-slate-950 border border-slate-800 text-slate-200'
                              }`}
                            >
                              <p>{m.texto}</p>
                              <span className="block text-[10px] opacity-65 mt-1">
                                {formatarDataHoraBR(m.criado_em)}
                              </span>
                            </div>
                          );
                        })
                      )}
                    </div>

                    <form onSubmit={handleEnviarMensagem} className="flex gap-2 pt-3 mt-3 border-t border-slate-800">
                      <input
                        type="text"
                        value={textoChat}
                        onChange={(e) => setTextoChat(e.target.value)}
                        placeholder="Escreva uma mensagem interna..."
                        className="flex-1 px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-white"
                      />
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1D9E75] text-white text-xs font-semibold cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" /> Enviar
                      </button>
                    </form>
                  </>
                ) : (
                  <p className="text-xs text-slate-500 m-auto">Selecione um colaborador ao lado.</p>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* Modal Alterar Própria Senha */}
      {modalSenha && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setModalSenha(false)}
        >
          <form
            onSubmit={handleAlterarSenha}
            onClick={(e) => e.stopPropagation()}
            className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-sm p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#f0cc82]" />
              <h3 className="text-base font-bold text-white">Alterar Minha Senha</h3>
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">Senha atual *</label>
              <input
                type="password"
                required
                value={senhaAtual}
                onChange={(e) => setSenhaAtual(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">Nova senha *</label>
              <input
                type="password"
                required
                minLength={4}
                value={novaSenha}
                onChange={(e) => setNovaSenha(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalSenha(false)}
                className="px-4 py-2 rounded-xl bg-slate-800 text-xs text-slate-300 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#1D9E75] text-white text-xs font-semibold cursor-pointer"
              >
                Salvar Nova Senha
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}