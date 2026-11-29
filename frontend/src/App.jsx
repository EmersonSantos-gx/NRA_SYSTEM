import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, AlertTriangle } from 'lucide-react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import api from './services/api';

import Login from './pages/Login';
import Sidebar from './components/Layout/Sidebar';
import Header from './components/Layout/Header';
import Dashboard from './pages/Dashboard';
import FilaPacientes from './pages/FilaPacientes';
import NovoAcompanhamento from './pages/NovoAcompanhamento';
import Procedimentos from './pages/Procedimentos';
import Usuarios from './pages/Usuarios';
import Tarefas from './pages/Tarefas';
import Agenda from './pages/Agenda';
import Demandas from './pages/Demandas';
import MeuPerfil from './pages/MeuPerfil';

import PacienteDetalheModal from './components/modals/PacienteDetalheModal';
import TransicaoStatusModal from './components/modals/TransicaoStatusModal';
import UsuarioDetalheModal from './components/modals/UsuarioDetalheModal';

function RegulaSUSApp() {
  const { usuario, carregandoSessao, logout } = useAuth();

  const [abaAtiva, setAbaAtiva] = useState('dashboard');
  const [filtroFilaInicial, setFiltroFilaInicial] = useState('TODOS');
  const [menuMobileAberto, setMenuMobileAberto] = useState(false);

  // Dados carregados da API (PostgreSQL Neon)
  const [acompanhamentos, setAcompanhamentos] = useState([]);
  const [procedimentos, setProcedimentos] = useState([]);
  const [usuarios, setUsuarios] = useState([]);
  const [tarefas, setTarefas] = useState([]);
  const [agendas, setAgendas] = useState([]);
  const [demandas, setDemandas] = useState([]);
  const [carregandoDados, setCarregandoDados] = useState(false);

  // Modais
  const [pacienteDetalheId, setPacienteDetalheId] = useState(null);
  const [transicaoModal, setTransicaoModal] = useState(null);
  const [usuarioDetalheId, setUsuarioDetalheId] = useState(null);

  // Notificação Toast
  const [toast, setToast] = useState(null);

  const notificar = useCallback((mensagem, tipo = 'sucesso') => {
    setToast({ mensagem, tipo });
    setTimeout(() => {
      setToast((atual) => (atual?.mensagem === mensagem ? null : atual));
    }, 3800);
  }, []);

  useEffect(() => {
    if (usuario?.perfil === 'SOLICITANTE') {
      setAbaAtiva((atual) => (['demandas', 'perfil'].includes(atual) ? atual : 'demandas'));
    } else if (usuario) {
      setAbaAtiva((atual) => (atual === 'demandas' ? 'dashboard' : atual));
    }
  }, [usuario]);

  const carregarDados = useCallback(async () => {
    if (!usuario) return;
    setCarregandoDados(true);
    try {
      if (usuario.perfil === 'SOLICITANTE') {
        const demRes = await api.get('/demandas');
        setDemandas(demRes.data);
        return;
      }

      const [acompRes, procRes, tarRes, agRes, demRes] = await Promise.all([
        api.get('/acompanhamentos'),
        api.get('/procedimentos'),
        api.get('/tarefas'),
        api.get('/agendas'),
        api.get('/demandas')
      ]);

      setAcompanhamentos(acompRes.data);
      setProcedimentos(procRes.data);
      setTarefas(tarRes.data);
      setAgendas(agRes.data);
      setDemandas(demRes.data);

      const usrRes = await api.get('/usuarios');
      setUsuarios(usrRes.data);
    } catch (err) {
      if (err.response?.status !== 401 && err.response?.status !== 403) {
        notificar(
          err.mensagemAmigavel || err.response?.data?.erro || 'Erro ao sincronizar dados com o servidor.',
          'erro'
        );
      }
    } finally {
      setCarregandoDados(false);
    }
  }, [usuario, notificar]);

  useEffect(() => {
    carregarDados();
  }, [carregarDados]);

  if (carregandoSessao) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-300 flex items-center justify-center text-sm">
        Carregando sistema NRA...
      </div>
    );
  }

  if (!usuario) {
    return <Login />;
  }

  const isSolicitante = usuario.perfil === 'SOLICITANTE';

  async function handleAlternarAviso(id) {
    try {
      await api.patch(`/acompanhamentos/${id}/aviso`);
      await carregarDados();
      notificar('Confirmação de aviso atualizada.');
    } catch (err) {
      notificar(err.response?.data?.erro || 'Erro ao atualizar aviso.', 'erro');
    }
  }

  async function handleConfirmarComparecimento(id) {
    try {
      await api.patch(`/acompanhamentos/${id}/status`, {
        status_destino: 'REALIZADO'
      });
      await carregarDados();
      notificar('Comparecimento confirmado!');
    } catch (err) {
      notificar(err.response?.data?.erro || 'Erro ao confirmar comparecimento.', 'erro');
    }
  }

  async function handleVoltarParaNovo(id) {
    try {
      await api.patch(`/acompanhamentos/${id}/status`, {
        status_destino: 'NOVO'
      });
      await carregarDados();
      notificar('Paciente retornado para a fila inicial (Novo).');
    } catch (err) {
      notificar(err.response?.data?.erro || 'Erro ao retornar paciente para Novo.', 'erro');
    }
  }

  function handleIrParaFila(status = 'TODOS') {
    setFiltroFilaInicial(status);
    setAbaAtiva('fila');
  }

  const badgeTarefas =
    usuario.perfil === 'ADMIN'
      ? tarefas.filter((t) => t.status === 'DEVOLVIDA').length
      : tarefas.filter((t) => ['ATRIBUIDA', 'RECEBIDA', 'EM_ANDAMENTO'].includes(t.status)).length;

  const badgeDemandas = isSolicitante
    ? demandas.filter((d) => ['AGUARDANDO_MARCACAO', 'MARCADO'].includes(d.status)).length
    : usuario.perfil === 'ADMIN'
      ? demandas.filter((d) =>
          ['ENVIADA_COORDENACAO', 'RECEBIDA_COORDENACAO', 'DEVOLVIDA_COORDENACAO'].includes(d.status)
        ).length
      : demandas.filter(
          (d) =>
            d.responsavel_id === usuario.id &&
            ['ENCAMINHADA', 'EM_EXECUCAO', 'AGUARDANDO_MARCACAO'].includes(d.status)
        ).length;

  const pacienteSelecionado = acompanhamentos.find((a) => a.id === pacienteDetalheId) || null;
  const usuarioSelecionado = usuarios.find((u) => u.id === usuarioDetalheId) || null;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex">
      <Sidebar
        usuario={usuario}
        abaAtiva={abaAtiva}
        setAbaAtiva={(novaAba) => {
          if (novaAba === 'fila') setFiltroFilaInicial('TODOS');
          setAbaAtiva(novaAba);
        }}
        badgeTarefas={badgeTarefas}
        badgeDemandas={badgeDemandas}
        menuMobileAberto={menuMobileAberto}
        setMenuMobileAberto={setMenuMobileAberto}
        onLogout={logout}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <Header
          abaAtiva={abaAtiva}
          usuario={usuario}
          onAbrirMenu={() => setMenuMobileAberto(true)}
        />

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {carregandoDados && acompanhamentos.length === 0 && demandas.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-400">
              Sincronizando dados com o banco Neon...
            </div>
          ) : (
            <>
              {abaAtiva === 'perfil' && (
                <MeuPerfil
                  usuarioLogado={usuario}
                  onIrParaAba={(destino) => setAbaAtiva(destino)}
                  onRecarregarSistema={carregarDados}
                  onNotificar={notificar}
                />
              )}

              {!isSolicitante && abaAtiva === 'dashboard' && (
                <Dashboard
                  acompanhamentos={acompanhamentos}
                  procedimentos={procedimentos}
                  onIrParaFila={handleIrParaFila}
                  onVerDetalhes={(id) => setPacienteDetalheId(id)}
                  onReagendar={(id) => setTransicaoModal({ id, statusDestino: 'MARCADO' })}
                />
              )}

              {!isSolicitante && abaAtiva === 'fila' && (
                <FilaPacientes
                  acompanhamentos={acompanhamentos}
                  procedimentos={procedimentos}
                  filtroStatusInicial={filtroFilaInicial}
                  onNovoAcompanhamento={() => setAbaAtiva('novo')}
                  onVerDetalhes={(id) => setPacienteDetalheId(id)}
                  onAlternarAviso={handleAlternarAviso}
                  onConfirmarComparecimento={handleConfirmarComparecimento}
                  onVoltarParaNovo={handleVoltarParaNovo}
                  onIniciarTransicao={(id, statusDestino) =>
                    setTransicaoModal({ id, statusDestino })
                  }
                  onNotificar={notificar}
                />
              )}

              {!isSolicitante && abaAtiva === 'agenda' && (
                <Agenda
                  agendas={agendas}
                  procedimentos={procedimentos}
                  acompanhamentos={acompanhamentos}
                  usuarioLogado={usuario}
                  onRecarregar={carregarDados}
                  onNotificar={notificar}
                />
              )}

              {abaAtiva === 'demandas' && (
                <Demandas
                  demandas={demandas}
                  usuarios={usuarios}
                  acompanhamentos={acompanhamentos}
                  usuarioLogado={usuario}
                  onRecarregar={carregarDados}
                  onVerPaciente={isSolicitante ? null : (id) => setPacienteDetalheId(id)}
                  onNotificar={notificar}
                />
              )}

              {!isSolicitante && abaAtiva === 'tarefas' && (
                <Tarefas
                  tarefas={tarefas}
                  usuarios={usuarios}
                  usuarioLogado={usuario}
                  onRecarregar={carregarDados}
                  onNotificar={notificar}
                />
              )}

              {!isSolicitante && abaAtiva === 'novo' && (
                <NovoAcompanhamento
                  procedimentos={procedimentos}
                  onSucesso={async () => {
                    await carregarDados();
                    setAbaAtiva('fila');
                  }}
                  onCancelar={() => setAbaAtiva('fila')}
                  onNotificar={notificar}
                />
              )}

              {!isSolicitante && abaAtiva === 'procedimentos' && (
                <Procedimentos
                  procedimentos={procedimentos}
                  onRecarregar={carregarDados}
                  onNotificar={notificar}
                />
              )}

              {!isSolicitante && abaAtiva === 'usuarios' && usuario.perfil === 'ADMIN' && (
                <Usuarios
                  usuarios={usuarios}
                  usuarioLogado={usuario}
                  onRecarregar={carregarDados}
                  onVerDetalhes={(id) => setUsuarioDetalheId(id)}
                  onNotificar={notificar}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Modais */}
      {!isSolicitante && pacienteSelecionado && (
        <PacienteDetalheModal
          paciente={pacienteSelecionado}
          onFechar={() => setPacienteDetalheId(null)}
          onAtualizar={carregarDados}
          onNotificar={notificar}
          onVoltarParaNovo={async () => {
            await handleVoltarParaNovo(pacienteSelecionado.id);
            setPacienteDetalheId(null);
          }}
          onIniciarTransicao={(statusDestino) => {
            const id = pacienteSelecionado.id;
            setPacienteDetalheId(null);
            setTransicaoModal({ id, statusDestino });
          }}
        />
      )}

      {!isSolicitante && transicaoModal && (
        <TransicaoStatusModal
          acompanhamentoId={transicaoModal.id}
          statusDestino={transicaoModal.statusDestino}
          onFechar={() => setTransicaoModal(null)}
          onConcluir={async () => {
            setTransicaoModal(null);
            await carregarDados();
          }}
          onNotificar={notificar}
        />
      )}

      {!isSolicitante && usuarioSelecionado && (
        <UsuarioDetalheModal
          usuario={usuarioSelecionado}
          onFechar={() => setUsuarioDetalheId(null)}
        />
      )}

      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl shadow-2xl border text-xs font-semibold flex items-center gap-2.5 ${
            toast.tipo === 'erro'
              ? 'bg-rose-950/95 border-rose-500/50 text-rose-100'
              : 'bg-slate-900/95 border-[#1D9E75]/60 text-emerald-100'
          }`}
        >
          {toast.tipo === 'erro' ? (
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-[#1D9E75] shrink-0" />
          )}
          {toast.mensagem}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <RegulaSUSApp />
    </AuthProvider>
  );
}