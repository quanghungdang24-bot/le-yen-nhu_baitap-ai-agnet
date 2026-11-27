// ============================================================================
// STEP 4: LUỒNG BIỂU ĐỒ TRỰC QUAN HÓA DỮ LIỆU (CHART.JS)
// ============================================================================
window.__step4Charts = window.__step4Charts || {};

function destroyStep4Charts() {
  Object.keys(window.__step4Charts).forEach(k => {
    const ch = window.__step4Charts[k];
    if (ch && typeof ch.destroy === 'function') {
      try { ch.destroy(); } catch (e) { }
    }
    delete window.__step4Charts[k];
  });
}

function downloadStep4ChartPng(canvasId) {
  const ch = window.__step4Charts && window.__step4Charts[canvasId];
  if (!ch || typeof ch.toBase64Image !== 'function') {
    showStepTransitionToast('Biểu đồ chưa sẵn sàng để tải ảnh.', 'warning', 2200);
    return;
  }
  const url = ch.toBase64Image('image/png', 1.0);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${canvasId}_${new Date().toISOString().slice(0, 10)}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  showStepTransitionToast(`Đã xuất ảnh biểu đồ ${canvasId}.png!`, 'success', 2200);
}

function formatShortReportCurrency(v) {
  const abs = Math.abs(Number(v) || 0);
  if (abs >= 1e9) return `${(abs / 1e9).toFixed(2)} Tỷ`;
  if (abs >= 1e6) return `${(abs / 1e6).toFixed(1)} Tr`;
  if (abs >= 1e3) return `${(abs / 1e3).toFixed(0)} Nghìn`;
  return formatCurrency(abs);
}

function updateStep4DashboardKpis(opp, cleanRows, rawAn, headers, normHeaders, getRowRevenue, getRowQty, totalAmt) {
  const cleanValEl = document.getElementById('step4DashCleanVal');
  const cleanSubEl = document.getElementById('step4DashCleanSub');
  const revValEl = document.getElementById('step4DashRevVal');
  const revSubEl = document.getElementById('step4DashRevSub');
  const profitValEl = document.getElementById('step4DashProfitVal');
  const profitSubEl = document.getElementById('step4DashProfitSub');
  const retLabelEl = document.getElementById('step4DashReturnLabel');
  const retValEl = document.getElementById('step4DashReturnVal');
  const retSubEl = document.getElementById('step4DashReturnSub');
  if (!cleanValEl || !revValEl || !profitValEl || !retValEl) return;

  if (!opp || !hasActiveStep1Session()) {
    cleanValEl.textContent = '0 / 0';
    if (cleanSubEl) cleanSubEl.textContent = 'Chưa nạp dữ liệu từ Bước 1';
    revValEl.textContent = '0 đ';
    if (revSubEl) revSubEl.textContent = 'Chờ đồng bộ Bước 2';
    profitValEl.textContent = '0 đ';
    if (profitSubEl) profitSubEl.textContent = 'Biên lợi nhuận gộp';
    if (retLabelEl) retLabelEl.textContent = 'Tỷ Lệ Đổi Trả BQ';
    retValEl.textContent = '0.0%';
    retValEl.className = 'step4-bi-kpi-val is-green';
    if (retSubEl) retSubEl.textContent = 'Định mức trần: 3.5%';
    return;
  }

  const totalSourceRows = (rawAn && rawAn.totalRows) ? rawAn.totalRows : ((opp.liveStats && opp.liveStats.totalRowCount) || cleanRows.length);
  const cleanCount = cleanRows.length;
  const cleanRate = totalSourceRows > 0 ? ((cleanCount / totalSourceRows) * 100).toFixed(1) : '100.0';
  const dupCount = rawAn ? (rawAn.dupCount || 0) : 0;
  const cancelCount = rawAn ? (rawAn.cancelledCount || 0) : 0;
  const returnCount = rawAn ? (rawAn.returnedCount || 0) : 0;

  const profitColIdx = normHeaders.findIndex(nh => /\b(loi nhuan|gross profit|profit|margin|lai gop)\b/.test(nh));
  const cogsColIdx = normHeaders.findIndex(nh => /\b(gia von|cogs|cost|chi phi)\b/.test(nh));
  const targetColIdx = normHeaders.findIndex(nh => /\b(muc tieu|target|chi tieu|ke hoach|plan|budget|quota)\b/.test(nh));

  let grossProfit = 0;
  let profitLabelNote = '';
  if (profitColIdx >= 0 && cleanRows.length > 0) {
    grossProfit = cleanRows.reduce((s, r) => {
      const v = parseFlexibleMoneyValue(r[profitColIdx], headers[profitColIdx]);
      return s + (!isNaN(v) ? v : 0);
    }, 0);
    profitLabelNote = `Biên LN BQ: ${totalAmt > 0 ? ((grossProfit / totalAmt) * 100).toFixed(1) : '0.0'}%`;
  } else if (cogsColIdx >= 0 && cleanRows.length > 0) {
    const totalCogs = cleanRows.reduce((s, r) => {
      const q = getRowQty(r);
      const c = parseFlexibleMoneyValue(r[cogsColIdx], headers[cogsColIdx]);
      return s + (!isNaN(c) && c > 0 ? c * (String(headers[cogsColIdx]).toLowerCase().includes('đơn') ? q : 1) : 0);
    }, 0);
    if (totalCogs > 0 && totalCogs < totalAmt) {
      grossProfit = totalAmt - totalCogs;
      profitLabelNote = `Biên LN BQ: ${totalAmt > 0 ? ((grossProfit / totalAmt) * 100).toFixed(1) : '0.0'}%`;
    }
  }
  if (!profitLabelNote) {
    grossProfit = Math.round(totalAmt * 0.35);
    profitLabelNote = 'Biên LN ước tính: 35.0%';
  }

  let targetNote = `Từ ${cleanCount.toLocaleString()} dòng hợp lệ`;
  const rawRows = (liveRawTable && Array.isArray(liveRawTable.rows)) ? liveRawTable.rows : [];
  if (targetColIdx >= 0 && cleanRows.length > 0) {
    const targetSum = cleanRows.reduce((s, r) => {
      const tv = parseFlexibleMoneyValue(r[targetColIdx], headers[targetColIdx]);
      return s + (!isNaN(tv) && tv > 0 ? tv : 0);
    }, 0);
    if (targetSum > 0) targetNote = `${((totalAmt / targetSum) * 100).toFixed(1)}% Mục tiêu`;
  } else if (rawRows.length > 0) {
    const rawTotalRev = rawRows.reduce((s, r) => s + getRowRevenue(r), 0);
    if (rawTotalRev > 0) targetNote = `${((totalAmt / rawTotalRev) * 100).toFixed(1)}% giá trị giữ sạch`;
  }

  const returnRateNum = totalSourceRows > 0 ? ((returnCount / totalSourceRows) * 100) : 0;
  const cancelReturnRateNum = totalSourceRows > 0 ? (((returnCount + cancelCount) / totalSourceRows) * 100) : 0;
  const rateBadgeLabel = returnCount > 0 || cancelCount === 0 ? 'Tỷ Lệ Đổi Trả BQ' : 'Tỷ Lệ Huỷ & Đổi Trả';
  const rateDisplayVal = returnCount > 0 || cancelCount === 0 ? returnRateNum : cancelReturnRateNum;
  const isOverCap = rateDisplayVal > 3.5;

  cleanValEl.textContent = `${cleanCount.toLocaleString()} / ${totalSourceRows.toLocaleString()}`;
  if (cleanSubEl) cleanSubEl.textContent = `Đạt ${cleanRate}% (${dupCount} trùng · ${cancelCount} hủy · ${returnCount} trả)`;
  revValEl.textContent = formatShortReportCurrency(totalAmt);
  if (revSubEl) revSubEl.textContent = targetNote;
  profitValEl.textContent = formatShortReportCurrency(grossProfit);
  if (profitSubEl) profitSubEl.textContent = profitLabelNote;
  if (retLabelEl) retLabelEl.textContent = rateBadgeLabel;
  retValEl.textContent = `${rateDisplayVal.toFixed(1)}%`;
  retValEl.className = `step4-bi-kpi-val ${isOverCap ? 'is-rose' : 'is-green'}`;
  if (retSubEl) retSubEl.textContent = 'Định mức trần: 3.5%';
}

function renderStep4ChartsFlow(opp) {
  const emptyBox = document.getElementById('step4ChartsEmptyBox');
  const gridEl = document.getElementById('step4ChartsGrid');
  const badgeEl = document.getElementById('step4ChartMetaBadge');
  const dimSelect = document.getElementById('step4DimSelect');
  const typeSelect = document.getElementById('step4MainChartType');
  if (!emptyBox || !gridEl) return;

  let activeOpp = opp || (typeof currentProcessingOpp !== 'undefined' ? currentProcessingOpp : null);
  const hasLiveRows = Boolean(typeof liveRawTable !== 'undefined' && liveRawTable && Array.isArray(liveRawTable.rows) && liveRawTable.rows.length > 0);
  const canBuild = Boolean(hasLiveRows && (step1Completed || hasActiveStep1Session()));

  if (canBuild && !activeOpp) {
    activeOpp = {
      id: 'OPP-DASH-CHART',
      customer_name: (document.getElementById('ctxCompanyName')?.value || '').trim() || 'Doanh nghiệp B2B',
      status: 'Có thể tiếp tục',
      missing_fields: [],
      extracted: { requested_discount: 5 },
      validation: { items: [] },
      pricing: { discount_percentage: 5 }
    };
    currentProcessingOpp = activeOpp;
  }

  if (canBuild && activeOpp) {
    syncOpportunityFromLiveRawTable(activeOpp);
  }

  if (!canBuild || !activeOpp || !activeOpp.liveStats) {
    updateStep4DashboardKpis(null);
    destroyStep4Charts();
    gridEl.style.display = 'none';
    emptyBox.style.display = 'block';
    emptyBox.innerHTML = `
      <div class="step3-empty-title">Chưa Có Dữ Liệu Để Vẽ Biểu Đồ</div>
      <p class="step3-empty-desc">Vui lòng hoàn thiện <b>Bước 1</b>, làm sạch dữ liệu ở <b>Bước 2</b> và xác nhận <b>Bước 3</b> để hệ thống khởi tạo luồng biểu đồ trực quan.</p>
    `;
    if (badgeEl) {
      badgeEl.className = 'badge-tag pending';
      badgeEl.textContent = 'Chờ Dữ Liệu';
    }
    return;
  }

  const stats = activeOpp.liveStats;
  const oppItems = (activeOpp.validation && Array.isArray(activeOpp.validation.items)) ? activeOpp.validation.items.slice() : [];
  const headers = (liveRawTable && Array.isArray(liveRawTable.headers)) ? liveRawTable.headers : [];
  const rawRows = (liveRawTable && Array.isArray(liveRawTable.rows)) ? liveRawTable.rows : [];
  const rawAn = rawRows.length > 0 ? analyzeLiveRawTable() : null;
  const normHeaders = headers.map(h => normalizeHeaderKey(h));

  const cleanRows = (typeof step2CleanedRows !== 'undefined' && Array.isArray(step2CleanedRows) && step2CleanedRows.length > 0)
    ? step2CleanedRows
    : (rawAn
      ? rawRows.filter((_, idx) => ['clean', 'partial_dup_keep'].includes(rawAn.rowMeta[idx]?.status))
      : []);

  const totalColIdx = normHeaders.findIndex(nh =>
    /\b(thanh tien|tong tien|doanh thu|revenue|line total|total amount|net amount|gia tri don|tong cong|amount|total)\b/.test(nh)
  );
  const unitPriceColIdx = normHeaders.findIndex(nh =>
    /\b(don gia|unit price|gia ban|gia niem yet|price)\b/.test(nh)
  );
  const qtyColIdx = normHeaders.findIndex(nh => /\b(so luong|quantity|qty|sl)\b/.test(nh));
  const dateColIdx = normHeaders.findIndex((nh, idx) =>
    /\b(ngay|date|thoi gian|timestamp|created|thang|month|ky|period)\b/.test(nh) ||
    String(headers[idx] || '').toLowerCase().includes('ngày')
  );

  const getRowQty = (r) => {
    if (qtyColIdx < 0) return 1;
    const n = Number(String(r[qtyColIdx] ?? '').replace(/,/g, '').trim());
    return !isNaN(n) && n > 0 ? n : 1;
  };
  const getRowRevenue = (r) => {
    const q = getRowQty(r);
    if (totalColIdx >= 0) {
      const v = parseFlexibleMoneyValue(r[totalColIdx], headers[totalColIdx]);
      if (!isNaN(v) && v > 0) return v;
    }
    if (unitPriceColIdx >= 0) {
      const up = parseFlexibleMoneyValue(r[unitPriceColIdx], headers[unitPriceColIdx]);
      if (!isNaN(up) && up > 0) return up * q;
    }
    return 0;
  };

  let cleanTotalRev = cleanRows.reduce((s, r) => s + getRowRevenue(r), 0);
  if (cleanTotalRev <= 0) cleanTotalRev = stats.totalOriginalAmount || 0;
  updateStep4DashboardKpis(activeOpp, cleanRows, rawAn, headers, normHeaders, getRowRevenue, getRowQty, cleanTotalRev);

  if (typeof Chart === 'undefined') {
    destroyStep4Charts();
    gridEl.style.display = 'none';
    emptyBox.style.display = 'block';
    emptyBox.innerHTML = `
      <div class="step3-empty-title">Thư Viện Biểu Đồ (Chart.js) Chưa Khả Dụng</div>
      <p class="step3-empty-desc">Không thể tải thư viện Chart.js để vẽ biểu đồ trực quan. Vui lòng kiểm tra kết nối mạng và tải lại trang.</p>
    `;
    if (badgeEl) {
      badgeEl.className = 'badge-tag missing';
      badgeEl.textContent = 'Lỗi Thư Viện Biểu Đồ';
    }
    return;
  }

  emptyBox.style.display = 'none';
  gridEl.style.display = 'grid';
  destroyStep4Charts();

  const isDark = document.body.classList.contains('dark-mode');
  const textColor = isDark ? '#e2e8f0' : '#334155';
  const gridColor = isDark ? 'rgba(148, 163, 184, 0.16)' : 'rgba(148, 163, 184, 0.22)';
  const palette = ['#0284c7', '#7c3aed', '#10b981', '#f59e0b', '#e11d48', '#06b6d4', '#8b5cf6', '#f97316'];
  const fmtCompact = (v) => {
    if (v >= 1e9) return (v / 1e9).toFixed(1) + ' tỷ';
    if (v >= 1e6) return (v / 1e6).toFixed(1) + ' tr';
    if (v >= 1e3) return (v / 1e3).toFixed(0) + 'k';
    return String(Math.round(v));
  };

  if (badgeEl) {
    badgeEl.className = 'badge-tag eligible';
    badgeEl.textContent = `4 biểu đồ · ${cleanRows.length.toLocaleString()} dòng sạch`;
  }

  // BIỂU ĐỒ 1: TOP SẢN PHẨM / HẠNG MỤC & ĐƯỜNG PARETO (%)
  oppItems.sort((a, b) => {
    const ta = typeof a.line_total === 'number' ? a.line_total : (Number(a.unit_price) * Number(a.requested_qty));
    const tb = typeof b.line_total === 'number' ? b.line_total : (Number(b.unit_price) * Number(b.requested_qty));
    return tb - ta;
  });
  const topSkuList = oppItems.slice(0, 8);
  const totalAmtAll = stats.totalOriginalAmount || topSkuList.reduce((s, it) => s + (Number(it.line_total) || 0), 0);
  let cumAcc = 0;
  const skuLabels = topSkuList.map(it => {
    const lbl = String(it.name || it.sku || 'SP');
    return lbl.length > 22 ? lbl.slice(0, 20) + '…' : lbl;
  });
  const skuValues = topSkuList.map(it => typeof it.line_total === 'number' ? it.line_total : (Number(it.unit_price) * Number(it.requested_qty)));
  const skuCumPct = skuValues.map(v => {
    cumAcc += v;
    return totalAmtAll > 0 ? Number(((cumAcc / totalAmtAll) * 100).toFixed(1)) : 0;
  });

  const mainType = typeSelect ? typeSelect.value : 'bar';
  const ctx1 = document.getElementById('step4ChartTopSku')?.getContext('2d');
  if (ctx1 && topSkuList.length > 0) {
    const isHoriz = mainType === 'horizontalBar';
    const isLine = mainType === 'line';
    const datasets1 = isHoriz
      ? [{
        label: 'Doanh thu sạch (VNĐ)',
        data: skuValues,
        backgroundColor: skuValues.map((_, i) => palette[i % palette.length]),
        borderRadius: 6
      }]
      : [
        {
          type: isLine ? 'line' : 'bar',
          label: 'Doanh thu sạch (VNĐ)',
          data: skuValues,
          backgroundColor: isLine ? 'rgba(2, 132, 199, 0.16)' : 'rgba(2, 132, 199, 0.85)',
          borderColor: '#0284c7',
          borderWidth: isLine ? 2.5 : 0,
          fill: isLine,
          tension: 0.3,
          borderRadius: 6,
          yAxisID: 'y'
        },
        {
          type: 'line',
          label: 'Lũy kế Pareto (%)',
          data: skuCumPct,
          borderColor: '#f59e0b',
          backgroundColor: '#f59e0b',
          borderWidth: 2.5,
          pointRadius: 3.5,
          tension: 0.25,
          yAxisID: 'y1'
        }
      ];

    window.__step4Charts.step4ChartTopSku = new Chart(ctx1, {
      type: isHoriz ? 'bar' : (isLine ? 'line' : 'bar'),
      data: { labels: skuLabels, datasets: datasets1 },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        indexAxis: isHoriz ? 'y' : 'x',
        plugins: {
          legend: { position: 'bottom', labels: { color: textColor, boxWidth: 11, font: { size: 11 } } },
          tooltip: {
            callbacks: {
              label: (ctx) => ctx.dataset.yAxisID === 'y1'
                ? `${ctx.dataset.label}: ${ctx.parsed.y}%`
                : `${ctx.dataset.label}: ${formatCurrency(isHoriz ? ctx.parsed.x : ctx.parsed.y)}`
            }
          }
        },
        scales: isHoriz
          ? {
            x: { ticks: { color: textColor, callback: v => fmtCompact(v) }, grid: { color: gridColor } },
            y: { ticks: { color: textColor, font: { size: 11 } }, grid: { display: false } }
          }
          : {
            x: { ticks: { color: textColor, font: { size: 10.5 } }, grid: { display: false } },
            y: { ticks: { color: textColor, callback: v => fmtCompact(v) }, grid: { color: gridColor } },
            y1: {
              position: 'right',
              min: 0,
              max: 100,
              ticks: { color: '#d97706', callback: v => v + '%' },
              grid: { drawOnChartArea: false }
            }
          }
      }
    });
  }

  // BIỂU ĐỒ 2: PHÂN BỔ DOANH THU THEO CHIỀU DỮ LIỆU
  const dimCandidates = [];
  const dimRe = /\b(khu vuc|vung|region|location|tinh|thanh pho|mien|cua hang|store|chi nhanh|kenh|channel|nganh|danh muc|category|khach hang|customer)\b/;
  normHeaders.forEach((nh, idx) => {
    if (dimRe.test(nh)) dimCandidates.push({ idx, name: headers[idx] });
  });
  if (dimSelect) {
    const prevChoice = dimSelect.value;
    if (dimCandidates.length > 0) {
      dimSelect.innerHTML = dimCandidates.map(d => `<option value="${d.idx}">Chiều: ${escapeHtmlAttr(d.name)}</option>`).join('');
      if (dimCandidates.some(d => String(d.idx) === String(prevChoice))) {
        dimSelect.value = prevChoice;
      }
    } else {
      dimSelect.innerHTML = '<option value="auto">Chiều: Sản lượng theo SP</option>';
    }
  }

  const chosenDimIdx = dimCandidates.length > 0
    ? (dimSelect && dimCandidates.some(d => String(d.idx) === dimSelect.value) ? parseInt(dimSelect.value, 10) : dimCandidates[0].idx)
    : -1;
  const dimTitleEl = document.getElementById('step4ChartDimTitle');
  const dimSubEl = document.getElementById('step4ChartDimSub');
  const ctx2 = document.getElementById('step4ChartDimension')?.getContext('2d');

  if (ctx2) {
    let dimLabels = [], dimValues = [];
    if (chosenDimIdx >= 0 && cleanRows.length > 0) {
      const dimMap = new Map();
      cleanRows.forEach(r => {
        const k = String(r[chosenDimIdx] ?? '').trim() || '(Chưa phân loại)';
        dimMap.set(k, (dimMap.get(k) || 0) + getRowRevenue(r));
      });
      const sortedDim = Array.from(dimMap.entries()).sort((a, b) => b[1] - a[1]);
      const topDim = sortedDim.slice(0, 7);
      const otherVal = sortedDim.slice(7).reduce((s, [, v]) => s + v, 0);
      dimLabels = topDim.map(([k]) => k);
      dimValues = topDim.map(([, v]) => v);
      if (otherVal > 0) { dimLabels.push('Nhóm khác'); dimValues.push(otherVal); }
      if (dimTitleEl) dimTitleEl.textContent = `Biểu đồ 2: Phân Bổ Doanh Thu Theo ${headers[chosenDimIdx]}`;
      if (dimSubEl) dimSubEl.textContent = `Gồm ${sortedDim.length} nhóm trong dữ liệu sạch`;
    } else {
      const topQty = oppItems.slice(0, 6);
      dimLabels = topQty.map(it => it.name || it.sku || 'SP');
      dimValues = topQty.map(it => Number(it.requested_qty) || 0);
      if (dimTitleEl) dimTitleEl.textContent = 'Biểu đồ 2: Cơ Cấu Sản Lượng Theo Sản Phẩm';
      if (dimSubEl) dimSubEl.textContent = 'Tỷ trọng số lượng đặt theo nhóm hàng';
    }

    const dimTotal = dimValues.reduce((s, v) => s + v, 0);
    window.__step4Charts.step4ChartDimension = new Chart(ctx2, {
      type: 'doughnut',
      data: {
        labels: dimLabels,
        datasets: [{
          data: dimValues,
          backgroundColor: dimLabels.map((_, i) => palette[i % palette.length]),
          borderWidth: 2,
          borderColor: isDark ? '#1e293b' : '#ffffff'
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '60%',
        plugins: {
          legend: { position: 'right', labels: { color: textColor, boxWidth: 11, font: { size: 11 } } },
          tooltip: {
            callbacks: {
              label: (ctx) => {
                const v = ctx.parsed || 0;
                const p = dimTotal > 0 ? ((v / dimTotal) * 100).toFixed(1) : '0.0';
                const valTxt = chosenDimIdx >= 0 ? formatCurrency(v) : `${v.toLocaleString()} SP`;
                return `${ctx.label}: ${valTxt} (${p}%)`;
              }
            }
          }
        }
      }
    });
  }

  // BIỂU ĐỒ 3: XU HƯỚNG THỜI GIAN (HOẶC PHÂN BỔ QUY MÔ ĐƠN HÀNG)
  const timeTitleEl = document.getElementById('step4ChartTimeTitle');
  const timeSubEl = document.getElementById('step4ChartTimeSub');
  const ctx3 = document.getElementById('step4ChartTimeTrend')?.getContext('2d');
  if (ctx3) {
    const byDay = new Map();
    const byHour = new Map();
    const uniqueDays = new Set();

    if (dateColIdx >= 0 && cleanRows.length > 0) {
      cleanRows.forEach(r => {
        const rawDt = String(r[dateColIdx] ?? '').trim();
        if (!rawDt) return;
        const rev = getRowRevenue(r);
        const normDt = normalizeCanonicalDate(rawDt);
        const mDate = normDt.match(/^(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{2}):(\d{2}))?/);
        const mYm = rawDt.match(/^(\d{4})[-/](\d{1,2})$/);
        if (mDate) {
          const dKey = `${mDate[1]}-${mDate[2]}-${mDate[3]}`;
          const ymKey = `${mDate[1]}-${mDate[2]}`;
          uniqueDays.add(dKey);
          if (!byDay.has(dKey)) byDay.set(dKey, { ymKey, count: 0, amount: 0 });
          const cur = byDay.get(dKey);
          cur.count += 1; cur.amount += rev;
          if (mDate[4] !== undefined) {
            const hKey = `${mDate[4]}h`;
            if (!byHour.has(hKey)) byHour.set(hKey, { count: 0, amount: 0 });
            byHour.get(hKey).count += 1;
            byHour.get(hKey).amount += rev;
          }
        } else if (mYm) {
          const ymKey = `${mYm[1]}-${String(parseInt(mYm[2], 10)).padStart(2, '0')}`;
          if (!byDay.has(ymKey)) byDay.set(ymKey, { ymKey, count: 0, amount: 0 });
          const cur = byDay.get(ymKey);
          cur.count += 1; cur.amount += rev;
        }
      });
    }

    let tLabels = [], tRev = [], tCnt = [];
    if (uniqueDays.size === 1 && byHour.size >= 2) {
      const hEntries = Array.from(byHour.entries()).sort((a, b) => a[0].localeCompare(b[0]));
      tLabels = hEntries.map(([k]) => k);
      tRev = hEntries.map(([, v]) => v.amount);
      tCnt = hEntries.map(([, v]) => v.count);
      if (timeTitleEl) timeTitleEl.textContent = 'Biểu đồ 3: Doanh Thu & Đơn Hàng Theo Khung Giờ';
      if (timeSubEl) timeSubEl.textContent = `Biến động trong ngày ${Array.from(uniqueDays)[0]}`;
    } else if (byDay.size > 0) {
      let entries = Array.from(byDay.entries()).sort((a, b) => a[0].localeCompare(b[0]));
      let unitTxt = 'theo ngày';
      if (entries.length > 35) {
        const byMonth = new Map();
        entries.forEach(([, v]) => {
          if (!byMonth.has(v.ymKey)) byMonth.set(v.ymKey, { count: 0, amount: 0 });
          byMonth.get(v.ymKey).count += v.count;
          byMonth.get(v.ymKey).amount += v.amount;
        });
        if (byMonth.size >= 2) {
          entries = Array.from(byMonth.entries()).sort((a, b) => a[0].localeCompare(b[0]));
          unitTxt = 'theo tháng/kỳ';
        }
      }
      tLabels = entries.map(([k]) => k);
      tRev = entries.map(([, v]) => v.amount);
      tCnt = entries.map(([, v]) => v.count);
      if (timeTitleEl) timeTitleEl.textContent = 'Biểu đồ 3: Xu Hướng Doanh Thu & Số Giao Dịch';
      if (timeSubEl) timeSubEl.textContent = `Diễn biến ${unitTxt} (${entries.length} mốc thời gian)`;
    } else {
      const rowRevs = cleanRows.map(r => getRowRevenue(r)).filter(v => v > 0);
      const buckets = [
        { label: '< 1 tr', min: 0, max: 1e6, count: 0, amount: 0 },
        { label: '1 – 5 tr', min: 1e6, max: 5e6, count: 0, amount: 0 },
        { label: '5 – 20 tr', min: 5e6, max: 20e6, count: 0, amount: 0 },
        { label: '20 – 100 tr', min: 20e6, max: 100e6, count: 0, amount: 0 },
        { label: '> 100 tr', min: 100e6, max: Infinity, count: 0, amount: 0 }
      ];
      rowRevs.forEach(v => {
        const bk = buckets.find(b => v >= b.min && v < b.max);
        if (bk) { bk.count += 1; bk.amount += v; }
      });
      const nonEmptyBk = buckets.filter(b => b.count > 0);
      tLabels = nonEmptyBk.map(b => b.label);
      tRev = nonEmptyBk.map(b => b.amount);
      tCnt = nonEmptyBk.map(b => b.count);
      if (timeTitleEl) timeTitleEl.textContent = 'Biểu đồ 3: Phân Bổ Quy Mô Giá Trị Giao Dịch';
      if (timeSubEl) timeSubEl.textContent = 'Tệp không có cột ngày — thống kê theo khoảng giá trị đơn';
    }

    window.__step4Charts.step4ChartTimeTrend = new Chart(ctx3, {
      type: 'bar',
      data: {
        labels: tLabels,
        datasets: [
          {
            type: 'line',
            label: 'Doanh thu (VNĐ)',
            data: tRev,
            borderColor: '#7c3aed',
            backgroundColor: 'rgba(124, 58, 237, 0.14)',
            borderWidth: 2.5,
            fill: true,
            tension: 0.3,
            yAxisID: 'y'
          },
          {
            type: 'bar',
            label: 'Số giao dịch',
            data: tCnt,
            backgroundColor: 'rgba(16, 185, 129, 0.55)',
            borderRadius: 4,
            yAxisID: 'y1'
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { color: textColor, boxWidth: 11, font: { size: 11 } } },
          tooltip: {
            callbacks: {
              label: (ctx) => ctx.dataset.yAxisID === 'y1'
                ? `${ctx.dataset.label}: ${ctx.parsed.y.toLocaleString()} GD`
                : `${ctx.dataset.label}: ${formatCurrency(ctx.parsed.y)}`
            }
          }
        },
        scales: {
          x: { ticks: { color: textColor, font: { size: 10.5 } }, grid: { display: false } },
          y: { ticks: { color: textColor, callback: v => fmtCompact(v) }, grid: { color: gridColor } },
          y1: { position: 'right', ticks: { color: '#059669' }, grid: { drawOnChartArea: false } }
        }
      }
    });
  }

  // BIỂU ĐỒ 4: CƠ CẤU CHẤT LƯỢNG DỮ LIỆU & THẤT THOÁT
  const ctx4 = document.getElementById('step4ChartDataQuality')?.getContext('2d');
  if (ctx4) {
    const qAn = rawAn || {
      cleanAfterProcessing: cleanRows.length,
      cancelledCount: 0,
      returnedCount: 0,
      periodMismatchCount: 0,
      dupCount: 0,
      errorRowCount: 0,
      totalRows: cleanRows.length
    };
    const qLabels = ['Dữ liệu sạch', 'Đơn huỷ', 'Đổi trả', 'Lệch kỳ', 'Trùng lặp', 'Lỗi định dạng/thiếu'];
    const qData = [
      cleanRows.length,
      qAn.cancelledCount || 0,
      qAn.returnedCount || 0,
      qAn.periodMismatchCount || 0,
      qAn.dupCount || 0,
      qAn.errorRowCount || 0
    ];
    const qColors = ['#10b981', '#e11d48', '#7c3aed', '#0284c7', '#f59e0b', '#ef4444'];
    const qSubEl = document.getElementById('step4ChartQualitySub');
    if (qSubEl) {
      qSubEl.textContent = `Tổng ${qAn.totalRows.toLocaleString()} dòng gốc · ${cleanRows.length.toLocaleString()} sạch · ${(qAn.totalDetectedErrors || 0).toLocaleString()} dòng lỗi`;
    }

    window.__step4Charts.step4ChartDataQuality = new Chart(ctx4, {
      type: 'bar',
      data: {
        labels: qLabels,
        datasets: [{
          label: 'Số dòng dữ liệu',
          data: qData,
          backgroundColor: qColors,
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        indexAxis: 'y',
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => `${ctx.label}: ${ctx.parsed.x.toLocaleString()} dòng`
            }
          }
        },
        scales: {
          x: { ticks: { color: textColor }, grid: { color: gridColor } },
          y: { ticks: { color: textColor, font: { size: 11, weight: '600' } }, grid: { display: false } }
        }
      }
    });
  }
}

// ============================================================================
// STEP 4 EXTENSION: TRANG BÁO CÁO DỮ LIỆU TỔNG HỢP TỪ AI AGENT (8 MỤC I -> VIII)
// ============================================================================
window.__step4ReportPlainText = '';
window.__step4ReportUserNoteValue = '';

function switchStep4Subview(mode) {
  const validMode = ['all', 'charts', 'report'].includes(mode) ? mode : 'all';
  const chartsCard = document.getElementById('step4ChartsFlowCard');
  const reportCard = document.getElementById('step4AgentReportCard');
  const bar = document.getElementById('step4SubviewBar');

  if (chartsCard) chartsCard.style.display = (validMode === 'all' || validMode === 'charts') ? '' : 'none';
  if (reportCard) reportCard.style.display = (validMode === 'all' || validMode === 'report') ? '' : 'none';
  if (bar) {
    bar.querySelectorAll('.step4-subview-btn').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-view') === validMode);
    });
  }

  if ((validMode === 'all' || validMode === 'charts') && window.__step4Charts) {
    Object.values(window.__step4Charts).forEach(ch => {
      if (ch && typeof ch.resize === 'function') {
        try { ch.resize(); } catch (e) { }
      }
    });
  }
}

function scrollToStep4ReportSection(targetId, btnEl) {
  const target = document.getElementById(targetId);
  if (target) {
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  if (btnEl && btnEl.parentElement) {
    btnEl.parentElement.querySelectorAll('.step4-toc-pill').forEach(b => b.classList.remove('active'));
    btnEl.classList.add('active');
  }
}

function syncStep4ReportUserNote(val) {
  window.__step4ReportUserNoteValue = val;
  ['repUserNote', 's4repUserNote'].forEach(id => {
    const el = document.getElementById(id);
    if (el && el.value !== val) el.value = val;
  });
}

function setStep4ReportContainersEmpty() {
  window.__step4ReportModel = null;
  window.__step4ReportEditMode = false;
  window.__step4ReportHasCustomEdits = false;
  if (typeof updateStep4ReportEditUiState === 'function') {
    updateStep4ReportEditUiState();
  }
  [
    ['step4ReportEmptyBox', 'step4ReportSheet', 'step4ReportMetaBadge'],
    ['step4SyncedReportEmptyBox', 'step4SyncedReportSheet', 'step4SyncedReportMetaBadge']
  ].forEach(([emptyId, sheetId, badgeId]) => {
    const emptyBox = document.getElementById(emptyId);
    const sheetEl = document.getElementById(sheetId);
    const badgeEl = document.getElementById(badgeId);
    if (sheetEl) { sheetEl.style.display = 'none'; sheetEl.innerHTML = ''; }
    if (emptyBox) emptyBox.style.display = 'block';
    if (badgeEl) {
      badgeEl.className = 'badge-tag pending';
      badgeEl.textContent = 'Chờ Dữ Liệu';
    }
  });
  if (typeof renderStep4PublishHub === 'function') {
    renderStep4PublishHub(null);
  }
  if (typeof syncMainDashboardWithLiveSession === 'function') {
    syncMainDashboardWithLiveSession(null);
  }
}

function buildStep4Executive8SectionHtml(m, idPrefix) {
  const secId = (num) => `${idPrefix}_sec_${num}`;
  const noteId = idPrefix === 's4rep' ? 's4repUserNote' : 'repUserNote';
  const savedNote = escapeHtmlAttr(window.__step4ReportUserNoteValue || '');

  return `
    <div class="step4-bi-meta-card">
      <div class="step4-bi-meta-heading">BÁO CÁO QUẢN TRỊ &amp; ĐỐI SOÁT DỮ LIỆU BI</div>
      <div class="step4-bi-meta-grid">
        <div><b>Doanh nghiệp / Dự án:</b> ${escapeHtmlAttr(m.companyName)}</div>
        <div><b>Ngành nghề:</b> ${escapeHtmlAttr(m.industry)}</div>
        <div><b>Đối tượng xem:</b> ${escapeHtmlAttr(m.audience)}</div>
        <div><b>Người lập:</b> ${escapeHtmlAttr(m.authorName)} &bull; <b>Ngày:</b> ${escapeHtmlAttr(m.todayVi)}</div>
      </div>
      <div class="step4-bi-meta-goal">
        <b>Mục tiêu phân tích:</b> ${escapeHtmlAttr(m.goals)} <span style="color:#64748b; font-size:12px;">(Nguồn: ${escapeHtmlAttr(m.sourceName)})</span>
      </div>
    </div>

    <div class="step4-toc-bar" aria-label="Mục lục nhanh báo cáo">
      <span class="step4-toc-label">MỤC LỤC NHANH:</span>
      <button type="button" class="step4-toc-pill active" onclick="scrollToStep4ReportSection('${secId('I')}', this)">I. Tổng quan KPI</button>
      <button type="button" class="step4-toc-pill" onclick="scrollToStep4ReportSection('${secId('II')}', this)">II. Kiểm toán Dữ liệu</button>
      <button type="button" class="step4-toc-pill" onclick="scrollToStep4ReportSection('${secId('III')}', this)">III. Phân phối Thống kê</button>
      <button type="button" class="step4-toc-pill" onclick="scrollToStep4ReportSection('${secId('IV')}', this)">IV. Sản phẩm &amp; Ngành hàng</button>
      <button type="button" class="step4-toc-pill" onclick="scrollToStep4ReportSection('${secId('V')}', this)">V. Khu vực</button>
      <button type="button" class="step4-toc-pill" onclick="scrollToStep4ReportSection('${secId('VI')}', this)">VI. Toàn bộ Cửa hàng (${m.storeRows.length})</button>
      <button type="button" class="step4-toc-pill" onclick="scrollToStep4ReportSection('${secId('VII')}', this)">VII. Cảnh báo Bất thường</button>
      <button type="button" class="step4-toc-pill" onclick="scrollToStep4ReportSection('${secId('VIII')}', this)">VIII. Insight &amp; Action Plan</button>
    </div>

    <!-- I. TỔNG QUAN KPI -->
    <div class="step4-report-section step4-report-anchor" id="${secId('I')}">
      <div class="step4-report-sec-title">
        <span>I. Tổng Quan KPI Điều Hành</span>
        <span style="font-size:11.5px; font-weight:600; color:#64748b;">${m.cleanCount.toLocaleString()} giao dịch sạch &middot; ${m.oppItems.length.toLocaleString()} SKU</span>
      </div>
      <div class="step4-bi-kpi-grid">
        <div class="step4-bi-kpi-card">
          <div class="step4-bi-kpi-label">Dữ Liệu Sạch / Tổng Thô</div>
          <div class="step4-bi-kpi-val is-green">${m.cleanCount.toLocaleString()} / ${m.totalSourceRows.toLocaleString()}</div>
          <div class="step4-bi-kpi-sub">Đạt ${m.cleanRate}% (${m.dupCount} trùng &middot; ${m.cancelCount} hủy &middot; ${m.returnCount} trả)</div>
        </div>
        <div class="step4-bi-kpi-card">
          <div class="step4-bi-kpi-label">Doanh Thu Thuần</div>
          <div class="step4-bi-kpi-val is-blue">${escapeHtmlAttr(formatShortReportCurrency(m.totalAmt))}</div>
          <div class="step4-bi-kpi-sub is-blue">${escapeHtmlAttr(m.targetAchieveNote)}</div>
        </div>
        <div class="step4-bi-kpi-card">
          <div class="step4-bi-kpi-label">Lợi Nhuận Gộp</div>
          <div class="step4-bi-kpi-val is-green">${escapeHtmlAttr(formatShortReportCurrency(m.grossProfit))}</div>
          <div class="step4-bi-kpi-sub">${escapeHtmlAttr(m.profitLabelNote)}</div>
        </div>
        <div class="step4-bi-kpi-card">
          <div class="step4-bi-kpi-label">${escapeHtmlAttr(m.rateBadgeLabel)}</div>
          <div class="step4-bi-kpi-val ${m.isOverReturnCap ? 'is-rose' : 'is-green'}">${m.rateDisplayVal.toFixed(1)}%</div>
          <div class="step4-bi-kpi-sub">Định mức trần: 3.5%</div>
        </div>
      </div>
      <div class="step4-bi-two-col">
        <div class="step4-bi-box">
          <div class="step4-bi-box-title"><span style="color:#d97706;">&#9670;</span><span>Kết Luận Insight (DATA &rarr; DECISION)</span></div>
          <ul class="step4-bi-list">${m.insightBullets.map(b => `<li>${b}</li>`).join('')}</ul>
        </div>
        <div class="step4-bi-box">
          <div class="step4-bi-box-title"><span style="color:#e11d48;">&#9678;</span><span>Hành Động &amp; KPI Trọng Tâm</span></div>
          <ul class="step4-bi-list">${m.actionBullets.map(b => `<li>${b}</li>`).join('')}</ul>
        </div>
      </div>
    </div>

    <!-- II. KIỂM TOÁN DỮ LIỆU -->
    <div class="step4-report-section step4-report-anchor" id="${secId('II')}">
      <div class="step4-report-sec-title">
        <span>II. Kiểm Toán Dữ Liệu &amp; Đối Soát Thất Thoát</span>
        <span style="font-size:11.5px; font-weight:600; color:#64748b;">Cô lập ${m.totalErrors.toLocaleString()} dòng bất thường (${formatCurrency(m.totalLeakAmount)})</span>
      </div>
      <div class="step4-report-table-wrap">
        <table class="step4-report-table">
          <thead>
            <tr>
              <th>Phân Loại Dữ Liệu</th>
              <th>Số Dòng</th>
              <th>Tỷ Trọng (%)</th>
              <th>Giá Trị Ghi Nhận / Ảnh Hưởng</th>
              <th>Hành Động Chuẩn Hóa Của AI Agent</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><b style="color:#059669;">Dữ liệu sạch sau xử lý</b></td>
              <td><b>${m.cleanCount.toLocaleString()}</b></td>
              <td><b>${m.cleanRate}%</b></td>
              <td><b>${formatCurrency(m.totalAmt)}</b></td>
              <td>Sử dụng 100% để phân tích KPI, vẽ Dashboard và lập báo cáo điều hành</td>
            </tr>
            ${Object.values(m.leakStats).map(item => {
              const pct = m.totalSourceRows > 0 ? ((item.count / m.totalSourceRows) * 100).toFixed(1) : '0.0';
              return `
                <tr>
                  <td><b>${escapeHtmlAttr(item.label)}</b></td>
                  <td>${item.count.toLocaleString()}</td>
                  <td>${pct}%</td>
                  <td>${item.amount > 0 ? formatCurrency(item.amount) : '—'}</td>
                  <td>${escapeHtmlAttr(item.action)}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>

    <!-- III. PHÂN PHỐI THỐNG KÊ -->
    <div class="step4-report-section step4-report-anchor" id="${secId('III')}">
      <div class="step4-report-sec-title">
        <span>III. Phân Phối Thống Kê Giá Trị Giao Dịch</span>
        <span style="font-size:11.5px; font-weight:600; color:#64748b;">Mẫu n = ${m.statMetrics.n.toLocaleString()} giao dịch hợp lệ có giá trị</span>
      </div>
      <div class="step4-stat-grid">
        <div class="step4-stat-chip"><div class="step4-stat-chip-label">Nhỏ nhất (Min)</div><div class="step4-stat-chip-val">${formatCurrency(m.statMetrics.min)}</div></div>
        <div class="step4-stat-chip"><div class="step4-stat-chip-label">Q1 (Phân vị 25%)</div><div class="step4-stat-chip-val">${formatCurrency(m.statMetrics.q1)}</div></div>
        <div class="step4-stat-chip"><div class="step4-stat-chip-label">Trung vị (Median)</div><div class="step4-stat-chip-val" style="color:#6d28d9;">${formatCurrency(m.statMetrics.median)}</div></div>
        <div class="step4-stat-chip"><div class="step4-stat-chip-label">Trung bình (Mean/AOV)</div><div class="step4-stat-chip-val" style="color:#0369a1;">${formatCurrency(m.statMetrics.mean)}</div></div>
        <div class="step4-stat-chip"><div class="step4-stat-chip-label">Q3 (Phân vị 75%)</div><div class="step4-stat-chip-val">${formatCurrency(m.statMetrics.q3)}</div></div>
        <div class="step4-stat-chip"><div class="step4-stat-chip-label">Ngưỡng P90</div><div class="step4-stat-chip-val">${formatCurrency(m.statMetrics.p90)}</div></div>
        <div class="step4-stat-chip"><div class="step4-stat-chip-label">Lớn nhất (Max)</div><div class="step4-stat-chip-val">${formatCurrency(m.statMetrics.max)}</div></div>
        <div class="step4-stat-chip"><div class="step4-stat-chip-label">Độ lệch chuẩn (StdDev)</div><div class="step4-stat-chip-val">${formatCurrency(m.statMetrics.stdDev)}</div></div>
        <div class="step4-stat-chip"><div class="step4-stat-chip-label">Khoảng tứ phân vị (IQR)</div><div class="step4-stat-chip-val">${formatCurrency(m.statMetrics.iqr)}</div></div>
        <div class="step4-stat-chip"><div class="step4-stat-chip-label">Ngưỡng Outlier (Q3+1.5IQR)</div><div class="step4-stat-chip-val" style="color:#e11d48;">${formatCurrency(m.statMetrics.outlierUpper)}</div></div>
      </div>
      <div class="step4-report-table-wrap">
        <table class="step4-report-table">
          <thead>
            <tr>
              <th>Khoảng Giá Trị Giao Dịch</th>
              <th>Số Giao Dịch</th>
              <th>Tỷ Trọng Số Đơn (%)</th>
              <th>Tổng Doanh Thu Nhóm</th>
              <th>Phân Bổ Trực Quan</th>
            </tr>
          </thead>
          <tbody>
            ${m.distBuckets.map(bk => `
              <tr>
                <td><b>${escapeHtmlAttr(bk.label)}</b></td>
                <td>${bk.count.toLocaleString()}</td>
                <td>${bk.pctCount.toFixed(1)}%</td>
                <td><b>${formatCurrency(bk.amount)}</b></td>
                <td style="min-width:130px;"><div class="step4-dist-bar-track"><div class="step4-dist-bar-fill" style="width:${Math.min(100, bk.pctCount).toFixed(1)}%"></div></div></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      <div class="step4-report-narrative">${m.distNarrative}</div>
    </div>

    <!-- IV. SẢN PHẨM & NGÀNH HÀNG -->
    <div class="step4-report-section step4-report-anchor" id="${secId('IV')}">
      <div class="step4-report-sec-title">
        <span>IV. Sản Phẩm &amp; Ngành Hàng Chủ Lực (Pareto ABC)</span>
        <span style="font-size:11.5px; font-weight:600; color:#64748b;">Top 3 SKU chiếm ${m.top3Share.toFixed(1)}% &middot; ${m.oppItems.length.toLocaleString()} SKU &middot; ${m.totalQtyAll.toLocaleString()} SP</span>
      </div>
      ${m.categoryRows.length > 0 ? `
        <div class="step4-report-table-wrap">
          <table class="step4-report-table">
            <thead>
              <tr>
                <th>Ngành Hàng / Danh Mục</th>
                <th>Số Giao Dịch</th>
                <th>Tổng SL</th>
                <th>Doanh Thu Thuần</th>
                <th>Tỷ Trọng (%)</th>
                <th>AOV Nhóm</th>
              </tr>
            </thead>
            <tbody>
              ${m.categoryRows.map(cat => `
                <tr>
                  <td><b>${escapeHtmlAttr(cat.name)}</b></td>
                  <td>${cat.count.toLocaleString()}</td>
                  <td>${cat.qty.toLocaleString()}</td>
                  <td><b>${formatCurrency(cat.amount)}</b></td>
                  <td>${cat.share.toFixed(1)}%</td>
                  <td>${formatCurrency(cat.aov)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : ''}
      <div class="step4-report-table-wrap">
        <table class="step4-report-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Mã / Tên Mặt Hàng (Top 10)</th>
              <th>Số GD</th>
              <th>Tổng SL</th>
              <th>Doanh Thu Sạch</th>
              <th>Tỷ Trọng</th>
              <th>Lũy Kế</th>
              <th>Phân Nhóm</th>
            </tr>
          </thead>
          <tbody>
            ${m.top10Skus.length > 0 ? m.top10Skus.map(it => `
              <tr>
                <td><b>${it.rank}</b></td>
                <td><b>${escapeHtmlAttr(it.name || it.sku)}</b>${it.sku && it.name !== it.sku ? ` <span style="color:#64748b;">(${escapeHtmlAttr(it.sku)})</span>` : ''}</td>
                <td>${(it.row_count || 1).toLocaleString()}</td>
                <td>${(Number(it.requested_qty) || 0).toLocaleString()}</td>
                <td><b>${formatCurrency(it.lt)}</b></td>
                <td>${it.share.toFixed(1)}%</td>
                <td>${it.cumPct.toFixed(1)}%</td>
                <td><span class="badge-tag ${it.abc === 'Nhóm A' ? 'eligible' : 'pending'}">${it.abc}</span></td>
              </tr>
            `).join('') : '<tr><td colspan="8" style="text-align:center; color:#64748b;">Chưa có hạng mục mặt hàng chi tiết.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>

    <!-- V. KHU VỰC -->
    <div class="step4-report-section step4-report-anchor" id="${secId('V')}">
      <div class="step4-report-sec-title">
        <span>V. Phân Tích Hiệu Suất Theo Khu Vực</span>
        <span style="font-size:11.5px; font-weight:600; color:#64748b;">${m.regionColLabel ? `Theo cột ${escapeHtmlAttr(m.regionColLabel)} (${m.regionRows.length} nhóm)` : 'Tổng hợp theo phân bổ kênh/thời gian'}</span>
      </div>
      ${m.regionRows.length > 0 ? `
        <div class="step4-report-table-wrap">
          <table class="step4-report-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Khu Vực / Vùng</th>
                <th>Số GD Sạch</th>
                <th>Tổng SL</th>
                <th>Doanh Thu Thuần</th>
                <th>Tỷ Trọng (%)</th>
                <th>AOV</th>
                <th>Huỷ / Trả</th>
              </tr>
            </thead>
            <tbody>
              ${m.regionRows.map((rg, i) => `
                <tr>
                  <td><b>${i + 1}</b></td>
                  <td><b>${escapeHtmlAttr(rg.name)}</b></td>
                  <td>${rg.count.toLocaleString()}</td>
                  <td>${rg.qty.toLocaleString()}</td>
                  <td><b>${formatCurrency(rg.amount)}</b></td>
                  <td>
                    <span>${rg.share.toFixed(1)}%</span>
                    <div class="step4-dist-bar-track" style="margin-left:6px; max-width:90px;"><div class="step4-dist-bar-fill" style="width:${Math.min(100, rg.share).toFixed(1)}%"></div></div>
                  </td>
                  <td>${formatCurrency(rg.aov)}</td>
                  <td>${rg.issues > 0 ? `<span style="color:#e11d48; font-weight:700;">${rg.issues}</span>` : '0'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : '<div class="step4-report-narrative">Tệp dữ liệu chưa có cột phân loại Khu vực / Vùng thị trường.</div>'}
      <div class="step4-report-narrative">${m.timeSummaryText}</div>
    </div>

    <!-- VI. TOÀN BỘ CỬA HÀNG -->
    <div class="step4-report-section step4-report-anchor" id="${secId('VI')}">
      <div class="step4-report-sec-title">
        <span>VI. Toàn Bộ Cửa Hàng (${m.storeRows.length})</span>
        <span style="font-size:11.5px; font-weight:600; color:#64748b;">${m.storeColLabel ? `Xếp hạng đầy đủ ${m.storeRows.length} đơn vị theo ${escapeHtmlAttr(m.storeColLabel)}` : 'Chưa phát hiện cột cửa hàng / điểm bán'}</span>
      </div>
      <div class="step4-report-table-wrap">
        <table class="step4-report-table">
          <thead>
            <tr>
              <th>Hạng</th>
              <th>Tên Cửa Hàng / Điểm Bán</th>
              ${m.hasRegionForStore ? '<th>Khu Vực</th>' : ''}
              <th>Số GD Sạch</th>
              <th>Tổng SL</th>
              <th>Doanh Thu Thuần</th>
              <th>Tỷ Trọng (%)</th>
              <th>AOV</th>
              <th>Huỷ / Trả</th>
              <th>Đánh Giá</th>
            </tr>
          </thead>
          <tbody>
            ${m.storeRows.length > 0 ? m.storeRows.map((st, idx) => `
              <tr>
                <td><b>${idx + 1}</b></td>
                <td><b>${escapeHtmlAttr(st.name)}</b></td>
                ${m.hasRegionForStore ? `<td>${escapeHtmlAttr(st.region || '—')}</td>` : ''}
                <td>${st.count.toLocaleString()}</td>
                <td>${st.qty.toLocaleString()}</td>
                <td><b>${formatCurrency(st.amount)}</b></td>
                <td>${st.share.toFixed(1)}%</td>
                <td>${formatCurrency(st.aov)}</td>
                <td>${st.issues > 0 ? `<span style="color:#e11d48; font-weight:700;">${st.issues} (${st.issueRate.toFixed(1)}%)</span>` : '0'}</td>
                <td><span class="badge-tag ${st.tierClass}">${escapeHtmlAttr(st.tierLabel)}</span></td>
              </tr>
            `).join('') : '<tr><td colspan="9" style="text-align:center; color:#64748b;">Tệp dữ liệu chưa có cột định danh Cửa hàng / Điểm bán.</td></tr>'}
          </tbody>
        </table>
      </div>
    </div>

    <!-- VII. CẢNH BÁO BẤT THƯỜNG -->
    <div class="step4-report-section step4-report-anchor" id="${secId('VII')}">
      <div class="step4-report-sec-title">
        <span>VII. Cảnh Báo Bất Thường &amp; Điểm Nghẽn Dữ Liệu</span>
        <span style="font-size:11.5px; font-weight:600; color:#e11d48;">${m.anomalies.length} cảnh báo được hệ thống AI phát hiện</span>
      </div>
      <div class="step4-alert-list">
        ${m.anomalies.map(al => `
          <div class="step4-alert-item level-${al.level}">
            <div class="step4-alert-head">
              <span>${escapeHtmlAttr(al.title)}</span>
              <span class="badge-tag ${al.level === 'high' ? 'missing' : (al.level === 'medium' ? 'pending' : 'eligible')}">${escapeHtmlAttr(al.badge)}</span>
            </div>
            <div>${al.detail}</div>
            <div style="color:#475569; font-weight:600;">Khuyến nghị xử lý: ${escapeHtmlAttr(al.fix)}</div>
          </div>
        `).join('')}
      </div>
    </div>

    <!-- VIII. INSIGHT & ACTION PLAN -->
    <div class="step4-report-section step4-report-anchor" id="${secId('VIII')}">
      <div class="step4-report-sec-title">VIII. Insight &amp; Action Plan (Giải Pháp Đề Xuất Toàn Diện)</div>
      <div class="step4-report-narrative">
        <b>Chuỗi quyết định DATA &rarr; INSIGHT &rarr; DECISION:</b> ${m.strategicConclusion}
      </div>
      <div class="step4-report-table-wrap">
        <table class="step4-report-table">
          <thead>
            <tr>
              <th>Ưu Tiên</th>
              <th>Bộ Phận Phụ Trách</th>
              <th>Giải Pháp Hành Động Cụ Thể</th>
              <th>Căn Cứ Số Liệu</th>
              <th>KPI Mục Tiêu</th>
              <th>Lộ Trình</th>
            </tr>
          </thead>
          <tbody>
            ${m.recommendations.map(rec => `
              <tr>
                <td><b>${escapeHtmlAttr(rec.priority)}</b></td>
                <td><b>${escapeHtmlAttr(rec.owner)}</b></td>
                <td><b>${escapeHtmlAttr(rec.focus)}</b></td>
                <td>${escapeHtmlAttr(rec.evidence)}</td>
                <td style="color:#047857; font-weight:600;">${escapeHtmlAttr(rec.kpiTarget)}</td>
                <td>${escapeHtmlAttr(rec.timeline)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>

    <div class="step4-report-note-box">
      <div style="font-size:12px; font-weight:800; color:#92400e;">Ghi Chú Bổ Sung / Ý Kiến Thẩm Định Của Người Dùng (Đồng Bộ Bản Web / In / Word)</div>
      <textarea id="${noteId}" oninput="syncStep4ReportUserNote(this.value)" placeholder="Nhập ghi chú điều hành, nhận xét hoặc chỉ đạo bổ sung trước khi sao chép / xuất báo cáo...">${savedNote}</textarea>
    </div>

    <div class="step4-report-footer">
      <span>Biên soạn tự động bởi <b>B2B AI Agent</b> &middot; Đồng bộ Bước 4 &amp; Trang Báo Cáo Quản Trị (Word / PDF / Excel)</span>
      <span>Mã xác thực: <b>${escapeHtmlAttr(m.reportCode)}</b></span>
    </div>
  `;
}

function updateStep4PipelineSyncStrip(opp) {
  const b1 = document.getElementById('syncBadgeStep1');
  const b2 = document.getElementById('syncBadgeStep2');
  const b3 = document.getElementById('syncBadgeStep3');
  const b4 = document.getElementById('syncBadgeStep4');
  if (!b1 || !b2 || !b3 || !b4) return;

  const hasLiveRows = Boolean(typeof liveRawTable !== 'undefined' && liveRawTable && Array.isArray(liveRawTable.rows) && liveRawTable.rows.length > 0);
  const ready = Boolean(opp && hasLiveRows && (step1Completed || hasActiveStep1Session()));
  if (!ready || !opp.liveStats) {
    [
      [b1, 'Bước 1: Chờ bối cảnh & tệp'],
      [b2, 'Bước 2: Chờ dữ liệu sạch'],
      [b3, 'Bước 3: Chờ KPI & đối soát'],
      [b4, 'Bước 4: Chờ Dashboard & Báo cáo Web']
    ].forEach(([el, txt]) => {
      el.classList.remove('is-ready');
      el.textContent = txt;
    });
    return;
  }

  const st = opp.liveStats;
  b1.classList.add('is-ready');
  b1.textContent = `Bước 1: ${st.fileName || 'Tệp dữ liệu'} (${(st.totalRows || 0).toLocaleString()} dòng)`;
  b2.classList.add('is-ready');
  b2.textContent = `Bước 2: ${(st.validRowCount || st.cleanRows || 0).toLocaleString()} dòng sạch (${st.successRate || '100.0'}%)`;
  b3.classList.add('is-ready');
  b3.textContent = `Bước 3: ${(st.skuGroupCount || 0).toLocaleString()} SKU · ${opp.inventory_verified ? 'Đã đối soát KPI' : 'Đã đồng bộ KPI'}`;
  b4.classList.add('is-ready');
  b4.textContent = 'Bước 4: 4 Biểu đồ & Báo cáo 8 mục (I–VIII)';
}

function syncAllSteps1To4AndRenderReport(opp, showToast = false) {
  const hasLiveRows = Boolean(typeof liveRawTable !== 'undefined' && liveRawTable && Array.isArray(liveRawTable.rows) && liveRawTable.rows.length > 0);
  if (!hasLiveRows || (!step1Completed && !hasActiveStep1Session())) {
    updateStep4PipelineSyncStrip(null);
    if (showToast) {
      showAppNotice('Chưa có dữ liệu từ Bước 1–3! Vui lòng nhập dữ liệu bắt buộc ở Bước 1 trước.');
      openSaasPage('page-ingestion');
    }
    return false;
  }

  let activeOpp = opp || (typeof currentProcessingOpp !== 'undefined' ? currentProcessingOpp : null);
  if (!activeOpp) {
    const compName = (document.getElementById('ctxCompanyName')?.value || '').trim() || 'Doanh nghiệp B2B';
    activeOpp = {
      id: `OPP-SYNC-${Date.now().toString().slice(-4)}`,
      customer_name: compName,
      status: 'Hợp lệ',
      missing_fields: [],
      extracted: { requested_discount: 5 },
      validation: { items: [] },
      pricing: { discount_percentage: 5 }
    };
    currentProcessingOpp = activeOpp;
  }

  activeOpp.parsing_verified = true;
  activeOpp.inventory_verified = true;
  activeOpp.pricing_verified = true;
  syncOpportunityFromLiveRawTable(activeOpp);
  if (typeof renderActiveOppValidation === 'function') renderActiveOppValidation(activeOpp);
  if (typeof renderStep4ChartsFlow === 'function') renderStep4ChartsFlow(activeOpp);
  renderStep4AgentReport(activeOpp);
  updateStep4PipelineSyncStrip(activeOpp);
  if (typeof renderStep4PublishHub === 'function') {
    renderStep4PublishHub(activeOpp);
  }
  if (typeof syncMainDashboardWithLiveSession === 'function') {
    syncMainDashboardWithLiveSession(activeOpp);
  }

  if (showToast) {
    showStepTransitionToast('Đã đồng bộ toàn bộ Bước 1 → 4 và tạo Báo Cáo Web (8 mục I–VIII)!', 'success', 2600);
    const card = document.getElementById('step4SyncedReportCard');
    if (card && typeof card.scrollIntoView === 'function') {
      card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }
  return true;
}

function renderStep4AgentReport(opp) {
  const existingNoteEl = document.getElementById('repUserNote') || document.getElementById('s4repUserNote');
  if (existingNoteEl) {
    window.__step4ReportUserNoteValue = existingNoteEl.value;
  }

  const hasLiveRows = Boolean(typeof liveRawTable !== 'undefined' && liveRawTable && Array.isArray(liveRawTable.rows) && liveRawTable.rows.length > 0);
  let activeOpp = opp || (typeof currentProcessingOpp !== 'undefined' ? currentProcessingOpp : null);
  const canBuild = Boolean(hasLiveRows && (step1Completed || hasActiveStep1Session()));

  if (canBuild && !activeOpp) {
    activeOpp = {
      id: 'OPP-WEB-REPORT',
      customer_name: (document.getElementById('ctxCompanyName')?.value || '').trim() || 'Doanh nghiệp B2B',
      status: 'Hợp lệ',
      missing_fields: [],
      extracted: { requested_discount: 5 },
      validation: { items: [] },
      pricing: { discount_percentage: 5 }
    };
    currentProcessingOpp = activeOpp;
  }

  if (canBuild && activeOpp) {
    syncOpportunityFromLiveRawTable(activeOpp);
  }

  if (!canBuild || !activeOpp || !activeOpp.liveStats) {
    setStep4ReportContainersEmpty();
    updateStep4PipelineSyncStrip(null);
    window.__step4ReportPlainText = '';
    return;
  }

  try {
    const stats = activeOpp.liveStats;
    const oppItems = (activeOpp.validation && Array.isArray(activeOpp.validation.items)) ? activeOpp.validation.items.slice() : [];
    const headers = (liveRawTable && Array.isArray(liveRawTable.headers)) ? liveRawTable.headers : [];
    const rawRows = (liveRawTable && Array.isArray(liveRawTable.rows)) ? liveRawTable.rows : [];
    const rawAn = rawRows.length > 0 ? analyzeLiveRawTable() : null;
    const normHeaders = headers.map(h => normalizeHeaderKey(h));

    const cleanRows = (typeof step2CleanedRows !== 'undefined' && Array.isArray(step2CleanedRows) && step2CleanedRows.length > 0)
      ? step2CleanedRows
      : (rawAn
        ? rawRows.filter((_, idx) => ['clean', 'partial_dup_keep'].includes(rawAn.rowMeta[idx]?.status))
        : []);

    const totalColIdx = normHeaders.findIndex(nh =>
      /\b(thanh tien|tong tien|doanh thu|revenue|line total|total amount|net amount|gia tri don|tong cong|amount|total)\b/.test(nh)
    );
    const unitPriceColIdx = normHeaders.findIndex(nh =>
      /\b(don gia|unit price|gia ban|gia niem yet|price)\b/.test(nh)
    );
    const qtyColIdx = normHeaders.findIndex(nh => /\b(so luong|quantity|qty|sl)\b/.test(nh));
    const dateColIdx = normHeaders.findIndex((nh, idx) =>
      /\b(ngay|date|thoi gian|timestamp|created|thang|month|ky|period)\b/.test(nh) ||
      String(headers[idx] || '').toLowerCase().includes('ngày')
    );
    const profitColIdx = normHeaders.findIndex(nh =>
      /\b(loi nhuan|gross profit|profit|margin|lai gop)\b/.test(nh)
    );
    const cogsColIdx = normHeaders.findIndex(nh =>
      /\b(gia von|cogs|cost|chi phi)\b/.test(nh)
    );
    const targetColIdx = normHeaders.findIndex(nh =>
      /\b(muc tieu|target|chi tieu|ke hoach|plan|budget|quota)\b/.test(nh)
    );
    const regionColIdx = normHeaders.findIndex(nh =>
      /\b(khu vuc|vung|region|location|tinh|thanh pho|mien|dia diem)\b/.test(nh)
    );
    const storeColIdx = normHeaders.findIndex((nh, idx) =>
      idx !== regionColIdx && /\b(cua hang|ten cua hang|store|chi nhanh|branch|shop|showroom|diem ban)\b/.test(nh)
    );
    const fallbackStoreColIdx = storeColIdx >= 0
      ? storeColIdx
      : normHeaders.findIndex((nh, idx) => idx !== regionColIdx && /\b(khach hang|customer|ten kh|cong ty|doi tac|dai ly)\b/.test(nh));
    const categoryColIdx = normHeaders.findIndex((nh, idx) =>
      idx !== regionColIdx && idx !== fallbackStoreColIdx && /\b(nganh|nganh hang|danh muc|category|nhom sp|nhom hang|dong sp)\b/.test(nh)
    );

    const getRowQty = (r) => {
      if (qtyColIdx < 0) return 1;
      const n = Number(String(r[qtyColIdx] ?? '').replace(/,/g, '').trim());
      return !isNaN(n) && n > 0 ? n : 1;
    };
    const getRowRevenue = (r) => {
      const q = getRowQty(r);
      if (totalColIdx >= 0) {
        const v = parseFlexibleMoneyValue(r[totalColIdx], headers[totalColIdx]);
        if (!isNaN(v) && v > 0) return v;
      }
      if (unitPriceColIdx >= 0) {
        const up = parseFlexibleMoneyValue(r[unitPriceColIdx], headers[unitPriceColIdx]);
        if (!isNaN(up) && up > 0) return up * q;
      }
      return 0;
    };

    let cleanTotalRev = cleanRows.reduce((s, r) => s + getRowRevenue(r), 0);
    if (cleanTotalRev <= 0) cleanTotalRev = stats.totalOriginalAmount || 0;
    const totalAmt = cleanTotalRev || stats.totalOriginalAmount || 0;

    // III. Thống kê mô tả (Distribution)
    const rowRevs = cleanRows.map(r => getRowRevenue(r)).filter(v => v > 0).sort((a, b) => a - b);
    const quantile = (sortedArr, q) => {
      if (!sortedArr.length) return 0;
      const pos = (sortedArr.length - 1) * q;
      const base = Math.floor(pos);
      const rest = pos - base;
      if (sortedArr[base + 1] !== undefined) {
        return Math.round(sortedArr[base] + rest * (sortedArr[base + 1] - sortedArr[base]));
      }
      return Math.round(sortedArr[base]);
    };
    const meanVal = rowRevs.length > 0 ? Math.round(rowRevs.reduce((s, v) => s + v, 0) / rowRevs.length) : (cleanRows.length > 0 ? Math.round(totalAmt / cleanRows.length) : 0);
    const minVal = rowRevs.length > 0 ? Math.round(rowRevs[0]) : 0;
    const maxVal = rowRevs.length > 0 ? Math.round(rowRevs[rowRevs.length - 1]) : 0;
    const q1Val = quantile(rowRevs, 0.25);
    const medianVal = quantile(rowRevs, 0.5);
    const q3Val = quantile(rowRevs, 0.75);
    const p90Val = quantile(rowRevs, 0.9);
    const iqrVal = Math.max(0, q3Val - q1Val);
    const outlierUpper = q3Val > 0 ? Math.round(q3Val + 1.5 * iqrVal) : (p90Val * 2);
    const variance = rowRevs.length > 1
      ? rowRevs.reduce((s, v) => s + Math.pow(v - meanVal, 2), 0) / rowRevs.length
      : 0;
    const stdDev = Math.round(Math.sqrt(variance));
    const outlierRowsCount = outlierUpper > 0 ? rowRevs.filter(v => v > outlierUpper).length : 0;
    const statMetrics = { n: rowRevs.length || cleanRows.length, min: minVal, q1: q1Val, median: medianVal, mean: meanVal, q3: q3Val, p90: p90Val, max: maxVal, stdDev, iqr: iqrVal, outlierUpper };

    const distSpecs = [
      { label: 'Dưới 1 triệu VNĐ', min: 0, max: 1e6 },
      { label: 'Từ 1 – 5 triệu VNĐ', min: 1e6, max: 5e6 },
      { label: 'Từ 5 – 20 triệu VNĐ', min: 5e6, max: 20e6 },
      { label: 'Từ 20 – 100 triệu VNĐ', min: 20e6, max: 100e6 },
      { label: 'Trên 100 triệu VNĐ', min: 100e6, max: Infinity }
    ];
    const distBuckets = distSpecs.map(sp => {
      const sub = rowRevs.filter(v => v >= sp.min && v < sp.max);
      const sum = sub.reduce((s, v) => s + v, 0);
      return {
        label: sp.label,
        count: sub.length,
        pctCount: rowRevs.length > 0 ? (sub.length / rowRevs.length) * 100 : 0,
        amount: sum
      };
    });
    const skewNote = medianVal > 0
      ? (meanVal > medianVal * 1.2
        ? `Giá trị trung bình (<b>${formatCurrency(meanVal)}</b>) cao hơn trung vị (<b>${formatCurrency(medianVal)}</b>) ${(meanVal / medianVal).toFixed(2)} lần — phân phối <b>lệch phải</b> do các đơn hàng B2B giá trị lớn kéo lên. Nên dùng kết hợp <b>Mean + Median</b> khi giao chỉ tiêu.`
        : `Trung bình (<b>${formatCurrency(meanVal)}</b>) bám sát trung vị (<b>${formatCurrency(medianVal)}</b>) — phân phối giao dịch ổn định, ít bị nhiễu bởi đơn đột biến.`)
      : 'Chưa đủ dữ liệu giá trị giao dịch để đánh giá độ lệch phân phối.';
    const distNarrative = `${skewNote} Ngưỡng phát hiện ngoại lệ trên (Q3 + 1.5&times;IQR) là <b>${formatCurrency(outlierUpper)}</b> (${outlierRowsCount} giao dịch vượt ngưỡng).`;

    const totalSourceRows = (rawAn && rawAn.totalRows) ? rawAn.totalRows : (stats.totalRowCount || cleanRows.length);
    const cleanCount = cleanRows.length;
    const cleanRate = totalSourceRows > 0 ? ((cleanCount / totalSourceRows) * 100).toFixed(1) : '100.0';
    const totalErrors = (rawAn && typeof rawAn.totalDetectedErrors === 'number') ? rawAn.totalDetectedErrors : Math.max(0, totalSourceRows - cleanCount);

    let grossProfit = 0;
    let profitLabelNote = '';
    if (profitColIdx >= 0 && cleanRows.length > 0) {
      grossProfit = cleanRows.reduce((s, r) => {
        const v = parseFlexibleMoneyValue(r[profitColIdx], headers[profitColIdx]);
        return s + (!isNaN(v) ? v : 0);
      }, 0);
      profitLabelNote = `Biên LN BQ: ${totalAmt > 0 ? ((grossProfit / totalAmt) * 100).toFixed(1) : '0.0'}%`;
    } else if (cogsColIdx >= 0 && cleanRows.length > 0) {
      const totalCogs = cleanRows.reduce((s, r) => {
        const q = getRowQty(r);
        const c = parseFlexibleMoneyValue(r[cogsColIdx], headers[cogsColIdx]);
        return s + (!isNaN(c) && c > 0 ? c * (String(headers[cogsColIdx]).toLowerCase().includes('đơn') ? q : 1) : 0);
      }, 0);
      if (totalCogs > 0 && totalCogs < totalAmt) {
        grossProfit = totalAmt - totalCogs;
        profitLabelNote = `Biên LN BQ: ${totalAmt > 0 ? ((grossProfit / totalAmt) * 100).toFixed(1) : '0.0'}%`;
      }
    }
    if (!profitLabelNote) {
      grossProfit = Math.round(totalAmt * 0.35);
      profitLabelNote = 'Biên LN ước tính: 35.0%';
    }

    let targetAchieveNote = `Từ ${cleanCount.toLocaleString()} giao dịch hợp lệ`;
    if (targetColIdx >= 0 && cleanRows.length > 0) {
      const targetSum = cleanRows.reduce((s, r) => {
        const tv = parseFlexibleMoneyValue(r[targetColIdx], headers[targetColIdx]);
        return s + (!isNaN(tv) && tv > 0 ? tv : 0);
      }, 0);
      if (targetSum > 0) targetAchieveNote = `${((totalAmt / targetSum) * 100).toFixed(1)}% Mục tiêu`;
    } else if (rawRows.length > 0) {
      const rawTotalRev = rawRows.reduce((s, r) => s + getRowRevenue(r), 0);
      if (rawTotalRev > 0) targetAchieveNote = `${((totalAmt / rawTotalRev) * 100).toFixed(1)}% giá trị giữ sạch`;
    }

    // II. Kiểm toán dữ liệu
    const leakStats = {
      cancelled: { label: 'Đơn huỷ (Cancelled / Void)', count: rawAn ? (rawAn.cancelledCount || 0) : 0, amount: 0, action: 'Loại khỏi doanh thu sạch & chuyển CSKH rà soát nguyên nhân' },
      returned: { label: 'Đổi trả / Hoàn tiền', count: rawAn ? (rawAn.returnedCount || 0) : 0, amount: 0, action: 'Đối soát tồn kho hoàn nhập & trừ khỏi doanh thu thuần' },
      period: { label: 'Lệch kỳ hạch toán', count: rawAn ? (rawAn.periodMismatchCount || 0) : 0, amount: 0, action: 'Tách riêng kỳ báo cáo, không ghi nhận sai kỳ' },
      dup: { label: 'Trùng lặp bản ghi', count: rawAn ? (rawAn.dupCount || 0) : 0, amount: 0, action: 'Khử trùng giữ 1 bản ghi chuẩn theo khóa chính' },
      invalid: { label: 'Lỗi định dạng / thiếu giá trị', count: rawAn ? (rawAn.errorRowCount || 0) : 0, amount: 0, action: 'Chuẩn hóa định dạng / cách ly ô khuyết thiếu' }
    };
    if (rawAn && Array.isArray(rawAn.rowMeta)) {
      rawAn.rowMeta.forEach((meta, idx) => {
        const r = rawRows[idx];
        if (!r || !meta) return;
        const rev = getRowRevenue(r);
        if (meta.status === 'cancelled') leakStats.cancelled.amount += rev;
        else if (meta.status === 'returned') leakStats.returned.amount += rev;
        else if (meta.status === 'period_mismatch') leakStats.period.amount += rev;
        else if (meta.status === 'exact_dup' || meta.status === 'partial_dup_drop') leakStats.dup.amount += rev;
        else if (meta.status === 'error') leakStats.invalid.amount += rev;
      });
    }
    const totalLeakAmount = Object.values(leakStats).reduce((s, x) => s + x.amount, 0);
    const dupCount = leakStats.dup.count;
    const cancelCount = leakStats.cancelled.count;
    const returnCount = leakStats.returned.count;
    const otherErrCount = leakStats.period.count + leakStats.invalid.count;
    const returnRateNum = totalSourceRows > 0 ? ((returnCount / totalSourceRows) * 100) : 0;
    const cancelReturnRateNum = totalSourceRows > 0 ? (((returnCount + cancelCount) / totalSourceRows) * 100) : 0;
    const rateBadgeLabel = returnCount > 0 || cancelCount === 0 ? 'Tỷ Lệ Đổi Trả BQ' : 'Tỷ Lệ Huỷ & Đổi Trả';
    const rateDisplayVal = returnCount > 0 || cancelCount === 0 ? returnRateNum : cancelReturnRateNum;
    const isOverReturnCap = rateDisplayVal > 3.5;

    // IV. Top 10 SKU + Pareto ABC + Ngành hàng
    oppItems.sort((a, b) => {
      const ta = typeof a.line_total === 'number' ? a.line_total : (Number(a.unit_price) * Number(a.requested_qty));
      const tb = typeof b.line_total === 'number' ? b.line_total : (Number(b.unit_price) * Number(b.requested_qty));
      return tb - ta;
    });
    const skuSumTotal = oppItems.reduce((s, it) => s + (typeof it.line_total === 'number' ? it.line_total : (Number(it.unit_price) * Number(it.requested_qty))), 0) || totalAmt;
    let cumAcc = 0;
    const enrichedSkus = oppItems.map((it, idx) => {
      const lt = typeof it.line_total === 'number' ? it.line_total : (Number(it.unit_price) * Number(it.requested_qty));
      const prevPct = skuSumTotal > 0 ? (cumAcc / skuSumTotal) * 100 : 0;
      cumAcc += lt;
      const share = skuSumTotal > 0 ? (lt / skuSumTotal) * 100 : 0;
      const cumPct = skuSumTotal > 0 ? Math.min(100, (cumAcc / skuSumTotal) * 100) : 0;
      const abc = prevPct < 80 ? 'Nhóm A' : (prevPct < 95 ? 'Nhóm B' : 'Nhóm C');
      return { rank: idx + 1, ...it, lt, share, cumPct, abc };
    });
    const top10Skus = enrichedSkus.slice(0, 10);
    const top3Share = enrichedSkus.slice(0, 3).reduce((s, x) => s + x.share, 0);
    const top1Sku = enrichedSkus[0];
    const totalQtyAll = oppItems.reduce((s, it) => s + (Number(it.requested_qty) || 0), 0);

    const categoryRows = [];
    if (categoryColIdx >= 0 && cleanRows.length > 0) {
      const catMap = new Map();
      cleanRows.forEach(r => {
        const k = String(r[categoryColIdx] ?? '').trim() || '(Chưa phân loại)';
        if (!catMap.has(k)) catMap.set(k, { count: 0, qty: 0, amount: 0 });
        const cur = catMap.get(k);
        cur.count += 1;
        cur.qty += getRowQty(r);
        cur.amount += getRowRevenue(r);
      });
      Array.from(catMap.entries())
        .sort((a, b) => b[1].amount - a[1].amount)
        .forEach(([name, d]) => {
          categoryRows.push({
            name,
            count: d.count,
            qty: d.qty,
            amount: d.amount,
            share: totalAmt > 0 ? (d.amount / totalAmt) * 100 : 0,
            aov: d.count > 0 ? Math.round(d.amount / d.count) : 0
          });
        });
    }

    const countIssuesByCol = (colIdx) => {
      const issueMap = new Map();
      const totalMap = new Map();
      if (colIdx < 0 || !rawAn || !Array.isArray(rawAn.rowMeta)) return { issueMap, totalMap };
      rawRows.forEach((r, idx) => {
        const key = String(r[colIdx] ?? '').trim() || '(Chưa phân loại)';
        totalMap.set(key, (totalMap.get(key) || 0) + 1);
        const st = rawAn.rowMeta[idx]?.status;
        if (st === 'cancelled' || st === 'returned') {
          issueMap.set(key, (issueMap.get(key) || 0) + 1);
        }
      });
      return { issueMap, totalMap };
    };

    // V. Khu vực
    const regionRows = [];
    const regionIssues = countIssuesByCol(regionColIdx);
    if (regionColIdx >= 0 && cleanRows.length > 0) {
      const rgMap = new Map();
      cleanRows.forEach(r => {
        const k = String(r[regionColIdx] ?? '').trim() || '(Chưa phân loại)';
        if (!rgMap.has(k)) rgMap.set(k, { count: 0, qty: 0, amount: 0 });
        const cur = rgMap.get(k);
        cur.count += 1;
        cur.qty += getRowQty(r);
        cur.amount += getRowRevenue(r);
      });
      Array.from(rgMap.entries())
        .sort((a, b) => b[1].amount - a[1].amount)
        .forEach(([name, d]) => {
          regionRows.push({
            name,
            count: d.count,
            qty: d.qty,
            amount: d.amount,
            share: totalAmt > 0 ? (d.amount / totalAmt) * 100 : 0,
            aov: d.count > 0 ? Math.round(d.amount / d.count) : 0,
            issues: regionIssues.issueMap.get(name) || 0
          });
        });
    }

    // VI. Toàn bộ cửa hàng (N)
    const storeRows = [];
    const storeIssues = countIssuesByCol(fallbackStoreColIdx);
    if (fallbackStoreColIdx >= 0 && cleanRows.length > 0) {
      const stMap = new Map();
      cleanRows.forEach(r => {
        const k = String(r[fallbackStoreColIdx] ?? '').trim() || '(Chưa xác định)';
        if (!stMap.has(k)) stMap.set(k, { count: 0, qty: 0, amount: 0, regions: new Map() });
        const cur = stMap.get(k);
        cur.count += 1;
        cur.qty += getRowQty(r);
        cur.amount += getRowRevenue(r);
        if (regionColIdx >= 0) {
          const reg = String(r[regionColIdx] ?? '').trim();
          if (reg) cur.regions.set(reg, (cur.regions.get(reg) || 0) + 1);
        }
      });
      const avgStoreRev = stMap.size > 0 ? (totalAmt / stMap.size) : 0;
      Array.from(stMap.entries())
        .sort((a, b) => b[1].amount - a[1].amount)
        .forEach(([name, d]) => {
          const issues = storeIssues.issueMap.get(name) || 0;
          const totStoreRows = storeIssues.totalMap.get(name) || d.count;
          const issueRate = totStoreRows > 0 ? (issues / totStoreRows) * 100 : 0;
          let topReg = '';
          if (d.regions.size > 0) {
            topReg = Array.from(d.regions.entries()).sort((a, b) => b[1] - a[1])[0][0];
          }
          let tierLabel = 'Ổn định';
          let tierClass = 'pending';
          if (avgStoreRev > 0 && d.amount >= avgStoreRev * 1.15 && issueRate <= 4) {
            tierLabel = 'Top Performer';
            tierClass = 'eligible';
          } else if (issueRate > 5 || (avgStoreRev > 0 && d.amount < avgStoreRev * 0.55)) {
            tierLabel = 'Cần cải thiện';
            tierClass = 'missing';
          }
          storeRows.push({
            name,
            region: topReg,
            count: d.count,
            qty: d.qty,
            amount: d.amount,
            share: totalAmt > 0 ? (d.amount / totalAmt) * 100 : 0,
            aov: d.count > 0 ? Math.round(d.amount / d.count) : 0,
            issues,
            issueRate,
            tierLabel,
            tierClass
          });
        });
    }

    // Xu hướng thời gian cho Mục V
    let timeSummaryText = 'Tệp dữ liệu chưa có cột mốc ngày/thời gian chuẩn, nên AI Agent tổng hợp theo cơ cấu giao dịch hợp lệ.';
    if (dateColIdx >= 0 && cleanRows.length > 0) {
      const dayMap = new Map();
      const hourMap = new Map();
      cleanRows.forEach(r => {
        const normDt = normalizeCanonicalDate(String(r[dateColIdx] ?? '').trim());
        const m = normDt.match(/^(\d{4}-\d{2}-\d{2})(?:\s+(\d{2}):\d{2})?/);
        if (!m) return;
        const rev = getRowRevenue(r);
        if (!dayMap.has(m[1])) dayMap.set(m[1], { count: 0, amount: 0 });
        dayMap.get(m[1]).count += 1;
        dayMap.get(m[1]).amount += rev;
        if (m[2] !== undefined) {
          const hk = `${m[2]}h`;
          if (!hourMap.has(hk)) hourMap.set(hk, { count: 0, amount: 0 });
          hourMap.get(hk).count += 1;
          hourMap.get(hk).amount += rev;
        }
      });
      if (dayMap.size === 1 && hourMap.size >= 2) {
        const hs = Array.from(hourMap.entries()).sort((a, b) => b[1].amount - a[1].amount);
        const peak = hs[0], low = hs[hs.length - 1];
        const dayKey = Array.from(dayMap.keys())[0];
        timeSummaryText = `Dữ liệu tập trung trong ngày <b>${escapeHtmlAttr(dayKey)}</b> với <b>${hourMap.size} khung giờ</b> hoạt động. Khung giờ cao điểm là <b>${escapeHtmlAttr(peak[0])}</b> (${peak[1].count} GD, đạt <b>${formatCurrency(peak[1].amount)}</b>); khung giờ thấp nhất là <b>${escapeHtmlAttr(low[0])}</b> (${formatCurrency(low[1].amount)}).`;
      } else if (dayMap.size >= 2) {
        const ds = Array.from(dayMap.entries()).sort((a, b) => b[1].amount - a[1].amount);
        const peak = ds[0], low = ds[ds.length - 1];
        timeSummaryText = `Ghi nhận biến động trên <b>${dayMap.size} ngày giao dịch</b>. Ngày đạt đỉnh là <b>${escapeHtmlAttr(peak[0])}</b> (${peak[1].count} GD, <b>${formatCurrency(peak[1].amount)}</b>); ngày thấp nhất là <b>${escapeHtmlAttr(low[0])}</b> (${low[1].count} GD, <b>${formatCurrency(low[1].amount)}</b>).`;
      }
    }

    // VII. Cảnh báo bất thường
    const anomalies = [];
    if (isOverReturnCap || cancelCount > 0) {
      const worstStore = storeRows.slice().sort((a, b) => b.issueRate - a.issueRate)[0];
      anomalies.push({
        level: isOverReturnCap ? 'high' : 'medium',
        badge: isOverReturnCap ? 'Mức Cao (Vượt trần 3.5%)' : 'Cần Theo Dõi',
        title: `Cảnh báo tỷ lệ Huỷ / Đổi trả (${rateDisplayVal.toFixed(1)}%)`,
        detail: `Phát hiện <b>${cancelCount.toLocaleString()} đơn huỷ</b> và <b>${returnCount.toLocaleString()} đơn đổi trả</b>, gây thất thoát khoảng <b>${formatCurrency(leakStats.cancelled.amount + leakStats.returned.amount)}</b>.${worstStore && worstStore.issues > 0 ? ` Điểm phát sinh cao nhất: <b>${escapeHtmlAttr(worstStore.name)}</b> (${worstStore.issues} đơn · ${worstStore.issueRate.toFixed(1)}%).` : ''}`,
        fix: 'Kích hoạt đối soát nguyên nhân huỷ/trả từ CSKH & khóa tồn kho real-time trước khi xác nhận đơn.'
      });
    }
    if (dupCount + otherErrCount > 0) {
      anomalies.push({
        level: (dupCount + otherErrCount) / Math.max(1, totalSourceRows) > 0.1 ? 'high' : 'medium',
        badge: `${(dupCount + otherErrCount).toLocaleString()} dòng lỗi`,
        title: 'Bất thường chất lượng dữ liệu nguồn (Trùng lặp / Lệch kỳ / Định dạng)',
        detail: `Có <b>${dupCount.toLocaleString()} bản ghi trùng</b>, <b>${leakStats.period.count.toLocaleString()} dòng lệch kỳ</b> và <b>${leakStats.invalid.count.toLocaleString()} dòng lỗi định dạng</b> làm sai lệch nếu tổng hợp thô.`,
        fix: 'Bật quy tắc Data Validation (chống trùng khóa chính, chuẩn hóa YYYY-MM-DD HH:mm) ngay tại POS/ERP.'
      });
    }
    if (outlierRowsCount > 0) {
      anomalies.push({
        level: 'info',
        badge: `${outlierRowsCount} đơn Outlier`,
        title: `Phát hiện giao dịch giá trị đột biến (> ${formatCurrency(outlierUpper)})`,
        detail: `Có <b>${outlierRowsCount} giao dịch</b> vượt ngưỡng IQR trên (chiếm ${(rowRevs.length > 0 ? (outlierRowsCount / rowRevs.length) * 100 : 0).toFixed(1)}% số đơn sạch), làm độ lệch chuẩn đạt <b>${formatCurrency(stdDev)}</b>.`,
        fix: 'Xác minh hợp đồng B2B quy mô lớn và tách riêng phân khúc Key Account khi đặt KPI định kỳ.'
      });
    }
    if (top3Share >= 60 && oppItems.length >= 4) {
      anomalies.push({
        level: 'medium',
        badge: `Tập trung ${top3Share.toFixed(1)}%`,
        title: 'Rủi ro phụ thuộc doanh thu vào Top 3 sản phẩm',
        detail: `3 mặt hàng dẫn đầu chiếm tới <b>${top3Share.toFixed(1)}%</b> tổng doanh thu thuần; nếu đứt gãy nguồn cung nhóm A sẽ ảnh hưởng trực tiếp chỉ tiêu.`,
        fix: 'Duy trì tồn kho an toàn (>= 98%) cho Top 3 SKU và đẩy bán chéo nhóm B bằng gói combo.'
      });
    }
    const weakStores = storeRows.filter(s => s.tierLabel === 'Cần cải thiện');
    if (weakStores.length > 0) {
      anomalies.push({
        level: 'medium',
        badge: `${weakStores.length} cửa hàng`,
        title: 'Chênh lệch hiệu suất giữa các cửa hàng / điểm bán',
        detail: `Ghi nhận <b>${weakStores.length} đơn vị</b> có doanh thu dưới 55% mức trung bình hoặc tỷ lệ lỗi > 5% (thấp nhất: <b>${escapeHtmlAttr(weakStores[weakStores.length - 1].name)}</b> đạt ${formatCurrency(weakStores[weakStores.length - 1].amount)}).`,
        fix: 'Nhân rộng kịch bản bán hàng & kiểm soát tồn kho từ nhóm Top Performer xuống các điểm bán dưới chuẩn.'
      });
    }
    if (anomalies.length === 0) {
      anomalies.push({
        level: 'info',
        badge: 'An Toàn',
        title: 'Không phát hiện điểm nghẽn nghiêm trọng',
        detail: `Dữ liệu đạt độ sạch <b>${cleanRate}%</b>, các chỉ số rủi ro đều nằm trong ngưỡng kiểm soát.`,
        fix: 'Duy trì quy trình đối soát định kỳ trước mỗi kỳ chốt sổ.'
      });
    }

    // VIII. Insight & Action Plan
    const recommendations = [];
    if (top1Sku) {
      recommendations.push({
        priority: 'P1 — Khẩn cấp',
        owner: 'Kinh doanh & Chuỗi cung ứng',
        focus: `Bảo toàn nguồn cung & đẩy mạnh nhóm hàng chủ lực (${top3Share.toFixed(1)}% từ Top 3)`,
        evidence: `${top1Sku.name || top1Sku.sku} dẫn đầu với ${formatCurrency(top1Sku.lt)} (${top1Sku.share.toFixed(1)}%).`,
        kpiTarget: 'Sẵn kho Top 3 >= 98%, tăng doanh thu nhóm B +15%.',
        timeline: 'Tuần 1 – 2'
      });
    }
    if (cancelCount + returnCount > 0) {
      recommendations.push({
        priority: 'P1 — Khẩn cấp',
        owner: 'CSKH & Kho vận',
        focus: `Kéo giảm đơn huỷ (${cancelCount}) và đổi trả (${returnCount}) về dưới ngưỡng trần`,
        evidence: `Tỷ lệ hiện tại ${rateDisplayVal.toFixed(1)}% (thất thoát ${formatCurrency(leakStats.cancelled.amount + leakStats.returned.amount)}).`,
        kpiTarget: 'Tỷ lệ Đổi trả <= 3.5% · Đối soát 100% mã đơn gốc.',
        timeline: 'Ngay trong kỳ'
      });
    }
    if (otherErrCount + dupCount > 0) {
      recommendations.push({
        priority: 'P2 — Trọng tâm',
        owner: 'BI & Hệ thống ERP/POS',
        focus: `Triệt tiêu ${dupCount} trùng lặp, ${leakStats.period.count} lệch kỳ & ${leakStats.invalid.count} lỗi nhập`,
        evidence: `Tỷ lệ dữ liệu sạch hiện đạt ${cleanRate}% (${cleanCount.toLocaleString()}/${totalSourceRows.toLocaleString()} dòng).`,
        kpiTarget: 'Độ đầy đủ dữ liệu >= 99.5% · Trùng lặp = 0%.',
        timeline: 'Tuần 2 – 4'
      });
    }
    if (storeRows.length > 1) {
      const leadStore = storeRows[0];
      const lagStore = storeRows[storeRows.length - 1];
      recommendations.push({
        priority: 'P2 — Tối ưu',
        owner: 'Quản lý Cửa hàng / Vùng',
        focus: `Chuẩn hóa vận hành theo mô hình "${leadStore.name}" để nâng điểm bán "${lagStore.name}"`,
        evidence: `"${leadStore.name}" đạt ${formatCurrency(leadStore.amount)} (${leadStore.share.toFixed(1)}%), gấp ${lagStore.amount > 0 ? (leadStore.amount / lagStore.amount).toFixed(1) : 'nhiều'} lần nhóm cuối.`,
        kpiTarget: 'Nâng doanh thu nhóm dưới chuẩn tối thiểu +15% trong 30 ngày.',
        timeline: '30 ngày'
      });
    }
    if (meanVal > 0) {
      recommendations.push({
        priority: 'P3 — Tăng trưởng',
        owner: 'Marketing & Sales B2B',
        focus: 'Gia tăng giá trị trung bình đơn hàng (AOV) dựa trên phân vị P50–P90',
        evidence: `Mean đạt ${formatCurrency(meanVal)}, Median ${formatCurrency(medianVal)}, P90 đạt ${formatCurrency(p90Val)}.`,
        kpiTarget: `Tăng AOV từ ${formatCurrency(meanVal)} lên ${formatCurrency(Math.round(meanVal * 1.1))} (+10%).`,
        timeline: 'Quý hiện tại'
      });
    }

    const now = new Date();
    const dateStamp = now.toISOString().slice(0, 10).replace(/-/g, '');
    const reportCode = `BC-AI-${dateStamp}-${String(activeOpp.id || 'DATA').replace(/[^A-Z0-9-]/gi, '').slice(-8)}`;
    const sourceName = stats.fileName || uploadedRawFileName || 'Dữ liệu nhập liệu trực tiếp';
    const companyName = (document.getElementById('ctxCompanyName')?.value || '').trim() || activeOpp.customer_name || 'Doanh nghiệp / Dự án B2B';
    const industry = (document.getElementById('ctxIndustry')?.value || '').trim() || 'Dịch vụ B2B, Thương mại & Phân phối';
    const audience = (document.getElementById('ctxAudience')?.value || '').trim() || 'Hội đồng Quản trị & Giám đốc Tài chính (CFO)';
    const goals = (document.getElementById('ctxGoals')?.value || '').trim() ||
      'Chuẩn hóa dữ liệu giao dịch, rà soát các bản ghi trùng lặp / sai lệch kỳ hoặc trạng thái thanh toán, đánh giá biên lợi nhuận gộp và mức độ hoàn thành chỉ tiêu.';
    const authorName = (typeof currentUser !== 'undefined' && currentUser && (currentUser.full_name || currentUser.name || currentUser.email)) || 'Lê Yến Như';
    const todayVi = now.toLocaleDateString('vi-VN');

    const insightBullets = [
      `Đã bóc tách <b>${dupCount.toLocaleString()} dòng trùng lặp</b>, khấu trừ <b>${cancelCount.toLocaleString()} đơn huỷ</b> và tách riêng <b>${returnCount.toLocaleString()} giao dịch đổi trả</b>${otherErrCount > 0 ? ` (cùng <b>${otherErrCount.toLocaleString()} dòng lệch kỳ/lỗi định dạng</b>)` : ''}.`,
      `Độ tin cậy dữ liệu đạt <b>${cleanRate}%</b> (${cleanCount.toLocaleString()}/${totalSourceRows.toLocaleString()} dòng sạch). Doanh thu thuần ghi nhận <b>${formatCurrency(totalAmt)}</b> với Mean <b>${formatCurrency(meanVal)}</b> &amp; Median <b>${formatCurrency(medianVal)}</b>.`,
      top1Sku
        ? `Chốt giao KPI dựa trên nhóm chủ lực: <b>${escapeHtmlAttr(top1Sku.name || top1Sku.sku)}</b> dẫn đầu (${top1Sku.share.toFixed(1)}%), Top 3 chiếm <b>${top3Share.toFixed(1)}%</b> doanh thu.`
        : 'Khóa đồng bộ tồn kho real-time để triệt tiêu đơn huỷ ảo.'
    ];
    const actionBullets = [
      `<b>CSKH &amp; Kho:</b> ${isOverReturnCap ? `Giảm đổi trả từ <b>${rateDisplayVal.toFixed(1)}%</b> xuống &le; 3.5%` : 'Duy trì tỷ lệ đổi trả &le; 3.5%'}, đối soát 100% mã giao dịch gốc.`,
      `<b>BI &amp; Hệ thống:</b> Bật Data Validation tại nguồn, giữ độ đầy đủ &ge; 99.5% và trùng lặp = 0%.`,
      regionRows.length > 0
        ? `<b>Khu vực &amp; Cửa hàng:</b> Tập trung vùng dẫn đầu <b>${escapeHtmlAttr(regionRows[0].name)}</b> (${regionRows[0].share.toFixed(1)}%), nâng nhóm dưới chuẩn tối thiểu +15%.`
        : `<b>Kinh doanh &amp; Mục tiêu:</b> Tối ưu AOV từ <b>${formatCurrency(meanVal)}</b> lên <b>${formatCurrency(Math.round(meanVal * 1.1))}</b> (+10%).`
    ];
    const strategicConclusion = `Từ <b>${totalSourceRows.toLocaleString()} dòng thô</b>, hệ thống đã tinh lọc còn <b>${cleanCount.toLocaleString()} giao dịch sạch (${cleanRate}%)</b> tạo ra <b>${formatCurrency(totalAmt)} doanh thu thuần</b> và <b>${formatCurrency(grossProfit)} lợi nhuận gộp</b>. ${regionRows.length > 0 ? `Khu vực dẫn đầu là <b>${escapeHtmlAttr(regionRows[0].name)}</b> (${regionRows[0].share.toFixed(1)}%); ` : ''}${storeRows.length > 0 ? `cửa hàng/đơn vị top 1 là <b>${escapeHtmlAttr(storeRows[0].name)}</b> (${formatCurrency(storeRows[0].amount)}). ` : ''}Trọng tâm hành động là thực thi ngay các gói giải pháp <b>P1 &amp; P2</b> ở bảng dưới để bảo vệ biên lợi nhuận và chuẩn hóa dữ liệu đầu nguồn.`;

    const reportModel = {
      oppItems,
      cleanCount,
      totalSourceRows,
      cleanRate,
      dupCount,
      cancelCount,
      returnCount,
      otherErrCount,
      totalErrors,
      totalLeakAmount,
      totalAmt,
      grossProfit,
      profitLabelNote,
      targetAchieveNote,
      rateBadgeLabel,
      rateDisplayVal,
      isOverReturnCap,
      insightBullets,
      actionBullets,
      leakStats,
      statMetrics,
      distBuckets,
      distNarrative,
      categoryRows,
      top10Skus,
      top3Share,
      totalQtyAll,
      regionColLabel: regionColIdx >= 0 ? headers[regionColIdx] : '',
      regionRows,
      timeSummaryText,
      storeColLabel: fallbackStoreColIdx >= 0 ? headers[fallbackStoreColIdx] : '',
      hasRegionForStore: regionColIdx >= 0,
      storeRows,
      anomalies,
      strategicConclusion,
      recommendations,
      reportCode,
      sourceName,
      companyName,
      industry,
      audience,
      goals,
      authorName,
      todayVi
    };

    window.__step4ReportModel = reportModel;

    [
      ['step4ReportEmptyBox', 'step4ReportSheet', 'step4ReportMetaBadge', 'rep'],
      ['step4SyncedReportEmptyBox', 'step4SyncedReportSheet', 'step4SyncedReportMetaBadge', 's4rep']
    ].forEach(([emptyId, sheetId, badgeId, prefix]) => {
      const emptyBox = document.getElementById(emptyId);
      const sheetEl = document.getElementById(sheetId);
      const badgeEl = document.getElementById(badgeId);
      if (!sheetEl) return;
      if (emptyBox) emptyBox.style.display = 'none';
      sheetEl.style.display = 'flex';
      sheetEl.innerHTML = buildStep4Executive8SectionHtml(reportModel, prefix);
      if (typeof applyStep4ReportEditableState === 'function') {
        applyStep4ReportEditableState(sheetEl, Boolean(window.__step4ReportEditMode));
      }
      if (badgeEl) {
        badgeEl.className = 'badge-tag eligible';
        badgeEl.textContent = `${reportCode} · Đủ 8 Mục (I–VIII)`;
      }
    });

    window.__step4ReportPlainText = [
      `BÁO CÁO QUẢN TRỊ & ĐỐI SOÁT DỮ LIỆU BI (${reportCode})`,
      `Doanh nghiệp / Dự án: ${companyName} | Ngành nghề: ${industry} | Đối tượng: ${audience}`,
      `Người lập: ${authorName} | Ngày: ${todayVi} | Tệp nguồn: ${sourceName}`,
      `Mục tiêu: ${goals}`,
      `I. KPI: Sạch ${cleanCount}/${totalSourceRows} (${cleanRate}%) | Doanh thu thuần ${formatCurrency(totalAmt)} (${targetAchieveNote}) | Lợi nhuận gộp ${formatCurrency(grossProfit)} (${profitLabelNote}) | ${rateBadgeLabel}: ${rateDisplayVal.toFixed(1)}%.`,
      `II. KIỂM TOÁN: Trùng ${dupCount}, Huỷ ${cancelCount}, Đổi trả ${returnCount}, Lệch kỳ ${leakStats.period.count}, Lỗi ${leakStats.invalid.count} (Thất thoát ${formatCurrency(totalLeakAmount)}).`,
      `III. PHÂN PHỐI: Min ${formatCurrency(minVal)} | Q1 ${formatCurrency(q1Val)} | Median ${formatCurrency(medianVal)} | Mean ${formatCurrency(meanVal)} | Q3 ${formatCurrency(q3Val)} | P90 ${formatCurrency(p90Val)} | Max ${formatCurrency(maxVal)} | Outlier > ${formatCurrency(outlierUpper)} (${outlierRowsCount} đơn).`,
      `IV. SẢN PHẨM: ${top10Skus.slice(0, 5).map(x => `#${x.rank} ${x.name || x.sku}: ${formatCurrency(x.lt)} (${x.share.toFixed(1)}%)`).join('; ')}`,
      `V. KHU VỰC: ${regionRows.map(r => `${r.name}: ${formatCurrency(r.amount)} (${r.share.toFixed(1)}%)`).join(' | ') || 'Không có cột khu vực'}`,
      `VI. CỬA HÀNG (${storeRows.length}): ${storeRows.slice(0, 5).map((s, i) => `#${i + 1} ${s.name}: ${formatCurrency(s.amount)}`).join('; ') || 'Không có cột cửa hàng'}`,
      `VII. CẢNH BÁO: ${anomalies.map(a => a.title).join(' | ')}`,
      `VIII. ACTION PLAN: ${recommendations.map(r => `[${r.priority}] ${r.focus} -> ${r.kpiTarget}`).join(' | ')}`
    ].join('\n');
    updateStep4PipelineSyncStrip(activeOpp);
    if (typeof renderStep4PublishHub === 'function') {
      renderStep4PublishHub(activeOpp);
    }
    if (typeof syncMainDashboardWithLiveSession === 'function') {
      syncMainDashboardWithLiveSession(activeOpp);
    }
  } catch (err) {
    console.error('Lỗi renderStep4AgentReport:', err);
  }
}

async function copyStep4AgentReport() {
  if (!window.__step4ReportPlainText) {
    showStepTransitionToast('Chưa có dữ liệu báo cáo để sao chép.', 'warning', 2200);
    return;
  }
  const noteVal = (document.getElementById('repUserNote')?.value || document.getElementById('s4repUserNote')?.value || window.__step4ReportUserNoteValue || '').trim();
  const fullText = noteVal ? `${window.__step4ReportPlainText}\nGHI CHÚ BỔ SUNG: ${noteVal}` : window.__step4ReportPlainText;
  try {
    await navigator.clipboard.writeText(fullText);
    showStepTransitionToast('Đã sao chép nội dung báo cáo quản trị vào clipboard!', 'success', 2400);
  } catch (e) {
    const ta = document.createElement('textarea');
    ta.value = fullText;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    document.body.removeChild(ta);
    showStepTransitionToast('Đã sao chép nội dung báo cáo quản trị!', 'success', 2400);
  }
}

function buildStep4PrintableHtml() {
  let sheetEl = document.getElementById('step4ReportSheet');
  if (!sheetEl || sheetEl.style.display === 'none') {
    const synced = document.getElementById('step4SyncedReportSheet');
    if (synced && synced.style.display !== 'none') sheetEl = synced;
  }
  if ((!sheetEl || sheetEl.style.display === 'none') && hasActiveStep1Session() && currentProcessingOpp && typeof renderStep4AgentReport === 'function') {
    renderStep4AgentReport(currentProcessingOpp);
    sheetEl = document.getElementById('step4ReportSheet');
  }
  if (!sheetEl || sheetEl.style.display === 'none') return '';
  const clone = sheetEl.cloneNode(true);
  if (typeof clone.querySelectorAll === 'function') {
    clone.querySelectorAll('[contenteditable]').forEach(el => el.removeAttribute('contenteditable'));
    clone.querySelectorAll('.step4-editable-el').forEach(el => el.classList.remove('step4-editable-el'));
  }
  const noteTa = clone.querySelector('#repUserNote, #s4repUserNote');
  const noteVal = (document.getElementById('repUserNote')?.value || document.getElementById('s4repUserNote')?.value || window.__step4ReportUserNoteValue || '').trim();
  if (noteTa && noteTa.parentElement) {
    const p = document.createElement('div');
    p.style.cssText = 'margin-top:6px; font-size:12.5px; color:#1e293b; white-space:pre-wrap;';
    p.textContent = noteVal || '(Không có ghi chú bổ sung)';
    noteTa.parentElement.replaceChild(p, noteTa);
  }

  let chartsImgHtml = '';
  if (window.__step4Charts) {
    const chartEntries = [
      ['step4ChartTopSku', 'Biểu đồ 1: Top Sản Phẩm & Pareto'],
      ['step4ChartDimension', 'Biểu đồ 2: Phân Bổ Theo Chiều Dữ Liệu'],
      ['step4ChartTimeTrend', 'Biểu đồ 3: Xu Hướng Thời Gian'],
      ['step4ChartDataQuality', 'Biểu đồ 4: Cơ Cấu Chất Lượng Dữ Liệu']
    ];
    const imgs = chartEntries.map(([id, title]) => {
      const ch = window.__step4Charts[id];
      if (!ch || typeof ch.toBase64Image !== 'function') return '';
      return `<div style="border:1px solid #fce7f3; border-radius:10px; padding:10px; background:#fff;">
        <div style="font-size:12px; font-weight:700; margin-bottom:6px; color:#0f172a;">${escapeHtmlAttr(title)}</div>
        <img src="${ch.toBase64Image()}" style="width:100%; height:auto; display:block;" />
      </div>`;
    }).filter(Boolean);
    if (imgs.length > 0) {
      chartsImgHtml = `<div style="margin-top:16px; page-break-before:auto;">
        <div style="font-size:13.5px; font-weight:800; color:#be123c; border-left:3px solid #f43f5e; padding-left:10px; margin-bottom:10px;">Phụ Lục Biểu Đồ Trực Quan (Bước 4)</div>
        <div style="display:grid; grid-template-columns:repeat(2,1fr); gap:12px;">${imgs.join('')}</div>
      </div>`;
    }
  }

  return `<!DOCTYPE html><html lang="vi"><head><meta charset="UTF-8"><title>Bản Báo Cáo Quản Trị Tổng Hợp</title>
  <style>
    body{font-family:'Plus Jakarta Sans',Arial,sans-serif;background:#fff1f5;color:#1e293b;margin:0;padding:24px;}
    .page{max-width:980px;margin:0 auto;background:#fff;padding:26px;border:1px solid #fbcfe8;border-radius:16px;display:flex;flex-direction:column;gap:16px;}
    .step4-bi-meta-card{background:#fff;border:1px solid #fce7f3;border-radius:12px;padding:16px 18px;}
    .step4-bi-meta-heading{font-size:12.5px;font-weight:800;color:#e11d48;text-transform:uppercase;margin-bottom:10px;}
    .step4-bi-meta-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:6px 20px;font-size:12px;line-height:1.5;color:#334155;}
    .step4-bi-meta-goal{margin-top:6px;font-size:12px;line-height:1.55;color:#334155;}
    .step4-toc-bar{display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:10px 14px;background:#fff5f7;border:1px solid #fbcfe8;border-radius:10px;}
    .step4-toc-label{font-size:11px;font-weight:800;color:#475569;}
    .step4-toc-pill{background:#fff;border:1px solid #fbcfe8;border-radius:8px;padding:4px 10px;font-size:11px;font-weight:700;color:#1e293b;}
    .step4-bi-kpi-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:12px;}
    .step4-bi-kpi-card{background:#fff;border:1px solid #fce7f3;border-radius:12px;padding:12px 14px;}
    .step4-bi-kpi-label{font-size:11.5px;font-weight:600;color:#64748b;}
    .step4-bi-kpi-val{font-size:21px;font-weight:800;margin:4px 0 2px;}
    .step4-bi-kpi-val.is-green{color:#059669;}.step4-bi-kpi-val.is-blue{color:#2563eb;}.step4-bi-kpi-val.is-rose{color:#e11d48;}
    .step4-bi-kpi-sub{font-size:11px;color:#64748b;}.step4-bi-kpi-sub.is-blue{color:#2563eb;font-weight:700;}
    .step4-bi-two-col{display:grid;grid-template-columns:repeat(2,1fr);gap:12px;}
    .step4-bi-box{background:#fff;border:1px solid #fce7f3;border-radius:12px;padding:14px 16px;}
    .step4-bi-box-title{font-size:13px;font-weight:800;color:#1e293b;margin-bottom:8px;display:flex;gap:6px;align-items:center;}
    .step4-bi-list{margin:0;padding-left:16px;font-size:12px;line-height:1.55;color:#334155;}
    .step4-bi-list li{margin-bottom:5px;}
    .step4-report-section{background:#fff;border:1px solid #fce7f3;border-radius:12px;padding:14px 16px;display:flex;flex-direction:column;gap:10px;}
    .step4-report-sec-title{font-size:13px;font-weight:800;color:#be123c;border-left:3px solid #f43f5e;padding-left:10px;display:flex;justify-content:space-between;}
    .step4-stat-grid{display:grid;grid-template-columns:repeat(5,1fr);gap:8px;}
    .step4-stat-chip{background:#fff9fb;border:1px solid #fce7f3;border-radius:8px;padding:8px 10px;}
    .step4-stat-chip-label{font-size:10px;font-weight:700;color:#64748b;text-transform:uppercase;}
    .step4-stat-chip-val{font-size:13px;font-weight:800;color:#0f172a;margin-top:2px;}
    .step4-dist-bar-track{width:100%;height:6px;background:#fce7f3;border-radius:999px;overflow:hidden;display:inline-block;}
    .step4-dist-bar-fill{height:100%;background:#f43f5e;}
    .step4-alert-list{display:flex;flex-direction:column;gap:8px;}
    .step4-alert-item{border:1px solid #fce7f3;border-radius:8px;padding:10px 12px;font-size:11.5px;background:#fff9fb;}
    .step4-alert-item.level-high{background:#fff1f2;border-left:4px solid #e11d48;}
    .step4-alert-item.level-medium{background:#fffbeb;border-left:4px solid #d97706;}
    .step4-alert-item.level-info{background:#f0f9ff;border-left:4px solid #0284c7;}
    .step4-alert-head{display:flex;justify-content:space-between;font-weight:800;margin-bottom:3px;}
    .step4-report-narrative{background:#fff9fb;border:1px solid #fce7f3;border-radius:8px;padding:10px 12px;font-size:12px;line-height:1.6;}
    .step4-report-table{width:100%;border-collapse:collapse;font-size:11.5px;}
    .step4-report-table th,.step4-report-table td{border:1px solid #fce7f3;padding:7px 9px;text-align:left;}
    .step4-report-table th{background:#fff1f5;color:#9f1239;}
    .step4-report-note-box{background:#fffbeb;border:1px dashed #f59e0b;border-radius:8px;padding:10px 12px;}
    .step4-report-footer{display:flex;justify-content:space-between;font-size:11px;color:#64748b;border-top:1px dashed #fbcfe8;padding-top:10px;}
    .badge-tag{display:inline-block;padding:2px 8px;border-radius:999px;font-size:10.5px;font-weight:700;background:#ffe4e6;color:#be123c;}
    @media print{body{background:#fff;padding:0;}.page{border:none;box-shadow:none;}.step4-toc-bar{display:none;}}
  </style></head><body><div class="page">${clone.innerHTML}${chartsImgHtml}</div></body></html>`;
}

function downloadStep4AgentReportWord() {
  const html = buildStep4PrintableHtml();
  if (!html) {
    showStepTransitionToast('Chưa có dữ liệu báo cáo để xuất Word.', 'warning', 2200);
    return;
  }
  const blob = new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Bao_Cao_Quan_Tri_AI_Agent_${new Date().toISOString().slice(0, 10)}.doc`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showStepTransitionToast('Đã xuất file Word (.doc) đồng bộ với báo cáo trên web!', 'success', 2400);
}

function downloadStep4AgentReportHtml() {
  const html = buildStep4PrintableHtml();
  if (!html) {
    showStepTransitionToast('Chưa có dữ liệu báo cáo để tải xuống.', 'warning', 2200);
    return;
  }
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `Bao_Cao_AI_Agent_${new Date().toISOString().slice(0, 10)}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  showStepTransitionToast('Đã tải xuống trang báo cáo HTML hoàn chỉnh!', 'success', 2400);
}

function printStep4AgentReport() {
  const html = buildStep4PrintableHtml();
  if (!html) {
    showStepTransitionToast('Chưa có dữ liệu báo cáo để in.', 'warning', 2200);
    return;
  }
  const win = window.open('', '_blank', 'width=1024,height=760');
  if (!win) {
    showStepTransitionToast('Trình duyệt đang chặn cửa sổ bật lên. Vui lòng cho phép popup hoặc dùng nút Tải Báo Cáo (.html).', 'warning', 3200);
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => { win.print(); }, 250);
}



// ============================================================================
// CHẾ ĐỘ CHỈNH SỬA TRỰC TIẾP BÁO CÁO TRÊN WEB (INLINE WYSIWYG + ĐỒNG BỘ XUẤT)
// ============================================================================
window.__step4ReportEditMode = false;
window.__step4ReportHasCustomEdits = false;

const STEP4_REPORT_EDITABLE_SELECTORS = [
  '.step4-bi-meta-heading',
  '.step4-bi-meta-grid > div',
  '.step4-bi-meta-goal',
  '.step4-report-sec-title span:first-child',
  '.step4-bi-kpi-label',
  '.step4-bi-kpi-val',
  '.step4-bi-kpi-sub',
  '.step4-bi-box-title',
  '.step4-bi-list li',
  '.step4-stat-chip-val',
  '.step4-report-narrative',
  '.step4-alert-head span:first-child',
  '.step4-alert-item > div:not(.step4-alert-head)',
  '.step4-report-table td',
  '.step4-report-table th',
  '.step4-report-footer span'
].join(', ');

function updateStep4ReportEditUiState() {
  const isEditing = Boolean(window.__step4ReportEditMode);
  const hasEdits = Boolean(window.__step4ReportHasCustomEdits);
  ['s4', 'rep'].forEach(sfx => {
    const btn = document.getElementById(`btnToggleReportEdit_${sfx}`);
    const resetBtn = document.getElementById(`btnResetReportEdits_${sfx}`);
    const banner = document.getElementById(`step4ReportEditBanner_${sfx}`);
    if (btn) {
      btn.classList.toggle('is-active', isEditing);
      btn.innerHTML = isEditing ? '<span>Lưu &amp; Khóa Sửa</span>' : '<span>Chỉnh Sửa Trực Tiếp</span>';
    }
    if (resetBtn) {
      resetBtn.style.display = (isEditing || hasEdits) ? 'inline-flex' : 'none';
    }
    if (banner) {
      banner.style.display = isEditing ? 'flex' : 'none';
    }
  });
}

function mirrorEditedStep4ReportSheet(sourceSheet) {
  if (!sourceSheet) return;
  window.__step4ReportHasCustomEdits = true;
  const isSyncedSheet = sourceSheet.id === 'step4SyncedReportSheet';
  const targetId = isSyncedSheet ? 'step4ReportSheet' : 'step4SyncedReportSheet';
  const targetSheet = document.getElementById(targetId);

  if (targetSheet && targetSheet.style.display !== 'none') {
    let html = sourceSheet.innerHTML;
    if (isSyncedSheet) {
      html = html.replace(/s4rep_sec_/g, 'rep_sec_').replace(/id="s4repUserNote"/g, 'id="repUserNote"');
    } else {
      html = html.replace(/rep_sec_/g, 's4rep_sec_').replace(/id="repUserNote"/g, 'id="s4repUserNote"');
    }
    targetSheet.innerHTML = html;
    applyStep4ReportEditableState(targetSheet, Boolean(window.__step4ReportEditMode));
  }

  const plain = (sourceSheet.innerText || sourceSheet.textContent || '').trim();
  if (plain) {
    window.__step4ReportPlainText = plain;
  }
  updateStep4ReportEditUiState();
}

function applyStep4ReportEditableState(sheetEl, enabled) {
  if (!sheetEl) return;
  sheetEl.classList.toggle('is-editing-report', Boolean(enabled));
  if (typeof sheetEl.querySelectorAll === 'function') {
    const targets = sheetEl.querySelectorAll(STEP4_REPORT_EDITABLE_SELECTORS);
    targets.forEach(el => {
      if (enabled) {
        el.setAttribute('contenteditable', 'true');
        el.setAttribute('spellcheck', 'false');
        el.classList.add('step4-editable-el');
      } else {
        el.removeAttribute('contenteditable');
        el.classList.remove('step4-editable-el');
      }
    });
  }
  if (!sheetEl.__inlineEditBound && typeof sheetEl.addEventListener === 'function') {
    sheetEl.__inlineEditBound = true;
    sheetEl.addEventListener('blur', (ev) => {
      if (!window.__step4ReportEditMode) return;
      if (ev && ev.target && ev.target.classList && ev.target.classList.contains('step4-editable-el')) {
        mirrorEditedStep4ReportSheet(sheetEl);
      }
    }, true);
  }
}

function toggleStep4ReportEditMode(forceState) {
  const sheetRep = document.getElementById('step4ReportSheet');
  const sheetS4 = document.getElementById('step4SyncedReportSheet');
  const hasVisibleReport = Boolean(
    (sheetRep && sheetRep.style.display !== 'none' && sheetRep.innerHTML.trim().length > 0) ||
    (sheetS4 && sheetS4.style.display !== 'none' && sheetS4.innerHTML.trim().length > 0)
  );
  if (!hasVisibleReport) {
    showStepTransitionToast('Chưa có báo cáo để chỉnh sửa. Vui lòng đồng bộ Bước 1–4 trước.', 'warning', 2400);
    return false;
  }

  const nextState = typeof forceState === 'boolean' ? forceState : !window.__step4ReportEditMode;
  if (!nextState && window.__step4ReportEditMode) {
    // Lưu và đồng bộ lần cuối trước khi khóa
    const activeSheet = (sheetRep && sheetRep.style.display !== 'none') ? sheetRep : sheetS4;
    if (activeSheet && window.__step4ReportHasCustomEdits) {
      mirrorEditedStep4ReportSheet(activeSheet);
    }
  }

  window.__step4ReportEditMode = nextState;
  applyStep4ReportEditableState(sheetRep, nextState);
  applyStep4ReportEditableState(sheetS4, nextState);
  updateStep4ReportEditUiState();

  showStepTransitionToast(
    nextState
      ? 'Đã bật Chỉnh Sửa Trực Tiếp! Bấm vào bất kỳ chữ, số hoặc ô bảng nào để sửa.'
      : 'Đã lưu nội dung chỉnh sửa báo cáo (đồng bộ sẵn cho Word / PDF / HTML)!',
    'success',
    2600
  );
  return nextState;
}

function resetStep4ReportEdits() {
  window.__step4ReportEditMode = false;
  window.__step4ReportHasCustomEdits = false;
  updateStep4ReportEditUiState();
  if (typeof renderStep4AgentReport === 'function') {
    renderStep4AgentReport(currentProcessingOpp);
  }
  showStepTransitionToast('Đã khôi phục báo cáo gốc đồng bộ từ dữ liệu Bước 1–4!', 'info', 2400);
}
