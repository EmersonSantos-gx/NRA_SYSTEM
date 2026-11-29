const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { autenticar, apenasAdmin } = require('../middlewares/authMiddleware');

const router = express.Router();
router.use(autenticar);

// GET /api/portal/resumo — Carrega todos os dados reais do colaborador conectado
router.get('/resumo', async (req, res) => {
  try {
    const userId = req.usuario.id;
    const isAdmin = req.usuario.perfil === 'ADMIN';

    // 1. Comunicados + status de leitura do usuário atual
    const comRes = await db.query(
      `SELECT
         c.id, c.titulo, c.categoria, c.conteudo, c.autor_nome, c.criado_em,
         EXISTS (
           SELECT 1 FROM portal_comunicados_lidos l
           WHERE l.comunicado_id = c.id AND l.usuario_id = $1
         ) AS lido
       FROM portal_comunicados c
       ORDER BY c.criado_em DESC
       LIMIT 30`,
      [userId]
    );

    // 2. Caixa de Entrada (Demandas vinculadas ao usuário)
    const demandasRes = await db.query(
      `SELECT
         d.id, d.protocolo, d.titulo, d.descricao, d.prioridade, d.status,
         d.parecer_coordenacao, d.detalhes_marcacao, d.criado_em,
         sol.nome AS solicitante_nome,
         resp.nome AS responsavel_nome
       FROM demandas_fluxo d
       JOIN usuarios sol ON sol.id = d.solicitante_id
       LEFT JOIN usuarios resp ON resp.id = d.responsavel_id
       WHERE ${isAdmin ? '1=1' : '(d.responsavel_id = $1 OR d.solicitante_id = $1)'}
       ORDER BY d.criado_em DESC
       LIMIT 25`,
      isAdmin ? [] : [userId]
    );

    // 3. Minhas Pendências (Tarefas atribuídas + pacientes pendentes)
    const tarefasRes = await db.query(
      `SELECT
         t.id, t.titulo, t.descricao, t.prioridade, t.status,
         TO_CHAR(t.prazo, 'DD/MM/YYYY') AS prazo_br,
         coord.nome AS coordenador_nome
       FROM tarefas t
       LEFT JOIN usuarios coord ON coord.id = t.coordenador_id
       WHERE ${isAdmin ? 't.coordenador_id = $1' : 't.colaborador_id = $1'}
       ORDER BY t.criado_em DESC
       LIMIT 25`,
      [userId]
    );

    // 4. Agenda e Calendário (Próximas agendas do NRA)
    const agendasRes = await db.query(
      `SELECT
         ag.id, ag.profissional_nome,
         TO_CHAR(ag.data_atendimento, 'YYYY-MM-DD') AS data_iso,
         TO_CHAR(ag.data_atendimento, 'DD/MM/YYYY') AS data_br,
         ag.hora_inicio, ag.local_atendimento, ag.limite_vagas,
         pr.nome AS procedimento_nome,
         (SELECT COUNT(*)::int FROM agenda_pacientes ap WHERE ap.agenda_id = ag.id) AS ocupadas
       FROM agendas ag
       LEFT JOIN procedimentos pr ON pr.id = ag.procedimento_id
       ORDER BY ag.data_atendimento ASC, ag.hora_inicio ASC
       LIMIT 30`
    );

    // 5. Equipe ativa para mensagens internas + histórico de mensagens do usuário
    const equipeRes = await db.query(
      `SELECT
         u.id, u.nome, u.cargo, u.perfil,
         (
           SELECT COUNT(*)::int FROM portal_mensagens m
           WHERE m.remetente_id = u.id AND m.destinatario_id = $1 AND m.lida = FALSE
         ) AS nao_lidas
       FROM usuarios u
       WHERE u.ativo = TRUE AND u.id <> $1
       ORDER BY u.nome ASC`,
      [userId]
    );

    const msgsRes = await db.query(
      `SELECT id, remetente_id, destinatario_id, texto, lida, criado_em
       FROM portal_mensagens
       WHERE remetente_id = $1 OR destinatario_id = $1
       ORDER BY criado_em ASC
       LIMIT 200`,
      [userId]
    );

    return res.json({
      colaborador: {
        id: req.usuario.id,
        nome: req.usuario.nome,
        cargo: req.usuario.cargo,
        perfil: req.usuario.perfil,
        email: req.usuario.email,
        unidade: 'Núcleo de Regulação Assistencial - Pam Salgadinho Sede'
      },
      comunicados: comRes.rows,
      caixa_entrada: demandasRes.rows,
      pendencias: tarefasRes.rows,
      agendas: agendasRes.rows,
      equipe: equipeRes.rows,
      mensagens: msgsRes.rows
    });
  } catch (err) {
    console.error('Erro ao carregar portal do colaborador:', err);
    return res.status(500).json({ erro: 'Erro ao carregar dados do Portal do Colaborador.' });
  }
});

// POST /api/portal/comunicados — Coordenação publica novo comunicado
router.post('/comunicados', apenasAdmin, async (req, res) => {
  try {
    const { titulo, categoria, conteudo } = req.body;
    if (!titulo?.trim() || !conteudo?.trim()) {
      return res.status(400).json({ erro: 'Título e conteúdo do comunicado são obrigatórios.' });
    }

    const { rows } = await db.query(
      `INSERT INTO portal_comunicados (titulo, categoria, conteudo, autor_id, autor_nome)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING *`,
      [
        titulo.trim(),
        categoria?.trim() || 'Coordenação',
        conteudo.trim(),
        req.usuario.id,
        req.usuario.nome
      ]
    );

    return res.status(201).json(rows[0]);
  } catch (err) {
    console.error('Erro ao publicar comunicado:', err);
    return res.status(500).json({ erro: 'Erro ao publicar comunicado.' });
  }
});

// POST /api/portal/comunicados/:id/ler — Marca comunicado como lido
router.post('/comunicados/:id/ler', async (req, res) => {
  try {
    await db.query(
      `INSERT INTO portal_comunicados_lidos (comunicado_id, usuario_id)
       VALUES ($1, $2)
       ON CONFLICT DO NOTHING`,
      [req.params.id, req.usuario.id]
    );
    return res.json({ ok: true });
  } catch (err) {
    console.error('Erro ao marcar comunicado lido:', err);
    return res.status(500).json({ erro: 'Erro ao atualizar leitura.' });
  }
});

// POST /api/portal/mensagens — Envia mensagem interna para outro colaborador
router.post('/mensagens', async (req, res) => {
  try {
    const { destinatario_id, texto } = req.body;
    if (!destinatario_id || !texto?.trim()) {
      return res.status(400).json({ erro: 'Destinatário e mensagem são obrigatórios.' });
    }

    const { rows } = await db.query(
      `INSERT INTO portal_mensagens (remetente_id, destinatario_id, texto)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [req.usuario.id, destinatario_id, texto.trim()]
    );

    return res.status(201).json(rows[0]);
  } catch (err) {
    console.error('Erro ao enviar mensagem interna:', err);
    return res.status(500).json({ erro: 'Erro ao enviar mensagem interna.' });
  }
});

// PATCH /api/portal/mensagens/:remetenteId/ler — Marca conversa como lida
router.patch('/mensagens/:remetenteId/ler', async (req, res) => {
  try {
    await db.query(
      `UPDATE portal_mensagens
       SET lida = TRUE
       WHERE remetente_id = $1 AND destinatario_id = $2 AND lida = FALSE`,
      [req.params.remetenteId, req.usuario.id]
    );
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ erro: 'Erro ao atualizar leitura das mensagens.' });
  }
});

// PATCH /api/portal/senha — Colaborador altera a própria senha
router.patch('/senha', async (req, res) => {
  try {
    const { senha_atual, nova_senha } = req.body;
    if (!senha_atual || !nova_senha || nova_senha.length < 4) {
      return res.status(400).json({ erro: 'Informe a senha atual e a nova senha (mín. 4 caracteres).' });
    }

    const userRes = await db.query('SELECT senha_hash FROM usuarios WHERE id = $1', [req.usuario.id]);
    const confere = await bcrypt.compare(senha_atual, userRes.rows[0].senha_hash);
    if (!confere) {
      return res.status(401).json({ erro: 'Senha atual incorreta.' });
    }

    const novoHash = await bcrypt.hash(nova_senha, 10);
    await db.query('UPDATE usuarios SET senha_hash = $1 WHERE id = $2', [novoHash, req.usuario.id]);

    return res.json({ mensagem: 'Sua senha foi alterada com sucesso.' });
  } catch (err) {
    console.error('Erro ao trocar própria senha:', err);
    return res.status(500).json({ erro: 'Erro ao atualizar sua senha.' });
  }
});

module.exports = router;