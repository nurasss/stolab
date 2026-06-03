(function () {
  'use strict';

  const data = window.stolabCatalogData;
  if (!data || !Array.isArray(data.products)) return;

  const collator = new Intl.Collator('ru', { sensitivity: 'base' });
  const state = {
    section: 'all',
    subcategory: 'all',
    brands: new Set(),
    search: '',
    sort: 'section',
    view: 'grid',
    page: 1,
    pageSize: 24,
  };

  const sectionMap = new Map(data.sections.map((section) => [section.key, section]));
  const allSections = data.sections.slice().sort((a, b) => a.order - b.order);

  const heroTotal = document.getElementById('heroTotalCount');
  const heroSections = document.getElementById('heroSectionsCount');
  const heroBrands = document.getElementById('heroBrandsCount');
  const sectionTree = document.getElementById('sectionTree');
  const brandList = document.getElementById('brandList');
  const brandReset = document.getElementById('brandReset');
  const overview = document.getElementById('overview-section');
  const summary = document.getElementById('sectionSummary');
  const productsContainer = document.getElementById('products-container');
  const resultCount = document.getElementById('result-count');
  const loadMoreWrap = document.getElementById('loadMoreWrap');
  const loadMoreButton = document.getElementById('loadMoreButton');
  const searchInput = document.getElementById('searchInput');
  const tabs = document.querySelectorAll('.cat-tab');
  const sortButtons = document.querySelectorAll('.sort-btn');
  const viewButtons = document.querySelectorAll('.view-btn');

  function escapeHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatCount(value) {
    return new Intl.NumberFormat('ru-RU').format(value || 0);
  }

  function getSectionProducts(sectionKey) {
    if (sectionKey === 'all') return data.products;
    return data.products.filter((product) => product.section === sectionKey);
  }

  function getCurrentSectionMeta() {
    return sectionMap.get(state.section) || null;
  }

  function getSubcategoryCounts(sectionKey) {
    const counts = new Map();
    getSectionProducts(sectionKey).forEach((product) => {
      const key = product.subcategory || 'Без подкатегории';
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    return [...counts.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => collator.compare(a.name, b.name));
  }

  function getBrandCounts() {
    const counts = new Map();
    data.products
      .filter((product) => state.section === 'all' || product.section === state.section)
      .filter((product) => state.subcategory === 'all' || product.subcategory === state.subcategory)
      .forEach((product) => {
        if (!product.brand) return;
        counts.set(product.brand, (counts.get(product.brand) || 0) + 1);
      });
    return [...counts.entries()]
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => {
        if (b.count !== a.count) return b.count - a.count;
        return collator.compare(a.name, b.name);
      });
  }

  function getFilteredProducts() {
    const query = state.search.trim().toLowerCase();
    return data.products.filter((product) => {
      if (state.section !== 'all' && product.section !== state.section) return false;
      if (state.subcategory !== 'all' && product.subcategory !== state.subcategory) return false;
      if (state.brands.size && !state.brands.has(product.brand)) return false;
      if (!query) return true;

      const haystack = [
        product.name,
        product.brand,
        product.subcategory,
        product.sectionLabel,
        product.code,
        product.summary,
      ]
        .join(' ')
        .toLowerCase();

      return haystack.includes(query);
    });
  }

  function sortProducts(products) {
    const items = products.slice();
    if (state.sort === 'az') {
      items.sort((a, b) => collator.compare(a.name, b.name));
      return items;
    }
    if (state.sort === 'code') {
      items.sort((a, b) => collator.compare(a.code, b.code));
      return items;
    }
    items.sort((a, b) => {
      if (a.sectionOrder !== b.sectionOrder) return a.sectionOrder - b.sectionOrder;
      const sub = collator.compare(a.subcategory, b.subcategory);
      if (sub !== 0) return sub;
      return collator.compare(a.name, b.name);
    });
    return items;
  }

  function renderHeroStats() {
    if (heroTotal) heroTotal.innerHTML = `${formatCount(data.total)}<em>+</em>`;
    if (heroSections) heroSections.textContent = formatCount(allSections.length);
    if (heroBrands) heroBrands.innerHTML = `${formatCount(data.brands.length)}<em>+</em>`;
  }

  function renderTabs() {
    const total = data.total;
    const countMap = Object.fromEntries(allSections.map((section) => [section.key, section.count]));
    const countNodes = {
      all: document.getElementById('tabCountAll'),
      food: document.getElementById('tabCountFood'),
      lab: document.getElementById('tabCountLab'),
      med: document.getElementById('tabCountMed'),
      micro: document.getElementById('tabCountMicro'),
      vet: document.getElementById('tabCountVet'),
      ifa: document.getElementById('tabCountIfa'),
      allergy: document.getElementById('tabCountAllergy'),
    };

    if (countNodes.all) countNodes.all.textContent = formatCount(total);
    Object.entries(countNodes).forEach(([key, node]) => {
      if (key === 'all' || !node) return;
      node.textContent = formatCount(countMap[key] || 0);
    });

    tabs.forEach((tab) => {
      tab.classList.toggle('active', tab.dataset.section === state.section);
    });
  }

  function renderSectionTree() {
    if (!sectionTree) return;
    if (state.section === 'all') {
      sectionTree.innerHTML = allSections
        .map(
          (section) => `
            <li>
              <a href="#" data-action="section" data-section="${escapeHtml(section.key)}" class="${section.key === state.section ? 'active' : ''}">
                ${escapeHtml(section.icon)} ${escapeHtml(section.label)}
                <span class="sc">${formatCount(section.count)}</span>
              </a>
            </li>
          `
        )
        .join('');
      return;
    }

    const section = getCurrentSectionMeta();
    const subcategories = getSubcategoryCounts(state.section);

    sectionTree.innerHTML = [
      `
        <li>
          <a href="#" data-action="section" data-section="all">
            ← Все разделы
            <span class="sc">${formatCount(data.total)}</span>
          </a>
        </li>
      `,
      `
        <li>
          <a href="#" data-action="subcategory" data-subcategory="all" class="${state.subcategory === 'all' ? 'active' : ''}">
            ${escapeHtml(section?.icon || '📂')} Все товары раздела
            <span class="sc">${formatCount(section?.count || 0)}</span>
          </a>
        </li>
      `,
      ...subcategories.map(
        (item) => `
          <li>
            <a href="#" data-action="subcategory" data-subcategory="${escapeHtml(item.name)}" class="${state.subcategory === item.name ? 'active' : ''}">
              ${escapeHtml(item.name)}
              <span class="sc">${formatCount(item.count)}</span>
            </a>
          </li>
        `
      ),
    ].join('');
  }

  function renderBrands() {
    if (!brandList) return;
    const brands = getBrandCounts();
    if (!brands.length) {
      brandList.innerHTML = '<div style="font-size:13px;color:var(--text-muted)">Для текущего фильтра бренды не найдены.</div>';
      if (brandReset) brandReset.style.opacity = '0';
      return;
    }

    brandList.innerHTML = brands
      .slice(0, 20)
      .map(
        (brand) => `
          <label class="brand-check">
            <input type="checkbox" data-brand="${escapeHtml(brand.name)}" ${state.brands.has(brand.name) ? 'checked' : ''}>
            <span>${escapeHtml(brand.name)}</span>
            <span class="bc-count">${formatCount(brand.count)}</span>
          </label>
        `
      )
      .join('');

    if (brandReset) brandReset.style.opacity = state.brands.size ? '1' : '0';
  }

  function renderOverview() {
    if (!overview) return;
    const hasFilters = state.section !== 'all' || state.subcategory !== 'all' || state.brands.size || state.search.trim();
    if (hasFilters) {
      overview.style.display = 'none';
      overview.innerHTML = '';
      return;
    }

    overview.style.display = '';
    overview.innerHTML = `
      <div style="display:flex;align-items:baseline;justify-content:space-between;margin-bottom:16px;flex-wrap:wrap;gap:8px">
        <div style="font-family:'Bebas Neue',sans-serif;font-size:28px;letter-spacing:1px">ВСЕ РАЗДЕЛЫ КАТАЛОГА</div>
        <div style="font-size:13px;color:var(--text-muted)">${formatCount(allSections.length)} разделов · ${formatCount(data.total)} позиций</div>
      </div>
      <div class="overview-grid">
        ${allSections
          .map(
            (section) => `
              <a href="#" class="ov-card" data-action="section-card" data-section="${escapeHtml(section.key)}">
                <div class="ov-icon">${escapeHtml(section.icon)}</div>
                <h4>${escapeHtml(section.label)}</h4>
                <div class="ov-count">${formatCount(section.count)} товаров</div>
              </a>
            `
          )
          .join('')}
        <button type="button" class="ov-card" data-action="open-lead" style="text-align:left;background:linear-gradient(135deg,var(--purple-pale),#e0d0f5);border-style:dashed">
          <div class="ov-icon">📋</div>
          <h4 style="color:var(--purple)">Запросить подбор</h4>
          <div class="ov-count">Любая позиция под заказ</div>
        </button>
      </div>
    `;
  }

  function renderSummary(products) {
    if (!summary) return;

    const section = getCurrentSectionMeta();
    const sectionLabel = state.section === 'all' ? 'Все товары каталога' : section?.label || 'Каталог';
    let description = state.section === 'all'
      ? 'Все импортированные товары из новых каталоговых папок доступны для поиска и отправки заявки.'
      : section?.description || 'Подберите подходящую позицию и отправьте заявку.';

    if (state.subcategory !== 'all') {
      description = `Подкатегория: ${state.subcategory}. Доступно позиций: ${formatCount(products.length)}.`;
    }
    if (state.search.trim()) {
      description = `По запросу «${state.search.trim()}» найдено ${formatCount(products.length)} позиций.`;
    }

    summary.innerHTML = `
      <div class="sd-icon">${escapeHtml(section?.icon || '🗂')}</div>
      <div>
        <h3>${escapeHtml(sectionLabel)}</h3>
        <p>${escapeHtml(description)}</p>
      </div>
      <span class="sd-count">${formatCount(products.length)} позиций</span>
    `;
  }

  function getProductBrandLine(product) {
    return product.brand || product.subcategory || product.sectionLabel;
  }

  function hashString(value) {
    let hash = 0;
    const input = String(value || '');
    for (let index = 0; index < input.length; index += 1) {
      hash = (hash * 31 + input.charCodeAt(index)) >>> 0;
    }
    return hash;
  }

  function getFallbackTheme(product) {
    const palettes = {
      food: [
        { start: '#f6ecff', end: '#eadbfd', line: 'rgba(126,63,199,.13)', chip: 'rgba(126,63,199,.12)', ink: '#65379d' },
        { start: '#f9eef7', end: '#f3ddf0', line: 'rgba(172,76,145,.13)', chip: 'rgba(172,76,145,.12)', ink: '#8b4573' },
        { start: '#f4efff', end: '#e3d8fb', line: 'rgba(94,82,196,.14)', chip: 'rgba(94,82,196,.12)', ink: '#554bb0' },
      ],
      lab: [
        { start: '#eff4ff', end: '#dbe9ff', line: 'rgba(50,92,184,.14)', chip: 'rgba(50,92,184,.12)', ink: '#3454a2' },
        { start: '#edf6ff', end: '#d9ecff', line: 'rgba(26,118,163,.14)', chip: 'rgba(26,118,163,.12)', ink: '#1f6b93' },
        { start: '#eef2ff', end: '#dfe2ff', line: 'rgba(90,86,180,.14)', chip: 'rgba(90,86,180,.12)', ink: '#5250a3' },
      ],
      med: [
        { start: '#fff1f2', end: '#ffe0e5', line: 'rgba(197,73,98,.14)', chip: 'rgba(197,73,98,.12)', ink: '#aa4361' },
        { start: '#fff4eb', end: '#ffe4cf', line: 'rgba(195,108,54,.14)', chip: 'rgba(195,108,54,.12)', ink: '#a55e2e' },
        { start: '#fff4f7', end: '#ffe0ed', line: 'rgba(182,74,134,.14)', chip: 'rgba(182,74,134,.12)', ink: '#9a4170' },
      ],
      micro: [
        { start: '#eefbf6', end: '#daf4ea', line: 'rgba(41,141,101,.14)', chip: 'rgba(41,141,101,.12)', ink: '#287e5d' },
        { start: '#f1fbfc', end: '#dff3f5', line: 'rgba(41,138,150,.14)', chip: 'rgba(41,138,150,.12)', ink: '#267985' },
        { start: '#f3faf4', end: '#e0f3df', line: 'rgba(81,147,70,.14)', chip: 'rgba(81,147,70,.12)', ink: '#46793f' },
      ],
      vet: [
        { start: '#fff7eb', end: '#fde7c8', line: 'rgba(195,122,42,.16)', chip: 'rgba(195,122,42,.13)', ink: '#9f682f' },
        { start: '#fff4ed', end: '#ffe1cf', line: 'rgba(185,98,54,.16)', chip: 'rgba(185,98,54,.13)', ink: '#9f5632' },
        { start: '#fff5ef', end: '#fde4da', line: 'rgba(191,91,64,.15)', chip: 'rgba(191,91,64,.12)', ink: '#a8563a' },
      ],
      ifa: [
        { start: '#f7f2ff', end: '#ece1ff', line: 'rgba(121,81,184,.15)', chip: 'rgba(121,81,184,.12)', ink: '#6b49a1' },
        { start: '#f1f0ff', end: '#e4e1ff', line: 'rgba(100,91,182,.15)', chip: 'rgba(100,91,182,.12)', ink: '#5d56ab' },
        { start: '#f8efff', end: '#ebdcff', line: 'rgba(136,80,188,.15)', chip: 'rgba(136,80,188,.12)', ink: '#7647aa' },
      ],
      allergy: [
        { start: '#f4fbf3', end: '#e2f3df', line: 'rgba(93,151,78,.14)', chip: 'rgba(93,151,78,.12)', ink: '#4f7f45' },
        { start: '#f6fbef', end: '#eaf5d8', line: 'rgba(116,161,62,.14)', chip: 'rgba(116,161,62,.12)', ink: '#648938' },
        { start: '#f2fbf7', end: '#dff5ec', line: 'rgba(60,147,111,.14)', chip: 'rgba(60,147,111,.12)', ink: '#337d60' },
      ],
    };

    const options = palettes[product.section] || palettes.food;
    return options[hashString(`${product.name}|${product.code}|${product.brand}`) % options.length];
  }

  function getProductMonogram(product) {
    const source = product.brand || product.name || product.sectionShort || 'ST';
    const tokens = source
      .replace(/[®™()]/g, ' ')
      .split(/[\s/-]+/)
      .map((token) => token.trim())
      .filter(Boolean);

    const latinPreferred = tokens.filter((token) => /[A-Za-z0-9]/.test(token));
    const picked = (latinPreferred.length ? latinPreferred : tokens).slice(0, 2);
    const letters = picked
      .map((token) => {
        const match = token.match(/[A-Za-zА-Яа-я0-9]/u);
        return match ? match[0] : '';
      })
      .join('')
      .toUpperCase();

    return letters || 'ST';
  }

  function buildFallbackCard(product) {
    const theme = getFallbackTheme(product);
    const style = [
      `--pf-start:${theme.start}`,
      `--pf-end:${theme.end}`,
      `--pf-line:${theme.line}`,
      `--pf-chip:${theme.chip}`,
      `--pf-ink:${theme.ink}`,
    ].join(';');
    const brand = product.brand || product.sectionShort;
    const code = product.code || 'Под заказ';
    const monogram = getProductMonogram(product);

    return `
      <div class="prod-fallback" style="${style}">
        <div class="pf-sheen"></div>
        <div class="pf-mark-wrap">
          <div class="pf-mark">${escapeHtml(monogram)}</div>
          <div class="pf-brand">${escapeHtml(brand)}</div>
        </div>
        <div class="pf-meta">
          <span class="pf-section">${escapeHtml(product.sectionIcon)} ${escapeHtml(product.sectionShort)}</span>
          <span class="pf-code">${escapeHtml(code)}</span>
        </div>
      </div>
    `;
  }

  function buildProductCard(product) {
    const imageWrapperClass = product.image ? 'prod-img' : 'prod-img is-fallback';
    const imageHtml = product.image
      ? `<img src="${escapeHtml(product.image)}" alt="${escapeHtml(product.name)}" loading="lazy" onerror="this.remove();this.parentElement.classList.add('is-fallback');">`
      : '';

    return `
      <div class="prod-card" data-brand="${escapeHtml(product.brand || '')}" data-section="${escapeHtml(product.section)}">
        <div class="${imageWrapperClass}">
          ${imageHtml}
          ${buildFallbackCard(product)}
          <div class="prod-status s-order">Под заказ</div>
          <div class="prod-fav">♡</div>
        </div>
        <div class="prod-body">
          <div class="prod-brand">${escapeHtml(getProductBrandLine(product))}</div>
          <h4>${escapeHtml(product.name)}</h4>
          <div class="prod-art">Код каталога: <span>${escapeHtml(product.code)}</span></div>
          <div class="prod-tags">
            <span class="ptag">${escapeHtml(product.sectionShort)}</span>
            ${product.subcategory ? `<span class="ptag">${escapeHtml(product.subcategory)}</span>` : ''}
          </div>
          <div class="prod-footer">
            <span class="prod-avail order">Под заказ</span>
            <button class="prod-btn" type="button">Запросить →</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderProducts() {
    const filtered = sortProducts(getFilteredProducts());
    const visibleCount = Math.min(filtered.length, state.page * state.pageSize);
    const visibleItems = filtered.slice(0, visibleCount);

    if (resultCount) {
      resultCount.textContent = `Показано: ${formatCount(visibleItems.length)} из ${formatCount(filtered.length)}`;
    }

    renderSummary(filtered);

    if (!productsContainer) return;
    productsContainer.classList.toggle('list-view', state.view === 'list');

    if (!visibleItems.length) {
      productsContainer.innerHTML = `
        <div style="grid-column:1/-1;background:var(--white);border:1px solid var(--border);border-radius:16px;padding:32px;text-align:center">
          <div style="font-size:34px;margin-bottom:10px">🔎</div>
          <div style="font-size:18px;font-weight:800;margin-bottom:6px">Ничего не найдено</div>
          <div style="font-size:13px;color:var(--text-muted)">Попробуйте изменить раздел, бренд или поисковый запрос.</div>
        </div>
      `;
      if (loadMoreWrap) loadMoreWrap.hidden = true;
      return;
    }

    productsContainer.innerHTML = visibleItems.map(buildProductCard).join('');

    if (loadMoreWrap) {
      loadMoreWrap.hidden = visibleCount >= filtered.length;
      if (!loadMoreWrap.hidden && loadMoreButton) {
        const left = filtered.length - visibleCount;
        loadMoreButton.innerHTML = `
          <svg width="16" height="16" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5"><path d="M19 9l-7 7-7-7"/></svg>
          Показать ещё ${formatCount(Math.min(left, state.pageSize))}
        `;
      }
    }

    document.querySelectorAll('.prod-fav').forEach((btn) => {
      btn.addEventListener('click', () => {
        btn.textContent = btn.textContent === '♡' ? '♥' : '♡';
        btn.style.background = btn.textContent === '♥' ? '#fee2e2' : '';
        btn.style.borderColor = btn.textContent === '♥' ? '#fca5a5' : '';
        btn.style.color = btn.textContent === '♥' ? '#dc2626' : '';
      });
    });
  }

  function render() {
    renderHeroStats();
    renderTabs();
    renderSectionTree();
    renderBrands();
    renderOverview();
    renderProducts();
  }

  function setSection(sectionKey) {
    state.section = sectionKey;
    state.subcategory = 'all';
    state.brands.clear();
    state.page = 1;
    render();
  }

  function setSubcategory(subcategory) {
    state.subcategory = subcategory;
    state.page = 1;
    renderBrands();
    renderProducts();
  }

  tabs.forEach((tab) => {
    tab.addEventListener('click', (event) => {
      event.preventDefault();
      const sectionKey = tab.dataset.section || 'all';
      setSection(sectionKey);
    });
  });

  if (sectionTree) {
    sectionTree.addEventListener('click', (event) => {
      const link = event.target.closest('[data-action]');
      if (!link) return;
      event.preventDefault();
      const action = link.dataset.action;
      if (action === 'section') {
        setSection(link.dataset.section || 'all');
      } else if (action === 'subcategory') {
        setSubcategory(link.dataset.subcategory || 'all');
      }
    });
  }

  if (brandList) {
    brandList.addEventListener('change', (event) => {
      const input = event.target.closest('input[data-brand]');
      if (!input) return;
      const brand = input.dataset.brand || '';
      if (input.checked) state.brands.add(brand);
      else state.brands.delete(brand);
      state.page = 1;
      renderProducts();
      renderBrands();
    });
  }

  if (brandReset) {
    brandReset.addEventListener('click', (event) => {
      event.preventDefault();
      state.brands.clear();
      state.page = 1;
      renderBrands();
      renderProducts();
    });
  }

  sortButtons.forEach((button) => {
    button.addEventListener('click', () => {
      sortButtons.forEach((item) => item.classList.remove('active'));
      button.classList.add('active');
      state.sort = button.dataset.sort || 'section';
      state.page = 1;
      renderProducts();
    });
  });

  viewButtons.forEach((button) => {
    button.addEventListener('click', () => {
      viewButtons.forEach((item) => item.classList.remove('active'));
      button.classList.add('active');
      state.view = button.dataset.view || 'grid';
      renderProducts();
    });
  });

  if (loadMoreButton) {
    loadMoreButton.addEventListener('click', () => {
      state.page += 1;
      renderProducts();
    });
  }

  if (searchInput) {
    searchInput.addEventListener('input', () => {
      state.search = searchInput.value || '';
      state.page = 1;
      renderOverview();
      renderProducts();
    });
  }

  if (overview) {
    overview.addEventListener('click', (event) => {
      const trigger = event.target.closest('[data-action]');
      if (!trigger) return;
      event.preventDefault();
      if (trigger.dataset.action === 'section-card') {
        setSection(trigger.dataset.section || 'all');
      }
      if (trigger.dataset.action === 'open-lead' && typeof window.stolabOpenLeadModal === 'function') {
        window.stolabOpenLeadModal({ form_type: 'request' });
      }
    });
  }

  render();
})();
