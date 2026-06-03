(function () {
  'use strict';

  const UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
  const STORE_KEY = 'stolab_utm_data';
  const modal = document.getElementById('leadModal');
  const modalTitle = document.getElementById('leadModalTitle');
  const modalText = document.getElementById('leadModalText');
  const PHONE_MASK_PREFIX = '+7 (';

  function saveUtm() {
    const params = new URLSearchParams(window.location.search);
    const data = {};
    UTM_KEYS.forEach((key) => {
      const value = params.get(key);
      if (value) data[key] = value;
    });
    if (Object.keys(data).length) {
      data.saved_at = new Date().toISOString();
      localStorage.setItem(STORE_KEY, JSON.stringify(data));
    }
  }

  function getUtm() {
    const params = new URLSearchParams(window.location.search);
    const data = {};
    UTM_KEYS.forEach((key) => {
      data[key] = params.get(key) || '';
    });
    try {
      const stored = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
      UTM_KEYS.forEach((key) => {
        if (!data[key] && stored[key]) data[key] = stored[key];
      });
    } catch (error) {}
    return data;
  }

  function setValue(form, name, value) {
    const field = form.querySelector(`[name="${name}"]`);
    if (field) field.value = value || '';
  }

  function enrichForm(form) {
    setValue(form, 'page_title', document.title);
    setValue(form, 'page_url', window.location.href);
    setValue(form, 'referrer', document.referrer);
    setValue(form, 'user_agent', navigator.userAgent);
    const utm = getUtm();
    Object.entries(utm).forEach(([key, value]) => {
      if (!form.querySelector(`[name="${key}"]`)) {
        const hidden = document.createElement('input');
        hidden.type = 'hidden';
        hidden.name = key;
        form.appendChild(hidden);
      }
      setValue(form, key, value);
    });
  }

  function getProductContext(el) {
    const card = el.closest('.prod-card');
    if (!card) return null;
    const title = card.querySelector('h4')?.textContent.trim() || '';
    const brand = card.querySelector('.prod-brand')?.textContent.trim() || '';
    const art = card.querySelector('.prod-art')?.textContent.replace(/\s+/g, ' ').trim() || '';
    return [brand, title, art].filter(Boolean).join(' | ');
  }

  function formatPhone(value) {
    const digits = String(value || '').replace(/\D/g, '');
    const normalized = digits.startsWith('8') ? `7${digits.slice(1)}` : digits;
    const local = (normalized.startsWith('7') ? normalized.slice(1) : normalized).slice(0, 10);
    const a = local.slice(0, 3);
    const b = local.slice(3, 6);
    const c = local.slice(6, 8);
    const d = local.slice(8, 10);

    let result = PHONE_MASK_PREFIX;
    if (a) result += a;
    if (a.length === 3) result += ') ';
    if (b) result += b;
    if (b.length === 3) result += '-';
    if (c) result += c;
    if (c.length === 2) result += '-';
    if (d) result += d;
    return result;
  }

  function applyPhoneMask(input) {
    if (!input) return;
    input.placeholder = '+7 (___) ___-__-__';

    const update = () => {
      input.value = formatPhone(input.value);
    };

    input.addEventListener('focus', () => {
      if (!input.value) input.value = PHONE_MASK_PREFIX;
    });
    input.addEventListener('input', update);
    input.addEventListener('blur', () => {
      if (input.value === PHONE_MASK_PREFIX) input.value = '';
    });

    if (input.value) {
      update();
    }
  }

  function openLeadModal(context = {}) {
    if (!modal) return;
    const form = modal.querySelector('[data-lead-form]');
    const product = context.product || '';
    const formType = context.form_type || (product ? 'catalog' : 'request');

    if (modalTitle) modalTitle.textContent = product ? 'Запросить товар' : (formType === 'service' ? 'Заявка на сервис' : 'Оставить заявку');
    if (modalText) {
      modalText.textContent = product
        ? 'Оставьте контакты, и мы свяжемся с вами по выбранному товару.'
        : 'Заполните форму, и мы свяжемся с вами в ближайшее время.';
    }

    setValue(form, 'form_type', formType);
    setValue(form, 'product', product);
    const message = form.querySelector('[name="message"]');
    if (message) {
      message.placeholder = product
        ? 'Укажите количество, город доставки или дополнительные требования'
        : 'Что нужно подобрать, поставить или рассчитать?';
    }
    enrichForm(form);
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    setTimeout(() => form.querySelector('[name="name"]')?.focus(), 80);
  }

  function closeLeadModal() {
    if (!modal) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
  }

  function isLeadTrigger(el) {
    if (!el || el.closest('[data-lead-form]')) return false;
    if (el.matches('[data-lead-trigger], .prod-btn')) return true;
    const text = (el.textContent || '').toLowerCase().replace(/\s+/g, ' ').trim();
    if (!text) return false;
    if (text.includes('whatsapp') || text.includes('каталог') || text === 'контакты') return false;
    return /(запрос|заявк|кп|подать|задать вопрос)/i.test(text);
  }

  async function handleLeadSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    enrichForm(form);

    const submit = form.querySelector('button[type="submit"], .btn-submit, .lead-modal-submit');
    const status = form.querySelector('.lead-form-status');
    const originalText = submit ? submit.textContent : '';

    function setStatus(text, type) {
      if (!status) return;
      status.textContent = text;
      status.classList.remove('is-success', 'is-error');
      if (type) status.classList.add(`is-${type}`);
    }

    if (submit) {
      submit.disabled = true;
      submit.textContent = 'Отправляем...';
    }
    setStatus('', null);

    try {
      const response = await fetch(form.getAttribute('action') || 'lead-submit.php', {
        method: 'POST',
        body: new FormData(form),
        headers: { 'Accept': 'application/json' }
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        throw new Error(data.message || 'Не удалось отправить заявку. Попробуйте позже или напишите в WhatsApp.');
      }
      setStatus('Готово! Заявка отправлена.', 'success');
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ event: 'stolab_lead_submit', form_type: form.querySelector('[name="form_type"]')?.value || 'request' });
      form.reset();
      if (modal && form.closest('#leadModal')) setTimeout(closeLeadModal, 1200);
    } catch (error) {
      setStatus(error.message || 'Ошибка отправки. Напишите нам в WhatsApp.', 'error');
    } finally {
      if (submit) {
        submit.disabled = false;
        submit.textContent = originalText;
      }
    }
  }

  saveUtm();

  document.addEventListener('click', function (event) {
    const trigger = event.target.closest('a, button');
    if (!isLeadTrigger(trigger)) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.stopImmediatePropagation) event.stopImmediatePropagation();
    openLeadModal({
      product: getProductContext(trigger),
      form_type: trigger.classList.contains('prod-btn') ? 'catalog' : 'request'
    });
  }, true);

  document.querySelectorAll('[data-lead-form]').forEach((form) => {
    enrichForm(form);
    form.addEventListener('submit', handleLeadSubmit);
    applyPhoneMask(form.querySelector('[name="phone"]'));
  });

  document.querySelectorAll('[data-lead-close]').forEach((el) => el.addEventListener('click', closeLeadModal));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeLeadModal();
  });

  window.stolabOpenLeadModal = openLeadModal;
})();
