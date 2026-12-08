const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { load, createUiImports } = require('./helpers/wf04.cjs');

test('Operator alert navigation exposes only the sources for the enterprise plan', () => {
  const { getOperatorAlertSources } = load('src/routes/navigation.ts');
  assert.deepEqual([...getOperatorAlertSources('Subscription')], ['AI', 'RULE_FALLBACK']);
  assert.deepEqual([...getOperatorAlertSources('Free')], ['RULE']);
  assert.deepEqual([...getOperatorAlertSources()], []);
  for (const lang of ['vi', 'en']) {
    const { AlertNavigationGroup } = load('src/layouts/AlertNavigationGroup.tsx', createUiImports(lang));
    const { translations } = load('src/config/translations.ts');
    const labels = translations[lang].nav.items;
    const html = renderToStaticMarkup(React.createElement(AlertNavigationGroup, { alertPlan: 'Subscription', activeAlertSource: 'AI' }));
    assert.ok(html.includes(labels.aiAlerts) && html.includes(labels.fallbackAlerts));
    assert.ok(!html.includes(labels.ruleAlerts));
    assert.ok(html.includes('aria-current="page"'));
    const free = renderToStaticMarkup(React.createElement(AlertNavigationGroup, { alertPlan: 'Free' }));
    assert.ok(free.includes(labels.ruleAlerts));
    assert.ok(!free.includes(labels.aiAlerts) && !free.includes(labels.fallbackAlerts));
  }
});
