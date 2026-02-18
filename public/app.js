/* ============================================
   Sailing Routes Greece — App Logic
   Split-view with dual navigation
   ============================================ */

(function () {
  'use strict';

  // --- State ---
  let voterName = '';
  let currentVote = null;
  let map = null;
  let routeLayers = {};
  let activeRouteId = null;
  let stopsIndex = [];
  let currentPanel = 'routes'; // routes | routeDetail | stops | stopDetail

  // --- Screens ---
  const screens = {
    entry: document.getElementById('entry'),
    app: document.getElementById('app'),
    confirmation: document.getElementById('confirmation'),
  };

  // Panel sections
  const panels = {
    routes: document.getElementById('panelRoutes'),
    routeDetail: document.getElementById('panelRouteDetail'),
    stops: document.getElementById('panelStops'),
    stopDetail: document.getElementById('panelStopDetail'),
  };

  function showScreen(name) {
    Object.values(screens).forEach(s => s.classList.remove('active'));
    screens[name].classList.add('active');
    if (name === 'app') {
      if (!map) initMap();
      setTimeout(() => map && map.invalidateSize(), 100);
    }
  }

  function showPanel(name) {
    currentPanel = name;
    Object.values(panels).forEach(p => p.classList.remove('active'));
    panels[name].classList.add('active');

    // Update nav tabs
    document.querySelectorAll('.nav-tab').forEach(tab => {
      if (name === 'routes' || name === 'routeDetail') {
        tab.classList.toggle('active', tab.dataset.tab === 'routes');
      } else {
        tab.classList.toggle('active', tab.dataset.tab === 'stops');
      }
    });
  }

  // --- Entry ---
  const nameInput = document.getElementById('nameInput');
  const enterBtn = document.getElementById('enterBtn');

  const savedName = localStorage.getItem('sailing-vote-name');
  if (savedName) {
    nameInput.value = savedName;
    enterBtn.disabled = false;
  }

  nameInput.addEventListener('input', () => {
    enterBtn.disabled = nameInput.value.trim().length < 1;
  });

  nameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !enterBtn.disabled) enterBtn.click();
  });

  enterBtn.addEventListener('click', () => {
    voterName = nameInput.value.trim();
    if (!voterName) return;
    localStorage.setItem('sailing-vote-name', voterName);
    document.getElementById('voterLabel').textContent = voterName;
    stopsIndex = buildStopsIndex();
    renderRouteCards();
    renderStopsList();
    showScreen('app');
    fetchTally();
  });

  // --- Nav tabs ---
  document.querySelectorAll('.nav-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.tab;
      if (target === 'routes') {
        showPanel('routes');
        resetMapHighlight();
      } else if (target === 'stops') {
        showPanel('stops');
        resetMapHighlight();
      }
    });
  });

  // --- Back buttons ---
  document.getElementById('backToRoutes').addEventListener('click', () => {
    showPanel('routes');
    resetMapHighlight();
  });

  document.getElementById('backToStops').addEventListener('click', () => {
    showPanel('stops');
    resetMapHighlight();
  });

  // --- Map ---
  function initMap() {
    map = L.map('map', {
      scrollWheelZoom: true,
      zoomControl: true,
    }).setView([37.5, 24.5], 7);

    L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OSM</a> &copy; <a href="https://carto.com/">CARTO</a>',
      maxZoom: 17,
    }).addTo(map);

    // Draw all routes
    ROUTES.forEach((route) => {
      const coords = route.stops
        .filter(s => s.coords && typeof s.day === 'number')
        .map(s => s.coords);

      const polyline = L.polyline(coords, {
        color: route.color,
        weight: 3,
        opacity: 0.6,
        dashArray: '8 6',
      }).addTo(map);

      // Click polyline → open route detail
      polyline.on('click', () => openRouteDetail(route.id));

      const markers = route.stops
        .filter(s => s.coords && typeof s.day === 'number' && s.nm > 0)
        .map(s => {
          const m = L.circleMarker(s.coords, {
            radius: 7,
            color: route.color,
            fillColor: route.color,
            fillOpacity: 0.8,
            weight: 2,
          }).addTo(map);

          // Popup with image
          const imgUrl = stopImageUrl(s.name, 280, 160);
          m.bindPopup(`
            <img class="popup-img" src="${imgUrl}" alt="${s.name}" loading="lazy" onerror="this.style.display='none'" />
            <strong>${s.name}</strong>
            <div class="popup-meta">Dag ${s.day} · ${s.nm} NM · ${s.sailTime}</div>
            <div style="margin-top:4px;font-size:0.75rem;color:#6b6560;">${s.highlight.substring(0, 120)}${s.highlight.length > 120 ? '...' : ''}</div>
          `, { maxWidth: 280 });

          // Click marker → open stop detail
          m.on('click', () => {
            const stop = stopsIndex.find(si =>
              si.coords[0].toFixed(2) === s.coords[0].toFixed(2) &&
              si.coords[1].toFixed(2) === s.coords[1].toFixed(2)
            );
            if (stop) openStopDetail(stop);
          });

          return m;
        });

      routeLayers[route.id] = { polyline, markers };
    });

    // ResizeObserver for map invalidation
    const ro = new ResizeObserver(() => {
      if (map) map.invalidateSize();
    });
    ro.observe(document.getElementById('mapContainer'));
  }

  function highlightRoute(id) {
    Object.entries(routeLayers).forEach(([rid, layer]) => {
      if (rid === id) {
        layer.polyline.setStyle({ opacity: 1, weight: 5 });
        layer.markers.forEach(m => m.setStyle({ opacity: 1, fillOpacity: 1, radius: 9 }));
      } else {
        layer.polyline.setStyle({ opacity: 0.12, weight: 2 });
        layer.markers.forEach(m => m.setStyle({ opacity: 0.12, fillOpacity: 0.12, radius: 5 }));
      }
    });
    activeRouteId = id;

    const layer = routeLayers[id];
    if (layer) {
      map.fitBounds(layer.polyline.getBounds().pad(0.15));
    }
  }

  function resetMapHighlight() {
    Object.values(routeLayers).forEach(layer => {
      layer.polyline.setStyle({ opacity: 0.6, weight: 3 });
      layer.markers.forEach(m => m.setStyle({ opacity: 0.8, fillOpacity: 0.8, radius: 7 }));
    });
    activeRouteId = null;
    if (map) map.setView([37.5, 24.5], 7);
  }

  // --- Route Cards ---
  function renderRouteCards() {
    const container = document.getElementById('routesContainer');
    container.innerHTML = ROUTES.map((r) => {
      const hero = heroUrl(r.id);
      const diffClass = r.difficulty === 'easy' ? 'difficulty-easy' :
                         r.difficulty === 'advanced' ? 'difficulty-advanced' : 'difficulty-moderate';
      return `
        <article class="route-card" data-route="${r.id}">
          <div class="route-card-hero" style="background-image:url('${hero}')">
            <div class="route-card-hero-overlay"></div>
            <div class="route-card-hero-text">
              <div class="route-region">${r.region}</div>
              <div class="route-name">${r.name}</div>
            </div>
          </div>
          <div class="route-card-body">
            <div class="route-card-tagline">${r.tagline}</div>
            <div class="route-meta">
              <span class="route-meta-chip"><span class="meta-icon">⛵</span> ~${r.totalNM} NM</span>
              <span class="route-meta-chip"><span class="meta-icon">📅</span> ${r.sailingDays}+${r.restDays}d</span>
              <span class="difficulty-badge ${diffClass}">${r.difficultyLabel}</span>
            </div>
          </div>
          <div class="route-card-footer">
            <button class="btn-detail" data-route="${r.id}">Detaljer</button>
            <button class="btn-vote" data-route="${r.id}" style="background:${r.color}">Stem</button>
          </div>
        </article>
      `;
    }).join('');

    // Events
    container.querySelectorAll('.btn-detail').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        openRouteDetail(btn.dataset.route);
      });
    });

    container.querySelectorAll('.btn-vote').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        submitVote(btn.dataset.route);
      });
    });

    container.querySelectorAll('.route-card').forEach(card => {
      card.addEventListener('click', () => openRouteDetail(card.dataset.route));

      // Hover → highlight on map
      card.addEventListener('mouseenter', () => {
        if (currentPanel === 'routes') highlightRoute(card.dataset.route);
      });
      card.addEventListener('mouseleave', () => {
        if (currentPanel === 'routes') resetMapHighlight();
      });
    });
  }

  // --- Route Detail (in-panel) ---
  function openRouteDetail(routeId) {
    const route = ROUTES.find(r => r.id === routeId);
    if (!route) return;

    const hero = heroUrl(routeId, 800, 300);
    const diffClass = route.difficulty === 'easy' ? 'difficulty-easy' :
                       route.difficulty === 'advanced' ? 'difficulty-advanced' : 'difficulty-moderate';

    const content = document.getElementById('routeDetailContent');
    content.innerHTML = `
      <div class="route-detail-hero" style="background-image:url('${hero}')">
        <div class="route-detail-hero-overlay"></div>
        <h2>${route.name}</h2>
      </div>
      <div class="route-detail-body">
        <div class="route-detail-tagline">${route.tagline}</div>

        <div class="detail-stats-grid">
          <div class="detail-stat">
            <span class="stat-label">Distanse</span>
            <span class="stat-value">~${route.totalNM} NM</span>
          </div>
          <div class="detail-stat">
            <span class="stat-label">Seilingsdager</span>
            <span class="stat-value">${route.sailingDays} dager</span>
          </div>
          <div class="detail-stat">
            <span class="stat-label">Hviledager</span>
            <span class="stat-value">${route.restDays} dager</span>
          </div>
          <div class="detail-stat">
            <span class="stat-label">Vanskelighet</span>
            <span class="stat-value"><span class="difficulty-badge ${diffClass}">${route.difficultyLabel}</span></span>
          </div>
          <div class="detail-stat">
            <span class="stat-label">Best for</span>
            <span class="stat-value">${route.bestFor}</span>
          </div>
          <div class="detail-stat">
            <span class="stat-label">Avgang</span>
            <span class="stat-value">${route.departure}</span>
          </div>
        </div>

        <div class="detail-weather-box">
          <h4>Vær i perioden</h4>
          <div class="detail-weather-grid">
            <div class="detail-weather-item"><strong>Vind:</strong> ${route.weather.wind}</div>
            <div class="detail-weather-item"><strong>Luft:</strong> ${route.weather.airTemp}</div>
            <div class="detail-weather-item"><strong>Sjø:</strong> ${route.weather.seaTemp}</div>
            <div class="detail-weather-item"><strong>Sjøtilstand:</strong> ${route.weather.seas}</div>
          </div>
        </div>

        <div class="detail-days-label">Dag for dag</div>

        ${route.stops.filter(s => s.day !== 0 || s.nm > 0 || s.highlight).map(stop => {
          const dayLabel = typeof stop.day === 'number' ? `Dag ${stop.day}` : `Dag ${stop.day}`;
          const isRest = stop.sailTime === 'Hviledag';
          const imgUrl = stopImageUrl(stop.name, 380, 200);
          return `
            <div class="day-card" data-day="${stop.day}">
              <div class="day-card-header" onclick="this.parentElement.classList.toggle('open')">
                <h4>${dayLabel} <span>— ${stop.name}</span></h4>
                <div class="day-meta">
                  ${stop.nm > 0 ? `<span class="day-meta-item">⛵ ${stop.nm} NM</span>` : ''}
                  ${isRest ? '<span class="day-meta-item">🏖 Hvile</span>' : ''}
                </div>
              </div>
              <div class="day-card-body">
                <img class="day-card-img" src="${imgUrl}" alt="${stop.name}" loading="lazy" onerror="this.style.display='none'" />
                ${stop.highlight ? `
                  <div class="day-section">
                    <div class="day-section-label">Høydepunkter</div>
                    <div class="day-section-text">${stop.highlight}</div>
                  </div>` : ''}
                ${stop.anchorage ? `
                  <div class="day-section">
                    <div class="day-section-label">Ankring / Marina</div>
                    <div class="day-section-text">${stop.anchorage}</div>
                  </div>` : ''}
                ${stop.restaurant ? `
                  <div class="day-section">
                    <div class="day-section-label">Restauranter</div>
                    <div class="day-section-text">${stop.restaurant}</div>
                  </div>` : ''}
              </div>
            </div>
          `;
        }).join('')}

        <div class="detail-vote-section">
          <p>Liker du denne ruten?</p>
          <button class="detail-vote-btn" style="background:${route.color}" onclick="window.__submitVote('${route.id}')">
            Stem på ${route.name}
          </button>
        </div>
      </div>
    `;

    showPanel('routeDetail');
    highlightRoute(routeId);

    // Scroll panel to top
    panels.routeDetail.scrollTop = 0;
  }

  window.__submitVote = function(routeId) {
    submitVote(routeId);
  };

  // --- Stops List ---
  function renderStopsList(filter = '') {
    const container = document.getElementById('stopsContainer');
    const filtered = filter
      ? stopsIndex.filter(s => s.name.toLowerCase().includes(filter.toLowerCase()))
      : stopsIndex;

    container.innerHTML = filtered.map(stop => `
      <div class="stop-item" data-stop-key="${stop.coords[0].toFixed(2)},${stop.coords[1].toFixed(2)}">
        <img class="stop-thumb" src="${stop.thumb}" alt="${stop.name}" loading="lazy" onerror="this.style.background='var(--accent-light)'" />
        <div class="stop-info">
          <div class="stop-name">${stop.name}</div>
          <div class="stop-routes-dots">
            ${stop.routes.map(r => `<span class="stop-route-dot" style="background:${r.color}" title="${r.name}"></span>`).join('')}
            <span class="stop-route-count">${stop.routes.length} rute${stop.routes.length > 1 ? 'r' : ''}</span>
          </div>
        </div>
      </div>
    `).join('');

    container.querySelectorAll('.stop-item').forEach(item => {
      item.addEventListener('click', () => {
        const key = item.dataset.stopKey;
        const stop = stopsIndex.find(s =>
          `${s.coords[0].toFixed(2)},${s.coords[1].toFixed(2)}` === key
        );
        if (stop) openStopDetail(stop);
      });
    });
  }

  // Search stops
  document.getElementById('stopSearch').addEventListener('input', (e) => {
    renderStopsList(e.target.value);
  });

  // --- Stop Detail ---
  function openStopDetail(stop) {
    const content = document.getElementById('stopDetailContent');
    content.innerHTML = `
      <img class="stop-detail-img" src="${stop.image}" alt="${stop.name}" loading="lazy" onerror="this.style.display='none'" />
      <div class="stop-detail-body">
        <h3>${stop.name}</h3>
        ${stop.highlight ? `<div class="stop-detail-highlight">${stop.highlight}</div>` : ''}
        ${stop.anchorage ? `
          <div class="stop-detail-section">
            <div class="stop-detail-section-label">Ankring / Marina</div>
            <div class="stop-detail-section-text">${stop.anchorage}</div>
          </div>` : ''}
        ${stop.restaurant ? `
          <div class="stop-detail-section">
            <div class="stop-detail-section-label">Restauranter</div>
            <div class="stop-detail-section-text">${stop.restaurant}</div>
          </div>` : ''}
        <div class="stop-routes-list">
          <h4>Ruter gjennom ${stop.name}</h4>
          ${stop.routes.map(r => `
            <div class="stop-route-link" data-route="${r.id}">
              <span class="route-dot" style="background:${r.color}"></span>
              <span class="route-link-name">${r.name}</span>
              <span class="route-link-day">${typeof r.day === 'number' ? `Dag ${r.day}` : `Dag ${r.day}`}</span>
            </div>
          `).join('')}
        </div>
      </div>
    `;

    // Click route link → go to route detail
    content.querySelectorAll('.stop-route-link').forEach(link => {
      link.addEventListener('click', () => openRouteDetail(link.dataset.route));
    });

    showPanel('stopDetail');
    panels.stopDetail.scrollTop = 0;

    // Zoom map to stop
    if (map && stop.coords) {
      map.setView(stop.coords, 12);
    }
  }

  // --- Voting ---
  async function submitVote(routeId) {
    try {
      const res = await fetch('/api/vote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: voterName, route: routeId }),
      });

      const data = await res.json();

      if (data.success) {
        currentVote = routeId;
        showConfirmation(routeId, data.tally, data.voters);
      } else {
        console.error('Vote error:', data.error);
      }
    } catch (err) {
      console.error('Vote error:', err);
    }
  }

  function showConfirmation(routeId, tally, voters) {
    const route = ROUTES.find(r => r.id === routeId);
    document.getElementById('confirmMsg').textContent = `Takk, ${voterName}!`;
    document.getElementById('confirmDetail').textContent = `Du stemte på ${route.name}.`;

    const tallyEl = document.getElementById('confirmTally');
    const maxVotes = Math.max(1, ...Object.values(tally || {}));

    tallyEl.innerHTML = ROUTES.map(r => {
      const count = (tally && tally[r.id]) || 0;
      const pct = Math.round((count / maxVotes) * 100);
      const voterList = (voters && voters[r.id]) || [];
      return `
        <div class="confirm-route-bar">
          <span class="confirm-route-name">${r.name}</span>
          <div class="confirm-bar-track">
            <div class="confirm-bar-fill" style="width:${Math.max(pct, 8)}%;background:${r.color}">
              <span class="confirm-bar-count">${count}</span>
            </div>
          </div>
          <span class="confirm-voters">${voterList.join(', ')}</span>
        </div>
      `;
    }).join('');

    showScreen('confirmation');
  }

  // --- Change vote ---
  document.getElementById('changeBtn').addEventListener('click', () => {
    showScreen('app');
  });

  // --- Tally ---
  async function fetchTally() {
    try {
      const res = await fetch('/api/results');
      const data = await res.json();
      if (data.tally) updateTallyDisplay(data.tally);
    } catch (err) {
      console.error('Tally fetch error:', err);
    }
  }

  function updateTallyDisplay(tally) {
    const tallyEl = document.getElementById('liveTally');
    const entries = ROUTES.map(r => ({
      name: r.name,
      color: r.color,
      count: (tally[r.id]) || 0,
    })).filter(e => e.count > 0).sort((a, b) => b.count - a.count);

    if (entries.length === 0) {
      tallyEl.innerHTML = '<span style="font-size:0.72rem;color:var(--text-light)">Ingen stemmer ennå</span>';
    } else {
      tallyEl.innerHTML = entries.map(e => `
        <span class="tally-chip" style="background:${e.color}15;color:${e.color}">
          ${e.count} ${e.name}
        </span>
      `).join('');
    }
  }

  // --- Mobile bottom sheet drag ---
  (function setupMobileSheet() {
    const panel = document.querySelector('.panel');
    const handle = document.getElementById('bottomSheetHandle');
    if (!handle || !panel) return;

    let startY = 0;
    let startHeight = 0;
    let dragging = false;

    handle.addEventListener('touchstart', (e) => {
      dragging = true;
      startY = e.touches[0].clientY;
      startHeight = panel.offsetHeight;
      panel.style.transition = 'none';
    });

    document.addEventListener('touchmove', (e) => {
      if (!dragging) return;
      const dy = startY - e.touches[0].clientY;
      const newHeight = Math.min(window.innerHeight * 0.85, Math.max(120, startHeight + dy));
      panel.style.maxHeight = newHeight + 'px';
    });

    document.addEventListener('touchend', () => {
      if (!dragging) return;
      dragging = false;
      panel.style.transition = '';
      const h = panel.offsetHeight;
      const vh = window.innerHeight;
      if (h < vh * 0.25) {
        panel.classList.add('collapsed');
        panel.classList.remove('expanded');
        panel.style.maxHeight = '';
      } else if (h > vh * 0.6) {
        panel.classList.add('expanded');
        panel.classList.remove('collapsed');
        panel.style.maxHeight = '';
      } else {
        panel.classList.remove('collapsed', 'expanded');
        panel.style.maxHeight = '';
      }
    });
  })();

})();
