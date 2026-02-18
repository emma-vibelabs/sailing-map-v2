/* ============================================
   Sailing Routes Greece — App Logic
   ============================================ */

(function () {
  'use strict';

  // --- State ---
  let voterName = '';
  let currentVote = null;
  let map = null;
  let routeLayers = {};
  let activeRouteId = null;

  // --- Screens ---
  const screens = {
    entry: document.getElementById('entry'),
    routes: document.getElementById('routes'),
    detail: document.getElementById('detail'),
    confirmation: document.getElementById('confirmation'),
  };

  function showScreen(name) {
    Object.values(screens).forEach(s => s.classList.remove('active'));
    screens[name].classList.add('active');
    window.scrollTo(0, 0);
    if (name === 'routes' && !map) initMap();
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
    renderRouteCards();
    showScreen('routes');
    fetchTally();
  });

  // --- Map ---
  function initMap() {
    map = L.map('map', {
      scrollWheelZoom: false,
      zoomControl: true,
    }).setView([37.5, 24.5], 7);

    L.tileLayer('https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/">CARTO</a>',
      maxZoom: 15,
    }).addTo(map);

    // Draw all routes
    ROUTES.forEach((route) => {
      const coords = route.stops
        .filter(s => s.coords && typeof s.day === 'number')
        .map(s => s.coords);

      const polyline = L.polyline(coords, {
        color: route.color,
        weight: 3,
        opacity: 0.7,
        dashArray: '8 6',
      }).addTo(map);

      const markers = route.stops
        .filter(s => s.coords && typeof s.day === 'number' && s.nm > 0)
        .map(s => {
          return L.circleMarker(s.coords, {
            radius: 5,
            color: route.color,
            fillColor: route.color,
            fillOpacity: 0.8,
            weight: 1.5,
          }).bindPopup(`
            <strong>${s.name}</strong>
            <div class="popup-meta">Dag ${s.day} · ${s.nm} NM · ${s.sailTime}</div>
            <div style="margin-top:4px;font-size:0.78rem;color:#6b6560;">${s.highlight}</div>
          `).addTo(map);
        });

      routeLayers[route.id] = { polyline, markers };
    });

    renderLegend();
  }

  function renderLegend() {
    const legend = document.getElementById('mapLegend');
    legend.innerHTML = ROUTES.map(r => `
      <div class="legend-item" data-route="${r.id}">
        <span class="legend-dot" style="background:${r.color}"></span>
        ${r.name}
      </div>
    `).join('');

    legend.querySelectorAll('.legend-item').forEach(item => {
      item.addEventListener('click', () => {
        const id = item.dataset.route;
        toggleRouteHighlight(id);
      });
    });
  }

  function toggleRouteHighlight(id) {
    if (activeRouteId === id) {
      // Deselect
      Object.values(routeLayers).forEach(layer => {
        layer.polyline.setStyle({ opacity: 0.7, weight: 3 });
        layer.markers.forEach(m => m.setStyle({ opacity: 0.8, fillOpacity: 0.8 }));
      });
      document.querySelectorAll('.legend-item').forEach(el => el.classList.remove('active'));
      activeRouteId = null;
      map.setView([37.5, 24.5], 7);
    } else {
      // Highlight selected
      Object.entries(routeLayers).forEach(([rid, layer]) => {
        if (rid === id) {
          layer.polyline.setStyle({ opacity: 1, weight: 4 });
          layer.markers.forEach(m => m.setStyle({ opacity: 1, fillOpacity: 1 }));
        } else {
          layer.polyline.setStyle({ opacity: 0.15, weight: 2 });
          layer.markers.forEach(m => m.setStyle({ opacity: 0.15, fillOpacity: 0.15 }));
        }
      });
      document.querySelectorAll('.legend-item').forEach(el => {
        el.classList.toggle('active', el.dataset.route === id);
      });
      activeRouteId = id;

      // Fit bounds to selected route
      const layer = routeLayers[id];
      if (layer) {
        map.fitBounds(layer.polyline.getBounds().pad(0.15));
      }
    }
  }

  // --- Route Cards ---
  function renderRouteCards() {
    const container = document.getElementById('routesContainer');
    container.innerHTML = ROUTES.map((r, i) => {
      const diffClass = r.difficulty === 'easy' ? 'difficulty-easy' :
                         r.difficulty === 'advanced' ? 'difficulty-advanced' : 'difficulty-moderate';
      return `
        <article class="route-card" data-route="${r.id}">
          <div class="route-card-header">
            <span class="route-number">${String(i + 1).padStart(2, '0')}</span>
            <div class="route-region">${r.region}</div>
            <h3 class="route-name">${r.name}</h3>
            <div class="route-tagline">${r.tagline}</div>
          </div>
          <div class="route-card-body">
            <div class="route-stats">
              <div class="route-stat">
                <span class="stat-label">Distanse</span>
                <span class="stat-value">~${r.totalNM} NM</span>
              </div>
              <div class="route-stat">
                <span class="stat-label">Seilingsdager</span>
                <span class="stat-value">${r.sailingDays} + ${r.restDays} hvile</span>
              </div>
              <div class="route-stat">
                <span class="stat-label">Vanskelighet</span>
                <span class="stat-value"><span class="difficulty-badge ${diffClass}">${r.difficultyLabel}</span></span>
              </div>
            </div>
            <div class="route-stops-preview">${r.stopsPreview}</div>
          </div>
          <div class="route-card-footer">
            <button class="btn-detail" data-route="${r.id}">Se detaljer</button>
            <button class="btn-vote" data-route="${r.id}" style="background:${r.color}">Stem</button>
          </div>
        </article>
      `;
    }).join('');

    // Event listeners
    container.querySelectorAll('.btn-detail').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        openDetail(btn.dataset.route);
      });
    });

    container.querySelectorAll('.btn-vote').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        submitVote(btn.dataset.route);
      });
    });

    container.querySelectorAll('.route-card').forEach(card => {
      card.addEventListener('click', () => {
        openDetail(card.dataset.route);
      });
    });
  }

  // --- Detail View ---
  function openDetail(routeId) {
    const route = ROUTES.find(r => r.id === routeId);
    if (!route) return;

    document.getElementById('detailRouteLabel').textContent = route.name;

    const content = document.getElementById('detailContent');
    const diffClass = route.difficulty === 'easy' ? 'difficulty-easy' :
                       route.difficulty === 'advanced' ? 'difficulty-advanced' : 'difficulty-moderate';

    content.innerHTML = `
      <div class="detail-hero">
        <h1>${route.name}</h1>
        <div class="detail-tagline">${route.tagline}</div>
        <div class="detail-stats-row">
          <div class="detail-stat">
            <span class="stat-label">Total distanse</span>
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
      </div>

      <div class="detail-weather-box">
        <h3>Vær i perioden (18. apr – 2. mai)</h3>
        <div class="detail-weather-grid">
          <div class="detail-weather-item"><strong>Vind:</strong> ${route.weather.wind}</div>
          <div class="detail-weather-item"><strong>Luft:</strong> ${route.weather.airTemp}</div>
          <div class="detail-weather-item"><strong>Sjø:</strong> ${route.weather.seaTemp}</div>
          <div class="detail-weather-item"><strong>Regn:</strong> ${route.weather.rain}</div>
          <div class="detail-weather-item"><strong>Sjøtilstand:</strong> ${route.weather.seas}</div>
        </div>
      </div>

      <h2 style="font-family:var(--font-display);font-size:1.5rem;font-weight:400;margin-bottom:1rem;">Dag for dag</h2>

      ${route.stops.filter(s => s.day !== 0 || s.nm > 0 || s.highlight).map(stop => {
        const dayLabel = typeof stop.day === 'number' ? `Dag ${stop.day}` : `Dag ${stop.day}`;
        const isRest = stop.sailTime === 'Hviledag';
        return `
          <div class="day-card" data-day="${stop.day}">
            <div class="day-card-header" onclick="this.parentElement.classList.toggle('open')">
              <h3>${dayLabel} <span>— ${stop.name}</span></h3>
              <div class="day-meta">
                ${stop.nm > 0 ? `<span class="day-meta-item">⛵ ${stop.nm} NM</span>` : ''}
                ${stop.sailTime && !isRest ? `<span class="day-meta-item">⏱ ${stop.sailTime}</span>` : ''}
                ${isRest ? '<span class="day-meta-item">🏖 Hviledag</span>' : ''}
              </div>
            </div>
            <div class="day-card-body">
              ${stop.highlight ? `
                <div class="day-section">
                  <div class="day-section-label">Høydepunkter</div>
                  <div class="day-section-text">${stop.highlight}</div>
                </div>
              ` : ''}
              ${stop.anchorage ? `
                <div class="day-section">
                  <div class="day-section-label">Ankring / Marina</div>
                  <div class="day-section-text">${stop.anchorage}</div>
                </div>
              ` : ''}
              ${stop.restaurant ? `
                <div class="day-section">
                  <div class="day-section-label">Restauranter</div>
                  <div class="day-section-text">${stop.restaurant}</div>
                </div>
              ` : ''}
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
    `;

    showScreen('detail');
  }

  // Expose for inline onclick
  window.__submitVote = function(routeId) {
    submitVote(routeId);
  };

  document.getElementById('backBtn').addEventListener('click', () => {
    showScreen('routes');
  });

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
    showScreen('routes');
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

})();
