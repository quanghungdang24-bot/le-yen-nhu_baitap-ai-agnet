// ============================================================================
// STEP 4B: TRUNG TÂM XUẤT BẢN WORD BÁO CÁO · SLIDE THUYẾT TRÌNH · DASHBOARD BI
// Đồng bộ 100% từ dữ liệu Bước 1 -> Bước 2 -> Bước 3 -> Bước 4
// ============================================================================
window.__step4PublishState = window.__step4PublishState || {
  activeSlideIdx: 0,
  slides: []
};
window.__step4PublishCharts = window.__step4PublishCharts || {};

function destroyStep4PublishCharts() {
  Object.keys(window.__step4PublishCharts).forEach(k => {
    const ch = window.__step4PublishCharts[k];
    if (ch && typeof ch.destroy === 'function') {
      try { ch.destroy(); } catch (e) { }
    }
    delete window.__step4PublishCharts[k];
  });
}

function getBestStep4ChartImage(canvasId, pubKey) {
  const tryChart = (ch) => {
    if (!ch || typeof ch.toBase64Image !== 'function') return '';
    if (ch.canvas && (ch.canvas.width === 0 || ch.canvas.height === 0)) return '';
    try { return ch.toBase64Image('image/png', 1.0) || ''; } catch (e) { return ''; }
  };
  return tryChart(window.__step4Charts && window.__step4Charts[canvasId])
    || tryChart(window.__step4PublishCharts && window.__step4PublishCharts[pubKey])
    || '';
}

function xmlEscapePublish(val) {
  return String(val ?? '')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, ' ')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function stripHtmlForPublish(html) {
  return String(html ?? '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&le;/g, '<=')
    .replace(/&ge;/g, '>=')
    .replace(/&middot;|&bull;/g, '·')
    .replace(/&rarr;/g, '->')
    .replace(/&larr;/g, '<-')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function utf8ToBytes(str) {
  const s = String(str ?? '');
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(s);
  }
  const encoded = unescape(encodeURIComponent(s));
  const bytes = new Uint8Array(encoded.length);
  for (let i = 0; i < encoded.length; i++) {
    bytes[i] = encoded.charCodeAt(i);
  }
  return bytes;
}

const __publishCrc32Table = (() => {
  const tbl = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    tbl[i] = c >>> 0;
  }
  return tbl;
})();

function crc32Bytes(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = __publishCrc32Table[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildZipBytes(files) {
  const localChunks = [];
  const centralChunks = [];
  let offset = 0;

  files.forEach(entry => {
    const nameBytes = utf8ToBytes(entry.name);
    const dataBytes = entry.bytes instanceof Uint8Array ? entry.bytes : utf8ToBytes(entry.bytes);
    const crc = crc32Bytes(dataBytes);
    const size = dataBytes.length;

    const lfh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lfh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true);      // STORE (no compression)
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0x5421, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    lfh.set(nameBytes, 30);

    localChunks.push(lfh, dataBytes);

    const cdh = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(cdh.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0x5421, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    cdh.set(nameBytes, 46);

    centralChunks.push(cdh);
    offset += lfh.length + size;
  });

  const centralSize = centralChunks.reduce((s, c) => s + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalLen = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalLen);
  let pos = 0;
  localChunks.forEach(chunk => { out.set(chunk, pos); pos += chunk.length; });
  centralChunks.forEach(chunk => { out.set(chunk, pos); pos += chunk.length; });
  out.set(eocd, pos);
  return out;
}

function triggerPublishDownload(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}

function ensurePublishReportModel(redirectIfMissing = false) {
  const hasLiveRows = Boolean(typeof liveRawTable !== 'undefined' && liveRawTable && Array.isArray(liveRawTable.rows) && liveRawTable.rows.length > 0);
  if (!hasLiveRows || (!step1Completed && !hasActiveStep1Session())) {
    if (redirectIfMissing) {
      showAppNotice('Chưa có dữ liệu đồng bộ từ Bước 1–4! Vui lòng hoàn thiện Bước 1 trước.');
      openSaasPage('page-ingestion');
    }
    return null;
  }

  let activeOpp = (typeof currentProcessingOpp !== 'undefined' && currentProcessingOpp) ? currentProcessingOpp : null;
  if (!window.__step4ReportModel || !activeOpp) {
    if (typeof syncAllSteps1To4AndRenderReport === 'function') {
      syncAllSteps1To4AndRenderReport(activeOpp, false);
    }
  }
  return window.__step4ReportModel || null;
}

// ============================================================================
// ĐỒNG BỘ BƯỚC 1 -> 4 CHO TRUNG TÂM XUẤT BẢN
// ============================================================================
function updateStep4PublishSyncStrip(opp) {
  const b1 = document.getElementById('pubSyncStep1');
  const b2 = document.getElementById('pubSyncStep2');
  const b3 = document.getElementById('pubSyncStep3');
  const b4 = document.getElementById('pubSyncStep4');
  const badgeEl = document.getElementById('step4PublishMetaBadge');

  const hasLiveRows = Boolean(typeof liveRawTable !== 'undefined' && liveRawTable && Array.isArray(liveRawTable.rows) && liveRawTable.rows.length > 0);
  const ready = Boolean(opp && opp.liveStats && hasLiveRows && (step1Completed || hasActiveStep1Session()));

  if (!ready) {
    [
      [b1, 'Bước 1: Chờ bối cảnh & tệp'],
      [b2, 'Bước 2: Chờ dữ liệu sạch'],
      [b3, 'Bước 3: Chờ KPI & đối soát'],
      [b4, 'Bước 4: Chờ xuất bản Word · Slide · Dashboard']
    ].forEach(([el, txt]) => {
      if (!el) return;
      el.classList.remove('is-ready');
      el.textContent = txt;
    });
    if (badgeEl) {
      badgeEl.className = 'badge-tag pending';
      badgeEl.textContent = 'Chờ Dữ Liệu';
    }
    return;
  }

  const st = opp.liveStats;
  const m = window.__step4ReportModel;
  if (b1) {
    b1.classList.add('is-ready');
    b1.textContent = `Bước 1: ${st.fileName || 'Tệp dữ liệu'} (${(st.totalRows || 0).toLocaleString()} dòng)`;
  }
  if (b2) {
    b2.classList.add('is-ready');
    b2.textContent = `Bước 2: ${(st.validRowCount || st.cleanRows || 0).toLocaleString()} dòng sạch (${st.successRate || '100.0'}%)`;
  }
  if (b3) {
    b3.classList.add('is-ready');
    b3.textContent = `Bước 3: ${(st.skuGroupCount || 0).toLocaleString()} SKU · Đã đối soát KPI`;
  }
  if (b4) {
    b4.classList.add('is-ready');
    b4.textContent = `Bước 4: Sẵn sàng xuất Word · Slide (8) · Dashboard`;
  }
  if (badgeEl) {
    badgeEl.className = 'badge-tag eligible';
    badgeEl.textContent = m ? `${m.reportCode} · Đồng Bộ Bước 1–4` : 'Đã Đồng Bộ Bước 1–4';
  }
}

function syncAllSteps1To4ForPublish(showToast = true) {
  const hasLiveRows = Boolean(typeof liveRawTable !== 'undefined' && liveRawTable && Array.isArray(liveRawTable.rows) && liveRawTable.rows.length > 0);
  if (!hasLiveRows || (!step1Completed && !hasActiveStep1Session())) {
    updateStep4PublishSyncStrip(null);
    if (showToast) {
      showAppNotice('Chưa có dữ liệu từ Bước 1–4! Vui lòng nhập bối cảnh & tải file dữ liệu ở Bước 1 trước.');
      openSaasPage('page-ingestion');
    }
    return false;
  }

  if (typeof syncAllSteps1To4AndRenderReport === 'function') {
    syncAllSteps1To4AndRenderReport(currentProcessingOpp, false);
  }
  renderStep4PublishHub(currentProcessingOpp);
  if (showToast) {
    showStepTransitionToast('Đã đồng bộ Bước 1 → 4 cho Word Báo Cáo, Slide (8 trang) & Dashboard BI!', 'success', 2600);
  }
  return true;
}

// ============================================================================
// XÂY DỰNG MÔ HÌNH 8 SLIDE ĐỒNG BỘ BÁO CÁO QUẢN TRỊ
// ============================================================================
function buildStep4SlideDeckModel(m) {
  if (!m) return [];

  const auditRows = [
    ['Dữ liệu sạch sau xử lý', m.cleanCount.toLocaleString(), `${m.cleanRate}%`, formatCurrency(m.totalAmt)],
    ...Object.values(m.leakStats).map(item => {
      const pct = m.totalSourceRows > 0 ? ((item.count / m.totalSourceRows) * 100).toFixed(1) : '0.0';
      return [item.label, item.count.toLocaleString(), `${pct}%`, item.amount > 0 ? formatCurrency(item.amount) : '—'];
    })
  ];

  const topSkuRows = (m.top10Skus || []).slice(0, 7).map(s => [
    `#${s.rank}`,
    s.name || s.sku,
    Number(s.requested_qty || 0).toLocaleString(),
    formatShortReportCurrency(s.lt),
    `${s.share.toFixed(1)}%`,
    `${s.cumPct.toFixed(1)}%`
  ]);

  const regionTableRows = (m.regionRows || []).slice(0, 6).map(r => [
    r.name,
    r.count.toLocaleString(),
    formatShortReportCurrency(r.amount),
    `${r.share.toFixed(1)}%`
  ]);

  const storeTableRows = (m.storeRows || []).slice(0, 6).map((s, idx) => [
    `#${idx + 1}`,
    s.name,
    formatShortReportCurrency(s.amount),
    `${s.share.toFixed(1)}%`,
    s.tierLabel
  ]);

  const actionTableRows = (m.recommendations || []).slice(0, 6).map(rec => [
    rec.priority,
    rec.owner,
    rec.focus,
    rec.kpiTarget,
    rec.timeline
  ]);

  return [
    {
      num: 1,
      badge: 'SLIDE 1 · BƯỚC 1 BỐI CẢNH',
      title: 'BÁO CÁO QUẢN TRỊ & PHÂN TÍCH DỮ LIỆU BI',
      subtitle: `${m.companyName} · ${m.industry}`,
      kind: 'cover',
      kpis: [
        { label: 'Mã báo cáo', value: m.reportCode, tone: 'rose' },
        { label: 'Nguồn dữ liệu', value: m.sourceName, tone: 'blue' },
        { label: 'Đối tượng trình bày', value: m.audience, tone: 'green' },
        { label: 'Người lập & Ngày', value: `${m.authorName} · ${m.todayVi}`, tone: 'slate' }
      ],
      bullets: [
        `Mục tiêu phân tích: ${m.goals}`,
        `Phạm vi xử lý: ${m.totalSourceRows.toLocaleString()} dòng thô -> ${m.cleanCount.toLocaleString()} giao dịch sạch (${m.cleanRate}%).`,
        `Quy trình xác nhận: Đồng bộ xuyên suốt Bước 1 (Tiếp nhận) -> Bước 2 (Làm sạch) -> Bước 3 (KPI & Đối soát) -> Bước 4 (Dashboard & Xuất bản).`
      ],
      chartId: null
    },
    {
      num: 2,
      badge: 'SLIDE 2 · MỤC I: KPI ĐIỀU HÀNH',
      title: 'Tổng Quan Chỉ Số KPI & Kết Luận Điều Hành',
      subtitle: `${m.cleanCount.toLocaleString()} giao dịch hợp lệ · ${m.oppItems.length.toLocaleString()} nhóm hàng / SKU`,
      kind: 'kpi',
      kpis: [
        { label: 'Dữ liệu sạch / Tổng thô', value: `${m.cleanCount.toLocaleString()} / ${m.totalSourceRows.toLocaleString()} (${m.cleanRate}%)`, tone: 'green' },
        { label: 'Doanh thu thuần', value: formatShortReportCurrency(m.totalAmt), tone: 'blue' },
        { label: 'Lợi nhuận gộp', value: `${formatShortReportCurrency(m.grossProfit)} (${m.profitLabelNote})`, tone: 'green' },
        { label: m.rateBadgeLabel, value: `${m.rateDisplayVal.toFixed(1)}% (Trần 3.5%)`, tone: m.isOverReturnCap ? 'rose' : 'green' }
      ],
      bullets: [
        stripHtmlForPublish(m.strategicConclusion),
        ...(m.insightBullets || []).map(stripHtmlForPublish)
      ],
      chartId: 'step4ChartTimeTrend'
    },
    {
      num: 3,
      badge: 'SLIDE 3 · BƯỚC 2 KIỂM TOÁN DỮ LIỆU',
      title: 'Kiểm Toán Chất Lượng Dữ Liệu & Đối Soát Thất Thoát',
      subtitle: `Đã cô lập ${m.totalErrors.toLocaleString()} bản ghi bất thường (giá trị ảnh hưởng ${formatCurrency(m.totalLeakAmount)})`,
      kind: 'table',
      headers: ['Phân Loại Dữ Liệu', 'Số Dòng', 'Tỷ Trọng', 'Giá Trị Ảnh Hưởng'],
      rows: auditRows,
      bullets: (m.actionBullets || []).map(stripHtmlForPublish),
      chartId: 'step4ChartDataQuality'
    },
    {
      num: 4,
      badge: 'SLIDE 4 · MỤC III PHÂN PHỐI THỐNG KÊ',
      title: 'Phân Phối Thống Kê & Biến Thiên Giá Trị Đơn Hàng',
      subtitle: `Mẫu thống kê n = ${m.statMetrics.n.toLocaleString()} giao dịch hợp lệ · Độ lệch chuẩn ${formatCurrency(m.statMetrics.stdDev)}`,
      kind: 'kpi',
      kpis: [
        { label: 'Min / Q1 (25%)', value: `${formatShortReportCurrency(m.statMetrics.min)} / ${formatShortReportCurrency(m.statMetrics.q1)}`, tone: 'slate' },
        { label: 'Trung vị (Median P50)', value: formatShortReportCurrency(m.statMetrics.median), tone: 'blue' },
        { label: 'Trung bình (Mean / AOV)', value: formatShortReportCurrency(m.statMetrics.mean), tone: 'green' },
        { label: 'Q3 / P90 / Max', value: `${formatShortReportCurrency(m.statMetrics.q3)} / ${formatShortReportCurrency(m.statMetrics.p90)} / ${formatShortReportCurrency(m.statMetrics.max)}`, tone: 'rose' }
      ],
      bullets: [
        stripHtmlForPublish(m.distNarrative),
        `Khoảng tứ phân vị (IQR): ${formatCurrency(m.statMetrics.iqr)} · Ngưỡng Outlier trên (Q3 + 1.5*IQR): ${formatCurrency(m.statMetrics.outlierUpper)}.`,
        ...(m.distBuckets || []).map(b => `${b.label}: ${(Number(b.count) || 0).toLocaleString()} đơn (${(Number(b.pctCount) || 0).toFixed(1)}% số đơn, ${formatCurrency(b.amount || 0)}).`)
      ],
      chartId: null
    },
    {
      num: 5,
      badge: 'SLIDE 5 · BƯỚC 3 TOP SẢN PHẨM & PARETO ABC',
      title: 'Xếp Hạng Sản Phẩm Chủ Lực & Phân Tích Pareto 80/20',
      subtitle: `Top 3 sản phẩm đóng góp ${m.top3Share.toFixed(1)}% tổng doanh thu thuần (${m.totalQtyAll.toLocaleString()} sản phẩm)`,
      kind: 'table',
      headers: ['Hạng', 'Sản Phẩm / Hạng Mục', 'SL', 'Doanh Thu', 'Tỷ Trọng', 'Lũy Kế'],
      rows: topSkuRows.length > 0 ? topSkuRows : [['—', 'Chưa có dữ liệu nhóm SKU', '0', '0 đ', '0%', '0%']],
      bullets: [
        m.top10Skus && m.top10Skus[0]
          ? `Sản phẩm dẫn đầu: ${m.top10Skus[0].name || m.top10Skus[0].sku} đạt ${formatCurrency(m.top10Skus[0].lt)} (${m.top10Skus[0].share.toFixed(1)}% doanh thu, ${m.top10Skus[0].abc}).`
          : 'Phân nhóm ABC giúp ưu tiên tồn kho an toàn cho mặt hàng nhóm A.',
        `Tổng hợp theo ngành hàng gồm ${(m.categoryRows || []).length} nhóm chính; ưu tiên đẩy bán chéo sang nhóm B để giảm rủi ro tập trung.`
      ],
      chartId: 'step4ChartTopSku'
    },
    {
      num: 6,
      badge: 'SLIDE 6 · MỤC V–VI KHU VỰC & CỬA HÀNG',
      title: 'Hiệu Suất Theo Khu Vực & Bảng Xếp Hạng Cửa Hàng',
      subtitle: `${(m.regionRows || []).length} khu vực · ${(m.storeRows || []).length} cửa hàng / đơn vị · ${stripHtmlForPublish(m.timeSummaryText)}`,
      kind: 'split',
      leftTitle: m.regionColLabel ? `Phân bổ theo ${m.regionColLabel}` : 'Phân bổ theo Khu vực',
      leftHeaders: ['Khu Vực', 'Số ĐH', 'Doanh Thu', 'Tỷ Trọng'],
      leftRows: regionTableRows.length > 0 ? regionTableRows : [['(Không có cột Khu vực)', '—', '—', '—']],
      rightTitle: m.storeColLabel ? `Top ${m.storeColLabel}` : 'Top Cửa hàng / Đơn vị',
      rightHeaders: ['#', 'Cửa Hàng / ĐV', 'Doanh Thu', 'Tỷ Trọng', 'Xếp Loại'],
      rightRows: storeTableRows.length > 0 ? storeTableRows : [['—', '(Không có cột Cửa hàng)', '—', '—', '—']],
      chartId: 'step4ChartDimension'
    },
    {
      num: 7,
      badge: 'SLIDE 7 · MỤC VII CẢNH BÁO BẤT THƯỜNG',
      title: 'Phát Hiện Điểm Nghẽn, Rủi Ro & Bất Thường Vận Hành',
      subtitle: `Hệ thống AI Agent tổng hợp ${(m.anomalies || []).length} cảnh báo trọng yếu từ dữ liệu thực tế`,
      kind: 'alerts',
      alerts: (m.anomalies || []).map(a => ({
        level: a.level || 'info',
        badge: a.badge || '',
        title: a.title || '',
        detail: stripHtmlForPublish(a.detail || ''),
        fix: stripHtmlForPublish(a.fix || '')
      })),
      chartId: null
    },
    {
      num: 8,
      badge: 'SLIDE 8 · MỤC VIII INSIGHT & ACTION PLAN',
      title: 'Lộ Trình Hành Động & Giải Pháp Đạt Mục Tiêu KPI',
      subtitle: 'Kế hoạch thực thi phân công rõ bộ phận phụ trách, KPI mục tiêu & thời hạn hoàn thành',
      kind: 'table',
      headers: ['Ưu Tiên', 'Phụ Trách', 'Giải Pháp Hành Động', 'KPI Mục Tiêu', 'Lộ Trình'],
      rows: actionTableRows.length > 0 ? actionTableRows : [['P1', 'Ban điều hành', 'Duy trì đối soát dữ liệu sạch định kỳ', 'Độ sạch >= 99.5%', 'Hàng tuần']],
      bullets: [
        `Ghi chú thẩm định: ${(document.getElementById('repUserNote')?.value || document.getElementById('s4repUserNote')?.value || window.__step4ReportUserNoteValue || 'Sẵn sàng trình duyệt & phê duyệt ở Bước 5.').trim()}`
      ],
      chartId: null
    }
  ];
}

function renderPublishSlideStage(idx) {
  const slides = (window.__step4PublishState && Array.isArray(window.__step4PublishState.slides)) ? window.__step4PublishState.slides : [];
  const stageEl = document.getElementById('step4PublishSlideStage');
  const thumbsEl = document.getElementById('step4PublishSlideThumbs');
  const counterEl = document.getElementById('step4PublishSlideCounter');
  if (!stageEl) return;

  if (slides.length === 0) {
    stageEl.innerHTML = '<div style="padding:36px; text-align:center; color:#64748b;">Chưa có dữ liệu slide. Vui lòng đồng bộ Bước 1–4.</div>';
    if (thumbsEl) thumbsEl.innerHTML = '';
    if (counterEl) counterEl.textContent = '0 / 0';
    return;
  }

  const safeIdx = Math.max(0, Math.min(slides.length - 1, Number(idx) || 0));
  window.__step4PublishState.activeSlideIdx = safeIdx;
  const s = slides[safeIdx];
  if (counterEl) counterEl.textContent = `Slide ${s.num} / ${slides.length}`;

  let bodyHtml = '';
  if (s.kind === 'cover' || s.kind === 'kpi') {
    bodyHtml = `
      <div class="pub-slide-kpi-row">
        ${(s.kpis || []).map(k => `
          <div class="pub-slide-kpi-box tone-${escapeHtmlAttr(k.tone || 'slate')}">
            <div class="pub-slide-kpi-lbl">${escapeHtmlAttr(k.label)}</div>
            <div class="pub-slide-kpi-val">${escapeHtmlAttr(k.value)}</div>
          </div>
        `).join('')}
      </div>
      <div class="pub-slide-bullets">
        ${(s.bullets || []).map(b => `<div class="pub-slide-bullet-item">${escapeHtmlAttr(b)}</div>`).join('')}
      </div>
    `;
  } else if (s.kind === 'table') {
    bodyHtml = `
      <div class="step4-report-table-wrap">
        <table class="step4-report-table">
          <thead><tr>${(s.headers || []).map(h => `<th>${escapeHtmlAttr(h)}</th>`).join('')}</tr></thead>
          <tbody>${(s.rows || []).map(r => `<tr>${r.map(c => `<td>${escapeHtmlAttr(c)}</td>`).join('')}</tr>`).join('')}</tbody>
        </table>
      </div>
      ${(s.bullets && s.bullets.length > 0) ? `<div class="pub-slide-bullets">${s.bullets.map(b => `<div class="pub-slide-bullet-item">${escapeHtmlAttr(b)}</div>`).join('')}</div>` : ''}
    `;
  } else if (s.kind === 'split') {
    bodyHtml = `
      <div class="step4-bi-two-col">
        <div class="step4-bi-box">
          <div class="step4-bi-box-title">${escapeHtmlAttr(s.leftTitle)}</div>
          <table class="step4-report-table">
            <thead><tr>${s.leftHeaders.map(h => `<th>${escapeHtmlAttr(h)}</th>`).join('')}</tr></thead>
            <tbody>${s.leftRows.map(r => `<tr>${r.map(c => `<td>${escapeHtmlAttr(c)}</td>`).join('')}</tr>`).join('')}</tbody>
          </table>
        </div>
        <div class="step4-bi-box">
          <div class="step4-bi-box-title">${escapeHtmlAttr(s.rightTitle)}</div>
          <table class="step4-report-table">
            <thead><tr>${s.rightHeaders.map(h => `<th>${escapeHtmlAttr(h)}</th>`).join('')}</tr></thead>
            <tbody>${s.rightRows.map(r => `<tr>${r.map(c => `<td>${escapeHtmlAttr(c)}</td>`).join('')}</tr>`).join('')}</tbody>
          </table>
        </div>
      </div>
    `;
  } else if (s.kind === 'alerts') {
    bodyHtml = `
      <div class="step4-alert-list">
        ${(s.alerts || []).map(a => `
          <div class="step4-alert-item level-${escapeHtmlAttr(a.level)}">
            <div class="step4-alert-head">
              <span>${escapeHtmlAttr(a.title)}</span>
              <span class="badge-tag pending">${escapeHtmlAttr(a.badge)}</span>
            </div>
            <div>${escapeHtmlAttr(a.detail)}</div>
            <div style="margin-top:4px; color:#047857; font-weight:700;">Khuyến nghị: ${escapeHtmlAttr(a.fix)}</div>
          </div>
        `).join('')}
      </div>
    `;
  }

  stageEl.innerHTML = `
    <div class="pub-slide-header">
      <div>
        <div class="pub-slide-badge">${escapeHtmlAttr(s.badge)}</div>
        <h3 class="pub-slide-title">${escapeHtmlAttr(s.title)}</h3>
        <div class="pub-slide-sub">${escapeHtmlAttr(s.subtitle)}</div>
      </div>
      <div class="pub-slide-page-num">${s.num} / ${slides.length}</div>
    </div>
    <div class="pub-slide-content">${bodyHtml}</div>
  `;

  if (thumbsEl) {
    thumbsEl.innerHTML = slides.map((sl, i) => `
      <button type="button" class="step4-slide-thumb-btn ${i === safeIdx ? 'is-active' : ''}" onclick="renderPublishSlideStage(${i})">
        <span>${sl.num}. ${escapeHtmlAttr(sl.title.slice(0, 26))}${sl.title.length > 26 ? '…' : ''}</span>
      </button>
    `).join('');
  }
}

function step4PublishPrevSlide() {
  const slides = (window.__step4PublishState && window.__step4PublishState.slides) || [];
  if (!slides.length) return;
  const next = (window.__step4PublishState.activeSlideIdx - 1 + slides.length) % slides.length;
  renderPublishSlideStage(next);
}

function step4PublishNextSlide() {
  const slides = (window.__step4PublishState && window.__step4PublishState.slides) || [];
  if (!slides.length) return;
  const next = (window.__step4PublishState.activeSlideIdx + 1) % slides.length;
  renderPublishSlideStage(next);
}

// ============================================================================
// RENDER TRUNG TÂM XUẤT BẢN BƯỚC 4B
// ============================================================================
function renderStep4PublishHub(opp) {
  const emptyBox = document.getElementById('step4PublishEmptyBox');
  const contentWrap = document.getElementById('step4PublishContentWrap');
  const activeOpp = opp || (typeof currentProcessingOpp !== 'undefined' ? currentProcessingOpp : null);
  const hasLiveRows = Boolean(typeof liveRawTable !== 'undefined' && liveRawTable && Array.isArray(liveRawTable.rows) && liveRawTable.rows.length > 0);
  const canRender = Boolean(activeOpp && hasLiveRows && (step1Completed || hasActiveStep1Session()));

  if (!canRender || !window.__step4ReportModel) {
    updateStep4PublishSyncStrip(null);
    destroyStep4PublishCharts();
    window.__step4PublishState.slides = [];
    if (contentWrap) contentWrap.style.display = 'none';
    if (emptyBox) emptyBox.style.display = 'block';
    return;
  }

  const m = window.__step4ReportModel;
  updateStep4PublishSyncStrip(activeOpp);
  if (emptyBox) emptyBox.style.display = 'none';
  if (contentWrap) contentWrap.style.display = 'flex';

  const setTxt = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.textContent = val;
  };
  setTxt('pubKpiCleanVal', `${m.cleanCount.toLocaleString()} / ${m.totalSourceRows.toLocaleString()}`);
  setTxt('pubKpiCleanSub', `Đạt ${m.cleanRate}% · ${m.dupCount} trùng · ${m.cancelCount} huỷ · ${m.returnCount} trả`);
  setTxt('pubKpiRevVal', formatShortReportCurrency(m.totalAmt));
  setTxt('pubKpiRevSub', m.targetAchieveNote);
  setTxt('pubKpiProfitVal', formatShortReportCurrency(m.grossProfit));
  setTxt('pubKpiProfitSub', m.profitLabelNote);
  setTxt('pubKpiReturnVal', `${m.rateDisplayVal.toFixed(1)}%`);
  const retEl = document.getElementById('pubKpiReturnVal');
  if (retEl) retEl.className = `step4-bi-kpi-val ${m.isOverReturnCap ? 'is-rose' : 'is-green'}`;
  setTxt('pubKpiReturnSub', `${m.rateBadgeLabel} · Trần 3.5%`);

  setTxt('pubWordMetaNote', `Mã ${m.reportCode} · Đủ 8 mục (I → VIII) · Kèm ghi chú & ảnh biểu đồ`);
  setTxt('pubSlideMetaNote', `8 slide chuẩn 16:9 · Tự động tổng hợp KPI, Pareto & Action Plan`);
  const hasChartLib = typeof Chart !== 'undefined';
  const chartCount = hasChartLib ? 4 : (window.__step4Charts ? Object.keys(window.__step4Charts).length : 0);
  setTxt('pubDashMetaNote', `${chartCount > 0 ? `${chartCount} biểu đồ Chart.js` : '4 khung phân tích BI'} · ${m.cleanCount.toLocaleString()} dòng sạch`);

  window.__step4PublishState.slides = buildStep4SlideDeckModel(m);
  renderPublishSlideStage(window.__step4PublishState.activeSlideIdx || 0);

  const dashPreview = document.getElementById('step4PublishDashboardPreview');
  if (dashPreview) {
    destroyStep4PublishCharts();
    const chartDefs = [
      ['step4ChartTopSku', 'pubChart0', 'Biểu đồ 1: Top Sản Phẩm & Đường Pareto (%)', (m.top10Skus || []).slice(0, 4).map(x => `${x.name || x.sku}: ${x.share.toFixed(1)}%`).join(' · ') || 'Chưa có nhóm SKU'],
      ['step4ChartDimension', 'pubChart1', 'Biểu đồ 2: Phân Bổ Theo Khu Vực / Chiều Dữ Liệu', (m.regionRows || []).slice(0, 4).map(r => `${r.name}: ${r.share.toFixed(1)}%`).join(' · ') || 'Tổng hợp theo nhóm chính'],
      ['step4ChartTimeTrend', 'pubChart2', 'Biểu đồ 3: Phân Bổ Giá Trị Giao Dịch & Xu Hướng', stripHtmlForPublish(m.timeSummaryText)],
      ['step4ChartDataQuality', 'pubChart3', 'Biểu đồ 4: Cơ Cấu Chất Lượng Dữ Liệu', `Sạch ${m.cleanRate}% · Lỗi cô lập ${m.totalErrors.toLocaleString()} dòng (${formatShortReportCurrency(m.totalLeakAmount)})`]
    ];
    dashPreview.innerHTML = chartDefs.map(([cid, pubKey, title, summary], idx) => {
      const imgSrc = getBestStep4ChartImage(cid, pubKey);
      return `
        <div class="pub-dash-card">
          <div class="pub-dash-card-head">
            <span class="pub-dash-card-title">${escapeHtmlAttr(title)}</span>
            <span class="badge-tag ${hasChartLib || imgSrc ? 'eligible' : 'pending'}">${hasChartLib || imgSrc ? 'Biểu Đồ Live' : 'Đồng Bộ Số Liệu'}</span>
          </div>
          ${hasChartLib
            ? `<div class="pub-dash-canvas-wrap"><canvas id="pubDashCanvas_${idx}"></canvas></div>`
            : (imgSrc
              ? `<div class="pub-dash-img-wrap"><img src="${imgSrc}" alt="${escapeHtmlAttr(title)}"/></div>`
              : `<div class="pub-dash-summary-fallback">${escapeHtmlAttr(summary)}</div>`)}
          <div class="pub-dash-card-foot">${escapeHtmlAttr(summary)}</div>
        </div>
      `;
    }).join('');

    if (hasChartLib) {
      const palette = ['#0284c7', '#7c3aed', '#10b981', '#f59e0b', '#e11d48', '#06b6d4'];
      const c0 = document.getElementById('pubDashCanvas_0');
      if (c0 && (m.top10Skus || []).length > 0) {
        const skus = (m.top10Skus || []).slice(0, 6);
        window.__step4PublishCharts.pubChart0 = new Chart(c0, {
          type: 'bar',
          data: {
            labels: skus.map(s => String(s.name || s.sku).slice(0, 18)),
            datasets: [{ label: 'Doanh thu', data: skus.map(s => s.lt || 0), backgroundColor: '#0284c7', borderRadius: 6 }]
          },
          options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
        });
      }
      const c1 = document.getElementById('pubDashCanvas_1');
      const dimSrc = (m.regionRows && m.regionRows.length > 0) ? m.regionRows : (m.categoryRows || []);
      if (c1 && dimSrc.length > 0) {
        const topDims = dimSrc.slice(0, 6);
        window.__step4PublishCharts.pubChart1 = new Chart(c1, {
          type: 'doughnut',
          data: {
            labels: topDims.map(d => d.name),
            datasets: [{ data: topDims.map(d => d.amount || 0), backgroundColor: palette }]
          },
          options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } } }
        });
      }
      const c2 = document.getElementById('pubDashCanvas_2');
      if (c2 && (m.distBuckets || []).length > 0) {
        window.__step4PublishCharts.pubChart2 = new Chart(c2, {
          type: 'line',
          data: {
            labels: m.distBuckets.map(b => b.label),
            datasets: [{ label: 'Số đơn', data: m.distBuckets.map(b => b.count || 0), borderColor: '#7c3aed', backgroundColor: 'rgba(124,58,237,0.14)', fill: true, tension: 0.3 }]
          },
          options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
        });
      }
      const c3 = document.getElementById('pubDashCanvas_3');
      if (c3) {
        const leaks = Object.values(m.leakStats || {});
        window.__step4PublishCharts.pubChart3 = new Chart(c3, {
          type: 'doughnut',
          data: {
            labels: ['Dữ liệu sạch', ...leaks.map(l => l.label)],
            datasets: [{ data: [m.cleanCount, ...leaks.map(l => l.count || 0)], backgroundColor: ['#10b981', '#e11d48', '#f59e0b', '#6366f1', '#64748b', '#94a3b8'] }]
          },
          options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } } }
        });
      }
    }
  }
}

// ============================================================================
// ĐỒNG BỘ DỮ LIỆU LÊN TRANG DASHBOARD TỔNG QUAN CHÍNH (PAGE-DASHBOARD)
// ============================================================================
function syncMainDashboardWithLiveSession(opp, showToast = false) {
  if (window.__syncingMainDash) return false;
  window.__syncingMainDash = true;
  try {
    const s1 = document.getElementById('mainDashSyncStep1');
    const s2 = document.getElementById('mainDashSyncStep2');
    const s3 = document.getElementById('mainDashSyncStep3');
    const s4 = document.getElementById('mainDashSyncStep4');
    const metaBadge = document.getElementById('mainDashLiveMetaBadge');
    const emptyHint = document.getElementById('mainDashLiveEmptyHint');
    const kpiGrid = document.getElementById('mainDashBiKpiGrid');
    const breakdownGrid = document.getElementById('mainDashLiveBreakdownGrid');

    const hasLiveRows = Boolean(typeof liveRawTable !== 'undefined' && liveRawTable && Array.isArray(liveRawTable.rows) && liveRawTable.rows.length > 0);
    const hasSession = Boolean(hasLiveRows && (step1Completed || hasActiveStep1Session()));

    if (!hasSession) {
      [
        [s1, 'Bước 1: Chờ bối cảnh & tệp'],
        [s2, 'Bước 2: Chờ dữ liệu sạch'],
        [s3, 'Bước 3: Chờ KPI & đối soát'],
        [s4, 'Bước 4: Chờ Dashboard & Báo cáo']
      ].forEach(([el, txt]) => {
        if (!el) return;
        el.classList.remove('is-ready');
        el.textContent = txt;
      });
      if (metaBadge) { metaBadge.className = 'badge-tag pending'; metaBadge.textContent = 'Chờ Dữ Liệu'; }
      if (emptyHint) emptyHint.style.display = 'block';
      if (kpiGrid) kpiGrid.style.display = 'none';
      if (breakdownGrid) breakdownGrid.style.display = 'none';
      const skuBox = document.getElementById('mainDashTopSkuList');
      const regBox = document.getElementById('mainDashRegionAuditList');
      if (skuBox) skuBox.innerHTML = '';
      if (regBox) regBox.innerHTML = '';
      return false;
    }

    let activeOpp = opp || (typeof currentProcessingOpp !== 'undefined' ? currentProcessingOpp : null);
    if (!activeOpp) {
      const compName = (document.getElementById('ctxCompanyName')?.value || '').trim() || 'Doanh nghiệp B2B';
      activeOpp = {
        id: `OPP-DASH-${Date.now().toString().slice(-4)}`,
        customer_name: compName,
        contact_person: (document.getElementById('ctxAudience')?.value || '').trim() || 'Ban Giám Đốc',
        status: 'Có thể tiếp tục',
        missing_fields: [],
        extracted: { requested_discount: 5 },
        validation: { items: [] },
        pricing: { discount_percentage: 5, total_before_discount: 0, total_after_discount: 0 }
      };
      currentProcessingOpp = activeOpp;
    }

    if (typeof syncOpportunityFromLiveRawTable === 'function') {
      syncOpportunityFromLiveRawTable(activeOpp);
    }
    if (!window.__step4ReportModel && typeof renderStep4AgentReport === 'function') {
      renderStep4AgentReport(activeOpp);
    }

    const m = window.__step4ReportModel;
    const st = activeOpp.liveStats || {};
    const totalAmt = m ? m.totalAmt : (st.totalOriginalAmount || 0);
    const totalSrc = m ? m.totalSourceRows : (st.totalRows || 0);
    const cleanCnt = m ? m.cleanCount : (st.validRowCount || st.cleanRows || 0);
    const cleanPct = m ? m.cleanRate : (st.successRate || '100.0');

    activeOpp.pricing = activeOpp.pricing || {};
    activeOpp.pricing.total_before_discount = totalAmt;
    if (!activeOpp.pricing.total_after_discount || activeOpp.pricing.total_after_discount <= 0) {
      activeOpp.pricing.total_after_discount = totalAmt;
    }
    if (m && m.companyName) activeOpp.customer_name = m.companyName;

    if (typeof allOpportunities !== 'undefined' && Array.isArray(allOpportunities)) {
      const idx = allOpportunities.findIndex(o => o && o.id === activeOpp.id);
      if (idx >= 0) {
        allOpportunities[idx] = activeOpp;
      } else {
        allOpportunities.unshift(activeOpp);
      }
      if (typeof renderDashboardData === 'function') {
        renderDashboardData(null, allOpportunities);
      }
    }

    if (s1) { s1.classList.add('is-ready'); s1.textContent = `Bước 1: ${st.fileName || 'Tệp dữ liệu'} (${totalSrc.toLocaleString()} dòng)`; }
    if (s2) { s2.classList.add('is-ready'); s2.textContent = `Bước 2: ${cleanCnt.toLocaleString()} dòng sạch (${cleanPct}%)`; }
    if (s3) { s3.classList.add('is-ready'); s3.textContent = `Bước 3: ${(st.skuGroupCount || (m ? m.oppItems.length : 0)).toLocaleString()} SKU · Đã đối soát KPI`; }
    if (s4) { s4.classList.add('is-ready'); s4.textContent = 'Bước 4: Đã đồng bộ Dashboard & Báo cáo'; }

    if (metaBadge) {
      metaBadge.className = 'badge-tag eligible';
      metaBadge.textContent = m ? `${m.reportCode} · Đồng Bộ Bước 1–4` : 'Đã Đồng Bộ Bước 1–4';
    }
    if (emptyHint) emptyHint.style.display = 'none';
    if (kpiGrid) kpiGrid.style.display = 'grid';
    if (breakdownGrid) breakdownGrid.style.display = 'grid';

    const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    setTxt('mainDashCleanVal', `${cleanCnt.toLocaleString()} / ${totalSrc.toLocaleString()}`);
    setTxt('mainDashCleanSub', m ? `Đạt ${cleanPct}% · ${m.dupCount} trùng · ${m.cancelCount} huỷ · ${m.returnCount} trả` : `Đạt ${cleanPct}%`);
    setTxt('mainDashRevVal', formatShortReportCurrency(totalAmt));
    setTxt('mainDashRevSub', m ? m.targetAchieveNote : `${cleanCnt.toLocaleString()} giao dịch hợp lệ`);
    const grossProfit = m ? m.grossProfit : Math.round(totalAmt * 0.35);
    setTxt('mainDashProfitVal', formatShortReportCurrency(grossProfit));
    setTxt('mainDashProfitSub', m ? m.profitLabelNote : 'Biên lợi nhuận gộp');
    const retVal = m ? m.rateDisplayVal : 0;
    const isOver = m ? m.isOverReturnCap : false;
    setTxt('mainDashReturnVal', `${retVal.toFixed(1)}%`);
    const retEl = document.getElementById('mainDashReturnVal');
    if (retEl) retEl.className = `step4-bi-kpi-val ${isOver ? 'is-rose' : 'is-green'}`;
    setTxt('mainDashReturnSub', m ? `${m.rateBadgeLabel} · Trần 3.5%` : 'Định mức trần: 3.5%');

    const skuBox = document.getElementById('mainDashTopSkuList');
    if (skuBox && m) {
      const top5 = (m.top10Skus || []).slice(0, 5);
      skuBox.innerHTML = top5.length > 0
        ? top5.map(item => `
            <div class="main-dash-bar-item">
              <div class="main-dash-bar-meta">
                <span><b>#${item.rank} ${escapeHtmlAttr(item.name || item.sku)}</b> <span style="color:#64748b;">(${escapeHtmlAttr(item.abc)})</span></span>
                <span><b>${formatShortReportCurrency(item.lt)}</b> (${item.share.toFixed(1)}%)</span>
              </div>
              <div class="main-dash-bar-track"><div class="main-dash-bar-fill" style="width:${Math.min(100, Math.max(4, item.share)).toFixed(1)}%;"></div></div>
            </div>
          `).join('')
        : '<div style="font-size:12px; color:#64748b;">Chưa phát hiện cột nhóm sản phẩm.</div>';
    }

    const regBox = document.getElementById('mainDashRegionAuditList');
    if (regBox && m) {
      const topRegs = (m.regionRows || []).slice(0, 4);
      const regHtml = topRegs.length > 0
        ? topRegs.map(r => `
            <div class="main-dash-bar-item">
              <div class="main-dash-bar-meta">
                <span><b>${escapeHtmlAttr(r.name)}</b> (${r.count.toLocaleString()} ĐH)</span>
                <span><b>${formatShortReportCurrency(r.amount)}</b> (${r.share.toFixed(1)}%)</span>
              </div>
              <div class="main-dash-bar-track"><div class="main-dash-bar-fill is-emerald" style="width:${Math.min(100, Math.max(4, r.share)).toFixed(1)}%;"></div></div>
            </div>
          `).join('')
        : '';
      const errRate = totalSrc > 0 ? Math.min(100, ((m.totalErrors / totalSrc) * 100)) : 0;
      const auditHtml = `
        <div class="main-dash-bar-item" style="margin-top:${topRegs.length > 0 ? '8px' : '0'}; padding-top:${topRegs.length > 0 ? '8px' : '0'}; border-top:${topRegs.length > 0 ? '1px dashed #e2e8f0' : 'none'};">
          <div class="main-dash-bar-meta">
            <span><b>Tỷ lệ dữ liệu sạch (Bước 2)</b></span>
            <span style="color:#059669;"><b>${cleanPct}%</b> (${cleanCnt}/${totalSrc})</span>
          </div>
          <div class="main-dash-bar-track"><div class="main-dash-bar-fill is-emerald" style="width:${Math.min(100, Number(cleanPct) || 0)}%;"></div></div>
        </div>
        <div class="main-dash-bar-item">
          <div class="main-dash-bar-meta">
            <span><b>Lỗi &amp; Thất thoát đã cô lập</b></span>
            <span style="color:#e11d48;"><b>${m.totalErrors.toLocaleString()} dòng</b> (${formatShortReportCurrency(m.totalLeakAmount)})</span>
          </div>
          <div class="main-dash-bar-track"><div class="main-dash-bar-fill is-rose" style="width:${errRate.toFixed(1)}%;"></div></div>
        </div>
      `;
      regBox.innerHTML = regHtml + auditHtml;
    }

    if (showToast) {
      showStepTransitionToast('Đã đồng bộ 100% dữ liệu Bước 1–4 lên Dashboard Tổng Quan!', 'success', 2400);
    }
    return true;
  } finally {
    window.__syncingMainDash = false;
  }
}

// ============================================================================
// XUẤT BẢN 1: WORD BÁO CÁO
// ============================================================================
function publishStep4WordDoc() {
  if (!ensurePublishReportModel(true)) return;
  downloadStep4AgentReportWord();
}

function publishStep4WordPdf() {
  if (!ensurePublishReportModel(true)) return;
  printStep4AgentReport();
}

function publishStep4WordHtml() {
  if (!ensurePublishReportModel(true)) return;
  downloadStep4AgentReportHtml();
}

// ============================================================================
// XUẤT BẢN 2: SLIDE THUYẾT TRÌNH (PPTX NATIVE OOXML + HTML SLIDE DECK)
// ============================================================================
function buildPptxTextShapeXml(shapeId, name, x, y, cx, cy, lines, opts = {}) {
  const fillHex = opts.fillHex || '';
  const borderHex = opts.borderHex || '';
  const fontSize = opts.fontSize || 1400; // 14pt = 1400 hundredths of a point
  const bold = opts.bold ? ' b="1"' : '';
  const colorHex = opts.colorHex || '1E293B';
  const align = opts.align || 'l';

  const spPrFill = fillHex ? `<a:solidFill><a:srgbClr val="${fillHex}"/></a:solidFill>` : '<a:noFill/>';
  const spPrLn = borderHex ? `<a:ln w="12700"><a:solidFill><a:srgbClr val="${borderHex}"/></a:solidFill></a:ln>` : '';
  const safeLines = (Array.isArray(lines) ? lines : [lines]).filter(v => String(v ?? '').trim().length > 0);
  const paras = (safeLines.length ? safeLines : ['']).map(line => `
    <a:p>
      <a:pPr algn="${align}"/>
      <a:r>
        <a:rPr lang="vi-VN" sz="${fontSize}"${bold} dirty="0">
          <a:solidFill><a:srgbClr val="${colorHex}"/></a:solidFill>
          <a:latin typeface="Calibri"/>
        </a:rPr>
        <a:t>${xmlEscapePublish(line)}</a:t>
      </a:r>
    </a:p>
  `).join('');

  return `<p:sp>
    <p:nvSpPr>
      <p:cNvPr id="${shapeId}" name="${xmlEscapePublish(name)}"/>
      <p:cNvSpPr txBox="1"/>
      <p:nvPr/>
    </p:nvSpPr>
    <p:spPr>
      <a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm>
      <a:prstGeom prst="roundRect"><a:avLst/></a:prstGeom>
      ${spPrFill}
      ${spPrLn}
    </p:spPr>
    <p:txBody>
      <a:bodyPr wrap="square" lIns="114300" tIns="68580" rIns="114300" bIns="68580" anchor="t"/>
      <a:lstStyle/>
      ${paras}
    </p:txBody>
  </p:sp>`;
}

function buildPptxTableShapeXml(shapeId, name, x, y, cx, cy, headers, rows) {
  const colCount = Math.max(1, headers.length);
  const colWidth = Math.floor(cx / colCount);
  const gridCols = Array.from({ length: colCount }, () => `<a:gridCol w="${colWidth}"/>`).join('');

  const buildRow = (cells, isHead) => {
    const rowH = isHead ? 365760 : 320040;
    const fill = isHead ? 'BE123C' : 'FFF9FB';
    const textClr = isHead ? 'FFFFFF' : '1E293B';
    const bAttr = isHead ? ' b="1"' : '';
    const sz = isHead ? 1100 : 1000;
    const tcs = cells.slice(0, colCount).map(val => `
      <a:tc>
        <a:txBody>
          <a:bodyPr/>
          <a:lstStyle/>
          <a:p><a:r><a:rPr lang="vi-VN" sz="${sz}"${bAttr}><a:solidFill><a:srgbClr val="${textClr}"/></a:solidFill></a:rPr><a:t>${xmlEscapePublish(val)}</a:t></a:r></a:p>
        </a:txBody>
        <a:tcPr marL="68580" marR="68580" marT="45720" marB="45720">
          <a:lnL w="6350"><a:solidFill><a:srgbClr val="FBCFE8"/></a:solidFill></a:lnL>
          <a:lnR w="6350"><a:solidFill><a:srgbClr val="FBCFE8"/></a:solidFill></a:lnR>
          <a:lnT w="6350"><a:solidFill><a:srgbClr val="FBCFE8"/></a:solidFill></a:lnT>
          <a:lnB w="6350"><a:solidFill><a:srgbClr val="FBCFE8"/></a:solidFill></a:lnB>
          <a:solidFill><a:srgbClr val="${fill}"/></a:solidFill>
        </a:tcPr>
      </a:tc>
    `).join('');
    return `<a:tr h="${rowH}">${tcs}</a:tr>`;
  };

  const allRowsXml = [buildRow(headers, true), ...rows.slice(0, 7).map(r => buildRow(r, false))].join('');
  return `<p:graphicFrame>
    <p:nvGraphicFramePr>
      <p:cNvPr id="${shapeId}" name="${xmlEscapePublish(name)}"/>
      <p:cNvGraphicFramePr><a:graphicFrameLocks noGrp="1"/></p:cNvGraphicFramePr>
      <p:nvPr/>
    </p:nvGraphicFramePr>
    <p:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${cx}" cy="${cy}"/></p:xfrm>
    <a:graphic>
      <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/table">
        <a:tbl>
          <a:tblPr firstRow="1" bandRow="1"/>
          <a:tblGrid>${gridCols}</a:tblGrid>
          ${allRowsXml}
        </a:tbl>
      </a:graphicData>
    </a:graphic>
  </p:graphicFrame>`;
}

function buildPptxSingleSlideXml(s, totalSlides) {
  let idSeq = 2;
  const shapes = [];

  // Header band
  shapes.push(buildPptxTextShapeXml(idSeq++, 'HeaderBand', 457200, 274320, 11277600, 1097280, [
    `${s.badge} (${s.num}/${totalSlides})`,
    s.title,
    s.subtitle
  ], { fillHex: 'FFF1F5', borderHex: 'FBCFE8', fontSize: 1600, bold: true, colorHex: '9F1239' }));

  if (s.kind === 'cover' || s.kind === 'kpi') {
    const kpiW = 2667000;
    const gap = 203200;
    (s.kpis || []).slice(0, 4).forEach((k, i) => {
      const kx = 457200 + i * (kpiW + gap);
      shapes.push(buildPptxTextShapeXml(idSeq++, `KPI_${i + 1}`, kx, 1554480, kpiW, 1280160, [
        k.label,
        k.value
      ], { fillHex: 'FFFFFF', borderHex: 'E2E8F0', fontSize: 1300, bold: true, colorHex: '0F172A' }));
    });
    shapes.push(buildPptxTextShapeXml(idSeq++, 'BulletsBox', 457200, 3063240, 11277600, 3291840,
      (s.bullets || []).map(b => `• ${b}`),
      { fillHex: 'FFFFFF', borderHex: 'FBCFE8', fontSize: 1300, colorHex: '334155' }
    ));
  } else if (s.kind === 'table') {
    shapes.push(buildPptxTableShapeXml(idSeq++, 'MainTable', 457200, 1554480, 11277600, 3383280, s.headers || [], s.rows || []));
    if (s.bullets && s.bullets.length > 0) {
      shapes.push(buildPptxTextShapeXml(idSeq++, 'NotesBox', 457200, 5120640, 11277600, 1280160,
        s.bullets.slice(0, 3).map(b => `• ${b}`),
        { fillHex: 'FFFBEB', borderHex: 'FCD34D', fontSize: 1150, colorHex: '78350F' }
      ));
    }
  } else if (s.kind === 'split') {
    shapes.push(buildPptxTableShapeXml(idSeq++, 'LeftTable', 457200, 1554480, 5486400, 4663440, s.leftHeaders || [], s.leftRows || []));
    shapes.push(buildPptxTableShapeXml(idSeq++, 'RightTable', 6248400, 1554480, 5486400, 4663440, s.rightHeaders || [], s.rightRows || []));
  } else if (s.kind === 'alerts') {
    const alerts = (s.alerts || []).slice(0, 4);
    let cyPos = 1554480;
    alerts.forEach((a, i) => {
      const bg = a.level === 'high' ? 'FFF1F2' : (a.level === 'medium' ? 'FFFBEB' : 'F0F9FF');
      const brd = a.level === 'high' ? 'FB7185' : (a.level === 'medium' ? 'FBBF24' : '38BDF8');
      shapes.push(buildPptxTextShapeXml(idSeq++, `Alert_${i + 1}`, 457200, cyPos, 11277600, 1097280, [
        `[${a.badge}] ${a.title}`,
        `${a.detail} | Khuyến nghị: ${a.fix}`
      ], { fillHex: bg, borderHex: brd, fontSize: 1150, colorHex: '1E293B' }));
      cyPos += 1188720;
    });
  }

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:bg><p:bgPr><a:solidFill><a:srgbClr val="FFF9FB"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>
    <p:spTree>
      <p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>
      <p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>
      ${shapes.join('\n      ')}
    </p:spTree>
  </p:cSld>
  <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sld>`;
}

function buildStep4PptxBytes(m) {
  const slides = buildStep4SlideDeckModel(m);
  const slideOverrides = slides.map((_, idx) =>
    `<Override PartName="/ppt/slides/slide${idx + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`
  ).join('\n  ');

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  <Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>
  <Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>
  <Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>
  ${slideOverrides}
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>
</Relationships>`;

  const sldIdsXml = slides.map((_, idx) =>
    `<p:sldId id="${256 + idx}" r:id="rId${3 + idx}"/>`
  ).join('\n    ');

  const presentationXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>
  <p:sldIdLst>
    ${sldIdsXml}
  </p:sldIdLst>
  <p:sldSz cx="12192000" cy="6858000"/>
  <p:notesSz cx="6858000" cy="9144000"/>
</p:presentation>`;

  const slideRelsEntries = slides.map((_, idx) =>
    `<Relationship Id="rId${3 + idx}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${idx + 1}.xml"/>`
  ).join('\n  ');

  const presRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>
  ${slideRelsEntries}
</Relationships>`;

  const slideMasterXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
  <p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>
  <p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>
</p:sldMaster>`;

  const slideMasterRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>
</Relationships>`;

  const slideLayoutXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank">
  <p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/></p:spTree></p:cSld>
</p:sldLayout>`;

  const slideLayoutRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>
</Relationships>`;

  const themeXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="B2B-AI-Agent-Theme">
  <a:themeElements>
    <a:clrScheme name="Office">
      <a:dk1><a:srgbClr val="0F172A"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1>
      <a:dk2><a:srgbClr val="334155"/></a:dk2><a:lt2><a:srgbClr val="FFF1F5"/></a:lt2>
      <a:accent1><a:srgbClr val="E11D48"/></a:accent1><a:accent2><a:srgbClr val="0284C7"/></a:accent2>
      <a:accent3><a:srgbClr val="059669"/></a:accent3><a:accent4><a:srgbClr val="D97706"/></a:accent4>
      <a:accent5><a:srgbClr val="7C3AED"/></a:accent5><a:accent6><a:srgbClr val="475569"/></a:accent6>
      <a:hlink><a:srgbClr val="0284C7"/></a:hlink><a:folHlink><a:srgbClr val="7C3AED"/></a:folHlink>
    </a:clrScheme>
    <a:fontScheme name="Office">
      <a:majorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont>
      <a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont>
    </a:fontScheme>
    <a:fmtScheme name="Office">
      <a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst>
      <a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst>
      <a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>
      <a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst>
    </a:fmtScheme>
  </a:themeElements>
</a:theme>`;

  const slideRelXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>
</Relationships>`;

  const zipFiles = [
    { name: '[Content_Types].xml', bytes: utf8ToBytes(contentTypesXml) },
    { name: '_rels/.rels', bytes: utf8ToBytes(rootRelsXml) },
    { name: 'ppt/presentation.xml', bytes: utf8ToBytes(presentationXml) },
    { name: 'ppt/_rels/presentation.xml.rels', bytes: utf8ToBytes(presRelsXml) },
    { name: 'ppt/slideMasters/slideMaster1.xml', bytes: utf8ToBytes(slideMasterXml) },
    { name: 'ppt/slideMasters/_rels/slideMaster1.xml.rels', bytes: utf8ToBytes(slideMasterRelsXml) },
    { name: 'ppt/slideLayouts/slideLayout1.xml', bytes: utf8ToBytes(slideLayoutXml) },
    { name: 'ppt/slideLayouts/_rels/slideLayout1.xml.rels', bytes: utf8ToBytes(slideLayoutRelsXml) },
    { name: 'ppt/theme/theme1.xml', bytes: utf8ToBytes(themeXml) }
  ];

  slides.forEach((s, idx) => {
    zipFiles.push({
      name: `ppt/slides/slide${idx + 1}.xml`,
      bytes: utf8ToBytes(buildPptxSingleSlideXml(s, slides.length))
    });
    zipFiles.push({
      name: `ppt/slides/_rels/slide${idx + 1}.xml.rels`,
      bytes: utf8ToBytes(slideRelXml)
    });
  });

  return buildZipBytes(zipFiles);
}

function publishStep4SlidePptx() {
  const m = ensurePublishReportModel(true);
  if (!m) return;
  const bytes = buildStep4PptxBytes(m);
  const blob = new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  });
  triggerPublishDownload(blob, `Slide_Bao_Cao_B2B_AI_${new Date().toISOString().slice(0, 10)}.pptx`);
  showStepTransitionToast('Đã xuất bản Slide PowerPoint (.pptx) đồng bộ từ Bước 1–4!', 'success', 2600);
}

function buildStep4SlideDeckHtml(m) {
  const slides = buildStep4SlideDeckModel(m);
  const slidesHtml = slides.map(s => {
    const pubMap = {
      step4ChartTopSku: 'pubChart0',
      step4ChartDimension: 'pubChart1',
      step4ChartTimeTrend: 'pubChart2',
      step4ChartDataQuality: 'pubChart3'
    };
    const imgData = s.chartId ? getBestStep4ChartImage(s.chartId, pubMap[s.chartId]) : '';
    const ch = imgData
      ? `<div class="deck-chart"><img src="${imgData}" alt="${escapeHtmlAttr(s.title)}"/></div>`
      : '';

    let mainHtml = '';
    if (s.kind === 'cover' || s.kind === 'kpi') {
      mainHtml = `
        <div class="kpi-grid">
          ${(s.kpis || []).map(k => `<div class="kpi-card"><div class="lbl">${escapeHtmlAttr(k.label)}</div><div class="val">${escapeHtmlAttr(k.value)}</div></div>`).join('')}
        </div>
        <div class="split-content">
          <ul class="bullet-list">${(s.bullets || []).map(b => `<li>${escapeHtmlAttr(b)}</li>`).join('')}</ul>
          ${ch}
        </div>
      `;
    } else if (s.kind === 'table') {
      mainHtml = `
        <div class="${ch ? 'split-content' : ''}">
          <table class="deck-table">
            <thead><tr>${(s.headers || []).map(h => `<th>${escapeHtmlAttr(h)}</th>`).join('')}</tr></thead>
            <tbody>${(s.rows || []).map(r => `<tr>${r.map(c => `<td>${escapeHtmlAttr(c)}</td>`).join('')}</tr>`).join('')}</tbody>
          </table>
          ${ch}
        </div>
        ${(s.bullets && s.bullets.length) ? `<ul class="bullet-list">${s.bullets.map(b => `<li>${escapeHtmlAttr(b)}</li>`).join('')}</ul>` : ''}
      `;
    } else if (s.kind === 'split') {
      mainHtml = `
        <div class="two-col">
          <div>
            <h4>${escapeHtmlAttr(s.leftTitle)}</h4>
            <table class="deck-table"><thead><tr>${s.leftHeaders.map(h => `<th>${escapeHtmlAttr(h)}</th>`).join('')}</tr></thead><tbody>${s.leftRows.map(r => `<tr>${r.map(c => `<td>${escapeHtmlAttr(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>
          </div>
          <div>
            <h4>${escapeHtmlAttr(s.rightTitle)}</h4>
            <table class="deck-table"><thead><tr>${s.rightHeaders.map(h => `<th>${escapeHtmlAttr(h)}</th>`).join('')}</tr></thead><tbody>${s.rightRows.map(r => `<tr>${r.map(c => `<td>${escapeHtmlAttr(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>
          </div>
        </div>
        ${ch}
      `;
    } else if (s.kind === 'alerts') {
      mainHtml = `<div class="alert-grid">${(s.alerts || []).map(a => `
        <div class="alert-box level-${escapeHtmlAttr(a.level)}">
          <div class="alert-title">[${escapeHtmlAttr(a.badge)}] ${escapeHtmlAttr(a.title)}</div>
          <div>${escapeHtmlAttr(a.detail)}</div>
          <div class="alert-fix">Khuyến nghị: ${escapeHtmlAttr(a.fix)}</div>
        </div>
      `).join('')}</div>`;
    }

    return `<section class="slide" data-slide="${s.num}">
      <div class="slide-head">
        <div><span class="slide-badge">${escapeHtmlAttr(s.badge)}</span><h2>${escapeHtmlAttr(s.title)}</h2><p>${escapeHtmlAttr(s.subtitle)}</p></div>
        <div class="slide-num">${s.num} / ${slides.length}</div>
      </div>
      <div class="slide-body">${mainHtml}</div>
    </section>`;
  }).join('\n');

  return `<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><title>Slide Thuyết Trình BI - ${escapeHtmlAttr(m.companyName)}</title>
  <style>
    @page{size:landscape;margin:10mm;}
    *{box-sizing:border-box;}
    body{font-family:'Plus Jakarta Sans',Arial,sans-serif;background:#0f172a;color:#0f172a;margin:0;padding:24px;}
    .toolbar{max-width:1160px;margin:0 auto 14px;display:flex;justify-content:space-between;align-items:center;color:#fff;gap:10px;flex-wrap:wrap;}
    .toolbar button{background:#e11d48;color:#fff;border:none;border-radius:8px;padding:8px 14px;font-weight:700;cursor:pointer;}
    .toolbar button.sec{background:#334155;}
    .deck{max-width:1160px;margin:0 auto;display:flex;flex-direction:column;gap:22px;}
    .slide{background:#fff9fb;border:1px solid #fbcfe8;border-radius:18px;padding:28px 32px;min-height:610px;display:flex;flex-direction:column;gap:16px;page-break-after:always;}
    .slide-head{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #fbcfe8;padding-bottom:12px;}
    .slide-badge{display:inline-block;background:#ffe4e6;color:#be123c;font-size:11px;font-weight:800;padding:4px 10px;border-radius:999px;margin-bottom:6px;}
    .slide-head h2{margin:0;font-size:22px;color:#0f172a;}
    .slide-head p{margin:4px 0 0;font-size:13px;color:#475569;}
    .slide-num{font-size:14px;font-weight:800;color:#be123c;background:#fff;border:1px solid #fbcfe8;border-radius:10px;padding:6px 12px;}
    .kpi-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;}
    .kpi-card{background:#fff;border:1px solid #fce7f3;border-radius:12px;padding:12px 14px;}
    .kpi-card .lbl{font-size:11px;color:#64748b;font-weight:700;}
    .kpi-card .val{font-size:16px;font-weight:800;color:#0f172a;margin-top:4px;}
    .split-content{display:grid;grid-template-columns:1.25fr 1fr;gap:16px;align-items:start;}
    .two-col{display:grid;grid-template-columns:1fr 1fr;gap:16px;}
    .bullet-list{margin:8px 0 0;padding-left:18px;font-size:13px;line-height:1.65;color:#334155;}
    .deck-table{width:100%;border-collapse:collapse;font-size:12px;background:#fff;}
    .deck-table th,.deck-table td{border:1px solid #fce7f3;padding:7px 9px;text-align:left;}
    .deck-table th{background:#be123c;color:#fff;}
    .deck-chart{background:#fff;border:1px solid #fce7f3;border-radius:12px;padding:10px;}
    .deck-chart img{width:100%;height:auto;display:block;}
    .alert-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:12px;}
    .alert-box{background:#fff;border:1px solid #fce7f3;border-radius:12px;padding:12px 14px;font-size:12.5px;}
    .alert-box.level-high{border-left:4px solid #e11d48;background:#fff1f2;}
    .alert-box.level-medium{border-left:4px solid #d97706;background:#fffbeb;}
    .alert-box.level-info{border-left:4px solid #0284c7;background:#f0f9ff;}
    .alert-title{font-weight:800;margin-bottom:4px;}
    .alert-fix{margin-top:6px;font-weight:700;color:#047857;}
    @media print{.toolbar{display:none;}body{background:#fff;padding:0;}}
  </style></head><body>
  <div class="toolbar">
    <div><b>Slide Thuyết Trình Quản Trị BI</b> · ${escapeHtmlAttr(m.companyName)} (${escapeHtmlAttr(m.reportCode)})</div>
    <div style="display:flex;gap:8px;">
      <button class="sec" onclick="jumpSlide(-1)">&larr; Slide Trước</button>
      <button class="sec" onclick="jumpSlide(1)">Slide Tiếp &rarr;</button>
      <button onclick="window.print()">In / Lưu Slide PDF (Landscape)</button>
    </div>
  </div>
  <div class="deck">${slidesHtml}</div>
  <script>
    var cur=0,els=document.querySelectorAll('.slide');
    function jumpSlide(d){if(!els.length)return;cur=(cur+d+els.length)%els.length;els[cur].scrollIntoView({behavior:'smooth'});}
    document.addEventListener('keydown',function(e){if(e.key==='ArrowRight')jumpSlide(1);if(e.key==='ArrowLeft')jumpSlide(-1);});
  <\/script></body></html>`;
}

function publishStep4SlideHtml() {
  const m = ensurePublishReportModel(true);
  if (!m) return;
  const html = buildStep4SlideDeckHtml(m);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  triggerPublishDownload(blob, `Slide_Thuyet_Trinh_AI_Agent_${new Date().toISOString().slice(0, 10)}.html`);
  showStepTransitionToast('Đã xuất bản Slide thuyết trình HTML (8 slide)!', 'success', 2400);
}

function openStep4SlidePresentationWindow() {
  const m = ensurePublishReportModel(true);
  if (!m) return;
  const html = buildStep4SlideDeckHtml(m);
  const win = window.open('', '_blank', 'width=1280,height=800');
  if (!win) {
    showStepTransitionToast('Trình duyệt đang chặn popup. Vui lòng dùng nút Tải Slide Web (.html).', 'warning', 3000);
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
}

// ============================================================================
// XUẤT BẢN 3: DASHBOARD BI (.HTML, EXCEL NHIỀU SHEET .XLS, 4 PNG, IN/PDF)
// ============================================================================
function buildStep4DashboardHtml(m) {
  const chartEntries = [
    ['step4ChartTopSku', 'pubChart0', 'Biểu đồ 1: Top Sản Phẩm & Đường Pareto (%)', (m.top10Skus || []).slice(0, 5).map(x => `${x.name || x.sku}: ${formatShortReportCurrency(x.lt)}`).join(' · ')],
    ['step4ChartDimension', 'pubChart1', 'Biểu đồ 2: Phân Bổ Doanh Thu Theo Chiều Dữ Liệu', (m.regionRows || []).slice(0, 5).map(r => `${r.name}: ${r.share.toFixed(1)}%`).join(' · ')],
    ['step4ChartTimeTrend', 'pubChart2', 'Biểu đồ 3: Xu Hướng Doanh Thu Theo Thời Gian', stripHtmlForPublish(m.timeSummaryText)],
    ['step4ChartDataQuality', 'pubChart3', 'Biểu đồ 4: Cơ Cấu Chất Lượng Dữ Liệu', `Sạch ${m.cleanRate}% · Thất thoát cô lập ${formatCurrency(m.totalLeakAmount)}`]
  ];

  const chartsHtml = chartEntries.map(([id, pubKey, title, note]) => {
    const imgSrc = getBestStep4ChartImage(id, pubKey);
    const img = imgSrc
      ? `<img src="${imgSrc}" alt="${escapeHtmlAttr(title)}" style="width:100%;height:auto;display:block;"/>`
      : `<div style="padding:20px;background:#f8fafc;border-radius:8px;color:#475569;font-size:12px;">${escapeHtmlAttr(note || 'Số liệu đã đồng bộ từ Bước 1–4')}</div>`;
    return `<div class="dash-card"><div class="dash-card-title">${escapeHtmlAttr(title)}</div>${img}<div class="dash-card-sub">${escapeHtmlAttr(note)}</div></div>`;
  }).join('');

  return `<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><title>Dashboard BI - ${escapeHtmlAttr(m.companyName)}</title>
  <style>
    body{font-family:'Plus Jakarta Sans',Arial,sans-serif;background:#fff1f5;color:#0f172a;margin:0;padding:24px;}
    .wrap{max-width:1180px;margin:0 auto;display:flex;flex-direction:column;gap:16px;}
    .hero{background:#fff;border:1px solid #fbcfe8;border-radius:16px;padding:20px 24px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;}
    .hero h1{margin:0;font-size:20px;color:#be123c;}
    .hero p{margin:4px 0 0;font-size:12.5px;color:#475569;}
    .sync-row{display:flex;gap:8px;flex-wrap:wrap;}
    .sync-pill{background:#ecfdf5;border:1px solid #6ee7b7;color:#047857;font-size:11.5px;font-weight:700;padding:5px 10px;border-radius:999px;}
    .kpi-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;}
    .kpi{background:#fff;border:1px solid #fce7f3;border-radius:14px;padding:14px 16px;}
    .kpi .lbl{font-size:11.5px;color:#64748b;font-weight:700;}
    .kpi .val{font-size:22px;font-weight:800;margin:4px 0;}
    .kpi .sub{font-size:11px;color:#475569;}
    .charts-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:14px;}
    .dash-card{background:#fff;border:1px solid #fce7f3;border-radius:14px;padding:14px 16px;}
    .dash-card-title{font-size:13px;font-weight:800;color:#0f172a;margin-bottom:8px;}
    .dash-card-sub{font-size:11.5px;color:#64748b;margin-top:8px;}
    table{width:100%;border-collapse:collapse;font-size:12px;background:#fff;}
    th,td{border:1px solid #fce7f3;padding:7px 10px;text-align:left;}
    th{background:#fff1f5;color:#9f1239;}
    @media print{body{background:#fff;padding:0;}.no-print{display:none;}}
  </style></head><body><div class="wrap">
    <div class="hero">
      <div>
        <h1>DASHBOARD BI QUẢN TRỊ TỔNG HỢP · ${escapeHtmlAttr(m.companyName)}</h1>
        <p>Mã: ${escapeHtmlAttr(m.reportCode)} · Nguồn: ${escapeHtmlAttr(m.sourceName)} · Ngày xuất bản: ${escapeHtmlAttr(m.todayVi)}</p>
      </div>
      <div class="sync-row">
        <span class="sync-pill">Bước 1: Đã nạp (${m.totalSourceRows.toLocaleString()} dòng)</span>
        <span class="sync-pill">Bước 2: Sạch ${m.cleanRate}%</span>
        <span class="sync-pill">Bước 3: ${m.oppItems.length} SKU đối soát</span>
        <span class="sync-pill">Bước 4: Dashboard đồng bộ</span>
      </div>
    </div>
    <div class="kpi-grid">
      <div class="kpi"><div class="lbl">Dữ Liệu Sạch / Tổng Thô</div><div class="val" style="color:#059669;">${m.cleanCount.toLocaleString()} / ${m.totalSourceRows.toLocaleString()}</div><div class="sub">Đạt ${m.cleanRate}%</div></div>
      <div class="kpi"><div class="lbl">Doanh Thu Thuần</div><div class="val" style="color:#2563eb;">${escapeHtmlAttr(formatShortReportCurrency(m.totalAmt))}</div><div class="sub">${escapeHtmlAttr(m.targetAchieveNote)}</div></div>
      <div class="kpi"><div class="lbl">Lợi Nhuận Gộp</div><div class="val" style="color:#059669;">${escapeHtmlAttr(formatShortReportCurrency(m.grossProfit))}</div><div class="sub">${escapeHtmlAttr(m.profitLabelNote)}</div></div>
      <div class="kpi"><div class="lbl">${escapeHtmlAttr(m.rateBadgeLabel)}</div><div class="val" style="color:${m.isOverReturnCap ? '#e11d48' : '#059669'};">${m.rateDisplayVal.toFixed(1)}%</div><div class="sub">Định mức trần: 3.5%</div></div>
    </div>
    <div class="charts-grid">${chartsHtml}</div>
    <div class="dash-card">
      <div class="dash-card-title">Top Sản Phẩm / Hạng Mục Chủ Lực (Pareto ABC)</div>
      <table>
        <thead><tr><th>Hạng</th><th>SKU</th><th>Tên Hàng / Hạng Mục</th><th>SL</th><th>Doanh Thu</th><th>Tỷ Trọng</th><th>Phân Nhóm</th></tr></thead>
        <tbody>${(m.top10Skus || []).map(s => `<tr><td>#${s.rank}</td><td>${escapeHtmlAttr(s.sku)}</td><td>${escapeHtmlAttr(s.name)}</td><td>${Number(s.requested_qty || 0).toLocaleString()}</td><td>${formatCurrency(s.lt)}</td><td>${s.share.toFixed(1)}%</td><td>${escapeHtmlAttr(s.abc)}</td></tr>`).join('')}</tbody>
      </table>
    </div>
  </div></body></html>`;
}

function publishStep4DashboardHtml() {
  const m = ensurePublishReportModel(true);
  if (!m) return;
  const html = buildStep4DashboardHtml(m);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  triggerPublishDownload(blob, `Dashboard_BI_AI_Agent_${new Date().toISOString().slice(0, 10)}.html`);
  showStepTransitionToast('Đã xuất bản trang Dashboard BI (.html) độc lập!', 'success', 2400);
}

function publishStep4DashboardPrint() {
  const m = ensurePublishReportModel(true);
  if (!m) return;
  const html = buildStep4DashboardHtml(m);
  const win = window.open('', '_blank', 'width=1200,height=800');
  if (!win) {
    showStepTransitionToast('Trình duyệt đang chặn popup. Vui lòng dùng nút Xuất Dashboard (.html).', 'warning', 3000);
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => { win.print(); }, 250);
}

function buildStep4DashboardExcelXml(m) {
  const cellXml = (val, isNum = false, styleId = '') => {
    const sAttr = styleId ? ` ss:StyleID="${styleId}"` : '';
    if (isNum && !isNaN(Number(val))) {
      return `<Cell${sAttr}><Data ss:Type="Number">${Number(val)}</Data></Cell>`;
    }
    return `<Cell${sAttr}><Data ss:Type="String">${xmlEscapePublish(val)}</Data></Cell>`;
  };
  const sheetXml = (name, rows) => {
    const safeName = xmlEscapePublish(String(name).slice(0, 31));
    const rowsXml = rows.map((row, rIdx) => {
      const st = rIdx === 0 ? 'sHead' : '';
      return `<Row>${row.map(c => Array.isArray(c) ? cellXml(c[0], c[1], c[2] || st) : cellXml(c, typeof c === 'number', st)).join('')}</Row>`;
    }).join('\n      ');
    return `<Worksheet ss:Name="${safeName}">
    <Table>
      ${rowsXml}
    </Table>
  </Worksheet>`;
  };

  const sheet1Rows = [
    ['Chi Tieu / Thong So', 'Gia Tri So', 'Ghi Chu / Dien Giai'],
    ['Ma bao cao', m.reportCode, m.todayVi],
    ['Doanh nghiep / Du an', m.companyName, m.industry],
    ['Nguon du lieu', m.sourceName, m.authorName],
    ['Du lieu sach (dong)', m.cleanCount, `Tong tho: ${m.totalSourceRows} (${m.cleanRate}%)`],
    ['Doanh thu thuan', m.totalAmt, m.targetAchieveNote],
    ['Loi nhuan gop', m.grossProfit, m.profitLabelNote],
    [m.rateBadgeLabel, Number(m.rateDisplayVal.toFixed(2)), 'Dinh muc tran: 3.5%'],
    ['Thong ke Min', m.statMetrics.min, 'Don gia tri nho nhat'],
    ['Thong ke Median (P50)', m.statMetrics.median, 'Trung vi'],
    ['Thong ke Mean (AOV)', m.statMetrics.mean, 'Trung binh don hang'],
    ['Thong ke P90', m.statMetrics.p90, 'Phan vi 90%'],
    ['Thong ke Max', m.statMetrics.max, 'Don gia tri lon nhat']
  ];

  const sheet2Rows = [
    ['Phan Loai Du Lieu', 'So Dong', 'Ty Trong (%)', 'Gia Tri Anh Huong', 'Hanh Dong Chuan Hoa'],
    ['Du lieu sach sau xu ly', m.cleanCount, Number(m.cleanRate), m.totalAmt, 'Su dung 100% cho Dashboard va Bao cao'],
    ...Object.values(m.leakStats).map(item => [
      item.label,
      item.count,
      m.totalSourceRows > 0 ? Number(((item.count / m.totalSourceRows) * 100).toFixed(2)) : 0,
      item.amount,
      item.action
    ])
  ];

  const sheet3Rows = [
    ['Hang', 'Ma SKU', 'Ten San Pham', 'So Luong', 'Doanh Thu', 'Ty Trong (%)', 'Luy Ke (%)', 'Nhom ABC'],
    ...(m.top10Skus || []).map(s => [
      s.rank, s.sku, s.name, Number(s.requested_qty || 0), s.lt,
      Number(s.share.toFixed(2)), Number(s.cumPct.toFixed(2)), s.abc
    ])
  ];

  const sheet4Rows = [
    ['Loai Don Vi', 'Ten Khu Vuc / Cua Hang', 'So Giao Dich', 'Doanh Thu', 'Ty Trong (%)', 'Xep Loai'],
    ...(m.regionRows || []).map(r => ['Khu vuc', r.name, r.count, r.amount, Number(r.share.toFixed(2)), 'Theo doi vung']),
    ...(m.storeRows || []).map(s => ['Cua hang', s.name, s.count, s.amount, Number(s.share.toFixed(2)), s.tierLabel])
  ];

  const sheet5Rows = [
    ['Loai', 'Muc Do / Uu Tien', 'Bo Phan / Tieu De', 'Chi Tiet / Giai Phap', 'KPI Muc Tieu', 'Lo Trinh'],
    ...(m.anomalies || []).map(a => ['Canh bao', a.badge, a.title, stripHtmlForPublish(a.detail), stripHtmlForPublish(a.fix), 'Ngay']),
    ...(m.recommendations || []).map(rec => ['Action Plan', rec.priority, rec.owner, rec.focus, rec.kpiTarget, rec.timeline])
  ];

  return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
  xmlns:o="urn:schemas-microsoft-com:office:office"
  xmlns:x="urn:schemas-microsoft-com:office:excel"
  xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Styles>
    <Style ss:ID="Default" ss:Name="Normal"><Alignment ss:Vertical="Center"/></Style>
    <Style ss:ID="sHead"><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#BE123C" ss:Pattern="Solid"/></Style>
  </Styles>
  ${sheetXml('Tong_Quan_KPI', sheet1Rows)}
  ${sheetXml('Kiem_Toan_Buoc2', sheet2Rows)}
  ${sheetXml('Top_San_Pham_Pareto', sheet3Rows)}
  ${sheetXml('Khu_Vuc_Cua_Hang', sheet4Rows)}
  ${sheetXml('Lo_Trinh_Action_Plan', sheet5Rows)}
</Workbook>`;
}

function publishStep4DashboardExcel() {
  const m = ensurePublishReportModel(true);
  if (!m) return;
  const xml = buildStep4DashboardExcelXml(m);
  const blob = new Blob(['\ufeff', xml], { type: 'application/vnd.ms-excel;charset=utf-8' });
  triggerPublishDownload(blob, `Dashboard_Du_Lieu_AI_Agent_${new Date().toISOString().slice(0, 10)}.xls`);
  showStepTransitionToast('Đã xuất bản Workbook Excel 5 sheet đồng bộ Bước 1–4!', 'success', 2500);
}

function publishStep4AllChartsPng() {
  if (!ensurePublishReportModel(true)) return;
  const pairs = [
    ['step4ChartTopSku', 'pubChart0'],
    ['step4ChartDimension', 'pubChart1'],
    ['step4ChartTimeTrend', 'pubChart2'],
    ['step4ChartDataQuality', 'pubChart3']
  ];
  const ready = pairs
    .map(([cid, pk]) => [cid, getBestStep4ChartImage(cid, pk)])
    .filter(([, url]) => Boolean(url));
  if (ready.length === 0) {
    showStepTransitionToast('Chưa có ảnh biểu đồ Chart.js sẵn sàng. Vui lòng mở Dashboard Bước 4 trước.', 'warning', 2800);
    return;
  }
  const stamp = new Date().toISOString().slice(0, 10);
  ready.forEach(([cid, url], i) => {
    setTimeout(() => {
      const a = document.createElement('a');
      a.href = url;
      a.download = `${cid}_${stamp}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }, i * 300);
  });
  showStepTransitionToast(`Đang tải xuống ${ready.length} ảnh biểu đồ Dashboard (.png)!`, 'success', 2600);
}

// ============================================================================
// XUẤT TRỌN BỘ (WORD + SLIDE PPTX + DASHBOARD HTML & EXCEL)
// ============================================================================
function publishStep4FullBundle() {
  if (!ensurePublishReportModel(true)) return;
  publishStep4WordDoc();
  setTimeout(() => publishStep4SlidePptx(), 350);
  setTimeout(() => publishStep4DashboardHtml(), 700);
  setTimeout(() => publishStep4DashboardExcel(), 1050);
  showStepTransitionToast('Đang xuất trọn bộ Word (.doc), Slide (.pptx) & Dashboard (.html + .xls)!', 'success', 3200);
}
