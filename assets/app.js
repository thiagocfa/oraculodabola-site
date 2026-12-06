/* Oráculo da Bola Web — Comportamento fiel ao App Android */
(function () {
  const API_BASE = window.ORACULO_API_BASE || 'https://thiagocfa-meu-app-futebol.hf.space/api';

  const STATS_REMOVIDAS = new Set([
    'Chutes Fora do Gol', 'Gols Evitados',
    'Dias Desde Último Jogo', 'Gols Esperados (xG)',
    'Pontos (Atual)', 'Posição (Atual)',
    'H2H Gols Médio', 'H2H % Vitória', 'Momentum (Pontos)', 'Elo',
    'Distância Percorrida', 'Dias Ult Jogo', 'Entradas Terço Final', 'Erros (Gol)',
    'Faltas Terço Final', 'Grandes Chances', 'Grandes Chances Criadas',
    'Grandes Chances Perdidas', 'Grandes Defesas', 'Recuperação de Bola',
    'Socos (Goleiro)', 'Sprints'
  ]);

  function escHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function normSpaces(s) {
    return (s || '').trim().replace(/\s+/g, ' ');
  }

  function cleanTeamName(n) {
    const s = String(n || '');
    return s.includes(' (') ? s.split(' (')[0].trim() : s.trim();
  }

  function fmtGoal(v) {
    const n = Number(v);
    return Number.isFinite(n) ? n.toFixed(2) : '0.00';
  }

  function fmtPct0(v) {
    const n = Number(v);
    return Number.isFinite(n) ? (n * 100).toFixed(0) + '%' : '0%';
  }

  function fmtPct1(v) {
    const n = Number(v);
    return Number.isFinite(n) ? (n * 100).toFixed(1) + '%' : '0.0%';
  }

  function fmtStatValue(value, isPercent) {
    if (value == null || value === '') return '-';
    const n = Number(value);
    if (!Number.isFinite(n)) return '-';
    if (isPercent) return n.toFixed(1) + '%';
    let s = n.toFixed(2);
    if (s.endsWith('.00')) return String(Math.trunc(n));
    if (s.endsWith('0')) return s.slice(0, -1);
    return s;
  }

  function fmtDateShort(raw) {
    if (!raw) return '';
    const s = String(raw).trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(s)) {
      const p = s.slice(0, 10).split('-');
      return `${p[2]}/${p[1]}/${p[0].slice(2)}`;
    }
    if (s.includes('/') && s.length >= 10) {
      const p = s.split('/');
      if (p.length === 3) return `${p[0]}/${p[1]}/${p[2].slice(-2)}`;
    }
    return s.slice(0, 10);
  }

  // =========================================================================
  // RENDERIZADOR IDÊNTICO AO PredictionResultScreen DO APP ANDROID
  // =========================================================================
  function buildPredictionResultHtml(res, nomeCasaRaw, nomeForaRaw, campoNeutroReq) {
    const nomeCasa = cleanTeamName(nomeCasaRaw || 'Time da Casa');
    const nomeFora = cleanTeamName(nomeForaRaw || 'Time Visitante');
    const isNeutro = Boolean(campoNeutroReq || res.campo_neutro);
    const labelA = isNeutro ? nomeCasa : 'Casa';
    const labelB = isNeutro ? nomeFora : 'Fora';

    let html = `
      <div class="result-teams">
        <h2>${escHtml(nomeCasa)}</h2>
        <div class="vs-x">X</div>
        <h2>${escHtml(nomeFora)}</h2>
        ${isNeutro ? '<div class="neutral-badge">🏟️ Campo Neutro (Sem Mandante)</div>' : ''}
      </div>

      <div class="card">
        <div class="prob-title">Probabilidades</div>
        <div class="prob-row">
          <div>
            <div class="prob-col-label">${escHtml(isNeutro ? 'Vitória ' + labelA : 'Vitória Time Casa')}</div>
            <span class="prob-chip chip-home">${fmtPct1(res.prob_casa)}</span>
          </div>
          <div>
            <div class="prob-col-label">Empate</div>
            <span class="prob-chip chip-draw">${fmtPct1(res.prob_empate)}</span>
          </div>
          <div>
            <div class="prob-col-label">${escHtml(isNeutro ? 'Vitória ' + labelB : 'Vitória Time Fora')}</div>
            <span class="prob-chip chip-away">${fmtPct1(res.prob_fora)}</span>
          </div>
        </div>

        <hr class="divider" />

        <div class="prob-title" style="font-size:0.9rem;">Expectativa de Gols</div>
        <div class="exp-row">
          <div>
            <div class="exp-team-lbl">${escHtml(labelA)}</div>
            <div class="exp-val exp-val-purple">${fmtGoal(res.exp_gols_casa)}</div>
            <div class="exp-sub">gols (xG)</div>
            <div class="marcar-pill">Marcar: ${fmtPct0(res.prob_marcar_casa)}</div>
          </div>
          <div class="exp-mid">x</div>
          <div>
            <div class="exp-team-lbl">${escHtml(labelB)}</div>
            <div class="exp-val exp-val-blue">${fmtGoal(res.exp_gols_fora)}</div>
            <div class="exp-sub">gols (xG)</div>
            <div class="marcar-pill">Marcar: ${fmtPct0(res.prob_marcar_fora)}</div>
          </div>
        </div>
      </div>
    `;

    const totalCantos = Number(res.total_corners_esperado || 0);
    if (totalCantos > 0.1) {
      html += `
        <div class="card">
          <div class="prob-title" style="font-size:0.9rem;">Expectativa de Escanteios</div>
          <div class="exp-row">
            <div>
              <div class="exp-team-lbl">${escHtml(labelA)}</div>
              <div class="exp-val exp-val-orange">${fmtGoal(res.exp_corners_casa)}</div>
            </div>
            <div class="exp-mid">Total: ${fmtGoal(totalCantos)}</div>
            <div>
              <div class="exp-team-lbl">${escHtml(labelB)}</div>
              <div class="exp-val exp-val-orange">${fmtGoal(res.exp_corners_fora)}</div>
            </div>
          </div>
        </div>
      `;
    }

    const totalFin = Number(res.total_finalizacoes_esperado || 0);
    if (totalFin > 0.1) {
      html += `
        <div class="card">
          <div class="prob-title" style="font-size:0.9rem;">Expectativa de Finalizações</div>
          <div class="exp-row">
            <div>
              <div class="exp-team-lbl">${escHtml(labelA)}</div>
              <div class="exp-val exp-val-red">${fmtGoal(res.exp_finalizacoes_casa)}</div>
            </div>
            <div class="exp-mid">Total: ${fmtGoal(totalFin)}</div>
            <div>
              <div class="exp-team-lbl">${escHtml(labelB)}</div>
              <div class="exp-val exp-val-red">${fmtGoal(res.exp_finalizacoes_fora)}</div>
            </div>
          </div>
        </div>
      `;
    }

    const totalPas = Number(res.total_passes_esperado || 0);
    if (totalPas > 0.1) {
      html += `
        <div class="card">
          <div class="prob-title" style="font-size:0.9rem;">Expectativa de Passes</div>
          <div class="exp-row">
            <div>
              <div class="exp-team-lbl">${escHtml(labelA)}</div>
              <div class="exp-val exp-val-grey">${fmtGoal(res.exp_passes_casa)}</div>
            </div>
            <div class="exp-mid">Total: ${fmtGoal(totalPas)}</div>
            <div>
              <div class="exp-team-lbl">${escHtml(labelB)}</div>
              <div class="exp-val exp-val-grey">${fmtGoal(res.exp_passes_fora)}</div>
            </div>
          </div>
        </div>
      `;
    }

    // Tabela de Médias (exatamente igual ao App)
    const mediasOrig = Array.isArray(res.medias) ? res.medias : [];
    const mediasFilt = mediasOrig
      .filter(s => {
        const nm = String(s.stat || '');
        return !STATS_REMOVIDAS.has(nm) && !nm.startsWith('H2H');
      })
      .sort((a, b) => String(a.stat || '').localeCompare(String(b.stat || '')));

    if (mediasFilt.length) {
      const nJogos = Number(res.num_jogos_historico || 5);
      html += `
        <hr class="divider" />
        <div class="section-center-title">Estatísticas Médias por Jogo</div>
        <div class="section-center-sub">(últimos ${nJogos} jogos)</div>
        <table class="medias-table">
          <thead>
            <tr>
              <th>${escHtml(nomeCasa)}</th>
              <th></th>
              <th>${escHtml(nomeFora)}</th>
            </tr>
          </thead>
          <tbody>
            ${mediasFilt.map(s => `
              <tr>
                <td>${escHtml(fmtStatValue(s.casa, s.is_percent === true))}</td>
                <td class="stat-col">${escHtml(s.stat)}</td>
                <td>${escHtml(fmtStatValue(s.fora, s.is_percent === true))}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;
    }

    function renderHistorico(titulo, lista, mainTeam) {
      if (!Array.isArray(lista) || !lista.length) return '';
      const rows = lista.map(item => {
        if (typeof item !== 'object' || !item) {
          return `<div class="hist-row">${escHtml(item)}</div>`;
        }
        const dt = fmtDateShort(item.data);
        const adv = String(item.adversario || '');
        const local = String(item.local || '');
        const resLet = String(item.resultado || '');
        let placar = String(item.placar || '');
        let mand = '', visit = '';
        if (local === 'C') {
          mand = mainTeam;
          visit = adv;
        } else {
          mand = adv;
          visit = mainTeam;
          if (placar.includes('-')) {
            const p = placar.split('-');
            if (p.length === 2) placar = `${p[1]}-${p[0]}`;
          }
        }
        return `
          <div class="hist-row">
            <span class="hist-date">${escHtml(dt)}</span>
            <span class="hist-home" style="font-weight:${local === 'C' ? '700' : '400'}">${escHtml(mand)}</span>
            <span class="hist-score">${escHtml(placar)}</span>
            <span class="hist-away" style="font-weight:${local === 'F' ? '700' : '400'}">${escHtml(visit)}</span>
            <span class="hist-res res-${escHtml(resLet)}">${escHtml(resLet)}</span>
          </div>
        `;
      }).join('');

      return `
        <div class="hist-block">
          <div class="prob-title" style="margin-bottom:6px;">${escHtml(titulo)}</div>
          ${rows}
        </div>
      `;
    }

    const hcHtml = renderHistorico('Histórico ' + nomeCasa, res.historico_casa, nomeCasa);
    const hfHtml = renderHistorico('Histórico ' + nomeFora, res.historico_fora, nomeFora);
    if (hcHtml || hfHtml) {
      html += '<hr class="divider" />' + hcHtml + hfHtml;
    }

    return html;
  }

  // Abre a tela cheia "Probabilidade da Partida" (overlay estilo push do Flutter)
  let probReqSeq = 0;

  function buildNeutralToggleHtml(checked, disabled) {
    return `
      <label class="neutral-toggle-bar ${checked ? 'checked' : ''}">
        <input type="checkbox" id="probToggleCampoNeutro" ${checked ? 'checked' : ''} ${disabled ? 'disabled' : ''} />
        <div>
          <div style="font-weight:700;line-height:1.25;">🏟️ Jogo sem mandante (campo neutro)</div>
          <div style="font-size:0.75rem;color:var(--muted);">
            ${checked ? 'Simulação espelhada ativa (sem fator casa).' : 'Marque para recalcular sem vantagem do time mandante.'}
          </div>
        </div>
      </label>
    `;
  }

  async function abrirTelaProbabilidade(payload, nomeCasa, nomeFora) {
    const ov = document.getElementById('probOverlay');
    const body = document.getElementById('probOverlayBody');
    if (!ov || !body) return;

    const mySeq = ++probReqSeq;
    const isNeutroReq = Boolean(payload && payload.campo_neutro);
    const podeAlternarNeutro = Boolean(payload && payload.id_casa && payload.id_fora);

    ov.classList.add('open');
    document.body.style.overflow = 'hidden';
    body.innerHTML =
      (podeAlternarNeutro ? buildNeutralToggleHtml(isNeutroReq, true) : '') +
      '<div class="loader-wrap"><div class="loader"></div><p style="margin-top:12px;">' +
      (isNeutroReq ? 'Calculando probabilidades (campo neutro)...' : 'Calculando probabilidades...') +
      '</p></div>';

    function bindNeutralToggle() {
      const chk = document.getElementById('probToggleCampoNeutro');
      if (!chk || !podeAlternarNeutro) return;
      chk.addEventListener('change', () => {
        const nextPayload = Object.assign({}, payload, { campo_neutro: chk.checked });
        abrirTelaProbabilidade(nextPayload, nomeCasa, nomeFora);
      });
    }

    try {
      const resp = await fetch(API_BASE + '/prever', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await resp.json();
      if (mySeq !== probReqSeq) return;
      if (!resp.ok || data.erro) {
        body.innerHTML =
          (podeAlternarNeutro ? buildNeutralToggleHtml(isNeutroReq, false) : '') +
          `<div class="card" style="text-align:center;padding:24px;">
            <p style="color:#C62828;margin-bottom:14px;">${escHtml(data.erro || ('Erro na API: ' + resp.status))}</p>
            <button type="button" class="app-btn" id="btnRetryProb" style="max-width:240px;margin:0 auto;">Tentar Novamente</button>
          </div>`;
        bindNeutralToggle();
        const retry = document.getElementById('btnRetryProb');
        if (retry) retry.addEventListener('click', () => abrirTelaProbabilidade(payload, nomeCasa, nomeFora));
        return;
      }
      const isNeutroFinal = Boolean(isNeutroReq || data.campo_neutro);
      body.innerHTML =
        (podeAlternarNeutro ? buildNeutralToggleHtml(isNeutroFinal, false) : '') +
        buildPredictionResultHtml(data, nomeCasa, nomeFora, isNeutroFinal);
      bindNeutralToggle();
    } catch (err) {
      if (mySeq !== probReqSeq) return;
      body.innerHTML =
        (podeAlternarNeutro ? buildNeutralToggleHtml(isNeutroReq, false) : '') +
        `<div class="card" style="text-align:center;padding:24px;">
          <p style="color:#C62828;margin-bottom:14px;">Erro de conexão com o servidor. O servidor pode estar iniciando — tente novamente em alguns segundos.</p>
          <button type="button" class="app-btn" id="btnRetryProb" style="max-width:240px;margin:0 auto;">Tentar Novamente</button>
        </div>`;
      bindNeutralToggle();
      const retry = document.getElementById('btnRetryProb');
      if (retry) retry.addEventListener('click', () => abrirTelaProbabilidade(payload, nomeCasa, nomeFora));
    }
  }

  function fecharOverlay(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove('open');
    if (!document.querySelector('.screen-overlay.open')) {
      document.body.style.overflow = '';
    }
  }

  document.querySelectorAll('[data-close-overlay]').forEach(btn => {
    btn.addEventListener('click', () => fecharOverlay(btn.getAttribute('data-close-overlay')));
  });

  // =========================================================================
  // 1. PÁGINA DE AGENDA DA LIGA (PredictionAgendaScreen + LeagueTeamPickerScreen)
  // =========================================================================
  const agendaRoot = document.getElementById('agendaPageApp');
  if (agendaRoot) {
    const ligaId = Number(agendaRoot.dataset.ligaId);
    const isCampoNeutroLiga = agendaRoot.dataset.campoNeutro === '1';

    function bindAgendaClicks() {
      agendaRoot.querySelectorAll('.agenda-item').forEach(btn => {
        btn.addEventListener('click', () => {
          const payload = {
            modelo: btn.dataset.modelo || 'Agenda Automática',
            id_casa: Number(btn.dataset.idCasa),
            id_fora: Number(btn.dataset.idFora),
            game_date: btn.dataset.dataJogo,
          };
          if (isCampoNeutroLiga) payload.campo_neutro = true;
          abrirTelaProbabilidade(payload, btn.dataset.nomeCasa, btn.dataset.nomeFora);
        });
      });
    }
    bindAgendaClicks();

    // Botão "Simular Partida (Manual)" — idêntico ao LeagueTeamPickerScreen
    const btnOpenManual = document.getElementById('btnAbrirSimulacaoManual');
    const manualOverlay = document.getElementById('manualSimOverlay');
    const selHome = document.getElementById('manualTimeCasa');
    const selAway = document.getElementById('manualTimeFora');
    const chkNeutro = document.getElementById('manualCampoNeutro');
    const formManual = document.getElementById('manualSimForm');
    let timesCarregados = false;

    async function carregarTimesLiga() {
      if (timesCarregados || !selHome || !selAway) return;
      try {
        const r = await fetch(`${API_BASE}/times/${ligaId}/0`);
        const times = await r.json();
        if (Array.isArray(times) && times.length > 0) {
          const opts = '<option value="">Selecione...</option>' +
            times.map(t => `<option value="${escHtml(t.id)}">${escHtml(t.nome)}</option>`).join('');
          selHome.innerHTML = opts;
          selAway.innerHTML = opts;
          timesCarregados = true;
        }
      } catch (_) {}
    }

    if (btnOpenManual && manualOverlay) {
      btnOpenManual.addEventListener('click', () => {
        manualOverlay.classList.add('open');
        document.body.style.overflow = 'hidden';
        carregarTimesLiga();
      });
    }

    if (formManual) {
      formManual.addEventListener('submit', (e) => {
        e.preventDefault();
        const idC = selHome.value;
        const idF = selAway.value;
        if (!idC || !idF) { alert('Selecione os dois times para continuar.'); return; }
        if (idC === idF) { alert('Por favor, selecione times diferentes.'); return; }
        const nomeC = selHome.options[selHome.selectedIndex].text;
        const nomeF = selAway.options[selAway.selectedIndex].text;
        const hoje = new Date().toISOString().slice(0, 10);
        const neutro = chkNeutro ? chkNeutro.checked : isCampoNeutroLiga;
        abrirTelaProbabilidade({
          modelo: 'Auto',
          id_casa: Number(idC),
          id_fora: Number(idF),
          game_date: hoje,
          campo_neutro: neutro
        }, nomeC, nomeF);
      });
    }
  }

  // =========================================================================
  // 2. FAÇA DO SEU JEITO (ValeTudoHybridScreen + TeamSearchScreen)
  // =========================================================================
  const vtRoot = document.getElementById('valeTudoApp');
  if (vtRoot) {
    let timeCasa = null;
    let timeFora = null;
    let pickingSlot = 'casa';

    const chkNeutro = document.getElementById('vtCampoNeutro');
    const neutralCard = document.getElementById('vtNeutralCard');
    const cardCasa = document.getElementById('vtCardCasa');
    const cardFora = document.getElementById('vtCardFora');
    const lblCasa = document.getElementById('vtLabelCasa');
    const lblFora = document.getElementById('vtLabelFora');
    const bodyCasa = document.getElementById('vtBodyCasa');
    const bodyFora = document.getElementById('vtBodyFora');
    const dataInput = document.getElementById('vtData');
    const btnVerProb = document.getElementById('vtBtnVerProb');

    const searchOverlay = document.getElementById('teamSearchOverlay');
    const searchInput = document.getElementById('teamSearchInput');
    const searchClear = document.getElementById('teamSearchClear');
    const searchList = document.getElementById('teamSearchList');

    if (dataInput && !dataInput.value) {
      dataInput.value = new Date().toISOString().slice(0, 10);
    }

    function updateCardsUI() {
      const neutro = chkNeutro.checked;
      neutralCard.classList.toggle('checked', neutro);
      lblCasa.textContent = neutro ? 'Time A (Campo Neutro)' : 'Time da Casa';
      lblFora.textContent = neutro ? 'Time B (Campo Neutro)' : 'Time Visitante';

      if (timeCasa) {
        bodyCasa.innerHTML = `<div class="team-pick-name">${escHtml(timeCasa.nome)}</div><div class="team-pick-hint">Clique para alterar</div>`;
      } else {
        bodyCasa.innerHTML = `<div class="team-pick-empty">⊕ Selecionar Time</div>`;
      }

      if (timeFora) {
        bodyFora.innerHTML = `<div class="team-pick-name">${escHtml(timeFora.nome)}</div><div class="team-pick-hint">Clique para alterar</div>`;
      } else {
        bodyFora.innerHTML = `<div class="team-pick-empty">⊕ Selecionar Time</div>`;
      }

      btnVerProb.disabled = !(timeCasa && timeFora);
    }

    chkNeutro.addEventListener('change', updateCardsUI);

    function openTeamSearch(slot) {
      pickingSlot = slot;
      searchOverlay.classList.add('open');
      document.body.style.overflow = 'hidden';
      searchInput.value = '';
      searchClear.style.display = 'none';
      searchList.innerHTML = '<div style="text-align:center;color:var(--muted);padding:30px 12px;">Digite pelo menos 2 letras para buscar um time ou seleção...</div>';
      setTimeout(() => searchInput.focus(), 60);
    }

    cardCasa.addEventListener('click', () => openTeamSearch('casa'));
    cardFora.addEventListener('click', () => openTeamSearch('fora'));

    let searchTimer = null;
    async function runTeamSearch() {
      const q = normSpaces(searchInput.value);
      searchClear.style.display = searchInput.value ? 'block' : 'none';
      if (q.length < 2) {
        searchList.innerHTML = '<div style="text-align:center;color:var(--muted);padding:30px 12px;">Digite pelo menos 2 letras para buscar...</div>';
        return;
      }
      searchList.innerHTML = '<div class="loader-wrap"><div class="loader"></div></div>';
      try {
        const resp = await fetch(API_BASE + '/search_teams?q=' + encodeURIComponent(q));
        const teams = await resp.json();
        if (!Array.isArray(teams) || !teams.length) {
          searchList.innerHTML = '<div class="card" style="text-align:center;color:var(--muted);">Nenhum time encontrado.</div>';
          return;
        }
        searchList.innerHTML = teams.map(t => `
          <button type="button" class="list-card" data-tid="${escHtml(t.id)}" data-tnome="${escHtml(t.nome)}">
            <div><div class="list-card-title">${escHtml(t.nome)}</div></div>
            <span class="list-card-arrow">›</span>
          </button>
        `).join('');
        searchList.querySelectorAll('.list-card').forEach(btn => {
          btn.addEventListener('click', () => {
            const chosen = { id: Number(btn.dataset.tid), nome: btn.dataset.tnome };
            if (pickingSlot === 'casa') timeCasa = chosen;
            else timeFora = chosen;
            fecharOverlay('teamSearchOverlay');
            updateCardsUI();
          });
        });
      } catch (_) {
        searchList.innerHTML = '<div class="card" style="color:#C62828;text-align:center;">Erro ao buscar times. Tente novamente.</div>';
      }
    }

    searchInput.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(runTeamSearch, 300);
    });
    searchClear.addEventListener('click', () => {
      searchInput.value = '';
      searchClear.style.display = 'none';
      searchInput.focus();
      searchList.innerHTML = '<div style="text-align:center;color:var(--muted);padding:30px 12px;">Digite pelo menos 2 letras para buscar...</div>';
    });

    btnVerProb.addEventListener('click', () => {
      if (!timeCasa || !timeFora) return;
      if (String(timeCasa.id) === String(timeFora.id)) {
        alert('Selecione dois times diferentes para continuar.');
        return;
      }
      abrirTelaProbabilidade({
        modelo: 'Vale_Tudo',
        id_casa: timeCasa.id,
        id_fora: timeFora.id,
        game_date: dataInput.value || new Date().toISOString().slice(0, 10),
        campo_neutro: chkNeutro.checked
      }, timeCasa.nome, timeFora.nome);
    });

    updateCardsUI();
  }

  // =========================================================================
  // 3. PESQUISAR JOGOS POR TIME (Próximos Agendados + Histórico Encerrado)
  // =========================================================================
  const histRoot = document.getElementById('historicoApp');
  if (histRoot) {
    const qInput = document.getElementById('histQuery');
    const qClear = document.getElementById('histClear');
    const statusBox = document.getElementById('histStatus');
    const anosBox = document.getElementById('histAnos');
    const ligaSel = document.getElementById('histLiga');
    const listaEl = document.getElementById('histLista');
    const resumoEl = document.getElementById('histResumo');
    const btnMais = document.getElementById('histCarregarMais');
    const detailOverlay = document.getElementById('matchDetailOverlay');
    const detailBody = document.getElementById('matchDetailBody');

    let selectedStatus = 'todos';
    let selectedAno = '';
    let selectedLiga = '';
    let jogos = [];
    let total = 0;
    let totalFuturos = 0;
    let totalPassados = 0;
    let hasMore = false;
    let lastQ = '';
    let timer = null;

    function renderStatusChips() {
      if (!statusBox) return;
      const opcoes = [
        { val: 'todos', label: 'Todos os jogos' },
        { val: 'agendados', label: '📅 Próximos' },
        { val: 'encerrados', label: '✅ Encerrados' }
      ];
      statusBox.innerHTML = '';
      opcoes.forEach(op => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chip' + (op.val === selectedStatus ? ' active' : '');
        btn.textContent = op.label;
        btn.addEventListener('click', () => {
          if (selectedStatus === op.val) return;
          selectedStatus = op.val;
          statusBox.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
          btn.classList.add('active');
          buscarJogos(true);
        });
        statusBox.appendChild(btn);
      });
    }

    function popularSelectLigas(ligas) {
      const prev = selectedLiga;
      ligaSel.innerHTML = '<option value="">Todas as Competições</option>';
      let existe = false;
      (ligas || []).forEach(l => {
        const opt = document.createElement('option');
        opt.value = String(l.id);
        opt.textContent = l.pais ? `${l.nome} (${l.pais})` : l.nome;
        if (String(l.id) === prev) existe = true;
        ligaSel.appendChild(opt);
      });
      if (!existe) selectedLiga = '';
      ligaSel.value = selectedLiga;
    }

    async function carregarFiltros() {
      try {
        const r = await fetch(API_BASE + '/historico/filtros?incluir_futuros=1');
        const d = await r.json();
        const anos = [''].concat(d.anos || []);
        anosBox.innerHTML = '';
        anos.forEach(a => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'chip' + (a === selectedAno ? ' active' : '');
          btn.textContent = a || 'Todos os anos';
          btn.addEventListener('click', () => {
            selectedAno = a;
            anosBox.querySelectorAll('.chip').forEach(c => c.classList.remove('active'));
            btn.classList.add('active');
            buscarJogos(true);
          });
          anosBox.appendChild(btn);
        });
        popularSelectLigas(d.ligas || []);
      } catch (_) {}
    }

    function abrirJogoItem(j) {
      if (j && j.futuro) {
        const payload = {
          modelo: j.modelo_utilizado || 'Agenda Automática',
          id_casa: Number(j.id_casa),
          id_fora: Number(j.id_fora),
          game_date: j.data_jogo,
          campo_neutro: Boolean(j.campo_neutro)
        };
        abrirTelaProbabilidade(payload, j.time_casa, j.time_fora);
      } else if (j) {
        abrirDetalheJogo(j);
      }
    }

    function renderLista() {
      if (!jogos.length) {
        resumoEl.textContent = '';
        listaEl.innerHTML = '<div class="card" style="text-align:center;color:var(--muted);padding:26px;">Nenhum jogo encontrado com os filtros informados.</div>';
        btnMais.style.display = 'none';
        return;
      }
      if (totalFuturos > 0 && totalPassados > 0) {
        resumoEl.textContent = `Exibindo ${jogos.length} de ${total} jogos (${totalFuturos} agendados • ${totalPassados} encerrados)`;
      } else {
        resumoEl.textContent = `Exibindo ${jogos.length} de ${total} jogos`;
      }

      let html = '';
      let mostrouHdrFut = false;
      let mostrouHdrPas = false;

      jogos.forEach((j, idx) => {
        if (j.futuro && !mostrouHdrFut) {
          mostrouHdrFut = true;
          html += `<div class="hist-section-hdr">📅 Próximos Jogos (${totalFuturos})</div>`;
        } else if (!j.futuro && !mostrouHdrPas && (mostrouHdrFut || totalFuturos > 0)) {
          mostrouHdrPas = true;
          html += `<div class="hist-section-hdr past">✅ Jogos Encerrados (${totalPassados})</div>`;
        }

        if (j.futuro) {
          const dataHora = j.horario ? `${j.data} • ${j.horario}` : j.data;
          const centro = j.horario ? `🕒 ${j.horario}` : 'VS';
          const pill = j.campo_neutro ? 'Agendado • Campo Neutro' : 'Agendado';
          html += `
            <div class="hist-match-card future" data-idx="${idx}">
              <div class="hm-top">
                <span>${escHtml(j.nome_liga)}${j.pais ? ' • ' + escHtml(j.pais) : ''}</span>
                <span>${escHtml(dataHora)}</span>
              </div>
              <div class="hm-score-row">
                <span style="flex:1;text-align:right;">${escHtml(j.time_casa)}</span>
                <span class="hm-badge-future">${escHtml(centro)}</span>
                <span style="flex:1;text-align:left;">${escHtml(j.time_fora)}</span>
              </div>
              <div class="hm-foot">
                <span class="hm-status-pill">${escHtml(pill)}</span>
                <span style="color:var(--primary);font-weight:700;">Ver previsão ›</span>
              </div>
            </div>
          `;
        } else {
          html += `
            <div class="hist-match-card" data-idx="${idx}">
              <div class="hm-top">
                <span>${escHtml(j.nome_liga)}${j.pais ? ' • ' + escHtml(j.pais) : ''}</span>
                <span>${escHtml(j.data)}</span>
              </div>
              <div class="hm-score-row">
                <span style="flex:1;text-align:right;">${escHtml(j.time_casa)}</span>
                <span class="hm-score-box">${j.placar_casa ?? '-'} × ${j.placar_fora ?? '-'}</span>
                <span style="flex:1;text-align:left;">${escHtml(j.time_fora)}</span>
              </div>
              <div class="hm-foot">
                <span>${j.estadio ? '🏟️ ' + escHtml(j.estadio) : ''}</span>
                <span style="color:var(--primary);font-weight:600;">Ver estatísticas ›</span>
              </div>
            </div>
          `;
        }
      });

      listaEl.innerHTML = html;
      listaEl.querySelectorAll('.hist-match-card').forEach(card => {
        card.addEventListener('click', () => abrirJogoItem(jogos[Number(card.dataset.idx)]));
      });
      btnMais.style.display = hasMore ? 'block' : 'none';
    }

    async function buscarJogos(reset) {
      const q = normSpaces(qInput.value);
      lastQ = q;
      const offset = reset ? 0 : jogos.length;
      if (reset) {
        listaEl.innerHTML = '<div class="loader-wrap"><div class="loader"></div><p style="margin-top:10px;">Pesquisando partidas...</p></div>';
        btnMais.style.display = 'none';
      } else {
        btnMais.disabled = true;
      }

      const params = new URLSearchParams({
        limit: '30',
        offset: String(offset),
        incluir_futuros: '1',
        status: selectedStatus
      });
      if (q) params.set('q', q);
      if (selectedAno) params.set('ano', selectedAno);
      if (selectedLiga) params.set('liga_id', selectedLiga);

      try {
        const r = await fetch(API_BASE + '/historico/jogos?' + params.toString());
        const d = await r.json();
        if (d.erro) {
          listaEl.innerHTML = `<div class="card" style="color:#C62828;text-align:center;">${escHtml(d.erro)}</div>`;
          return;
        }
        const novos = d.jogos || [];
        if (reset) {
          jogos = novos;
          if (Array.isArray(d.ligas_disponiveis)) popularSelectLigas(d.ligas_disponiveis);
        } else {
          jogos = jogos.concat(novos);
        }
        total = d.total || jogos.length;
        totalFuturos = Number(d.total_futuros || 0);
        totalPassados = Number(d.total_passados || 0);
        hasMore = Boolean(d.has_more);
        renderLista();
      } catch (_) {
        listaEl.innerHTML = '<div class="card" style="color:#C62828;text-align:center;">Erro ao carregar partidas. Tente novamente.</div>';
      } finally {
        btnMais.disabled = false;
      }
    }

    async function abrirDetalheJogo(j) {
      detailOverlay.classList.add('open');
      document.body.style.overflow = 'hidden';
      detailBody.innerHTML = '<div class="loader-wrap"><div class="loader"></div><p style="margin-top:10px;">Carregando estatísticas da partida...</p></div>';

      try {
        const r = await fetch(API_BASE + '/historico/jogo?game_url=' + encodeURIComponent(j.game_url));
        const d = await r.json();
        if (d.erro) {
          detailBody.innerHTML = `<div class="card" style="color:#C62828;text-align:center;">${escHtml(d.erro)}</div>`;
          return;
        }
        let h = `
          <div class="detail-hero">
            <div style="font-size:0.84rem;opacity:0.85;">${escHtml(d.nome_liga)} • ${escHtml(d.data)}</div>
            <div class="detail-score">
              <span style="flex:1;text-align:right;">${escHtml(d.time_casa)}</span>
              <span class="detail-score-num">${d.placar_casa ?? '-'} × ${d.placar_fora ?? '-'}</span>
              <span style="flex:1;text-align:left;">${escHtml(d.time_fora)}</span>
            </div>
            ${d.estadio ? `<div style="font-size:0.78rem;opacity:0.85;margin-bottom:6px;">🏟️ ${escHtml(d.estadio)}</div>` : ''}
            <span style="display:inline-block;background:rgba(255,255,255,0.2);padding:4px 12px;border-radius:16px;font-size:0.76rem;font-weight:600;">
              ${d.total_stats || 0} estatísticas registradas nesta partida
            </span>
          </div>
        `;
        (d.grupos || []).forEach(g => {
          h += `<div class="card"><div class="prob-title" style="text-align:left;color:var(--primary-dark);">${escHtml(g.categoria)}</div>`;
          (g.itens || []).forEach(it => {
            const cn = it.casa_num;
            const fn = it.fora_num;
            const cWin = cn != null && fn != null && cn > fn;
            const fWin = cn != null && fn != null && fn > cn;
            let ratio = 0.5;
            const showBar = it.mostrar_barra && cn != null && fn != null && (cn !== 0 || fn !== 0);
            if (showBar) {
              if (cn < 0 || fn < 0) {
                if (Math.abs(cn - fn) < 1e-9) { ratio = 0.5; }
                else {
                  const mn = Math.min(cn, fn);
                  const cs = cn - mn + 0.1;
                  const fs = fn - mn + 0.1;
                  ratio = Math.max(0.05, Math.min(0.95, cs / (cs + fs)));
                }
              } else {
                ratio = (cn + fn) > 0 ? cn / (cn + fn) : 0.5;
              }
            }
            h += `
              <div class="stat-row">
                <div class="stat-head">
                  <span class="stat-val-h ${cWin ? 'win' : ''}">${escHtml(it.casa_fmt)}</span>
                  <span class="stat-lbl">${escHtml(it.nome)}</span>
                  <span class="stat-val-a ${fWin ? 'win' : ''}">${escHtml(it.fora_fmt)}</span>
                </div>
                ${showBar ? `<div class="stat-bar"><div class="bar-h" style="width:${(ratio * 100).toFixed(1)}%"></div><div class="bar-a" style="width:${((1 - ratio) * 100).toFixed(1)}%"></div></div>` : ''}
              </div>
            `;
          });
          h += '</div>';
        });
        detailBody.innerHTML = h;
      } catch (_) {
        detailBody.innerHTML = '<div class="card" style="color:#C62828;text-align:center;">Erro ao carregar estatísticas da partida.</div>';
      }
    }

    qInput.addEventListener('input', () => {
      qClear.style.display = qInput.value ? 'block' : 'none';
      clearTimeout(timer);
      const clean = normSpaces(qInput.value);
      timer = setTimeout(() => {
        if (clean === lastQ) return;
        selectedLiga = '';
        buscarJogos(true);
      }, 450);
    });
    qInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        selectedLiga = '';
        buscarJogos(true);
      }
    });
    qClear.addEventListener('click', () => {
      qInput.value = '';
      qClear.style.display = 'none';
      selectedLiga = '';
      buscarJogos(true);
    });
    ligaSel.addEventListener('change', () => {
      selectedLiga = ligaSel.value;
      buscarJogos(true);
    });
    btnMais.addEventListener('click', () => buscarJogos(false));

    renderStatusChips();
    carregarFiltros();
    buscarJogos(true);
  }

  // =========================================================================
  // 4. PWA — INSTALAÇÃO DIRETA NO CELULAR (ANDROID / PC / IPHONE SAFARI)
  // =========================================================================
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      const swPath = (window.ORACULO_PREFIX || './') + 'sw.js';
      navigator.serviceWorker.register(swPath).catch(() => {});
    });
  }

  let deferredInstallPrompt = null;
  const pwaBtns = document.querySelectorAll('.js-pwa-install');
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;

  if (isStandalone) {
    pwaBtns.forEach(b => { b.style.display = 'none'; });
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    pwaBtns.forEach(b => { b.style.display = 'none'; });
  });

  function isIosDevice() {
    const ua = window.navigator.userAgent || '';
    return /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  function openInstallHelpModal() {
    let ov = document.getElementById('pwaInstallOverlay');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'pwaInstallOverlay';
      ov.className = 'screen-overlay';
      ov.setAttribute('role', 'dialog');
      ov.setAttribute('aria-modal', 'true');
      const ios = isIosDevice();
      const bodyHtml = ios
        ? `
          <div class="card prose" style="padding:20px;">
            <h2>Instalar no iPhone / iPad (Safari)</h2>
            <p>O Oráculo da Bola funciona como aplicativo em tela cheia no seu iPhone, sem ocupar espaço na memória:</p>
            <ol style="padding-left:20px;line-height:1.7;">
              <li>Abra este site no navegador <strong>Safari</strong>.</li>
              <li>Toque no botão <strong>Compartilhar</strong> (ícone de quadrado com seta para cima ⬆️) na barra inferior.</li>
              <li>Role para baixo e toque em <strong>Adicionar à Tela de Início</strong> ➕.</li>
              <li>Toque em <strong>Adicionar</strong> no canto superior direito. Pronto!</li>
            </ol>
          </div>`
        : `
          <div class="card prose" style="padding:20px;">
            <h2>Instalar pelo Navegador</h2>
            <p>Você pode instalar o <strong>Oráculo da Bola</strong> direto pelo navegador para abrir em tela cheia na tela inicial:</p>
            <ul style="line-height:1.7;">
              <li><strong>No Android (Chrome/Edge):</strong> toque no menu <strong>⋮</strong> (canto superior direito) e selecione <strong>Instalar aplicativo</strong> ou <strong>Adicionar à tela inicial</strong>.</li>
              <li><strong>No iPhone/iPad (Safari):</strong> toque em <strong>Compartilhar</strong> ⬆️ e depois em <strong>Adicionar à Tela de Início</strong> ➕.</li>
              <li><strong>No computador (Chrome/Edge):</strong> clique no ícone de instalação na barra de endereços.</li>
            </ul>
          </div>`;

      ov.innerHTML = `
        <header class="appbar">
          <div class="appbar-inner">
            <button type="button" class="appbar-btn" id="pwaCloseBtn" aria-label="Voltar">
              <svg viewBox="0 0 24 24"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/></svg>
            </button>
            <div class="appbar-title">Instalar no Celular</div>
            <span></span>
          </div>
        </header>
        <div class="screen-overlay-body">
          ${bodyHtml}
          <div style="margin-top:12px;">
            <button type="button" class="app-btn" id="pwaOkBtn">Entendi</button>
          </div>
        </div>`;
      document.body.appendChild(ov);
      const closeFn = () => {
        ov.classList.remove('open');
        if (!document.querySelector('.screen-overlay.open')) document.body.style.overflow = '';
      };
      ov.querySelector('#pwaCloseBtn').addEventListener('click', closeFn);
      ov.querySelector('#pwaOkBtn').addEventListener('click', closeFn);
    }
    ov.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  pwaBtns.forEach(btn => {
    btn.addEventListener('click', async () => {
      if (deferredInstallPrompt) {
        deferredInstallPrompt.prompt();
        try { await deferredInstallPrompt.userChoice; } catch (_) {}
        deferredInstallPrompt = null;
      } else {
        openInstallHelpModal();
      }
    });
  });
})();
