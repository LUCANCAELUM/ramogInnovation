export function initKitTelemetry({
  chartMount,
  tooltipEl,
  statusEl,
  toggleBtn,
  resetBtn,
  channelButtons,
  readoutEls
}) {
  const d3 = window.d3;
  if (!d3 || !chartMount) return null;

  const MAX_POINTS = 36;
  const STEP_MS = 1000;

  let activeChannel = 'all'; // 'all' | 'absorbance' | 'temperature' | 'impedance'
  let isStreaming = true;
  let tickPhase = 0;
  let timerId = null;

  // Generate realistic initial 36-second sensor buffer
  function nextSample(ts, phase) {
    const spike = Math.exp(-Math.pow(((phase % 18) - 9) / 2.8, 2)) * 0.42;
    const absorbance = Number(
      (0.52 + spike + Math.sin(phase * 0.45) * 0.06 + (Math.random() - 0.5) * 0.024).toFixed(3)
    );
    const temperature = Number(
      (37.0 + Math.sin(phase * 0.25) * 0.025 + (Math.random() - 0.5) * 0.012).toFixed(2)
    );
    const impedance = Number(
      (14.5 + Math.cos(phase * 0.35) * 0.48 + (Math.random() - 0.5) * 0.14).toFixed(2)
    );
    return {
      time: new Date(ts),
      absorbance,
      temperature,
      impedance
    };
  }

  let data = [];
  function seedBuffer() {
    data = [];
    tickPhase = 0;
    const now = Date.now();
    for (let i = MAX_POINTS - 1; i >= 0; i--) {
      data.push(nextSample(now - i * STEP_MS, tickPhase++));
    }
  }
  seedBuffer();

  // Build SVG structure once
  const margin = { top: 18, right: 54, bottom: 28, left: 52 };
  const svg = d3
    .select(chartMount)
    .append('svg')
    .attr('class', 'telemetry-svg')
    .attr('role', 'img')
    .attr('aria-label', 'Real-time Biomedical Innovation Kit sensor telemetry chart');

  const defs = svg.append('defs');

  const absGrad = defs
    .append('linearGradient')
    .attr('id', 'telemetryAbsGrad')
    .attr('x1', '0%')
    .attr('y1', '0%')
    .attr('x2', '0%')
    .attr('y2', '100%');
  absGrad.append('stop').attr('offset', '0%').attr('stop-color', '#06b6d4').attr('stop-opacity', 0.28);
  absGrad.append('stop').attr('offset', '100%').attr('stop-color', '#06b6d4').attr('stop-opacity', 0.0);

  const impGrad = defs
    .append('linearGradient')
    .attr('id', 'telemetryImpGrad')
    .attr('x1', '0%')
    .attr('y1', '0%')
    .attr('x2', '0%')
    .attr('y2', '100%');
  impGrad.append('stop').attr('offset', '0%').attr('stop-color', '#f59e0b').attr('stop-opacity', 0.2);
  impGrad.append('stop').attr('offset', '100%').attr('stop-color', '#f59e0b').attr('stop-opacity', 0.0);

  const rootG = svg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);
  const gridG = rootG.append('g').attr('class', 'telemetry-grid');
  const xAxisG = rootG.append('g').attr('class', 'telemetry-axis');
  const yLeftAxisG = rootG.append('g').attr('class', 'telemetry-axis');
  const yRightAxisG = rootG.append('g').attr('class', 'telemetry-axis telemetry-axis-right');

  const absAreaPath = rootG.append('path').attr('class', 'telemetry-area-abs');
  const impAreaPath = rootG.append('path').attr('class', 'telemetry-area-imp');

  const absLinePath = rootG
    .append('path')
    .attr('fill', 'none')
    .attr('stroke', '#06b6d4')
    .attr('stroke-width', 2.25);

  const tempLinePath = rootG
    .append('path')
    .attr('fill', 'none')
    .attr('stroke', '#10b981')
    .attr('stroke-width', 2)
    .attr('stroke-dasharray', '5 4');

  const impLinePath = rootG
    .append('path')
    .attr('fill', 'none')
    .attr('stroke', '#f59e0b')
    .attr('stroke-width', 1.85);

  // Interactive Crosshair
  const crosshairG = rootG.append('g').style('display', 'none');
  const crosshairLine = crosshairG
    .append('line')
    .attr('stroke', '#475569')
    .attr('stroke-width', 1)
    .attr('stroke-dasharray', '3 3');

  const dotAbs = crosshairG.append('circle').attr('r', 4.5).attr('fill', '#06b6d4').attr('stroke', '#060911').attr('stroke-width', 1.5);
  const dotTemp = crosshairG.append('circle').attr('r', 4.5).attr('fill', '#10b981').attr('stroke', '#060911').attr('stroke-width', 1.5);
  const dotImp = crosshairG.append('circle').attr('r', 4.5).attr('fill', '#f59e0b').attr('stroke', '#060911').attr('stroke-width', 1.5);

  const overlayRect = rootG
    .append('rect')
    .attr('fill', 'transparent')
    .style('cursor', 'crosshair');

  const bisectTime = d3.bisector((d) => d.time).left;
  const timeFmt = d3.timeFormat('%H:%M:%S');

  let currentScales = null;

  function updateReadouts() {
    const latest = data[data.length - 1];
    if (!latest || !readoutEls) return;
    if (readoutEls.absorbance) readoutEls.absorbance.textContent = latest.absorbance.toFixed(3);
    if (readoutEls.temperature) readoutEls.temperature.textContent = latest.temperature.toFixed(2);
    if (readoutEls.impedance) readoutEls.impedance.textContent = latest.impedance.toFixed(2);
  }

  function render() {
    const totalW = chartMount.clientWidth || 720;
    const totalH = chartMount.clientHeight || 260;
    const width = Math.max(240, totalW - margin.left - margin.right);
    const height = Math.max(140, totalH - margin.top - margin.bottom);

    svg.attr('width', totalW).attr('height', totalH).attr('viewBox', `0 0 ${totalW} ${totalH}`);
    overlayRect.attr('width', width).attr('height', height);
    crosshairLine.attr('y1', 0).attr('y2', height);

    const xScale = d3
      .scaleTime()
      .domain(d3.extent(data, (d) => d.time))
      .range([0, width]);

    const yLeftScale = d3.scaleLinear().domain([0.1, 1.25]).range([height, 0]);
    const yRightScale = d3.scaleLinear().domain([36.88, 37.12]).range([height, 0]);
    const yImpScale = d3.scaleLinear().domain([13.5, 15.8]).range([height, 0]);

    currentScales = { xScale, yLeftScale, yRightScale, yImpScale, width, height };

    // Recharts-style dashed horizontal grid
    const gridAxis = d3.axisLeft(yLeftScale).ticks(5).tickSize(-width).tickFormat('');
    gridG.call(gridAxis);
    gridG.select('.domain').remove();
    gridG
      .selectAll('line')
      .attr('stroke', '#1d283d')
      .attr('stroke-dasharray', '3 3');

    const tickCount = totalW < 520 ? 4 : 6;
    xAxisG
      .attr('transform', `translate(0,${height})`)
      .call(d3.axisBottom(xScale).ticks(tickCount).tickFormat(timeFmt));

    yLeftAxisG.call(d3.axisLeft(yLeftScale).ticks(5).tickFormat((d) => `${d.toFixed(2)}`));
    yRightAxisG
      .attr('transform', `translate(${width},0)`)
      .call(d3.axisRight(yRightScale).ticks(4).tickFormat((d) => `${d.toFixed(2)}°`));

    svg.selectAll('.telemetry-axis path, .telemetry-axis line').attr('stroke', '#2b3b59');
    svg
      .selectAll('.telemetry-axis text')
      .attr('fill', '#94a3b8')
      .style('font-family', 'var(--font-mono)')
      .style('font-size', '11px');

    const absArea = d3
      .area()
      .x((d) => xScale(d.time))
      .y0(height)
      .y1((d) => yLeftScale(d.absorbance))
      .curve(d3.curveMonotoneX);

    const impArea = d3
      .area()
      .x((d) => xScale(d.time))
      .y0(height)
      .y1((d) => yImpScale(d.impedance))
      .curve(d3.curveMonotoneX);

    const absLine = d3
      .line()
      .x((d) => xScale(d.time))
      .y((d) => yLeftScale(d.absorbance))
      .curve(d3.curveMonotoneX);

    const tempLine = d3
      .line()
      .x((d) => xScale(d.time))
      .y((d) => yRightScale(d.temperature))
      .curve(d3.curveMonotoneX);

    const impLine = d3
      .line()
      .x((d) => xScale(d.time))
      .y((d) => yImpScale(d.impedance))
      .curve(d3.curveMonotoneX);

    const showAbs = activeChannel === 'all' || activeChannel === 'absorbance';
    const showTemp = activeChannel === 'all' || activeChannel === 'temperature';
    const showImp = activeChannel === 'all' || activeChannel === 'impedance';

    absAreaPath.datum(data).attr('d', absArea).attr('fill', 'url(#telemetryAbsGrad)').style('display', showAbs ? null : 'none');
    absLinePath.datum(data).attr('d', absLine).style('display', showAbs ? null : 'none');

    tempLinePath.datum(data).attr('d', tempLine).style('display', showTemp ? null : 'none');

    impAreaPath.datum(data).attr('d', impArea).attr('fill', 'url(#telemetryImpGrad)').style('display', showImp ? null : 'none');
    impLinePath.datum(data).attr('d', impLine).style('display', showImp ? null : 'none');

    updateReadouts();
  }

  // Hover inspection handler
  function handlePointerMove(event) {
    if (!currentScales || data.length === 0) return;
    const [mx] = d3.pointer(event, overlayRect.node());
    const x0 = currentScales.xScale.invert(mx);
    const idx = Math.min(data.length - 1, Math.max(0, bisectTime(data, x0, 1)));
    const d0 = data[idx - 1];
    const d1 = data[idx];
    const d = !d0 ? d1 : x0 - d0.time > d1.time - x0 ? d1 : d0;
    if (!d) return;

    const px = currentScales.xScale(d.time);
    crosshairG.style('display', null);
    crosshairLine.attr('x1', px).attr('x2', px);

    const showAbs = activeChannel === 'all' || activeChannel === 'absorbance';
    const showTemp = activeChannel === 'all' || activeChannel === 'temperature';
    const showImp = activeChannel === 'all' || activeChannel === 'impedance';

    dotAbs.style('display', showAbs ? null : 'none').attr('cx', px).attr('cy', currentScales.yLeftScale(d.absorbance));
    dotTemp.style('display', showTemp ? null : 'none').attr('cx', px).attr('cy', currentScales.yRightScale(d.temperature));
    dotImp.style('display', showImp ? null : 'none').attr('cx', px).attr('cy', currentScales.yImpScale(d.impedance));

    if (tooltipEl) {
      tooltipEl.hidden = false;
      tooltipEl.innerHTML = `
        <div class="tt-time">${timeFmt(d.time)}</div>
        <div class="tt-row"><span class="tt-k abs">Absorbance</span><span class="tt-v">${d.absorbance.toFixed(3)} AU</span></div>
        <div class="tt-row"><span class="tt-k temp">Chamber Temp</span><span class="tt-v">${d.temperature.toFixed(2)} °C</span></div>
        <div class="tt-row"><span class="tt-k imp">Impedance</span><span class="tt-v">${d.impedance.toFixed(2)} kΩ</span></div>
      `;
      const leftPos = Math.min(Math.max(12, px + margin.left + 14), (chartMount.clientWidth || 720) - 188);
      tooltipEl.style.left = `${leftPos}px`;
      tooltipEl.style.top = '16px';
    }
  }

  function handlePointerLeave() {
    crosshairG.style('display', 'none');
    if (tooltipEl) tooltipEl.hidden = true;
  }

  overlayRect.on('pointermove', handlePointerMove).on('pointerleave', handlePointerLeave);

  function pushSample() {
    if (!isStreaming) return;
    const sample = nextSample(Date.now(), tickPhase++);
    data.push(sample);
    if (data.length > MAX_POINTS) data.shift();
    render();
  }

  function setStatusUI() {
    if (statusEl) {
      statusEl.textContent = isStreaming ? '● Live Stream' : '❚❚ Paused';
      statusEl.className = `telemetry-state ${isStreaming ? 'live' : 'paused'}`;
    }
    if (toggleBtn) {
      toggleBtn.textContent = isStreaming ? 'Pause' : 'Resume';
    }
  }

  toggleBtn?.addEventListener('click', () => {
    isStreaming = !isStreaming;
    setStatusUI();
  });

  resetBtn?.addEventListener('click', () => {
    seedBuffer();
    render();
  });

  channelButtons?.forEach((btn) => {
    btn.addEventListener('click', () => {
      channelButtons.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      activeChannel = btn.dataset.channel || 'all';
      render();
    });
  });

  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => render()) : null;
  ro?.observe(chartMount);
  window.addEventListener('resize', render);

  setStatusUI();
  render();
  timerId = window.setInterval(pushSample, STEP_MS);

  return {
    destroy() {
      window.clearInterval(timerId);
      ro?.disconnect();
      window.removeEventListener('resize', render);
    }
  };
}
