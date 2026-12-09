/* Oráculo da Bola Web — Comportamento fiel ao App Android */
(function () {
  const API_BASE = window.ORACULO_API_BASE || 'https://thiagocfa-meu-app-futebol.hf.space/api';
  const APP_PLAY_URL = 'https://play.google.com/store/apps/details?id=com.oraculobola.app&pcampaignid=web_share';
  const SITE_SHARE_URL = window.ORACULO_SITE_URL || 'https://thiagocfa.github.io/oraculodabola-site';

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
    let n = Number(value);
    if (!Number.isFinite(n)) return '-';
    if (isPercent) {
      if (n > 0 && n <= 1.0) n = n * 100;
      return n.toFixed(1) + '%';
    }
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
  // COMPARTILHAR RESULTADO COMO IMAGEM PNG (1080x1920 NITIDEZ MÁXIMA 9:16)
  // =========================================================================
  const SVG_SHARE_ICO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 16.08c-.76 0-1.44.3-1.96.77L8.91 12.7c.05-.23.09-.46.09-.7s-.04-.47-.09-.7l7.05-4.11c.54.5 1.25.81 2.04.81 1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3c0 .24.04.47.09.7L8.04 9.81C7.5 9.31 6.79 9 6 9c-1.66 0-3 1.34-3 3s1.34 3 3 3c.79 0 1.5-.31 2.04-.81l7.12 4.16c-.05.21-.08.43-.08.65 0 1.61 1.31 2.92 2.92 2.92s2.92-1.31 2.92-2.92-1.31-2.92-2.92-2.92z"/></svg>';
  let _oraculoIconImg = null;
  const FONT_FAM = 'Poppins, system-ui, -apple-system, BlinkMacSystemFont, sans-serif';

  function loadOraculoIcon() {
    if (_oraculoIconImg) return Promise.resolve(_oraculoIconImg);
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => { _oraculoIconImg = img; resolve(img); };
      img.onerror = () => resolve(null);
      img.src = (window.ORACULO_PREFIX || './') + 'assets/oraculo_icone.png';
    });
  }

  async function ensureCanvasReady() {
    if (document.fonts && document.fonts.ready) {
      try { await document.fonts.ready; } catch (_) {}
    }
    return loadOraculoIcon();
  }

  function rrPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function fillRR(ctx, x, y, w, h, r, fill, stroke, lw) {
    rrPath(ctx, x, y, w, h, r);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 2; ctx.stroke(); }
  }

  function fitText(ctx, text, maxW) {
    const s = String(text ?? '');
    if (ctx.measureText(s).width <= maxW) return s;
    let out = s;
    while (out.length > 1 && ctx.measureText(out + '…').width > maxW) {
      out = out.slice(0, -1);
    }
    return out + '…';
  }

  function wrapLines(ctx, text, maxW, maxLines) {
    const words = String(text ?? '').split(/\s+/).filter(Boolean);
    const lines = [];
    let cur = '';
    for (const w of words) {
      const test = cur ? (cur + ' ' + w) : w;
      if (ctx.measureText(test).width <= maxW) {
        cur = test;
      } else {
        if (cur) lines.push(cur);
        cur = w;
        if (maxLines && lines.length >= maxLines - 1) break;
      }
    }
    if (cur) lines.push(fitText(ctx, cur, maxW));
    return lines.slice(0, maxLines || 2);
  }

  function drawBrandHeader(ctx, W, badgeText, iconImg) {
    const grad = ctx.createLinearGradient(0, 0, W, 166);
    grad.addColorStop(0, '#4527A0');
    grad.addColorStop(1, '#7E57C2');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, 166);

    if (iconImg) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(88, 83, 42, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.clip();
      ctx.drawImage(iconImg, 48, 43, 80, 80);
      ctx.restore();
    }

    const tx = iconImg ? 150 : 52;
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 40px ${FONT_FAM}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('Oráculo da Bola', tx, 66);

    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = `600 22px ${FONT_FAM}`;
    ctx.fillText('Estatísticas e Probabilidades de Futebol', tx, 108);

    if (badgeText) {
      ctx.font = `700 20px ${FONT_FAM}`;
      const txt = fitText(ctx, badgeText.toUpperCase(), 320);
      const bw = ctx.measureText(txt).width + 34;
      fillRR(ctx, W - 44 - bw, 61, bw, 44, 22, 'rgba(255,255,255,0.22)');
      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'center';
      ctx.fillText(txt, W - 44 - bw / 2, 83);
    }
    ctx.textAlign = 'left';
    return 190;
  }

  function drawBrandFooter(ctx, W, H) {
    ctx.fillStyle = '#EAE2F7';
    ctx.fillRect(0, H - 82, W, 82);
    ctx.fillStyle = '#4527A0';
    ctx.font = `800 22px ${FONT_FAM}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const siteClean = SITE_SHARE_URL.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    ctx.fillText('Oráculo da Bola • App no Google Play e Web', W / 2, H - 52);
    ctx.fillStyle = '#5E35B1';
    ctx.font = `600 19px ${FONT_FAM}`;
    ctx.fillText(siteClean, W / 2, H - 24);
    ctx.textAlign = 'left';
  }

  function drawFormDots(ctx, arr, cx, cy, r, gap) {
    const items = (arr || []).slice(0, 5);
    if (!items.length) return;
    const step = r * 2 + gap;
    const totalW = (items.length - 1) * step;
    const sx = cx - totalW / 2;
    items.forEach((ch, i) => {
      const x = sx + i * step;
      const s = String(ch || '');
      let bg = '#90A4AE';
      if (s === 'V') bg = '#43A047';
      else if (s === 'D') bg = '#E53935';
      ctx.beginPath();
      ctx.arc(x, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = bg;
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `800 ${Math.round(r * 1.15)}px ${FONT_FAM}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(s, x, cy + 1);
    });
  }

  function drawDualBar(ctx, x, y, w, h, ratioA) {
    const r = Math.max(0.08, Math.min(0.92, ratioA));
    const wA = Math.round(w * r);
    ctx.save();
    rrPath(ctx, x, y, w, h, h / 2);
    ctx.clip();
    ctx.fillStyle = '#5E35B1';
    ctx.fillRect(x, y, wA - 2, h);
    ctx.fillStyle = '#1E88E5';
    ctx.fillRect(x + wA + 2, y, w - wA - 2, h);
    ctx.restore();
  }

  function abrirPreviewImagemShare(dataUrl, filename) {
    let ov = document.getElementById('shareImgOverlay');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'shareImgOverlay';
      ov.className = 'screen-overlay';
      ov.setAttribute('role', 'dialog');
      ov.setAttribute('aria-modal', 'true');
      ov.innerHTML = `
        <header class="appbar">
          <div class="appbar-inner">
            <button type="button" class="appbar-btn" data-close-overlay="shareImgOverlay" aria-label="Voltar">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/></svg>
            </button>
            <div class="appbar-title">Imagem pronta para compartilhar</div>
            <span></span>
          </div>
        </header>
        <div class="screen-overlay-body">
          <div class="card" style="padding:14px;">
            <img id="sharePreviewImgEl" class="share-preview-img" alt="Prévia da imagem para compartilhar" />
            <div style="display:grid;grid-template-columns:1fr;gap:8px;margin-top:14px;">
              <a id="shareDownloadLink" class="app-btn" style="text-align:center;text-decoration:none;" download="oraculo-da-bola.png">⬇️ Baixar Imagem (PNG)</a>
              <button type="button" class="btn-secondary-pill" style="width:100%;justify-content:center;" data-close-overlay="shareImgOverlay">Fechar</button>
            </div>
          </div>
        </div>`;
      document.body.appendChild(ov);
    }
    const imgEl = ov.querySelector('#sharePreviewImgEl');
    const dl = ov.querySelector('#shareDownloadLink');
    if (imgEl) imgEl.src = dataUrl;
    if (dl) {
      dl.href = dataUrl;
      dl.setAttribute('download', filename || 'oraculo-da-bola.png');
    }
    ov.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  function montarTextoCompartilhamento(titulo) {
    const base = titulo || 'Veja essa análise no Oráculo da Bola!';
    return `${base} ⚽🔮\n\n📲 Baixe o app Oráculo da Bola:\n${APP_PLAY_URL}\n\n🌐 Acesse também pelo navegador:\n${SITE_SHARE_URL}`;
  }

  async function exportarOuCompartilharCanvas(canvas, filename, shareTitle) {
    const safeFile = (filename || 'oraculo-da-bola.png').replace(/[^a-z0-9._-]+/gi, '-').toLowerCase();
    const shareMsg = montarTextoCompartilhamento(shareTitle);
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!blob) return;
    try {
      const file = new File([blob], safeFile, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: shareTitle || 'Oráculo da Bola',
          text: shareMsg
        });
        return;
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
    const dataUrl = canvas.toDataURL('image/png');
    abrirPreviewImagemShare(dataUrl, safeFile);
  }

  // -------------------------------------------------------------------------
  // TEMPLATE 1 (1080x1920): PREVISÃO / SIMULADOR DE PARTIDA
  // -------------------------------------------------------------------------
  async function sharePrevisaoImagem(res, nomeCasaRaw, nomeForaRaw, isNeutro) {
    const icon = await ensureCanvasReady();
    const W = 1080, H = 1920;
    const nomeCasa = cleanTeamName(nomeCasaRaw || 'Time Casa');
    const nomeFora = cleanTeamName(nomeForaRaw || 'Time Fora');
    const labelA = isNeutro ? nomeCasa : 'Casa';
    const labelB = isNeutro ? nomeFora : 'Fora';

    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#F4F1FA';
    ctx.fillRect(0, 0, W, H);

    let y = drawBrandHeader(ctx, W, isNeutro ? 'Campo Neutro' : 'Previsão IA', icon);

    // Card 1: Confronto + Probabilidades
    fillRR(ctx, 40, y, W - 80, 412, 26, '#FFFFFF', '#E4DCF4', 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#221C35';
    ctx.font = `800 42px ${FONT_FAM}`;
    ctx.fillText(fitText(ctx, `${nomeCasa}  ×  ${nomeFora}`, W - 130), W / 2, y + 60);

    ctx.fillStyle = '#6B6480';
    ctx.font = `600 22px ${FONT_FAM}`;
    ctx.fillText(isNeutro ? 'Simulação em Campo Neutro (sem fator casa)' : 'Probabilidades Estimadas da Partida', W / 2, y + 104);

    const pH = Number(res.prob_casa || 0);
    const pD = Number(res.prob_empate || 0);
    const pA = Number(res.prob_fora || 0);
    const cols = [
      { lbl: isNeutro ? ('Vitória ' + nomeCasa) : 'Vitória Casa', val: fmtPct1(pH), bg: '#E8F5E9', fg: '#2E7D32' },
      { lbl: 'Empate', val: fmtPct1(pD), bg: '#ECEFF1', fg: '#455A64' },
      { lbl: isNeutro ? ('Vitória ' + nomeFora) : 'Vitória Fora', val: fmtPct1(pA), bg: '#E3F2FD', fg: '#1565C0' }
    ];
    const boxW = 296, gap = 22, startX = (W - (boxW * 3 + gap * 2)) / 2;
    cols.forEach((c, i) => {
      const bx = startX + i * (boxW + gap);
      fillRR(ctx, bx, y + 142, boxW, 154, 22, c.bg);
      ctx.fillStyle = c.fg;
      ctx.font = `800 54px ${FONT_FAM}`;
      ctx.fillText(c.val, bx + boxW / 2, y + 204);
      ctx.fillStyle = '#4A4458';
      ctx.font = `600 21px ${FONT_FAM}`;
      ctx.fillText(fitText(ctx, c.lbl, boxW - 22), bx + boxW / 2, y + 264);
    });

    const barX = 78, barW = W - 156, barY = y + 336, barH = 26;
    const totP = (pH + pD + pA) || 1;
    const wH = Math.max(20, (pH / totP) * barW);
    const wD = Math.max(20, (pD / totP) * barW);
    ctx.save();
    rrPath(ctx, barX, barY, barW, barH, 13);
    ctx.clip();
    ctx.fillStyle = '#43A047'; ctx.fillRect(barX, barY, wH, barH);
    ctx.fillStyle = '#90A4AE'; ctx.fillRect(barX + wH, barY, wD, barH);
    ctx.fillStyle = '#1E88E5'; ctx.fillRect(barX + wH + wD, barY, barW - wH - wD, barH);
    ctx.restore();
    y += 434;

    // Card 2: Expectativas (Gols xG + Escanteios + Finalizações + Passes)
    const extras = [];
    if (Number(res.total_corners_esperado || 0) > 0.1) {
      extras.push({ lbl: 'Escanteios esperados', a: fmtGoal(res.exp_corners_casa), b: fmtGoal(res.exp_corners_fora), tot: fmtGoal(res.total_corners_esperado), cor: '#E65100' });
    }
    if (Number(res.total_finalizacoes_esperado || 0) > 0.1) {
      extras.push({ lbl: 'Finalizações esperadas', a: fmtGoal(res.exp_finalizacoes_casa), b: fmtGoal(res.exp_finalizacoes_fora), tot: fmtGoal(res.total_finalizacoes_esperado), cor: '#C62828' });
    }
    if (Number(res.total_passes_esperado || 0) > 0.1) {
      extras.push({ lbl: 'Passes esperados', a: Math.round(Number(res.exp_passes_casa || 0)).toLocaleString('pt-BR'), b: Math.round(Number(res.exp_passes_fora || 0)).toLocaleString('pt-BR'), tot: Math.round(Number(res.total_passes_esperado || 0)).toLocaleString('pt-BR'), cor: '#546E7A' });
    }
    const expH = 224 + extras.length * 52;
    fillRR(ctx, 40, y, W - 80, expH, 26, '#FFFFFF', '#E4DCF4', 2);
    ctx.fillStyle = '#5E35B1';
    ctx.font = `800 26px ${FONT_FAM}`;
    ctx.fillText('Expectativa de Gols (xG) e Volume', W / 2, y + 42);

    ctx.fillStyle = '#221C35';
    ctx.font = `700 24px ${FONT_FAM}`;
    ctx.fillText(fitText(ctx, labelA, 340), W * 0.27, y + 86);
    ctx.fillText(fitText(ctx, labelB, 340), W * 0.73, y + 86);

    ctx.font = `800 56px ${FONT_FAM}`;
    ctx.fillStyle = '#5E35B1'; ctx.fillText(fmtGoal(res.exp_gols_casa), W * 0.27, y + 138);
    ctx.fillStyle = '#1565C0'; ctx.fillText(fmtGoal(res.exp_gols_fora), W * 0.73, y + 138);
    ctx.fillStyle = '#9E96B0'; ctx.font = `700 34px ${FONT_FAM}`; ctx.fillText('×', W / 2, y + 138);

    fillRR(ctx, W * 0.27 - 125, y + 172, 250, 34, 17, '#F1ECF9');
    fillRR(ctx, W * 0.73 - 125, y + 172, 250, 34, 17, '#E3F2FD');
    ctx.font = `700 19px ${FONT_FAM}`;
    ctx.fillStyle = '#4527A0'; ctx.fillText(`Chance de marcar: ${fmtPct0(res.prob_marcar_casa)}`, W * 0.27, y + 189);
    ctx.fillStyle = '#1565C0'; ctx.fillText(`Chance de marcar: ${fmtPct0(res.prob_marcar_fora)}`, W * 0.73, y + 189);

    extras.forEach((ex, idx) => {
      const ey = y + 236 + idx * 52;
      ctx.fillStyle = '#EFEBF6';
      ctx.fillRect(78, ey - 22, W - 156, 2);
      ctx.font = `800 24px ${FONT_FAM}`;
      ctx.fillStyle = ex.cor;
      ctx.textAlign = 'left'; ctx.fillText(ex.a, 86, ey + 6);
      ctx.textAlign = 'right'; ctx.fillText(ex.b, W - 86, ey + 6);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#554E68';
      ctx.font = `600 21px ${FONT_FAM}`;
      ctx.fillText(`${ex.lbl}  •  Total: ${ex.tot}`, W / 2, ey + 6);
    });
    y += expH + 22;

    // Card 3: Médias Recentes Principais
    const mediasOrig = Array.isArray(res.medias) ? res.medias : [];
    const kwOrder = ['placar', 'posse de bola', 'total de chutes', 'chutes no gol', 'escanteios', 'passes certos', 'desarmes', 'cartões amarelos', 'duelos'];
    const escolhidas = [];
    const seenM = new Set();
    kwOrder.forEach(kw => {
      const found = mediasOrig.find(m => !seenM.has(m.stat) && String(m.stat || '').toLowerCase() === kw);
      if (found && escolhidas.length < 7) { seenM.add(found.stat); escolhidas.push(found); }
    });
    mediasOrig.forEach(m => {
      const nm = String(m.stat || '');
      if (escolhidas.length < 7 && !seenM.has(nm) && !STATS_REMOVIDAS.has(nm) && !nm.startsWith('H2H')) {
        seenM.add(nm); escolhidas.push(m);
      }
    });

    const formH = 198;
    const footerTop = H - 96;
    const medH = Math.max(260, footerTop - y - formH - 22);
    fillRR(ctx, 40, y, W - 80, medH, 26, '#FFFFFF', '#E4DCF4', 2);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#221C35';
    ctx.font = `800 26px ${FONT_FAM}`;
    const nJogos = Number(res.num_jogos_historico || 5);
    ctx.fillText(`Médias Recentes por Jogo (últimos ${nJogos} jogos)`, W / 2, y + 40);

    ctx.font = `700 20px ${FONT_FAM}`;
    ctx.textAlign = 'left'; ctx.fillStyle = '#5E35B1'; ctx.fillText('● ' + fitText(ctx, nomeCasa, 360), 78, y + 76);
    ctx.textAlign = 'right'; ctx.fillStyle = '#1565C0'; ctx.fillText(fitText(ctx, nomeFora, 360) + ' ●', W - 78, y + 76);

    const maxRows = Math.min(escolhidas.length, Math.max(4, Math.floor((medH - 104) / 62)));
    const rowStep = (medH - 108) / Math.max(1, maxRows);
    escolhidas.slice(0, maxRows).forEach((m, idx) => {
      const ry = y + 104 + idx * rowStep;
      const isP = m.is_percent === true;
      const va = Number(m.casa || 0), vb = Number(m.fora || 0);
      const menor = String(m.stat || '').toLowerCase().includes('cart');
      const winA = menor ? (va < vb) : (va > vb);
      const winB = menor ? (vb < va) : (vb > va);

      ctx.textAlign = 'left';
      ctx.fillStyle = winA ? '#5E35B1' : '#3A3548';
      ctx.font = (winA ? '800' : '600') + ` 24px ${FONT_FAM}`;
      ctx.fillText(fmtStatValue(m.casa, isP), 78, ry + 14);

      ctx.textAlign = 'center';
      ctx.fillStyle = '#6B6480';
      ctx.font = `600 21px ${FONT_FAM}`;
      ctx.fillText(fitText(ctx, m.stat === 'Placar' ? 'Gols Marcados' : m.stat, 500), W / 2, ry + 14);

      ctx.textAlign = 'right';
      ctx.fillStyle = winB ? '#1565C0' : '#3A3548';
      ctx.font = (winB ? '800' : '600') + ` 24px ${FONT_FAM}`;
      ctx.fillText(fmtStatValue(m.fora, isP), W - 78, ry + 14);

      let ratio = 0.5;
      if (va > 0 || vb > 0) ratio = va / (va + vb);
      drawDualBar(ctx, 78, ry + 36, W - 156, 9, ratio);
    });
    y += medH + 22;

    // Card 4: Forma Recente (Últimos 5 jogos)
    fillRR(ctx, 40, y, W - 80, formH, 26, '#FFFFFF', '#E4DCF4', 2);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#221C35';
    ctx.font = `800 25px ${FONT_FAM}`;
    ctx.fillText('Forma Recente (últimos 5 jogos)', W / 2, y + 40);

    const extrairForma = arr => (Array.isArray(arr) ? arr : []).slice(0, 5).map(x => (x && x.resultado) ? String(x.resultado) : '').filter(Boolean);
    const fCasa = extrairForma(res.historico_casa);
    const fFora = extrairForma(res.historico_fora);

    ctx.font = `700 22px ${FONT_FAM}`;
    ctx.fillStyle = '#5E35B1'; ctx.fillText(fitText(ctx, nomeCasa, 420), W * 0.27, y + 86);
    ctx.fillStyle = '#1565C0'; ctx.fillText(fitText(ctx, nomeFora, 420), W * 0.73, y + 86);
    drawFormDots(ctx, fCasa, W * 0.27, y + 140, 22, 12);
    drawFormDots(ctx, fFora, W * 0.73, y + 140, 22, 12);

    drawBrandFooter(ctx, W, H);
    await exportarOuCompartilharCanvas(canvas, `previsao-${nomeCasa}-x-${nomeFora}.png`, `Previsão: ${nomeCasa} × ${nomeFora} — Oráculo da Bola`);
  }

  // -------------------------------------------------------------------------
  // TEMPLATE 2 (1080x1920): COMPARAR DOIS TIMES
  // -------------------------------------------------------------------------
  async function shareComparativoImagem(d, fmtFn) {
    const icon = await ensureCanvasReady();
    const ta = d.time_a || {};
    const tb = d.time_b || {};
    const h2h = d.h2h || {};
    const areas = d.areas || [];
    const byKey = {};
    areas.forEach(a => { byKey[a.key] = a; });

    const W = 1080, H = 1920;
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#F4F1FA';
    ctx.fillRect(0, 0, W, H);

    let y = drawBrandHeader(ctx, W, d.periodo_titulo || 'Comparativo', icon);

    // Hero roxo
    const heroH = 428;
    const hGrad = ctx.createLinearGradient(40, y, W - 40, y + heroH);
    hGrad.addColorStop(0, '#5E35B1');
    hGrad.addColorStop(1, '#7E57C2');
    fillRR(ctx, 40, y, W - 80, heroH, 28, hGrad);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const perBadge = `${d.periodo_titulo || 'Médio prazo'} • ${d.periodo_descricao || ''}`;
    fillRR(ctx, W / 2 - 280, y + 18, 560, 36, 18, 'rgba(255,255,255,0.18)');
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 18px ${FONT_FAM}`;
    ctx.fillText(fitText(ctx, perBadge.toUpperCase(), 530), W / 2, y + 36);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 34px ${FONT_FAM}`;
    ctx.fillText(fitText(ctx, d.veredito_titulo || 'Comparativo', W - 120), W / 2, y + 84);

    const apA = Number(ta.aproveitamento || 0);
    const apB = Number(tb.aproveitamento || 0);
    [{ t: ta, cx: W * 0.27, win: apA > apB }, { t: tb, cx: W * 0.73, win: apB > apA }].forEach(s => {
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `800 32px ${FONT_FAM}`;
      ctx.fillText(fitText(ctx, s.t.nome || '', 400), s.cx, y + 136);
      ctx.fillStyle = 'rgba(255,255,255,0.86)';
      ctx.font = `600 19px ${FONT_FAM}`;
      ctx.fillText(`${s.t.pais || ''} • ${s.t.jogos || 0} jogos`, s.cx, y + 168);

      fillRR(ctx, s.cx - 118, y + 190, 236, 82, 20, s.win ? '#FFD54F' : 'rgba(255,255,255,0.2)');
      ctx.fillStyle = s.win ? '#212121' : '#FFFFFF';
      ctx.font = `800 38px ${FONT_FAM}`;
      ctx.fillText(`${Number(s.t.aproveitamento || 0).toFixed(1)}%`, s.cx, y + 222);
      ctx.font = `700 16px ${FONT_FAM}`;
      ctx.fillText('Aproveitamento', s.cx, y + 255);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = `600 20px ${FONT_FAM}`;
      ctx.fillText(`${s.t.vitorias || 0}V · ${s.t.empates || 0}E · ${s.t.derrotas || 0}D`, s.cx, y + 294);
      drawFormDots(ctx, s.t.forma, s.cx, y + 332, 14, 8);
    });
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.font = `800 40px ${FONT_FAM}`;
    ctx.fillText('×', W / 2, y + 230);

    // Barra de indicadores vencidos
    const vaS = Number(d.vitorias_stats_a || 0);
    const vbS = Number(d.vitorias_stats_b || 0);
    const totS = (vaS + vbS) || 1;
    const bx = 84, bw = W - 168, by = y + 394;
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 20px ${FONT_FAM}`;
    ctx.textAlign = 'left'; ctx.fillText(`${fitText(ctx, ta.nome, 240)}: ${vaS}`, bx, by - 20);
    ctx.textAlign = 'center'; ctx.fillText('Indicadores vencidos', W / 2, by - 20);
    ctx.textAlign = 'right'; ctx.fillText(`${vbS} :${fitText(ctx, tb.nome, 240)}`, bx + bw, by - 20);
    const wA = Math.max(24, Math.min(bw - 24, (vaS / totS) * bw));
    ctx.save();
    rrPath(ctx, bx, by, bw, 16, 8);
    ctx.clip();
    ctx.fillStyle = '#FFD54F'; ctx.fillRect(bx, by, wA, 16);
    ctx.fillStyle = '#90CAF9'; ctx.fillRect(bx + wA + 4, by, bw - wA - 4, 16);
    ctx.restore();

    y += heroH + 22;

    // Card Áreas: 4 principais em grade 2x2 + faixa de Disciplina (todos os 19 indicadores!)
    const areasCardH = 958;
    fillRR(ctx, 40, y, W - 80, areasCardH, 26, '#FFFFFF', '#E4DCF4', 2);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#221C35';
    ctx.font = `800 28px ${FONT_FAM}`;
    ctx.fillText('Raio-X por Área do Jogo', W / 2, y + 42);

    ctx.font = `700 19px ${FONT_FAM}`;
    ctx.textAlign = 'left'; ctx.fillStyle = '#5E35B1'; ctx.fillText('● ' + fitText(ctx, ta.nome, 360), 70, y + 74);
    ctx.textAlign = 'right'; ctx.fillStyle = '#1565C0'; ctx.fillText(fitText(ctx, tb.nome, 360) + ' ●', W - 70, y + 74);

    function drawAreaBox(ar, ax, ay, aw, ah) {
      if (!ar) return;
      fillRR(ctx, ax, ay, aw, ah, 20, '#FAF8FD', '#E9E1F6', 2);
      const cleanTitle = String(ar.label || '').replace(/^[^\w\sÀ-ÿ]+\s*/, '');
      ctx.textAlign = 'left';
      ctx.fillStyle = '#221C35';
      ctx.font = `800 22px ${FONT_FAM}`;
      ctx.fillText(fitText(ctx, cleanTitle, aw - 190), ax + 18, ay + 34);

      const bBg = ar.vencedor === 'a' ? '#EDE7F6' : (ar.vencedor === 'b' ? '#E3F2FD' : '#ECEFF1');
      const bFg = ar.vencedor === 'a' ? '#4527A0' : (ar.vencedor === 'b' ? '#1565C0' : '#546E7A');
      const bTxt = ar.vencedor === 'a' ? fitText(ctx, ta.nome, 150) : (ar.vencedor === 'b' ? fitText(ctx, tb.nome, 150) : 'Equilibrado');
      ctx.font = `700 17px ${FONT_FAM}`;
      const pillW = Math.min(176, ctx.measureText(bTxt).width + 24);
      fillRR(ctx, ax + aw - 16 - pillW, ay + 18, pillW, 32, 16, bBg);
      ctx.fillStyle = bFg;
      ctx.textAlign = 'center';
      ctx.fillText(bTxt, ax + aw - 16 - pillW / 2, ay + 34);

      const mets = (ar.metricas || []).slice(0, 5);
      const step = Math.min(48, (ah - 68) / Math.max(1, mets.length));
      mets.forEach((m, mi) => {
        const my = ay + 80 + mi * step;
        if (mi > 0) {
          ctx.fillStyle = '#EFEAF7';
          ctx.fillRect(ax + 16, my - step / 2, aw - 32, 1.5);
        }
        ctx.textAlign = 'left';
        ctx.fillStyle = m.vencedor === 'a' ? '#5E35B1' : '#3E3850';
        ctx.font = (m.vencedor === 'a' ? '800' : '600') + ` 22px ${FONT_FAM}`;
        ctx.fillText(fmtFn(m.valor_a, m.fmt), ax + 18, my);

        ctx.textAlign = 'center';
        ctx.fillStyle = '#6B6480';
        ctx.font = `600 18px ${FONT_FAM}`;
        ctx.fillText(fitText(ctx, m.label, aw - 180), ax + aw / 2, my);

        ctx.textAlign = 'right';
        ctx.fillStyle = m.vencedor === 'b' ? '#1565C0' : '#3E3850';
        ctx.font = (m.vencedor === 'b' ? '800' : '600') + ` 22px ${FONT_FAM}`;
        ctx.fillText(fmtFn(m.valor_b, m.fmt), ax + aw - 18, my);
      });
    }

    const colW = 468, topRowH = 316, midRowH = 316;
    drawAreaBox(byKey.ataque || areas[0], 64, y + 96, colW, topRowH);
    drawAreaBox(byKey.defesa || areas[1], 64 + colW + 16, y + 96, colW, topRowH);
    drawAreaBox(byKey.controle || areas[2], 64, y + 96 + topRowH + 16, colW, midRowH);
    drawAreaBox(byKey.nivel || areas[4] || areas[3], 64 + colW + 16, y + 96 + topRowH + 16, colW, midRowH);

    // Faixa horizontal Disciplina
    const arDisc = byKey.disciplina;
    if (arDisc) {
      const dy = y + 96 + topRowH + 16 + midRowH + 16;
      const dh = 180;
      drawAreaBox(arDisc, 64, dy, colW * 2 + 16, dh);
    }

    y += areasCardH + 22;

    // Card Confronto Direto no Período
    const h2hH = Math.max(190, H - 96 - y);
    fillRR(ctx, 40, y, W - 80, h2hH, 26, '#FFFFFF', '#E4DCF4', 2);
    const hTot = Number(h2h.total_jogos || 0);
    const hSub = hTot === 0 ? 'Nenhum jogo' : (hTot === 1 ? '1 jogo' : `${hTot} jogos`);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#221C35';
    ctx.font = `800 26px ${FONT_FAM}`;
    ctx.fillText(`Confronto Direto no Período (${hSub})`, W / 2, y + 44);
    if (!hTot) {
      ctx.fillStyle = '#6B6480';
      ctx.font = `600 24px ${FONT_FAM}`;
      ctx.fillText('Nenhum jogo entre os dois times neste período.', W / 2, y + h2hH * 0.62);
    } else {
      ctx.font = `800 48px ${FONT_FAM}`;
      ctx.fillStyle = '#5E35B1'; ctx.fillText(String(h2h.vitorias_a || 0), W * 0.24, y + 96);
      ctx.fillStyle = '#78909C'; ctx.fillText(String(h2h.empates || 0), W * 0.50, y + 96);
      ctx.fillStyle = '#1565C0'; ctx.fillText(String(h2h.vitorias_b || 0), W * 0.76, y + 96);

      ctx.fillStyle = '#6B6480';
      ctx.font = `600 20px ${FONT_FAM}`;
      ctx.fillText(`Vitórias ${fitText(ctx, ta.nome, 240)}`, W * 0.24, y + 136);
      ctx.fillText('Empates', W * 0.50, y + 136);
      ctx.fillText(`Vitórias ${fitText(ctx, tb.nome, 240)}`, W * 0.76, y + 136);

      ctx.fillStyle = '#4A4458';
      ctx.font = `700 21px ${FONT_FAM}`;
      ctx.fillText(`Gols no confronto:  ${h2h.gols_a || 0}  ×  ${h2h.gols_b || 0}`, W / 2, y + 172);
    }

    drawBrandFooter(ctx, W, H);
    await exportarOuCompartilharCanvas(canvas, `comparativo-${ta.nome}-x-${tb.nome}.png`, `Comparativo: ${ta.nome} × ${tb.nome} — Oráculo da Bola`);
  }

  // -------------------------------------------------------------------------
  // TEMPLATE 3 (1080x1320..1920): RANKINGS E ESTATÍSTICAS
  // -------------------------------------------------------------------------
  async function shareRankingImagem(rk, resumoTexto, mostrarPais, defaultPais, modoPadrao) {
    const icon = await ensureCanvasReady();
    const itens = (rk.itens || []).slice(0, 15);
    const rkModo = rk.modo || modoPadrao || 'media';
    const rkIsPct = Boolean(rk.is_percent) || rk.stat_key === 'posse_de_bola' || rk.stat_key === 'duelos';

    const W = 1080;
    const rowH = itens.length <= 10 ? 116 : 92;
    const headerCardH = 166;
    const cardH = headerCardH + itens.length * rowH + 28;
    const H = Math.min(1920, Math.max(1180, 190 + cardH + 100));
    const effCardH = H - 190 - 96;
    const effRowH = (effCardH - headerCardH - 22) / Math.max(1, itens.length);

    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#F4F1FA';
    ctx.fillRect(0, 0, W, H);

    const y = drawBrandHeader(ctx, W, rkModo === 'total' ? 'Ranking Totais' : 'Ranking Médias', icon);
    fillRR(ctx, 40, y, W - 80, effCardH, 26, '#FFFFFF', '#E4DCF4', 2);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#221C35';
    ctx.font = `800 42px ${FONT_FAM}`;
    ctx.fillText(fitText(ctx, rk.stat_nome || 'Ranking', W - 140), W / 2, y + 54);

    ctx.fillStyle = '#6B6480';
    ctx.font = `600 22px ${FONT_FAM}`;
    const subLines = wrapLines(ctx, resumoTexto || '', W - 140, 2);
    subLines.forEach((ln, li) => {
      ctx.fillText(ln, W / 2, y + 104 + li * 28);
    });

    // Valor máximo para barra proporcional
    const valsNum = itens.map(it => {
      let n = Number(rkModo === 'total' ? (it.total ?? it.valor ?? 0) : (it.media ?? it.valor ?? 0));
      if (rkIsPct && n > 0 && n <= 1.0) n *= 100;
      return Number.isFinite(n) ? Math.max(0, n) : 0;
    });
    const maxV = Math.max(0.01, ...valsNum);

    itens.forEach((it, idx) => {
      const ry = y + headerCardH + idx * effRowH;
      if (idx > 0) {
        ctx.fillStyle = '#EFEBF6';
        ctx.fillRect(74, ry, W - 148, 2);
      }
      const cy = ry + effRowH * 0.44;

      // Posição (pódio colorido top 3)
      const medalBg = idx === 0 ? '#FFD54F' : (idx === 1 ? '#E0E0E0' : (idx === 2 ? '#FFCC80' : '#F3EFFA'));
      const medalFg = idx <= 2 ? '#212121' : '#5E35B1';
      fillRR(ctx, 74, cy - 22, 52, 44, 14, medalBg);
      ctx.fillStyle = medalFg;
      ctx.textAlign = 'center';
      ctx.font = `800 24px ${FONT_FAM}`;
      ctx.fillText(`${idx + 1}`, 100, cy + 1);

      // Nome e país
      const paisTxt = it.pais || defaultPais || '';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#221C35';
      ctx.font = `700 27px ${FONT_FAM}`;
      if (mostrarPais && paisTxt) {
        ctx.fillText(fitText(ctx, it.time || '', 540), 144, cy - 11);
        ctx.fillStyle = '#756F86';
        ctx.font = `600 19px ${FONT_FAM}`;
        ctx.fillText(fitText(ctx, paisTxt, 480), 144, cy + 18);
      } else {
        ctx.fillText(fitText(ctx, it.time || '', 540), 144, cy);
      }

      // Valor + pill jogos
      let valFmt = '-';
      const num = valsNum[idx];
      if (rkIsPct) valFmt = num.toFixed(1) + '%';
      else if (rkModo === 'total' && Math.abs(num - Math.round(num)) < 1e-6) valFmt = Math.round(num).toLocaleString('pt-BR');
      else valFmt = num.toFixed(2);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#5E35B1';
      ctx.font = `800 32px ${FONT_FAM}`;
      ctx.fillText(valFmt, W - 76, cy);

      const valW = ctx.measureText(valFmt).width;
      const jTxt = `${it.jogos || 0}J`;
      ctx.font = `700 19px ${FONT_FAM}`;
      const jW = ctx.measureText(jTxt).width + 24;
      fillRR(ctx, W - 94 - valW - jW, cy - 17, jW, 34, 17, '#F1ECF9');
      ctx.fillStyle = '#5E35B1';
      ctx.textAlign = 'center';
      ctx.fillText(jTxt, W - 94 - valW - jW / 2, cy + 1);

      // Barra proporcional abaixo da linha
      const barY = ry + effRowH - 18;
      const barW = W - 220;
      fillRR(ctx, 144, barY, barW, 8, 4, '#EFEBF6');
      fillRR(ctx, 144, barY, Math.max(24, (num / maxV) * barW), 8, 4, idx === 0 ? '#5E35B1' : '#9575CD');
    });

    drawBrandFooter(ctx, W, H);
    await exportarOuCompartilharCanvas(canvas, `ranking-${rk.stat_nome || 'stats'}.png`, `Ranking: ${rk.stat_nome} — Oráculo da Bola`);
  }

  // -------------------------------------------------------------------------
  // TEMPLATE 4 (1080x1920): HISTÓRICO — DETALHE DA PARTIDA
  // -------------------------------------------------------------------------
  async function shareJogoHistoricoImagem(d) {
    const icon = await ensureCanvasReady();
    const allItens = [];
    (d.grupos || []).forEach(g => {
      (g.itens || []).forEach(it => allItens.push(it));
    });
    const prio = [
      'posse', 'gols esperados', 'grandes chances', 'finalizações', 'chutes no gol',
      'escanteios', 'passes certos', 'desarmes', 'interceptações', 'duelos',
      'faltas', 'cartões amarelos'
    ];
    const escolhidos = [];
    const vistos = new Set();
    prio.forEach(kw => {
      const found = allItens.find(it => !vistos.has(it.nome) && String(it.nome || '').toLowerCase().includes(kw));
      if (found && escolhidos.length < 12) { vistos.add(found.nome); escolhidos.push(found); }
    });
    allItens.forEach(it => {
      if (escolhidos.length < 12 && !vistos.has(it.nome)) { vistos.add(it.nome); escolhidos.push(it); }
    });

    const W = 1080, H = 1920;
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#F4F1FA';
    ctx.fillRect(0, 0, W, H);

    let y = drawBrandHeader(ctx, W, 'Placar e Stats', icon);

    // Hero Placar
    const heroH = 268;
    const hGrad = ctx.createLinearGradient(40, y, W - 40, y + heroH);
    hGrad.addColorStop(0, '#5E35B1');
    hGrad.addColorStop(1, '#7E57C2');
    fillRR(ctx, 40, y, W - 80, heroH, 26, hGrad);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = `700 23px ${FONT_FAM}`;
    ctx.fillText(fitText(ctx, `${d.nome_liga || ''}  •  ${d.data || ''}`, W - 140), W / 2, y + 48);

    fillRR(ctx, W / 2 - 102, y + 90, 204, 88, 22, '#FFFFFF');
    ctx.fillStyle = '#4527A0';
    ctx.font = `800 54px ${FONT_FAM}`;
    ctx.fillText(`${d.placar_casa ?? '-'} × ${d.placar_fora ?? '-'}`, W / 2, y + 135);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `800 32px ${FONT_FAM}`;
    ctx.textAlign = 'right';
    ctx.fillText(fitText(ctx, d.time_casa || '', 340), W / 2 - 124, y + 134);
    ctx.textAlign = 'left';
    ctx.fillText(fitText(ctx, d.time_fora || '', 340), W / 2 + 124, y + 134);

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.86)';
    ctx.font = `600 20px ${FONT_FAM}`;
    const subInfo = d.estadio ? `${d.estadio}  •  ${d.total_stats || 0} estatísticas` : `${d.total_stats || 0} estatísticas registradas nesta partida`;
    ctx.fillText(fitText(ctx, subInfo, W - 140), W / 2, y + 222);

    y += heroH + 22;

    // Card Estatísticas (até 12 principais com barras)
    const statsH = H - 96 - y;
    fillRR(ctx, 40, y, W - 80, statsH, 26, '#FFFFFF', '#E4DCF4', 2);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#221C35';
    ctx.font = `800 28px ${FONT_FAM}`;
    ctx.fillText('Principais Estatísticas da Partida', W / 2, y + 46);

    ctx.font = `700 20px ${FONT_FAM}`;
    ctx.textAlign = 'left'; ctx.fillStyle = '#5E35B1'; ctx.fillText('● ' + fitText(ctx, d.time_casa || '', 360), 78, y + 84);
    ctx.textAlign = 'right'; ctx.fillStyle = '#1565C0'; ctx.fillText(fitText(ctx, d.time_fora || '', 360) + ' ●', W - 78, y + 84);

    if (!escolhidos.length) {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#6B6480';
      ctx.font = `600 24px ${FONT_FAM}`;
      ctx.fillText('Partida registrada apenas com placar final.', W / 2, y + statsH / 2);
    } else {
      const rowStep = (statsH - 120) / escolhidos.length;
      escolhidos.forEach((it, idx) => {
        const ry = y + 114 + idx * rowStep;
        const cn = it.casa_num, fn = it.fora_num;
        const cWin = cn != null && fn != null && cn > fn;
        const fWin = cn != null && fn != null && fn > cn;

        ctx.textAlign = 'left';
        ctx.fillStyle = cWin ? '#5E35B1' : '#3A3548';
        ctx.font = (cWin ? '800' : '600') + ` 26px ${FONT_FAM}`;
        ctx.fillText(String(it.casa_fmt || '-'), 78, ry + 18);

        ctx.textAlign = 'center';
        ctx.fillStyle = '#6B6480';
        ctx.font = `600 22px ${FONT_FAM}`;
        ctx.fillText(fitText(ctx, it.nome || '', 540), W / 2, ry + 18);

        ctx.textAlign = 'right';
        ctx.fillStyle = fWin ? '#1565C0' : '#3A3548';
        ctx.font = (fWin ? '800' : '600') + ` 26px ${FONT_FAM}`;
        ctx.fillText(String(it.fora_fmt || '-'), W - 78, ry + 18);

        let ratio = 0.5;
        if (cn != null && fn != null && (cn > 0 || fn > 0)) {
          ratio = cn / (cn + fn);
        }
        drawDualBar(ctx, 78, ry + 44, W - 156, 11, ratio);
      });
    }

    drawBrandFooter(ctx, W, H);
    await exportarOuCompartilharCanvas(canvas, `jogo-${d.time_casa}-x-${d.time_fora}.png`, `${d.time_casa} ${d.placar_casa} × ${d.placar_fora} ${d.time_fora} — Oráculo da Bola`);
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
      <label class="neutral-toggle-bar ${checked ? 'checked' : ''}" data-no-share="1">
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
      const shareProbBtnHtml = `
        <div style="margin:0 0 12px;" data-no-share="1">
          <button type="button" id="probBtnShareImg" class="share-img-btn">${SVG_SHARE_ICO} Compartilhar resultado em imagem</button>
        </div>`;
      body.innerHTML =
        (podeAlternarNeutro ? buildNeutralToggleHtml(isNeutroFinal, false) : '') +
        shareProbBtnHtml +
        buildPredictionResultHtml(data, nomeCasa, nomeFora, isNeutroFinal);
      bindNeutralToggle();
      const btnProbShare = document.getElementById('probBtnShareImg');
      if (btnProbShare) {
        btnProbShare.addEventListener('click', async () => {
          btnProbShare.disabled = true;
          try {
            await sharePrevisaoImagem(data, nomeCasa, nomeFora, isNeutroFinal);
          } finally {
            btnProbShare.disabled = false;
          }
        });
      }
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
  // 0. HOME DASHBOARD — SIMULADOR RÁPIDO + JOGOS DE HOJE / AMANHÃ
  // =========================================================================
  const hqRoot = document.getElementById('homeQuickApp');
  if (hqRoot) {
    let hqCasa = null;
    let hqFora = null;
    let hqSlot = 'casa';

    const btnCasa = document.getElementById('hqBtnCasa');
    const btnFora = document.getElementById('hqBtnFora');
    const valCasa = document.getElementById('hqValCasa');
    const valFora = document.getElementById('hqValFora');
    const lblCasa = document.getElementById('hqLblCasa');
    const lblFora = document.getElementById('hqLblFora');
    const chkNeutro = document.getElementById('hqCampoNeutro');
    const btnSimular = document.getElementById('hqBtnSimular');

    const searchOverlay = document.getElementById('teamSearchOverlay');
    const searchInput = document.getElementById('teamSearchInput');
    const searchClear = document.getElementById('teamSearchClear');
    const searchList = document.getElementById('teamSearchList');

    function updateHqUI() {
      const neutro = chkNeutro && chkNeutro.checked;
      if (lblCasa) lblCasa.textContent = neutro ? 'Time A' : 'Time da Casa';
      if (lblFora) lblFora.textContent = neutro ? 'Time B' : 'Visitante';
      if (valCasa) {
        valCasa.textContent = hqCasa ? cleanTeamName(hqCasa.nome) : 'Escolher time...';
        valCasa.classList.toggle('placeholder', !hqCasa);
      }
      if (valFora) {
        valFora.textContent = hqFora ? cleanTeamName(hqFora.nome) : 'Escolher time...';
        valFora.classList.toggle('placeholder', !hqFora);
      }
      if (btnSimular) btnSimular.disabled = !(hqCasa && hqFora);
    }

    function openHqSearch(slot) {
      if (!searchOverlay || !searchInput) return;
      hqSlot = slot;
      searchOverlay.classList.add('open');
      document.body.style.overflow = 'hidden';
      searchInput.value = '';
      if (searchClear) searchClear.style.display = 'none';
      if (searchList) {
        searchList.innerHTML = '<div style="text-align:center;color:var(--muted);padding:30px 12px;">Digite pelo menos 2 letras para buscar um time ou seleção...</div>';
      }
      setTimeout(() => searchInput.focus(), 60);
    }

    if (btnCasa) btnCasa.addEventListener('click', () => openHqSearch('casa'));
    if (btnFora) btnFora.addEventListener('click', () => openHqSearch('fora'));
    if (chkNeutro) chkNeutro.addEventListener('change', updateHqUI);

    let hqTimer = null;
    async function runHqSearch() {
      const q = normSpaces(searchInput.value);
      if (searchClear) searchClear.style.display = searchInput.value ? 'block' : 'none';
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
        searchList.innerHTML = teams.map(t => {
          const nomeLimpo = t.nome_curto || cleanTeamName(t.nome);
          const paisTxt = t.pais || 'Internacional';
          const nomeCompleto = nomeLimpo + ' (' + paisTxt + ')';
          return `
          <button type="button" class="list-card" data-tid="${escHtml(t.id)}" data-tnome="${escHtml(nomeCompleto)}">
            <div>
              <div class="list-card-title">${escHtml(nomeLimpo)}</div>
              <div class="list-card-sub">${escHtml(paisTxt)}</div>
            </div>
            <span class="list-card-arrow">›</span>
          </button>`;
        }).join('');
        searchList.querySelectorAll('.list-card').forEach(btn => {
          btn.addEventListener('click', () => {
            const chosen = { id: Number(btn.dataset.tid), nome: btn.dataset.tnome };
            if (hqSlot === 'casa') hqCasa = chosen;
            else hqFora = chosen;
            fecharOverlay('teamSearchOverlay');
            updateHqUI();
          });
        });
      } catch (_) {
        searchList.innerHTML = '<div class="card" style="color:#C62828;text-align:center;">Erro ao buscar times. Tente novamente.</div>';
      }
    }

    if (searchInput) {
      searchInput.addEventListener('input', () => {
        clearTimeout(hqTimer);
        hqTimer = setTimeout(runHqSearch, 300);
      });
    }
    if (searchClear) {
      searchClear.addEventListener('click', () => {
        searchInput.value = '';
        searchClear.style.display = 'none';
        searchInput.focus();
        searchList.innerHTML = '<div style="text-align:center;color:var(--muted);padding:30px 12px;">Digite pelo menos 2 letras para buscar...</div>';
      });
    }
    if (btnSimular) {
      btnSimular.addEventListener('click', () => {
        if (!hqCasa || !hqFora) return;
        if (String(hqCasa.id) === String(hqFora.id)) {
          alert('Selecione dois times diferentes para simular.');
          return;
        }
        abrirTelaProbabilidade({
          modelo: 'Vale_Tudo',
          id_casa: hqCasa.id,
          id_fora: hqFora.id,
          game_date: new Date().toISOString().slice(0, 10),
          campo_neutro: Boolean(chkNeutro && chkNeutro.checked)
        }, hqCasa.nome, hqFora.nome);
      });
    }

    // Abas Hoje / Amanhã
    hqRoot.querySelectorAll('.hq-tab-btn').forEach(tab => {
      tab.addEventListener('click', () => {
        const target = tab.dataset.tab;
        hqRoot.querySelectorAll('.hq-tab-btn').forEach(t => t.classList.toggle('active', t === tab));
        hqRoot.querySelectorAll('.hq-tab-pane').forEach(p => p.classList.toggle('active', p.dataset.pane === target));
      });
    });

    // Clique nos jogos do feed da Home
    hqRoot.querySelectorAll('.hq-match-item').forEach(btn => {
      btn.addEventListener('click', () => {
        abrirTelaProbabilidade({
          modelo: btn.dataset.modelo || 'Vale_Tudo',
          id_casa: Number(btn.dataset.idCasa),
          id_fora: Number(btn.dataset.idFora),
          game_date: btn.dataset.dataJogo,
          campo_neutro: btn.dataset.campoNeutro === '1'
        }, btn.dataset.nomeCasa, btn.dataset.nomeFora);
      });
    });

    // Botão Astro central: na Home, leva direto ao simulador rápido
    const fabSim = document.getElementById('bnFabSimular');
    if (fabSim) {
      fabSim.addEventListener('click', (e) => {
        e.preventDefault();
        window.scrollTo({ top: 0, behavior: 'smooth' });
        setTimeout(() => openHqSearch(hqCasa ? 'fora' : 'casa'), 220);
      });
    }

    updateHqUI();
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
        searchList.innerHTML = teams.map(t => {
          const nomeLimpo = t.nome_curto || cleanTeamName(t.nome);
          const paisTxt = t.pais || 'Internacional';
          const nomeCompleto = nomeLimpo + ' (' + paisTxt + ')';
          return `
          <button type="button" class="list-card" data-tid="${escHtml(t.id)}" data-tnome="${escHtml(nomeCompleto)}">
            <div>
              <div class="list-card-title">${escHtml(nomeLimpo)}</div>
              <div class="list-card-sub">${escHtml(paisTxt)}</div>
            </div>
            <span class="list-card-arrow">›</span>
          </button>`;
        }).join('');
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
    const suggestBox = document.getElementById('histSuggest');
    const statusBox = document.getElementById('histStatus');
    const anosBox = document.getElementById('histAnos');
    const ligaSel = document.getElementById('histLiga');
    const listaEl = document.getElementById('histLista');
    const resumoEl = document.getElementById('histResumo');
    const btnMais = document.getElementById('histCarregarMais');
    const detailOverlay = document.getElementById('matchDetailOverlay');
    const detailBody = document.getElementById('matchDetailBody');

    let selectedTeam = null;
    let selectedStatus = 'todos';
    let selectedAno = '';
    let selectedLiga = '';
    let jogos = [];
    let total = 0;
    let totalFuturos = 0;
    let totalPassados = 0;
    let hasMore = false;
    let suggestTimer = null;
    let suggestSeq = 0;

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
      const q = selectedTeam ? '' : normSpaces(qInput.value);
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
      if (selectedTeam && selectedTeam.id) {
        params.set('team_id', String(selectedTeam.id));
      } else if (q) {
        params.set('q', q);
      }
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
          <div style="margin:0 0 12px;" data-no-share="1">
            <button type="button" id="histBtnShareImg" class="share-img-btn">${SVG_SHARE_ICO} Compartilhar jogo em imagem</button>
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
        const btnHistShare = document.getElementById('histBtnShareImg');
        if (btnHistShare) {
          btnHistShare.addEventListener('click', async () => {
            btnHistShare.disabled = true;
            try {
              await shareJogoHistoricoImagem(d);
            } finally {
              btnHistShare.disabled = false;
            }
          });
        }
      } catch (_) {
        detailBody.innerHTML = '<div class="card" style="color:#C62828;text-align:center;">Erro ao carregar estatísticas da partida.</div>';
      }
    }

    function fecharSugestoes() {
      if (suggestBox) {
        suggestBox.style.display = 'none';
        suggestBox.innerHTML = '';
      }
    }

    async function buscarSugestoesTimes(q) {
      if (!suggestBox) return;
      const mySeq = ++suggestSeq;
      suggestBox.style.display = 'block';
      suggestBox.innerHTML = '<div class="hist-suggest-msg">Buscando times...</div>';
      try {
        const resp = await fetch(API_BASE + '/search_teams?q=' + encodeURIComponent(q));
        const teams = await resp.json();
        if (mySeq !== suggestSeq) return;
        if (!Array.isArray(teams) || !teams.length) {
          suggestBox.innerHTML = '<div class="hist-suggest-msg">Nenhum time encontrado.</div>';
          return;
        }
        suggestBox.innerHTML = teams.slice(0, 20).map(t => {
          const nomeLimpo = t.nome_curto || cleanTeamName(t.nome);
          const paisTxt = t.pais || 'Internacional';
          return `
            <button type="button" class="hist-suggest-item" data-tid="${escHtml(t.id)}" data-tnome="${escHtml(nomeLimpo)}" data-tpais="${escHtml(paisTxt)}">
              <div>
                <div class="hist-suggest-name">${escHtml(nomeLimpo)}</div>
                <div class="hist-suggest-sub">${escHtml(paisTxt)}</div>
              </div>
              <span class="list-card-arrow">›</span>
            </button>`;
        }).join('');
        suggestBox.querySelectorAll('.hist-suggest-item').forEach(btn => {
          btn.addEventListener('click', () => {
            const tid = btn.dataset.tid;
            const tnome = btn.dataset.tnome || '';
            const tpais = btn.dataset.tpais || 'Internacional';
            selectedTeam = { id: tid, nome: tnome, pais: tpais };
            qInput.value = `${tnome} (${tpais})`;
            qClear.style.display = 'block';
            fecharSugestoes();
            selectedLiga = '';
            buscarJogos(true);
          });
        });
      } catch (_) {
        if (mySeq !== suggestSeq) return;
        suggestBox.innerHTML = '<div class="hist-suggest-msg" style="color:#C62828;">Erro ao buscar times.</div>';
      }
    }

    qInput.addEventListener('input', () => {
      const raw = qInput.value;
      qClear.style.display = raw ? 'block' : 'none';
      selectedTeam = null;
      clearTimeout(suggestTimer);
      const clean = normSpaces(raw);
      if (!clean) {
        fecharSugestoes();
        selectedLiga = '';
        buscarJogos(true);
        return;
      }
      if (clean.length < 2) {
        if (suggestBox) {
          suggestBox.style.display = 'block';
          suggestBox.innerHTML = '<div class="hist-suggest-msg">Digite pelo menos 2 letras para ver os times...</div>';
        }
        return;
      }
      // Mostra opções de times na caixa SEM buscar jogos lá embaixo ainda
      suggestTimer = setTimeout(() => buscarSugestoesTimes(clean), 280);
    });
    qInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        clearTimeout(suggestTimer);
        fecharSugestoes();
        selectedLiga = '';
        buscarJogos(true);
      }
    });
    qClear.addEventListener('click', () => {
      clearTimeout(suggestTimer);
      qInput.value = '';
      qClear.style.display = 'none';
      selectedTeam = null;
      fecharSugestoes();
      selectedLiga = '';
      buscarJogos(true);
    });
    document.addEventListener('click', (e) => {
      if (suggestBox && !suggestBox.contains(e.target) && e.target !== qInput) {
        fecharSugestoes();
      }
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
  // 3.5. MELHORES STATS COM FILTROS COMBINÁVEIS (/melhores-stats/ e /melhores-stats/<slug>/)
  // =========================================================================
  const msRoot = document.getElementById('melhoresStatsApp');
  if (msRoot) {
    const defaultLiga = (msRoot.dataset.defaultLiga || '').trim();
    const defaultLigaNome = (msRoot.dataset.defaultLigaNome || '').trim();
    const autoLoad = msRoot.dataset.autoLoad === '1';

    const nBox = document.getElementById('msNJogosChips');
    const nCustom = document.getElementById('msNJogosCustom');
    const mandoBox = document.getElementById('msMandoChips');
    const paisSel = document.getElementById('msPais');
    const ligaSel = document.getElementById('msLiga');
    const anoSel = document.getElementById('msAno');
    const statSel = document.getElementById('msStat');
    const modoSel = document.getElementById('msModo');
    const contSel = document.getElementById('msContinente');
    const tipoSel = document.getElementById('msTipo');
    const ordemSel = document.getElementById('msOrdem');
    const topBox = document.getElementById('msTopChips');
    const minSel = document.getElementById('msMinJogos');
    const btnAplicar = document.getElementById('msAplicar');
    const btnLimpar = document.getElementById('msLimpar');
    const resumoEl = document.getElementById('msResumo');
    const resultadosEl = document.getElementById('msResultados');

    let allLigas = [];
    let state = {
      n_jogos: 5,
      mando: 'todos',
      pais: '',
      liga_id: defaultLiga,
      ano: defaultLiga ? '' : String(new Date().getFullYear()),
      stat: '',
      continente: '',
      tipo: 'todos',
      ordem: 'desc',
      modo: 'media',
      top: '5',
      min_jogos: '',
    };

    const nPresets = [
      { val: 3, label: '3 jogos' },
      { val: 5, label: '5 jogos' },
      { val: 8, label: '8 jogos' },
      { val: 10, label: '10 jogos' },
      { val: 15, label: '15 jogos' },
      { val: 20, label: '20 jogos' },
      { val: 30, label: '30 jogos' },
      { val: 0, label: 'Todos' },
    ];
    const mandoPresets = [
      { val: 'todos', label: 'Geral' },
      { val: 'casa', label: 'Em Casa' },
      { val: 'fora', label: 'Fora' },
    ];
    const topPresets = [
      { val: '5', label: 'Top 5' },
      { val: '10', label: 'Top 10' },
      { val: '15', label: 'Top 15' },
      { val: '20', label: 'Top 20' },
      { val: '30', label: 'Top 30' },
      { val: '50', label: 'Top 50' },
    ];

    function renderNJogosChips() {
      nBox.innerHTML = '';
      const ehPreset = nPresets.some(p => p.val === state.n_jogos);
      nPresets.forEach(p => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip' + (state.n_jogos === p.val ? ' active' : '');
        b.textContent = p.label;
        b.addEventListener('click', () => {
          state.n_jogos = p.val;
          if (nCustom) nCustom.value = '';
          renderNJogosChips();
          buscarMelhoresStats();
        });
        nBox.appendChild(b);
      });
      if (!ehPreset && state.n_jogos > 0) {
        const bc = document.createElement('button');
        bc.type = 'button';
        bc.className = 'chip active';
        bc.textContent = `${state.n_jogos} jogos`;
        nBox.appendChild(bc);
      }
    }

    function renderMandoChips() {
      mandoBox.innerHTML = '';
      mandoPresets.forEach(p => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip' + (state.mando === p.val ? ' active' : '');
        b.textContent = p.label;
        b.addEventListener('click', () => {
          state.mando = p.val;
          renderMandoChips();
          buscarMelhoresStats();
        });
        mandoBox.appendChild(b);
      });
    }

    function renderTopChips() {
      if (!topBox) return;
      topBox.innerHTML = '';
      topPresets.forEach(p => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'chip' + (String(state.top) === p.val ? ' active' : '');
        b.textContent = p.label;
        b.addEventListener('click', () => {
          state.top = p.val;
          renderTopChips();
          buscarMelhoresStats();
        });
        topBox.appendChild(b);
      });
    }

    function popularLigasFiltradas() {
      const prev = state.liga_id;
      const filtradas = allLigas.filter(l => {
        if (state.pais && l.pais !== state.pais) return false;
        if (state.continente && l.continente !== state.continente) return false;
        if (state.tipo && state.tipo !== 'todos' && l.tipo !== state.tipo) return false;
        return true;
      });
      ligaSel.innerHTML = '<option value="">Todas as Ligas / Copas</option>';
      let found = false;
      filtradas.forEach(l => {
        const opt = document.createElement('option');
        opt.value = String(l.id);
        opt.textContent = l.pais ? `${l.nome} (${l.pais})` : l.nome;
        if (String(l.id) === String(prev)) found = true;
        ligaSel.appendChild(opt);
      });
      if (!found && prev) {
        state.liga_id = '';
      }
      ligaSel.value = state.liga_id;
    }

    async function carregarFiltrosMS() {
      try {
        const r = await fetch(API_BASE + '/melhores_stats/filtros');
        const d = await r.json();
        allLigas = d.ligas || [];

        paisSel.innerHTML = '<option value="">Todos os países</option>';
        (d.paises || []).forEach(p => {
          const o = document.createElement('option');
          o.value = p;
          o.textContent = p;
          paisSel.appendChild(o);
        });

        contSel.innerHTML = '<option value="">Todos os continentes</option>';
        (d.continentes || []).forEach(c => {
          const o = document.createElement('option');
          o.value = c.key;
          o.textContent = c.label;
          contSel.appendChild(o);
        });

        anoSel.innerHTML = '<option value="">Todos os anos</option>';
        (d.anos || []).forEach(a => {
          const o = document.createElement('option');
          o.value = String(a);
          o.textContent = String(a);
          anoSel.appendChild(o);
        });
        if (state.ano && (d.anos || []).includes(Number(state.ano))) {
          anoSel.value = state.ano;
        } else {
          state.ano = '';
          anoSel.value = '';
        }

        statSel.innerHTML = '<option value="">Todas as estatísticas</option>';
        (d.estatisticas || []).forEach(s => {
          const o = document.createElement('option');
          o.value = s.key;
          o.textContent = s.label;
          statSel.appendChild(o);
        });

        popularLigasFiltradas();
        if (defaultLiga) {
          state.liga_id = defaultLiga;
          ligaSel.value = defaultLiga;
        }
        if (autoLoad) {
          buscarMelhoresStats();
        }
      } catch (_) {
        if (resumoEl) resumoEl.textContent = 'Não foi possível carregar os filtros da API agora.';
      }
    }

    function montarTextoResumo(d) {
      const f = d.filtros_aplicados || {};
      const partes = [];
      partes.push(f.n_jogos === 0 ? 'Todos os jogos do período' : `Últimos ${f.n_jogos} jogos`);
      if (f.mando === 'casa') partes.push('Em casa');
      else if (f.mando === 'fora') partes.push('Fora de casa');
      if (state.liga_id) {
        const lObj = allLigas.find(x => String(x.id) === String(state.liga_id));
        partes.push(lObj ? lObj.nome : (defaultLigaNome || `Liga #${state.liga_id}`));
      } else if (f.pais) {
        partes.push(f.pais);
      } else if (f.continente) {
        partes.push(f.continente);
      } else {
        partes.push('Todas as ligas');
      }
      if (f.ano) partes.push(String(f.ano));
      if (f.tipo === 'liga') partes.push('Só Ligas');
      else if (f.tipo === 'copa') partes.push('Só Copas');
      const ehTotal = f.modo === 'total';
      partes.push(
        f.ordem === 'asc'
          ? (ehTotal ? 'Menores totais' : 'Menores médias')
          : (ehTotal ? 'Maiores totais' : 'Maiores médias')
      );
      if (f.top) partes.push(`Top ${f.top}`);
      return `${partes.join(' • ')} — ${(d.total_jogos_analisados || 0).toLocaleString('pt-BR')} jogos / ${d.total_times_elegiveis || 0} times (mín. ${f.min_jogos || 1}J)`;
    }

    async function buscarMelhoresStats() {
      resultadosEl.innerHTML = '<div class="card" style="text-align:center;padding:28px;color:var(--muted);">Calculando ranking com seus filtros...</div>';
      const params = new URLSearchParams();
      params.set('n_jogos', String(state.n_jogos));
      params.set('mando', state.mando);
      params.set('ordem', state.ordem);
      params.set('modo', state.modo || 'media');
      if (state.liga_id) params.set('liga_id', state.liga_id);
      if (state.pais) params.set('pais', state.pais);
      if (state.continente) params.set('continente', state.continente);
      if (state.tipo && state.tipo !== 'todos') params.set('tipo', state.tipo);
      if (state.ano) params.set('ano', state.ano);
      if (state.stat) params.set('stat', state.stat);
      if (state.top) params.set('top', state.top);
      if (state.min_jogos) params.set('min_jogos', state.min_jogos);

      try {
        const r = await fetch(API_BASE + '/melhores_stats?' + params.toString());
        const d = await r.json();
        if (!r.ok || d.erro) {
          resultadosEl.innerHTML = `<div class="card" style="text-align:center;color:#C62828;padding:24px;">${escHtml(d.erro || 'Erro ao calcular estatísticas.')}</div>`;
          return;
        }
        resumoEl.textContent = montarTextoResumo(d);
        const rankings = d.rankings || [];
        if (!rankings.length) {
          resultadosEl.innerHTML = '<div class="card" style="text-align:center;color:var(--muted);padding:28px;">Nenhum time atingiu o mínimo de jogos para esta combinação de filtros. Tente reduzir o mínimo de jogos ou ampliar o período.</div>';
          return;
        }
        const mostrarPaisSub = !state.liga_id;
        const resumoAtual = montarTextoResumo(d);
        let html = '';
        rankings.forEach((rk, rkIdx) => {
          const rkModo = rk.modo || state.modo || 'media';
          const rkIsPct = Boolean(rk.is_percent) || rk.stat_key === 'posse_de_bola' || rk.stat_key === 'duelos';
          let rowsHtml = '';
          (rk.itens || []).forEach((it, idx) => {
            const rawVal = rkModo === 'total' ? (it.total != null ? it.total : it.valor) : (it.media != null ? it.media : it.valor);
            let valFmt = '-';
            if (rawVal != null) {
              let num = Number(rawVal);
              if (rkIsPct) {
                if (num > 0 && num <= 1.0) num = num * 100;
                valFmt = num.toFixed(1) + '%';
              } else if (rkModo === 'total' && Math.abs(num - Math.round(num)) < 1e-6) {
                valFmt = Math.round(num).toLocaleString('pt-BR');
              } else {
                valFmt = num.toFixed(2);
              }
            }
            const paisTxt = it.pais || state.pais || '';
            const sub = (mostrarPaisSub && paisTxt) ? `<span class="ms-team-sub">${escHtml(paisTxt)}</span>` : '';
            rowsHtml += `<tr>
              <td class="rk">${idx + 1}.</td>
              <td><strong>${escHtml(it.time)}</strong>${sub}</td>
              <td class="val"><span class="ms-games-pill">${it.jogos}J</span>${escHtml(valFmt)}</td>
            </tr>`;
          });
          html += `
            <section class="card">
              <div class="rk-card-head">
                <h2>${escHtml(rk.stat_nome)}</h2>
                <button type="button" class="share-img-mini js-share-rk" data-no-share="1" data-rk-idx="${rkIdx}" aria-label="Compartilhar ${escHtml(rk.stat_nome)} em imagem">${SVG_SHARE_ICO} Imagem</button>
              </div>
              <table class="stats-card-table"><tbody>${rowsHtml}</tbody></table>
            </section>`;
        });
        resultadosEl.innerHTML = html;
        resultadosEl.querySelectorAll('.js-share-rk').forEach(btn => {
          btn.addEventListener('click', async () => {
            const idx = Number(btn.dataset.rkIdx);
            const rkObj = rankings[idx];
            if (!rkObj) return;
            btn.disabled = true;
            try {
              await shareRankingImagem(rkObj, resumoAtual, mostrarPaisSub, state.pais, state.modo);
            } finally {
              btn.disabled = false;
            }
          });
        });
      } catch (_) {
        resultadosEl.innerHTML = '<div class="card" style="text-align:center;color:#C62828;padding:24px;">Erro de conexão com o servidor. Tente novamente em instantes.</div>';
      }
    }

    if (nCustom) {
      const aplicarCustomN = () => {
        const raw = (nCustom.value || '').trim();
        if (!raw) return;
        const v = parseInt(raw, 10);
        if (!isNaN(v) && v >= 1 && v <= 100) {
          state.n_jogos = v;
          renderNJogosChips();
          buscarMelhoresStats();
        }
      };
      nCustom.addEventListener('change', aplicarCustomN);
      nCustom.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          aplicarCustomN();
        }
      });
    }
    paisSel.addEventListener('change', () => {
      state.pais = paisSel.value;
      popularLigasFiltradas();
      buscarMelhoresStats();
    });
    contSel.addEventListener('change', () => {
      state.continente = contSel.value;
      popularLigasFiltradas();
      buscarMelhoresStats();
    });
    tipoSel.addEventListener('change', () => {
      state.tipo = tipoSel.value;
      popularLigasFiltradas();
      buscarMelhoresStats();
    });
    ligaSel.addEventListener('change', () => {
      state.liga_id = ligaSel.value;
      buscarMelhoresStats();
    });
    anoSel.addEventListener('change', () => {
      state.ano = anoSel.value;
      buscarMelhoresStats();
    });
    statSel.addEventListener('change', () => {
      state.stat = statSel.value;
      buscarMelhoresStats();
    });
    if (modoSel) {
      modoSel.addEventListener('change', () => {
        state.modo = modoSel.value || 'media';
        buscarMelhoresStats();
      });
    }
    ordemSel.addEventListener('change', () => {
      state.ordem = ordemSel.value;
      buscarMelhoresStats();
    });
    minSel.addEventListener('change', () => {
      state.min_jogos = minSel.value;
      buscarMelhoresStats();
    });
    btnAplicar.addEventListener('click', () => buscarMelhoresStats());
    btnLimpar.addEventListener('click', () => {
      state = {
        n_jogos: 5,
        mando: 'todos',
        pais: '',
        liga_id: defaultLiga,
        ano: defaultLiga ? '' : String(new Date().getFullYear()),
        stat: '',
        continente: '',
        tipo: 'todos',
        ordem: 'desc',
        modo: 'media',
        top: '5',
        min_jogos: '',
      };
      if (nCustom) nCustom.value = '';
      if (modoSel) modoSel.value = 'media';
      paisSel.value = '';
      contSel.value = '';
      tipoSel.value = 'todos';
      anoSel.value = state.ano;
      statSel.value = '';
      ordemSel.value = 'desc';
      minSel.value = '';
      popularLigasFiltradas();
      ligaSel.value = state.liga_id;
      renderNJogosChips();
      renderMandoChips();
      renderTopChips();
      buscarMelhoresStats();
    });

    renderNJogosChips();
    renderMandoChips();
    renderTopChips();
    carregarFiltrosMS();
  }

  // =========================================================================
  // 3.6. SELETOR DE OUTRAS LIGAS E COPAS (/probabilidade/)
  // =========================================================================
  const probOutrasSel = document.getElementById('probOutrasSelect');
  const probOutrasBtn = document.getElementById('probOutrasIr');
  if (probOutrasSel) {
    probOutrasSel.addEventListener('change', () => {
      if (probOutrasSel.value) {
        window.location.href = probOutrasSel.value;
      }
    });
    if (probOutrasBtn) {
      probOutrasBtn.addEventListener('click', () => {
        if (probOutrasSel.value) {
          window.location.href = probOutrasSel.value;
        } else {
          probOutrasSel.focus();
        }
      });
    }
  }

  // =========================================================================
  // 3.7. COMPARAR DOIS TIMES (/comparar-times/)
  // =========================================================================
  const cmpRoot = document.getElementById('compararTimesApp');
  if (cmpRoot) {
    let timeA = null;
    let timeB = null;
    let slot = 'a';
    let periodo = 'medio';

    const btnA = document.getElementById('cmpBtnA');
    const btnB = document.getElementById('cmpBtnB');
    const valA = document.getElementById('cmpValA');
    const valB = document.getElementById('cmpValB');
    const btnGo = document.getElementById('cmpBtnGo');
    const resEl = document.getElementById('cmpResultado');
    const perChips = cmpRoot.querySelectorAll('.cmp-per-btn');

    const searchOverlay = document.getElementById('teamSearchOverlay');
    const searchInput = document.getElementById('teamSearchInput');
    const searchClear = document.getElementById('teamSearchClear');
    const searchList = document.getElementById('teamSearchList');

    function updateCmpUI() {
      valA.textContent = timeA ? cleanTeamName(timeA.nome) : 'Selecionar...';
      valA.classList.toggle('placeholder', !timeA);
      valB.textContent = timeB ? cleanTeamName(timeB.nome) : 'Selecionar...';
      valB.classList.toggle('placeholder', !timeB);
      btnGo.disabled = !(timeA && timeB);
    }

    function openCmpSearch(s) {
      slot = s;
      searchOverlay.classList.add('open');
      document.body.style.overflow = 'hidden';
      searchInput.value = '';
      searchClear.style.display = 'none';
      searchList.innerHTML = '<div style="text-align:center;color:var(--muted);padding:30px 12px;">Digite pelo menos 2 letras para buscar um time ou seleção...</div>';
      setTimeout(() => searchInput.focus(), 60);
    }

    btnA.addEventListener('click', () => openCmpSearch('a'));
    btnB.addEventListener('click', () => openCmpSearch('b'));

    let cmpTimer = null;
    async function runCmpSearch() {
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
        searchList.innerHTML = teams.map(t => {
          const nomeLimpo = t.nome_curto || cleanTeamName(t.nome);
          const paisTxt = t.pais || 'Internacional';
          const nomeCompleto = nomeLimpo + ' (' + paisTxt + ')';
          return `
          <button type="button" class="list-card" data-tid="${escHtml(t.id)}" data-tnome="${escHtml(nomeCompleto)}">
            <div>
              <div class="list-card-title">${escHtml(nomeLimpo)}</div>
              <div class="list-card-sub">${escHtml(paisTxt)}</div>
            </div>
            <span class="list-card-arrow">›</span>
          </button>`;
        }).join('');
        searchList.querySelectorAll('.list-card').forEach(btn => {
          btn.addEventListener('click', () => {
            const chosen = { id: Number(btn.dataset.tid), nome: btn.dataset.tnome };
            if (slot === 'a') timeA = chosen;
            else timeB = chosen;
            fecharOverlay('teamSearchOverlay');
            updateCmpUI();
            if (timeA && timeB) executarComparacao();
          });
        });
      } catch (_) {
        searchList.innerHTML = '<div class="card" style="color:#C62828;text-align:center;">Erro ao buscar times. Tente novamente.</div>';
      }
    }

    searchInput.addEventListener('input', () => {
      clearTimeout(cmpTimer);
      cmpTimer = setTimeout(runCmpSearch, 300);
    });
    searchClear.addEventListener('click', () => {
      searchInput.value = '';
      searchClear.style.display = 'none';
      searchInput.focus();
      searchList.innerHTML = '<div style="text-align:center;color:var(--muted);padding:30px 12px;">Digite pelo menos 2 letras para buscar...</div>';
    });

    perChips.forEach(ch => {
      ch.addEventListener('click', () => {
        periodo = ch.dataset.per || 'medio';
        perChips.forEach(x => x.classList.toggle('active', x === ch));
        if (timeA && timeB) executarComparacao();
      });
    });

    function fmtCmpVal(v, fmt) {
      if (v == null) return '-';
      let n = Number(v);
      if (!Number.isFinite(n)) return '-';
      if (fmt === '%') {
        if (n > 0 && n <= 1.0) n = n * 100;
        return n.toFixed(1) + '%';
      }
      if (fmt === 'int') return Math.round(n).toLocaleString('pt-BR');
      return n.toFixed(2);
    }

    function calcBarWidths(va, vb, menorMelhor) {
      const a = Number(va);
      const b = Number(vb);
      if (!Number.isFinite(a) || !Number.isFinite(b) || (a <= 0 && b <= 0)) return [50, 50];
      let pa = Math.max(0, a);
      let pb = Math.max(0, b);
      if (menorMelhor) {
        const mx = Math.max(pa, pb) + 0.25;
        pa = Math.max(0.05, mx - pa);
        pb = Math.max(0.05, mx - pb);
      }
      const tot = pa + pb || 1;
      const wa = Math.max(10, Math.min(90, (pa / tot) * 100));
      return [wa.toFixed(1), (100 - wa).toFixed(1)];
    }

    async function executarComparacao() {
      if (!timeA || !timeB) return;
      if (String(timeA.id) === String(timeB.id)) {
        alert('Selecione dois times diferentes para comparar.');
        return;
      }
      resEl.innerHTML = '<div class="card" style="text-align:center;padding:28px;color:var(--muted);">Montando raio-x comparativo...</div>';
      try {
        const params = new URLSearchParams({
          id_a: String(timeA.id),
          id_b: String(timeB.id),
          periodo: periodo
        });
        const r = await fetch(API_BASE + '/comparar_times?' + params.toString());
        const d = await r.json();
        if (!r.ok || d.erro) {
          resEl.innerHTML = `<div class="card" style="text-align:center;color:#C62828;padding:22px;">${escHtml(d.erro || 'Erro ao comparar times.')}</div>`;
          return;
        }
        const ta = d.time_a;
        const tb = d.time_b;
        const h2h = d.h2h || {};
        const dots = arr => (arr || []).map(x => `<span class="cmp-dot cmp-dot-${escHtml(x)}">${escHtml(x)}</span>`).join('');

        const vaStats = Number(d.vitorias_stats_a || 0);
        const vbStats = Number(d.vitorias_stats_b || 0);
        const totInd = (vaStats + vbStats) || 1;
        const indWa = Math.max(8, Math.min(92, (vaStats / totInd) * 100)).toFixed(1);
        const indWb = (100 - Number(indWa)).toFixed(1);

        const areasHtml = (d.areas || []).map(ar => {
          const badgeTxt = ar.vencedor === 'a'
            ? ('Vantagem: ' + ta.nome)
            : (ar.vencedor === 'b' ? ('Vantagem: ' + tb.nome) : 'Equilibrado');
          const mRows = (ar.metricas || []).map(m => `
            <div class="cmp-area-metric">
              <span class="cmp-val-a ${m.vencedor === 'a' ? 'win' : ''}">${escHtml(fmtCmpVal(m.valor_a, m.fmt))}</span>
              <span class="cmp-stat-mid">${escHtml(m.label)}</span>
              <span class="cmp-val-b ${m.vencedor === 'b' ? 'win' : ''}">${escHtml(fmtCmpVal(m.valor_b, m.fmt))}</span>
            </div>`).join('');
          return `
            <div class="cmp-area-box">
              <div class="cmp-area-top">
                <div>
                  <div class="cmp-area-title">${escHtml(ar.label)}</div>
                  <div class="cmp-area-sub">${escHtml(ar.subtitulo || '')}</div>
                </div>
                <span class="cmp-area-badge ${escHtml(ar.vencedor || 'empate')}">${escHtml(badgeTxt)}</span>
              </div>
              ${mRows}
            </div>`;
        }).join('');

        const h2hTotal = Number(h2h.total_jogos || 0);
        const h2hTituloSub = h2hTotal === 0 ? 'Nenhum jogo' : (h2hTotal === 1 ? '1 jogo' : (h2hTotal + ' jogos'));
        let h2hBody = '';
        if (!h2hTotal) {
          h2hBody = '<p style="text-align:center;font-size:0.86rem;color:var(--muted);margin:0;">Nenhum jogo entre os dois times neste período.</p>';
        } else {
          h2hBody = `
            <div class="cmp-h2h-grid">
              <div><div class="cmp-h2h-num" style="color:var(--primary);">${h2h.vitorias_a}</div><div class="cmp-h2h-lbl">Vitórias ${escHtml(ta.nome)}</div></div>
              <div><div class="cmp-h2h-num" style="color:#78909C;">${h2h.empates}</div><div class="cmp-h2h-lbl">Empates</div></div>
              <div><div class="cmp-h2h-num" style="color:#1976D2;">${h2h.vitorias_b}</div><div class="cmp-h2h-lbl">Vitórias ${escHtml(tb.nome)}</div></div>
            </div>
            <div class="cmp-h2h-match" style="margin-top:4px;font-weight:600;">
              Gols no confronto: <span style="color:var(--primary);">${Number(h2h.gols_a || 0)}</span> × <span style="color:#1976D2;">${Number(h2h.gols_b || 0)}</span>
            </div>`;
        }

        const statsHtml = (d.comparativo || []).map(c => {
          const [wa, wb] = calcBarWidths(c.valor_a, c.valor_b, c.menor_melhor);
          return `
          <div class="cmp-stat-row">
            <div class="cmp-stat-line">
              <span class="cmp-val-a ${c.vencedor === 'a' ? 'win' : ''}">${escHtml(fmtCmpVal(c.valor_a, c.fmt))}</span>
              <span class="cmp-stat-mid">${escHtml(c.label)}</span>
              <span class="cmp-val-b ${c.vencedor === 'b' ? 'win' : ''}">${escHtml(fmtCmpVal(c.valor_b, c.fmt))}</span>
            </div>
            <div class="cmp-mini-bar">
              <div class="cmp-bar-a" style="width:${wa}%"></div>
              <div class="cmp-bar-b" style="width:${wb}%"></div>
            </div>
          </div>`;
        }).join('');

        const perTag = (d.periodo_titulo || 'Médio prazo') + ' • ' + (d.periodo_descricao || '');

        resEl.innerHTML = `
          <div class="cmp-veredito-card">
            <div class="cmp-horizon-pill">${escHtml(perTag)}</div>
            <div class="cmp-veredito-title">${escHtml(d.veredito_titulo)}</div>
            <div class="cmp-ovr-grid">
              <div>
                <div class="cmp-ovr-name">${escHtml(ta.nome)}</div>
                <div class="cmp-ovr-meta">${escHtml(ta.pais)} • ${ta.jogos} jogos</div>
                <div class="cmp-aprov-box ${Number(ta.aproveitamento) > Number(tb.aproveitamento) ? 'win' : ''}">
                  <span class="cmp-aprov-val">${Number(ta.aproveitamento || 0).toFixed(1)}%</span>
                  <span class="cmp-aprov-lbl">Aproveitamento</span>
                </div>
                <div class="cmp-ved-txt">${ta.vitorias}V · ${ta.empates}E · ${ta.derrotas}D</div>
                <div class="cmp-form-row">${dots(ta.forma)}</div>
              </div>
              <div style="font-size:1.3rem;font-weight:700;opacity:0.75;">×</div>
              <div>
                <div class="cmp-ovr-name">${escHtml(tb.nome)}</div>
                <div class="cmp-ovr-meta">${escHtml(tb.pais)} • ${tb.jogos} jogos</div>
                <div class="cmp-aprov-box ${Number(tb.aproveitamento) > Number(ta.aproveitamento) ? 'win' : ''}">
                  <span class="cmp-aprov-val">${Number(tb.aproveitamento || 0).toFixed(1)}%</span>
                  <span class="cmp-aprov-lbl">Aproveitamento</span>
                </div>
                <div class="cmp-ved-txt">${tb.vitorias}V · ${tb.empates}E · ${tb.derrotas}D</div>
                <div class="cmp-form-row">${dots(tb.forma)}</div>
              </div>
            </div>
            <div class="cmp-ind-wrap">
              <div class="cmp-ind-head">
                <span>${escHtml(ta.nome)}: ${vaStats}</span>
                <span style="opacity:0.85;">Indicadores vencidos</span>
                <span>${vbStats} :${escHtml(tb.nome)}</span>
              </div>
              <div class="cmp-ind-bar">
                <div class="cmp-ind-a" style="width:${indWa}%"></div>
                <div class="cmp-ind-b" style="width:${indWb}%"></div>
              </div>
            </div>
            <div class="cmp-veredito-txt">${escHtml(d.veredito_texto)}</div>
          </div>

          <section class="card">
            <h2 style="text-align:center;font-size:1.02rem;font-weight:700;margin-bottom:10px;">Onde Cada Time é Melhor</h2>
            ${areasHtml}
          </section>

          <section class="card">
            <h2 style="text-align:center;font-size:1.02rem;font-weight:700;margin-bottom:10px;">Confronto Direto no Período (${escHtml(h2hTituloSub)})</h2>
            ${h2hBody}
          </section>

          <section class="card">
            <h2 style="text-align:center;font-size:1.02rem;font-weight:700;margin-bottom:6px;">Todos os Indicadores (${vaStats} × ${vbStats})</h2>
            <div style="display:flex;justify-content:space-between;font-size:0.75rem;font-weight:700;margin-bottom:6px;">
              <span style="color:var(--primary);">● ${escHtml(ta.nome)}</span>
              <span style="color:#1976D2;">${escHtml(tb.nome)} ●</span>
            </div>
            ${statsHtml}
          </section>

          <div style="display:grid;grid-template-columns:1fr;gap:10px;margin-top:12px;" data-no-share="1">
            <button type="button" id="cmpBtnShareImg" class="share-img-btn">${SVG_SHARE_ICO} Compartilhar comparativo em imagem</button>
            <button type="button" id="cmpBtnSimular" class="app-btn">⚡ Simular partida entre eles agora</button>
          </div>
        `;

        const btnCmpShare = document.getElementById('cmpBtnShareImg');
        if (btnCmpShare) {
          btnCmpShare.addEventListener('click', async () => {
            btnCmpShare.disabled = true;
            try {
              await shareComparativoImagem(d, fmtCmpVal);
            } finally {
              btnCmpShare.disabled = false;
            }
          });
        }

        const btnSim = document.getElementById('cmpBtnSimular');
        if (btnSim) {
          btnSim.addEventListener('click', () => {
            abrirTelaProbabilidade({
              modelo: 'Vale_Tudo',
              id_casa: timeA.id,
              id_fora: timeB.id,
              game_date: new Date().toISOString().slice(0, 10),
              campo_neutro: true
            }, timeA.nome, timeB.nome);
          });
        }
      } catch (_) {
        resEl.innerHTML = '<div class="card" style="text-align:center;color:#C62828;padding:22px;">Erro de conexão com o servidor. Tente novamente.</div>';
      }
    }

    btnGo.addEventListener('click', executarComparacao);
    updateCmpUI();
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
