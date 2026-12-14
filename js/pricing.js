(() => {
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  document.querySelectorAll('.pricing').forEach(section => {
    const toggle = section.querySelector('.billing-toggle');
    const radios = section.querySelectorAll('input[name="billing"]');
    const amount = section.querySelector('[data-premium-amount]');
    const detail = section.querySelector('[data-premium-detail]');
    const guarantee = section.querySelector('[data-premium-guarantee]');
    const skips = section.querySelector('[data-skip-allowance]');
    const upgrade = section.querySelector('[data-upgrade-link]');
    if (!toggle || !amount || !detail || !guarantee || !skips || !upgrade) return;

    let currentPrice = Number.parseFloat(amount.textContent.replace(/[^\d.]/g, '')) || 5;
    let priceAnimation = 0;

    function setAmount(value) {
      currentPrice = value;
      amount.textContent = `$${value.toFixed(2)}`;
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
      detail.textContent = yearly ? '$60.00 charged today, then yearly' : '$8.00 charged today, then monthly';
      guarantee.textContent = yearly ? '30-day money-back guarantee' : '7-day money-back guarantee';
      skips.textContent = yearly ? '30 skips allowance' : '15 skips allowance';
      upgrade.href = `https://app.luzora.app/checkout?plan=${yearly ? 'yearly' : 'monthly'}&from=pricing`;
    }

    radios.forEach(radio => radio.addEventListener('change', () => render(true)));
    render();
  });
})();
