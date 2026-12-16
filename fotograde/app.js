/* ==========================================================================
   FOTOGRADE — CONTROLADOR DA INTERFACE, EFEITO DE CARREGAMENTO NOS BOTÕES & UX
   ========================================================================== */

(() => {
  const Engine = window.FotoGradeEngine;

  const state = {
    photos: [],
    profile: 'geral',
    customWeights: { dr: 30, sharpness: 30, snr: 25, color: 15 },
    filter: 'all',
    sortBy: 'score',
    compareIds: [],
    activeInspectorId: null,
    activeOverlay: 'normal',
    activeScope: 'histogram',
    loupe: { zoom: 2, cx: 0.5, cy: 0.5, imgA: null, imgB: null, dragging: false, lastX: 0, lastY: 0 }
  };

  /* -------------------- DOM REFERENCES -------------------- */
  const el = {
    photoInput: document.getElementById('photoInput'),
    dropZone: document.getElementById('dropZone'),
    pickGalleryBtn: document.getElementById('pickGalleryBtn'),
    hdrGuideBtn: document.getElementById('hdrGuideBtn'),
    hdrPickBtn: document.getElementById('hdrPickBtn'),
    dockPickBtn: document.getElementById('dockPickBtn'),
    hdrClearBtn: document.getElementById('hdrClearBtn'),
    loadDemoBtn: document.getElementById('loadDemoBtn'),
    heroDemoBtn: document.getElementById('heroDemoBtn'),
    introModal: document.getElementById('introModal'),
    introStartBtn: document.getElementById('introStartBtn'),
    introDemoBtn: document.getElementById('introDemoBtn'),
    batchProgress: document.getElementById('batchProgress'),
    batchProgressText: document.getElementById('batchProgressText'),
    batchProgressPct: document.getElementById('batchProgressPct'),
    batchProgressFill: document.getElementById('batchProgressFill'),
    resultsSection: document.getElementById('resultsSection'),
    profilePills: document.getElementById('profilePills'),
    customWeightsPanel: document.getElementById('customWeightsPanel'),
    wDr: document.getElementById('wDr'),
    wSharp: document.getElementById('wSharp'),
    wSnr: document.getElementById('wSnr'),
    wColor: document.getElementById('wColor'),
    wDrVal: document.getElementById('wDrVal'),
    wSharpVal: document.getElementById('wSharpVal'),
    wSnrVal: document.getElementById('wSnrVal'),
    wColorVal: document.getElementById('wColorVal'),
    kpiTotal: document.getElementById('kpiTotal'),
    kpiBest: document.getElementById('kpiBest'),
    kpiApproved: document.getElementById('kpiApproved'),
    kpiBursts: document.getElementById('kpiBursts'),
    filterBtns: document.getElementById('filterBtns'),
    sortSelect: document.getElementById('sortSelect'),
    openCompareBtn: document.getElementById('openCompareBtn'),
    compareCount: document.getElementById('compareCount'),
    dockCompareBtn: document.getElementById('dockCompareBtn'),
    dockCompareCount: document.getElementById('dockCompareCount'),
    exportReportBtn: document.getElementById('exportReportBtn'),
    dockExportBtn: document.getElementById('dockExportBtn'),
    photoGrid: document.getElementById('photoGrid'),
    emptyFilterState: document.getElementById('emptyFilterState'),
    inspectorModal: document.getElementById('inspectorModal'),
    closeInspectorBtn: document.getElementById('closeInspectorBtn'),
    inspTitle: document.getElementById('inspTitle'),
    inspSub: document.getElementById('inspSub'),
    inspectorCanvas: document.getElementById('inspectorCanvas'),
    inspectorHistogram: document.getElementById('inspectorHistogram'),
    scopeToggleBtns: document.getElementById('scopeToggleBtns'),
    histMeta: document.getElementById('histMeta'),
    overlayModeBtns: document.getElementById('overlayModeBtns'),
    overlayLegend: document.getElementById('overlayLegend'),
    inspScoreBadge: document.getElementById('inspScoreBadge'),
    inspDiagnostics: document.getElementById('inspDiagnostics'),
    inspImprovements: document.getElementById('inspImprovements'),
    inspRecipe: document.getElementById('inspRecipe'),
    inspTechTable: document.getElementById('inspTechTable'),
    compareModal: document.getElementById('compareModal'),
    closeCompareBtn: document.getElementById('closeCompareBtn'),
    zoomBtns: document.getElementById('zoomBtns'),
    resetLoupeBtn: document.getElementById('resetLoupeBtn'),
    cmpNameA: document.getElementById('cmpNameA'),
    cmpNameB: document.getElementById('cmpNameB'),
    cmpScoreA: document.getElementById('cmpScoreA'),
    cmpScoreB: document.getElementById('cmpScoreB'),
    cmpViewportA: document.getElementById('cmpViewportA'),
    cmpViewportB: document.getElementById('cmpViewportB'),
    cmpCanvasA: document.getElementById('cmpCanvasA'),
    cmpCanvasB: document.getElementById('cmpCanvasB'),
    compareMetricsTable: document.getElementById('compareMetricsTable'),
    toast: document.getElementById('toast')
  };

  /* -------------------- EFEITO LINHA CARREGANDO DENTRO DO BOTÃO -------------------- */
  // Dispara a linha animada interna em qualquer clique de botão estilo Portal
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.vc-btn, .btn-gen, .btn-dark, .hdr-pill, .vs-pill');
    if (!btn || btn.disabled || btn.classList.contains('btn-loading')) return;
    pulseButtonLine(btn);
  }, true);

  function pulseButtonLine(btn) {
    btn.classList.remove('btn-click-line');
    // Force reflow so rapid clicks replay the loading-line sweep
    void btn.offsetWidth;
    btn.classList.add('btn-click-line');
    clearTimeout(btn._clickLineTimer);
    btn._clickLineTimer = setTimeout(() => {
      btn.classList.remove('btn-click-line');
    }, 540);
  }

  async function withBtnLoading(btn, asyncFn, minMs = 340) {
    if (!btn) return asyncFn();
    btn.classList.remove('btn-click-line');
    btn.classList.add('btn-loading');
    btn.disabled = true;
    const t0 = performance.now();
    try {
      const res = await asyncFn();
      const elapsed = performance.now() - t0;
      if (elapsed < minMs) await sleep(minMs - elapsed);
      return res;
    } finally {
      btn.classList.remove('btn-loading');
      btn.disabled = false;
    }
  }

  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  let toastTimer = null;
  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove('show'), 2800);
  }

  /* -------------------- UPLOAD & GALERIA IPHONE -------------------- */
  function openGalleryPicker(triggerBtn) {
    if (triggerBtn) pulseButtonLine(triggerBtn);
    el.photoInput.value = '';
    el.photoInput.click();
  }

  el.pickGalleryBtn.addEventListener('click', (e) => { e.stopPropagation(); openGalleryPicker(el.pickGalleryBtn); });
  el.hdrPickBtn.addEventListener('click', () => openGalleryPicker(el.hdrPickBtn));
  el.dockPickBtn.addEventListener('click', () => openGalleryPicker(el.dockPickBtn));

  el.dropZone.addEventListener('click', (e) => {
    if (e.target.closest('button')) return;
    openGalleryPicker(el.pickGalleryBtn);
  });

  el.dropZone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openGalleryPicker(el.pickGalleryBtn);
    }
  });

  ['dragenter', 'dragover'].forEach((evt) => {
    el.dropZone.addEventListener(evt, (e) => {
      e.preventDefault();
      el.dropZone.classList.add('drag-over');
    });
  });

  ['dragleave', 'drop'].forEach((evt) => {
    el.dropZone.addEventListener(evt, (e) => {
      e.preventDefault();
      el.dropZone.classList.remove('drag-over');
    });
  });

  el.dropZone.addEventListener('drop', (e) => {
    const files = Array.from(e.dataTransfer.files || []).filter(f =>
      f.type.startsWith('image/') || /\.(heic|heif|dng|jpg|jpeg|png|webp)$/i.test(f.name)
    );
    if (files.length) processBatch(files.map(file => ({ file })), el.pickGalleryBtn);
  });

  el.photoInput.addEventListener('change', (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length) processBatch(files.map(file => ({ file })), el.pickGalleryBtn);
  });

  /* -------------------- DEMO BATCH -------------------- */
  async function handleLoadDemo(btn) {
    await withBtnLoading(btn, async () => {
      const demoEntries = await Engine.generateDemoPhotos();
      await processBatch(demoEntries, null);
      showToast('Lote demo analisado! Toque em "Inspecionar" para ver Zebra e Focus Peaking.');
    }, 450);
  }

  el.loadDemoBtn.addEventListener('click', (e) => { e.stopPropagation(); handleLoadDemo(el.loadDemoBtn); });
  el.heroDemoBtn.addEventListener('click', () => handleLoadDemo(el.heroDemoBtn));

  /* -------------------- BATCH PROCESSING -------------------- */
  async function processBatch(entries, triggerBtn) {
    const run = async () => {
      el.batchProgress.classList.remove('hidden');
      let okCount = 0;
      let errCount = 0;

      for (let i = 0; i < entries.length; i++) {
        const pct = Math.round(((i) / entries.length) * 100);
        el.batchProgressText.textContent = `Analisando ${i + 1} de ${entries.length}: ${entries[i].file.name}`;
        el.batchProgressPct.textContent = `${pct}%`;
        el.batchProgressFill.style.width = `${pct}%`;

        // Yield to UI thread so progress bar and button loading line stay 60fps on iPhone
        await sleep(16);

        try {
          const analyzed = await Engine.analyzeImageFile(entries[i].file, entries[i].exif || null);
          state.photos.push(analyzed);
          okCount++;
        } catch (err) {
          console.error(err);
          errCount++;
        }
      }

      el.batchProgressFill.style.width = '100%';
      el.batchProgressPct.textContent = '100%';
      el.batchProgressText.textContent = `Concluído: ${okCount} foto(s) auditada(s).`;

      recalculateAndRender();
      setTimeout(() => el.batchProgress.classList.add('hidden'), 650);

      if (errCount > 0) {
        showToast(`${okCount} analisada(s), ${errCount} formato(s) não decodificado(s) neste navegador.`);
      } else if (okCount > 0) {
        showToast(`${okCount} foto(s) auditada(s) com sucesso.`);
      }
    };

    if (triggerBtn) await withBtnLoading(triggerBtn, run, 400);
    else await run();
  }

  /* -------------------- SCORING, BURSTS & RENDER -------------------- */
  function getActiveWeights() {
    if (state.profile === 'custom') return state.customWeights;
    return (Engine.PROFILES[state.profile] || Engine.PROFILES.geral).weights;
  }

  function recalculateAndRender() {
    const weights = getActiveWeights();
    state.photos.forEach((p) => {
      p.score = Engine.computeCompositeScore(p, weights);
    });
    const burstCount = Engine.groupBursts(state.photos);

    const hasPhotos = state.photos.length > 0;
    el.resultsSection.classList.toggle('hidden', !hasPhotos);
    el.hdrClearBtn.classList.toggle('hidden', !hasPhotos);
    el.dockExportBtn.disabled = !hasPhotos;

    if (!hasPhotos) return;

    // KPIs
    const sortedByScore = [...state.photos].sort((a, b) => b.score - a.score);
    const bestScore = sortedByScore[0]?.score ?? 0;
    const approvedCount = state.photos.filter(p => p.score >= 75).length;

    el.kpiTotal.textContent = state.photos.length;
    el.kpiBest.textContent = `${bestScore}/100`;
    el.kpiApproved.textContent = approvedCount;
    el.kpiBursts.textContent = burstCount;

    updateCompareButtons();
    renderPhotoGrid();
  }

  function getFilteredSortedPhotos() {
    let list = [...state.photos];
    if (state.filter === 'approved') {
      list = list.filter(p => p.score >= 75);
    } else if (state.filter === 'winners') {
      const topScore = Math.max(...state.photos.map(p => p.score));
      list = list.filter(p => p.burstRank === 1 || p.score === topScore);
    } else if (state.filter === 'favorites') {
      list = list.filter(p => p.favorite);
    }

    list.sort((a, b) => {
      if (state.sortBy === 'dr') return b.pillars.dr - a.pillars.dr;
      if (state.sortBy === 'sharpness') return b.pillars.sharpness - a.pillars.sharpness;
      if (state.sortBy === 'snr') return b.pillars.snr - a.pillars.snr;
      if (state.sortBy === 'color') return b.pillars.color - a.pillars.color;
      return b.score - a.score;
    });

    return list;
  }

  function getVerdict(score) {
    if (score >= 82) return { label: 'Excelente p/ Edição', cls: 'excellent', grade: 'grade-a' };
    if (score >= 70) return { label: 'Boa Margem', cls: 'good', grade: 'grade-b' };
    if (score >= 55) return { label: 'Edição Limitada', cls: 'fair', grade: 'grade-c' };
    return { label: 'Descartar / Crítica', cls: 'poor', grade: 'grade-d' };
  }

  function barClass(val) {
    if (val >= 80) return 'hi';
    if (val >= 65) return 'mid';
    if (val >= 48) return 'warn';
    return 'low';
  }

  function renderPhotoGrid() {
    const list = getFilteredSortedPhotos();
    el.photoGrid.innerHTML = '';
    el.emptyFilterState.classList.toggle('hidden', list.length > 0);

    // Global rank lookup
    const globalRanked = [...state.photos].sort((a, b) => b.score - a.score);
    const rankMap = new Map(globalRanked.map((p, idx) => [p.id, idx + 1]));

    list.forEach((photo) => {
      const rank = rankMap.get(photo.id) || 1;
      const verdict = getVerdict(photo.score);
      const isCompare = state.compareIds.includes(photo.id);
      const isWinner = rank === 1 || photo.burstRank === 1;

      const exifParts = [];
      if (photo.exif.focalLength35) exifParts.push(`${photo.exif.focalLength35}mm`);
      if (photo.exif.fNumber) exifParts.push(`f/${photo.exif.fNumber}`);
      if (photo.exif.exposureLabel) exifParts.push(photo.exif.exposureLabel);
      if (photo.exif.iso) exifParts.push(`ISO ${photo.exif.iso}`);
      if (!exifParts.length) exifParts.push(`${photo.width}×${photo.height} (${photo.megapixels}MP)`);

      const flagsHtml = photo.diagnostics.slice(0, 3).map(d =>
        `<span class="tech-flag ${d.type}">${escapeHtml(d.short)}</span>`
      ).join('');

      const burstHtml = photo.burstGroup
        ? `<div class="burst-tag">${photo.burstRank === 1 ? '★ Melhor' : `#${photo.burstRank}`} da Seq. ${photo.burstGroup} (${photo.burstSize})</div>`
        : '';

      const card = document.createElement('article');
      card.className = `photo-card${isWinner ? ' is-winner' : ''}${isCompare ? ' is-selected-compare' : ''}`;
      card.innerHTML = `
        <div class="photo-thumb-wrap" data-inspect="${photo.id}">
          <img src="${photo.url}" alt="${escapeHtml(photo.name)}" loading="lazy">
          <div class="rank-badge${rank === 1 ? ' top-pick' : ''}">
            #${rank}${rank === 1 ? ' Melhor' : ''}
          </div>
          <div class="score-pill ${verdict.grade}">
            ${photo.score}<small>/100</small>
          </div>
          ${burstHtml}
          <div class="format-tag">${escapeHtml(photo.exif.format)}</div>
        </div>

        <div class="photo-body">
          <div class="photo-meta-head">
            <div style="min-width:0;">
              <div class="photo-name" title="${escapeHtml(photo.name)}">${escapeHtml(photo.name)}</div>
              <div class="photo-exif-line">${escapeHtml(exifParts.join(' • '))}</div>
            </div>
            <span class="verdict-chip ${verdict.cls}">${verdict.label}</span>
          </div>

          <div class="pillars-grid">
            <div class="pillar-bar-item">
              <div class="pillar-bar-top"><span>Faixa Dinâmica</span><span>${photo.pillars.dr}</span></div>
              <div class="pillar-track"><div class="pillar-fill ${barClass(photo.pillars.dr)}" style="width:${photo.pillars.dr}%"></div></div>
            </div>
            <div class="pillar-bar-item">
              <div class="pillar-bar-top"><span>Nitidez / Foco</span><span>${photo.pillars.sharpness}</span></div>
              <div class="pillar-track"><div class="pillar-fill ${barClass(photo.pillars.sharpness)}" style="width:${photo.pillars.sharpness}%"></div></div>
            </div>
            <div class="pillar-bar-item">
              <div class="pillar-bar-top"><span>SNR / Ruído</span><span>${photo.pillars.snr}</span></div>
              <div class="pillar-track"><div class="pillar-fill ${barClass(photo.pillars.snr)}" style="width:${photo.pillars.snr}%"></div></div>
            </div>
            <div class="pillar-bar-item">
              <div class="pillar-bar-top"><span>Cor / Comp.</span><span>${photo.pillars.color}</span></div>
              <div class="pillar-track"><div class="pillar-fill ${barClass(photo.pillars.color)}" style="width:${photo.pillars.color}%"></div></div>
            </div>
          </div>

          <div class="tech-flags">${flagsHtml}</div>

          <div class="improve-box">
            <div class="improve-box-head">O que melhorar</div>
            <div class="improve-list">
              ${Engine.buildImprovements(photo).slice(0, 2).map(imp => `
                <div class="improve-item">
                  <span class="improve-tag ${imp.level}">${escapeHtml(imp.tag)}</span>
                  <span>${escapeHtml(imp.text)}</span>
                </div>
              `).join('')}
            </div>
          </div>

          <div class="photo-actions">
            <button class="vc-btn vc-btn-primary vc-btn-sm" data-inspect="${photo.id}" type="button">
              <span class="btn-lbl">Inspecionar</span>
            </button>
            <button class="vc-btn ${isCompare ? 'vc-btn-cyan active' : ''} vc-btn-sm" data-compare="${photo.id}" type="button">
              <span class="btn-lbl">${isCompare ? 'Selecionada' : 'Comparar'}</span>
            </button>
            <button class="vc-btn ${photo.favorite ? 'vc-btn-amber' : ''} vc-btn-sm" data-fav="${photo.id}" type="button" style="flex:0 0 38px;padding:0;" title="Favoritar">
              <span class="btn-lbl">${photo.favorite ? '★' : '☆'}</span>
            </button>
          </div>
        </div>
      `;

      el.photoGrid.appendChild(card);
    });
  }

  /* -------------------- CARD DELEGATED EVENTS -------------------- */
  el.photoGrid.addEventListener('click', (e) => {
    const inspectTarget = e.target.closest('[data-inspect]');
    if (inspectTarget) {
      const btn = inspectTarget.tagName === 'BUTTON' ? inspectTarget : null;
      openInspector(inspectTarget.dataset.inspect, btn);
      return;
    }

    const compareTarget = e.target.closest('[data-compare]');
    if (compareTarget) {
      toggleCompareSelection(compareTarget.dataset.compare);
      return;
    }

    const favTarget = e.target.closest('[data-fav]');
    if (favTarget) {
      const photo = state.photos.find(p => p.id === favTarget.dataset.fav);
      if (photo) {
        photo.favorite = !photo.favorite;
        renderPhotoGrid();
      }
    }
  });

  /* -------------------- PROFILES, FILTERS, SORT & CLEAR -------------------- */
  el.profilePills.addEventListener('click', (e) => {
    const pill = e.target.closest('.vs-pill');
    if (!pill) return;
    state.profile = pill.dataset.profile;
    el.profilePills.querySelectorAll('.vs-pill').forEach(p => p.classList.toggle('active', p === pill));
    el.customWeightsPanel.classList.toggle('hidden', state.profile !== 'custom');
    recalculateAndRender();
  });

  [el.wDr, el.wSharp, el.wSnr, el.wColor].forEach((slider) => {
    slider.addEventListener('input', () => {
      state.customWeights = {
        dr: Number(el.wDr.value),
        sharpness: Number(el.wSharp.value),
        snr: Number(el.wSnr.value),
        color: Number(el.wColor.value)
      };
      el.wDrVal.textContent = `${state.customWeights.dr}%`;
      el.wSharpVal.textContent = `${state.customWeights.sharpness}%`;
      el.wSnrVal.textContent = `${state.customWeights.snr}%`;
      el.wColorVal.textContent = `${state.customWeights.color}%`;
      recalculateAndRender();
    });
  });

  el.filterBtns.addEventListener('click', (e) => {
    const btn = e.target.closest('.vc-btn');
    if (!btn) return;
    state.filter = btn.dataset.filter;
    el.filterBtns.querySelectorAll('.vc-btn').forEach(b => b.classList.toggle('active', b === btn));
    renderPhotoGrid();
  });

  el.sortSelect.addEventListener('change', () => {
    state.sortBy = el.sortSelect.value;
    renderPhotoGrid();
  });

  el.hdrClearBtn.addEventListener('click', async () => {
    await withBtnLoading(el.hdrClearBtn, async () => {
      state.photos.forEach(p => URL.revokeObjectURL(p.url));
      state.photos = [];
      state.compareIds = [];
      recalculateAndRender();
      showToast('Lote limpo.');
    }, 300);
  });

  /* -------------------- TECHNICAL INSPECTOR MODAL -------------------- */
  async function openInspector(photoId, triggerBtn) {
    const photo = state.photos.find(p => p.id === photoId);
    if (!photo) return;
    state.activeInspectorId = photoId;
    state.activeOverlay = 'normal';

    const renderAll = async () => {
      el.inspTitle.textContent = photo.name;
      el.inspSub.textContent = `${photo.width}×${photo.height} (${photo.megapixels}MP) • ${(photo.sizeBytes / 1024 / 1024).toFixed(2)} MB • ${photo.exif.format}`;

      const verdict = getVerdict(photo.score);
      el.inspScoreBadge.className = `verdict-chip ${verdict.cls} mono`;
      el.inspScoreBadge.textContent = `${photo.score} / 100 • ${verdict.label}`;

      el.inspDiagnostics.innerHTML = photo.diagnostics.map(d =>
        `<div class="diagnosis-item ${d.type}"><strong>${escapeHtml(d.short)}:</strong> ${escapeHtml(d.detail)}</div>`
      ).join('');

      const improvements = Engine.buildImprovements(photo);
      if (el.inspImprovements) {
        el.inspImprovements.innerHTML = improvements.map(imp => `
          <div class="improve-item">
            <span class="improve-tag ${imp.level}">${escapeHtml(imp.tag)}</span>
            <span>${escapeHtml(imp.text)}</span>
          </div>
        `).join('');
      }

      const recipe = Engine.buildEditRecipe(photo);
      el.inspRecipe.innerHTML = recipe.map(r => `
        <div class="recipe-row">
          <div>
            <strong>${escapeHtml(r.param)}</strong>
            <small>${escapeHtml(r.note)}</small>
          </div>
          <span class="recipe-val">${escapeHtml(r.val)}</span>
        </div>
      `).join('');

      const rows = [
        ['Câmera / Dispositivo', [photo.exif.make, photo.exif.model].filter(Boolean).join(' ') || 'Não informado'],
        ['Lente (EXIF)', photo.exif.lensModel || (photo.exif.focalLength35 ? `${photo.exif.focalLength35}mm eq.` : 'Não informado')],
        ['Exposição', [photo.exif.fNumber ? `f/${photo.exif.fNumber}` : null, photo.exif.exposureLabel, photo.exif.iso ? `ISO ${photo.exif.iso}` : null].filter(Boolean).join(' • ') || '—'],
        ['Zoom Digital', photo.exif.digitalZoom && photo.exif.digitalZoom > 1.02 ? `${photo.exif.digitalZoom.toFixed(2)}x (Recorte)` : '1.0x (Óptico)'],
        ['Espaço de Cor / Formato', `${photo.exif.colorSpace} • ${photo.exif.format}`],
        ['Clipping Altas Luzes', `${photo.metrics.highlightClipPct}% (Canais: ${photo.metrics.channelClipPct}%)`],
        ['Sombras Esmagadas', `${photo.metrics.shadowCrushPct}%`],
        ['Amplitude Tonal (P1–P99)', `${photo.metrics.tonalSpan} / 255 (Mediana: ${photo.metrics.p50})`],
        ['Nitidez no Sujeito', `${photo.metrics.subjectSharpness} (Razão foco: ${photo.metrics.focusRatio}x)`],
        ['Motion Blur (Anisotropia)', photo.metrics.motionBlurSuspected ? `Detectado (${photo.metrics.anisotropy})` : `Estável (${photo.metrics.anisotropy})`],
        ['Ruído Residual (σ / SNR)', `σ=${photo.metrics.noiseSigma} • ${photo.metrics.snrDb} dB`],
        ['Ruído nas Sombras', `σ=${photo.metrics.shadowNoiseSigma}`],
        ['Densidade de Arquivo', `${photo.metrics.kbPerMp} KB/MP`]
      ];

      el.inspTechTable.innerHTML = rows.map(([k, v]) =>
        `<tr><td>${escapeHtml(k)}</td><td>${escapeHtml(String(v))}</td></tr>`
      ).join('');

      el.histMeta.textContent = `Clip: ${photo.metrics.highlightClipPct}% | Sombras: ${photo.metrics.shadowCrushPct}%`;

      el.overlayModeBtns.querySelectorAll('.vs-pill').forEach(p =>
        p.classList.toggle('active', p.dataset.overlay === 'normal')
      );
      state.activeScope = 'histogram';
      el.scopeToggleBtns.querySelectorAll('.vs-pill').forEach(p =>
        p.classList.toggle('active', p.dataset.scope === 'histogram')
      );
      updateOverlayLegend('normal');

      el.inspectorModal.classList.remove('hidden');
      document.body.style.overflow = 'hidden';

      await Engine.renderInspectorCanvas(el.inspectorCanvas, photo, 'normal');
      Engine.renderHistogramCanvas(el.inspectorHistogram, photo.histograms);
    };

    if (triggerBtn) await withBtnLoading(triggerBtn, renderAll, 280);
    else await renderAll();
  }

  function updateOverlayLegend(mode) {
    if (mode === 'zebra') {
      el.overlayLegend.innerHTML = `
        <span><i class="legend-dot" style="background:#ff2044;"></i>Altas luzes estouradas</span>
        <span><i class="legend-dot" style="background:#00cdd4;"></i>Sombras esmagadas</span>
      `;
    } else if (mode === 'focus') {
      el.overlayLegend.innerHTML = `
        <span><i class="legend-dot" style="background:#d8e600;"></i>Pico de nitidez</span>
        <span><i class="legend-dot" style="background:#00cdd4;"></i>Borda em foco</span>
      `;
    } else if (mode === 'falsecolor') {
      el.overlayLegend.innerHTML = `
        <span><i class="legend-dot" style="background:#6b21a8;"></i>0%</span>
        <span><i class="legend-dot" style="background:#16a34a;"></i>50% (Cinza)</span>
        <span><i class="legend-dot" style="background:#f472b6;"></i>65% (Pele)</span>
        <span><i class="legend-dot" style="background:#ef4444;"></i>100% Clip</span>
      `;
    } else if (mode === 'shadowlift') {
      el.overlayLegend.innerHTML = `
        <span>Simulação de <strong>+2 EV nas sombras</strong> — verifique se surge ruído ou banding ao recuperar escuros.</span>
      `;
    } else if (mode === 'noise') {
      el.overlayLegend.innerHTML = `
        <span><i class="legend-dot" style="background:#f43f5e;"></i>Ruído alto em área plana</span>
        <span><i class="legend-dot" style="background:#f59e0b;"></i>Ruído moderado</span>
      `;
    } else if (mode === 'saturation') {
      el.overlayLegend.innerHTML = `
        <span><i class="legend-dot" style="background:#ff2d95;"></i>Saturação crítica (&gt;85%)</span>
        <span><i class="legend-dot" style="background:#f59e0b;"></i>Saturação alta (&gt;65%)</span>
      `;
    } else {
      el.overlayLegend.innerHTML = `<span>Visualização original sem máscara</span>`;
    }
  }

  el.overlayModeBtns.addEventListener('click', async (e) => {
    const pill = e.target.closest('.vs-pill');
    if (!pill || !state.activeInspectorId) return;
    const photo = state.photos.find(p => p.id === state.activeInspectorId);
    if (!photo) return;
    const mode = pill.dataset.overlay;
    state.activeOverlay = mode;
    el.overlayModeBtns.querySelectorAll('.vs-pill').forEach(p => p.classList.toggle('active', p === pill));
    updateOverlayLegend(mode);

    await withBtnLoading(pill, async () => {
      await Engine.renderInspectorCanvas(el.inspectorCanvas, photo, mode);
    }, 220);
  });

  el.scopeToggleBtns.addEventListener('click', async (e) => {
    const pill = e.target.closest('.vs-pill');
    if (!pill || !state.activeInspectorId) return;
    const photo = state.photos.find(p => p.id === state.activeInspectorId);
    if (!photo) return;
    const scope = pill.dataset.scope;
    state.activeScope = scope;
    el.scopeToggleBtns.querySelectorAll('.vs-pill').forEach(p => p.classList.toggle('active', p === pill));

    await withBtnLoading(pill, async () => {
      if (scope === 'waveform') {
        await Engine.renderWaveformCanvas(el.inspectorHistogram, photo);
      } else {
        Engine.renderHistogramCanvas(el.inspectorHistogram, photo.histograms);
      }
    }, 180);
  });

  function closeInspector() {
    el.inspectorModal.classList.add('hidden');
    document.body.style.overflow = '';
    state.activeInspectorId = null;
  }

  el.closeInspectorBtn.addEventListener('click', closeInspector);
  el.inspectorModal.addEventListener('click', (e) => {
    if (e.target === el.inspectorModal) closeInspector();
  });

  /* -------------------- MINI INTRODUÇÃO (PRIMEIRA ABERTURA) -------------------- */
  const INTRO_STORAGE_KEY = 'fotograde_intro_seen_v1';

  function openIntroModal() {
    el.introModal.classList.remove('hidden');
    document.body.style.overflow = 'hidden';
  }

  function closeIntroModal(markSeen = true) {
    el.introModal.classList.add('hidden');
    document.body.style.overflow = '';
    if (markSeen) {
      try { localStorage.setItem(INTRO_STORAGE_KEY, '1'); } catch (_) {}
    }
  }

  el.hdrGuideBtn.addEventListener('click', openIntroModal);
  const introCloseX = document.getElementById('introCloseX');
  if (introCloseX) introCloseX.addEventListener('click', () => closeIntroModal(true));
  el.introStartBtn.addEventListener('click', async () => {
    await withBtnLoading(el.introStartBtn, async () => {}, 240);
    closeIntroModal(true);
  });
  el.introDemoBtn.addEventListener('click', async () => {
    await withBtnLoading(el.introDemoBtn, async () => {
      closeIntroModal(true);
      const demoEntries = await Engine.generateDemoPhotos();
      await processBatch(demoEntries, null);
      showToast('Lote demo carregado! Toque em "Inspecionar" para testar Falsa Cor, Waveform e +2 EV.');
    }, 320);
  });
  el.introModal.addEventListener('click', (e) => {
    if (e.target === el.introModal) closeIntroModal(true);
  });

  // Exibe a mini introdução automaticamente apenas na primeira visita
  try {
    if (!localStorage.getItem(INTRO_STORAGE_KEY)) {
      setTimeout(openIntroModal, 220);
    }
  } catch (_) {}

  /* -------------------- MODO NOTURNO (DARK MODE) -------------------- */
  const THEME_STORAGE_KEY = 'fotograde_theme_v1';
  const hdrThemeBtn = document.getElementById('hdrThemeBtn');
  const hdrThemeIcon = document.getElementById('hdrThemeIcon');
  const metaThemeColor = document.getElementById('metaThemeColor');

  const MOON_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
  const SUN_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>';

  function applyTheme(theme) {
    const isDark = theme === 'dark';
    document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
    if (hdrThemeIcon) hdrThemeIcon.innerHTML = isDark ? SUN_SVG : MOON_SVG;
    if (hdrThemeBtn) hdrThemeBtn.title = isDark ? 'Alternar para modo claro' : 'Alternar para modo noturno';
    if (metaThemeColor) metaThemeColor.setAttribute('content', isDark ? '#0b0c0f' : '#ffffff');
    try { localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light'); } catch (_) {}
  }

  applyTheme(document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light');

  if (hdrThemeBtn) {
    hdrThemeBtn.addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      showToast(next === 'dark' ? 'Modo noturno ativado' : 'Modo claro ativado');
    });
  }

  /* -------------------- COMPARADOR LOUPE 100% SINCRONIZADO -------------------- */
  function toggleCompareSelection(photoId) {
    const idx = state.compareIds.indexOf(photoId);
    if (idx >= 0) {
      state.compareIds.splice(idx, 1);
    } else {
      if (state.compareIds.length >= 2) state.compareIds.shift();
      state.compareIds.push(photoId);
    }
    updateCompareButtons();
    renderPhotoGrid();
  }

  function updateCompareButtons() {
    const n = state.compareIds.length;
    el.compareCount.textContent = n;
    el.dockCompareCount.textContent = n;
    el.openCompareBtn.disabled = n !== 2;
    el.dockCompareBtn.disabled = n !== 2;
  }

  async function openCompareModal(triggerBtn) {
    if (state.compareIds.length !== 2) return;
    const photoA = state.photos.find(p => p.id === state.compareIds[0]);
    const photoB = state.photos.find(p => p.id === state.compareIds[1]);
    if (!photoA || !photoB) return;

    await withBtnLoading(triggerBtn, async () => {
      el.cmpNameA.textContent = photoA.name;
      el.cmpNameB.textContent = photoB.name;
      el.cmpScoreA.textContent = `${photoA.score}/100`;
      el.cmpScoreB.textContent = `${photoB.score}/100`;

      const [imgA, imgB] = await Promise.all([loadImg(photoA.url), loadImg(photoB.url)]);
      state.loupe.imgA = imgA;
      state.loupe.imgB = imgB;
      state.loupe.zoom = 2;
      state.loupe.cx = 0.5;
      state.loupe.cy = 0.5;

      el.zoomBtns.querySelectorAll('.vc-btn').forEach(b =>
        b.classList.toggle('active', Number(b.dataset.zoom) === 2)
      );

      const rows = [
        ['EditScore Final', `${photoA.score} vs ${photoB.score}`],
        ['Faixa Dinâmica / Clipping', `${photoA.pillars.dr} (${photoA.metrics.highlightClipPct}%) vs ${photoB.pillars.dr} (${photoB.metrics.highlightClipPct}%)`],
        ['Nitidez no Sujeito', `${photoA.pillars.sharpness} (${photoA.metrics.subjectSharpness}) vs ${photoB.pillars.sharpness} (${photoB.metrics.subjectSharpness})`],
        ['SNR / Ruído (σ)', `${photoA.metrics.snrDb} dB (σ=${photoA.metrics.noiseSigma}) vs ${photoB.metrics.snrDb} dB (σ=${photoB.metrics.noiseSigma})`],
        ['Formato / Resolução', `${photoA.exif.format} (${photoA.megapixels}MP) vs ${photoB.exif.format} (${photoB.megapixels}MP)`]
      ];
      el.compareMetricsTable.innerHTML = rows.map(([k, v]) =>
        `<tr><td>${escapeHtml(k)}</td><td>${escapeHtml(v)}</td></tr>`
      ).join('');

      el.compareModal.classList.remove('hidden');
      document.body.style.overflow = 'hidden';
      requestAnimationFrame(drawLoupePair);
    }, 300);
  }

  function loadImg(url) {
    return new Promise((res) => {
      const i = new Image();
      i.onload = () => res(i);
      i.src = url;
    });
  }

  function drawLoupePair() {
    drawLoupeCanvas(el.cmpCanvasA, state.loupe.imgA);
    drawLoupeCanvas(el.cmpCanvasB, state.loupe.imgB);
  }

  function drawLoupeCanvas(canvas, img) {
    if (!img) return;
    const rect = canvas.parentElement.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(160, Math.round(rect.width * dpr));
    const h = Math.max(160, Math.round(rect.height * dpr));
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#040f1f';
    ctx.fillRect(0, 0, w, h);

    const z = state.loupe.zoom;
    const cropW = img.naturalWidth / z;
    const cropH = img.naturalHeight / z;
    const sx = Math.max(0, Math.min(img.naturalWidth - cropW, state.loupe.cx * img.naturalWidth - cropW / 2));
    const sy = Math.max(0, Math.min(img.naturalHeight - cropH, state.loupe.cy * img.naturalHeight - cropH / 2));

    ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, w, h);

    // Subtle center reticle
    ctx.strokeStyle = 'rgba(0, 205, 212, 0.55)';
    ctx.lineWidth = 1 * dpr;
    ctx.beginPath();
    ctx.moveTo(w / 2 - 10 * dpr, h / 2);
    ctx.lineTo(w / 2 + 10 * dpr, h / 2);
    ctx.moveTo(w / 2, h / 2 - 10 * dpr);
    ctx.lineTo(w / 2, h / 2 + 10 * dpr);
    ctx.stroke();
  }

  [el.cmpViewportA, el.cmpViewportB].forEach((vp) => {
    vp.addEventListener('pointerdown', (e) => {
      state.loupe.dragging = true;
      state.loupe.lastX = e.clientX;
      state.loupe.lastY = e.clientY;
      vp.setPointerCapture(e.pointerId);
    });
    vp.addEventListener('pointermove', (e) => {
      if (!state.loupe.dragging) return;
      const rect = vp.getBoundingClientRect();
      const dx = (e.clientX - state.loupe.lastX) / (rect.width * state.loupe.zoom);
      const dy = (e.clientY - state.loupe.lastY) / (rect.height * state.loupe.zoom);
      state.loupe.lastX = e.clientX;
      state.loupe.lastY = e.clientY;
      state.loupe.cx = Math.max(0, Math.min(1, state.loupe.cx - dx));
      state.loupe.cy = Math.max(0, Math.min(1, state.loupe.cy - dy));
      drawLoupePair();
    });
    vp.addEventListener('pointerup', () => { state.loupe.dragging = false; });
    vp.addEventListener('pointercancel', () => { state.loupe.dragging = false; });
  });

  el.zoomBtns.addEventListener('click', (e) => {
    const btn = e.target.closest('.vc-btn');
    if (!btn) return;
    state.loupe.zoom = Number(btn.dataset.zoom);
    el.zoomBtns.querySelectorAll('.vc-btn').forEach(b => b.classList.toggle('active', b === btn));
    drawLoupePair();
  });

  el.resetLoupeBtn.addEventListener('click', () => {
    state.loupe.cx = 0.5;
    state.loupe.cy = 0.5;
    drawLoupePair();
  });

  el.openCompareBtn.addEventListener('click', () => openCompareModal(el.openCompareBtn));
  el.dockCompareBtn.addEventListener('click', () => openCompareModal(el.dockCompareBtn));

  function closeCompare() {
    el.compareModal.classList.add('hidden');
    document.body.style.overflow = '';
  }

  el.closeCompareBtn.addEventListener('click', closeCompare);
  el.compareModal.addEventListener('click', (e) => {
    if (e.target === el.compareModal) closeCompare();
  });

  /* -------------------- EXPORTAR RANKING TÉCNICO (CSV / TEXTO) -------------------- */
  async function handleExport(btn) {
    if (!state.photos.length) return;
    await withBtnLoading(btn, async () => {
      const ranked = [...state.photos].sort((a, b) => b.score - a.score);
      const header = [
        'Rank', 'Arquivo', 'EditScore', 'Veredito', 'FaixaDinamica', 'Nitidez', 'SNR_Score', 'Cor',
        'Clipping_%', 'Sombras_%', 'Ruido_Sigma', 'SNR_dB', 'Formato', 'ISO', 'Obturador', 'Lente_35mm'
      ].join(';');

      const lines = ranked.map((p, idx) => [
        idx + 1,
        `"${p.name.replace(/"/g, '""')}"`,
        p.score,
        `"${getVerdict(p.score).label}"`,
        p.pillars.dr,
        p.pillars.sharpness,
        p.pillars.snr,
        p.pillars.color,
        p.metrics.highlightClipPct,
        p.metrics.shadowCrushPct,
        p.metrics.noiseSigma,
        p.metrics.snrDb,
        `"${p.exif.format}"`,
        p.exif.iso || '',
        `"${p.exif.exposureLabel || ''}"`,
        p.exif.focalLength35 || ''
      ].join(';'));

      const csv = '\uFEFF' + [header, ...lines].join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `fotograde-ranking-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('Relatório CSV técnico exportado com sucesso!');
    }, 420);
  }

  el.exportReportBtn.addEventListener('click', () => handleExport(el.exportReportBtn));
  el.dockExportBtn.addEventListener('click', () => handleExport(el.dockExportBtn));

  /* -------------------- UTILS -------------------- */
  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }
})();
