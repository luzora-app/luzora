(() => {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  document.querySelectorAll('.pricing').forEach(section => {
    const toggle = section.querySelector('.billing-toggle');
    const radios = section.querySelectorAll('input[name="billing"]');
    const amount = section.querySelector('[data-premium-amount]');
    const detail = section.querySelector('[data-premium-detail]');
    const guarantee = section.querySelector('[data-premium-guarantee]');
    const upgrade = section.querySelector('[data-upgrade-link]');
    if (!toggle || !amount || !detail || !guarantee || !upgrade) return;

    let currentPrice = Number.parseFloat(amount.textContent.replace(/[^\d.]/g, '')) || 5;
    let priceAnimation = 0;
    let currency = 'USD';

    // Pro is charged in USD. Other currencies are a rough guide only, from
    // fixed reference rates; update them now and then.
    const RATES = {
      USD: { rate: 1, symbol: '$', digits: 2 },
      NGN: { rate: 1550, symbol: '₦', digits: 0 },
      GHS: { rate: 12.5, symbol: 'GH₵', digits: 0 },
      KES: { rate: 129, symbol: 'KSh ', digits: 0 },
      UGX: { rate: 3700, symbol: 'USh ', digits: 0 },
      XOF: { rate: 570, symbol: 'CFA ', digits: 0 },
    };
    const money = (usd) => {
      const c = RATES[currency];
      return `${c.symbol}${(usd * c.rate).toLocaleString('en-US', { minimumFractionDigits: c.digits, maximumFractionDigits: c.digits })}`;
    };

    function setAmount(value) {
      currentPrice = value;
      amount.textContent = `${currency === 'USD' ? '' : '≈ '}${money(value)}`;
    }

    function animateAmount(target) {
      if (priceAnimation) window.cancelAnimationFrame(priceAnimation);
      if (reduceMotion.matches || currentPrice === target) {
        setAmount(target);
        return;
      }

      const startPrice = currentPrice;
      const startTime = performance.now();
      const duration = 480;
      function frame(now) {
        const progress = Math.min((now - startTime) / duration, 1);
        setAmount(Math.round(startPrice + (target - startPrice) * progress));
        if (progress < 1) priceAnimation = window.requestAnimationFrame(frame);
        else priceAnimation = 0;
      }
      priceAnimation = window.requestAnimationFrame(frame);
    }

    function render(animate = false) {
      const yearly = section.querySelector('input[name="billing"]:checked')?.value !== 'monthly';
      toggle.dataset.billing = yearly ? 'yearly' : 'monthly';
      const targetPrice = yearly ? 5 : 8;
      if (animate) animateAmount(targetPrice);
      else setAmount(targetPrice);
      const charged = yearly ? '$60.00' : '$8.00';
      const local = currency === 'USD' ? '' : ` (≈ ${money(yearly ? 60 : 8)})`;
      detail.textContent = `${charged}${local} charged today, then ${yearly ? 'yearly' : 'monthly'}`;
      guarantee.textContent = yearly ? '30-day money-back guarantee' : '7-day money-back guarantee';
      upgrade.href = `https://app.luzora.app/checkout?plan=${yearly ? 'yearly' : 'monthly'}&from=pricing`;
    }

    radios.forEach(radio => radio.addEventListener('change', () => render(true)));

    // Currency picker: a button and a listbox, by mouse or keyboard.
    const picker = section.querySelector('[data-currency-picker]');
    if (picker) {
      const button = picker.querySelector('.currency__button');
      const list = picker.querySelector('.currency__list');
      const label = picker.querySelector('[data-currency-label]');
      const options = [...list.querySelectorAll('[role="option"]')];
      let active = 0;
      const mark = (i) => {
        active = (i + options.length) % options.length;
        options.forEach((o, j) => { if (j === active) o.dataset.active = ''; else delete o.dataset.active; });
        list.setAttribute('aria-activedescendant', options[active].id);
      };
      const close = (focus = true) => {
        list.hidden = true;
        button.setAttribute('aria-expanded', 'false');
        if (focus) button.focus();
      };
      const open = () => {
        list.hidden = false;
        button.setAttribute('aria-expanded', 'true');
        mark(Math.max(0, options.findIndex(o => o.dataset.currency === currency)));
        list.focus();
      };
      const choose = (o) => {
        currency = o.dataset.currency;
        options.forEach(x => x.setAttribute('aria-selected', String(x === o)));
        label.textContent = currency;
        button.setAttribute('aria-label', `Currency: ${o.querySelector('.currency__name').textContent}`);
        render();
        close();
      };
      button.addEventListener('click', () => (list.hidden ? open() : close()));
      options.forEach((o, i) => {
        o.addEventListener('click', () => choose(o));
        o.addEventListener('pointermove', () => mark(i));
      });
      list.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown') { e.preventDefault(); mark(active + 1); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); mark(active - 1); }
        else if (e.key === 'Home') { e.preventDefault(); mark(0); }
        else if (e.key === 'End') { e.preventDefault(); mark(options.length - 1); }
        else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(options[active]); }
        else if (e.key === 'Escape' || e.key === 'Tab') close(e.key === 'Escape');
      });
      document.addEventListener('pointerdown', (e) => { if (!list.hidden && !picker.contains(e.target)) close(false); });
    }

    // See more: each card's list opens on its own.
    section.querySelectorAll('[data-see-more]').forEach(toggleButton => {
      const card = toggleButton.closest('.price-card');
      toggleButton.addEventListener('click', () => {
        const expanded = toggleButton.getAttribute('aria-expanded') !== 'true';
        toggleButton.setAttribute('aria-expanded', String(expanded));
        if (expanded) card.dataset.expanded = ''; else delete card.dataset.expanded;
        toggleButton.firstChild.textContent = expanded ? 'See less' : 'See more';
      });
    });

    render();
  });
})();
