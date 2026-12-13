import { FEATURES, MODELS } from './automation-rules.js';
import { money } from './workspace-core.js';
export function founderTools(h) {
  const {
    node,
    txt,
    heading,
    panel,
    view,
    btn,
    form,
    field,
    confirm,
    submit,
    when,
    read,
    request,
    setNotice,
    table,
    titleCase,
    load,
  } = h;
  return async function controls(workspace) {
    const reload = () => controls(workspace);
    const { data: d } = await read('founder_get', { workspace });
    const g = d.gate;
    const model = node(
      'select',
      {},
      MODELS.map((m) => node('option', { value: m }, m))
    );
    model.value = g.model;
    const budget = field('Daily AI allowance in paise', {
      type: 'number',
      min: 0,
      max: 1000000,
      required: true,
      step: 1,
      value: g.daily_limit,
    });
    const checks = FEATURES.map((key) => {
      const external = !['automatic', 'bookings', 'orders', 'quotes'].includes(key);
      const disabled = external && !d.approved.includes(key);
      const el = node('input', {
        type: 'checkbox',
        disabled,
        checked: !disabled && g.features.includes(key),
      });
      return {
        key,
        el,
        wrap: node(
          'label',
          { class: 'check' },
          el,
          titleCase(key) + (disabled ? ' · API approval needed' : '')
        ),
      };
    });
    const yes = confirm('I approve these specific permissions and the daily limit for this business.');
    const stop = btn(
      g.stopped ? 'Remove platform stop' : 'Stop automation',
      async () => {
        if (g.stopped && !window.confirm('Allow the business to resume queued work?')) return;
        await request('founder_stop', {
          workspace,
          version: g.version,
          stopped: !g.stopped,
          confirmed: true,
        });
        await reload();
      },
      g.stopped ? 'secondary' : 'danger'
    );
    const retry = (j) =>
      btn('Retry', async () => {
        if (!window.confirm('Retry this failed event under the current owner rules?')) return;
        await request('founder_retry', {
          workspace,
          id: j.id,
          updated: j.updated_at,
          state: j.state,
          decision: 'retry',
          confirmed: true,
        });
        await reload();
      });
    const usage = d.usage;
    view.replaceChildren(
      heading(
        d.name,
        'Business permissions · ' +
          (g.stopped
            ? 'Stopped by platform'
            : d.control.stopped
              ? 'Paused by owner'
              : titleCase(d.control.mode) + ' mode'),
        [btn('Businesses', () => load('businesses')), stop]
      ),
      panel(
        txt('h2', 'Feature access'),
        txt(
          'p',
          'API decisions, owner consent and valid server credentials are also required for external actions.',
          'muted'
        ),
        form(
          async () => {
            await request('founder_save', {
              workspace,
              version: g.version,
              stopped: g.stopped,
              model: model.value,
              daily_limit: Number(budget.el.value),
              features: checks.filter((x) => x.el.checked).map((x) => x.key),
              confirmed: true,
            });
            await reload();
            setNotice('Permissions saved.');
          },
          node(
            'div',
            { class: 'form-grid' },
            checks.map((x) => x.wrap)
          ),
          node(
            'div',
            { class: 'form-grid' },
            node('label', { class: 'field' }, 'Assistant model', model),
            budget.wrap
          ),
          txt(
            'p',
            'Today · ' +
              usage.runs +
              ' gateway attempts · ' +
              usage.tokens +
              ' reported tokens · ' +
              money(usage.budget_used) +
              ' estimated or reserved · ' +
              usage.unpriced +
              ' without cost data',
            'fine'
          ),
          yes.wrap,
          submit('Save permissions')
        )
      ),
      panel(
        txt('h2', 'Exceptions'),
        d.failures.length
          ? table(
              ['Event', 'Outcome', 'Time', 'Action'],
              d.failures.map((j) => [
                titleCase(j.kind),
                titleCase(j.reason),
                when(j.updated_at),
                j.state === 'uncertain' ||
                ['customer_requested_help', 'image_needs_review', 'no_approved_answer'].includes(j.reason)
                  ? 'Owner review'
                  : retry(j),
              ])
            )
          : txt('p', 'No exceptions.', 'muted')
      ),
      panel(
        txt('h2', 'Permission history'),
        d.history.length
          ? table(
              ['Time', 'Action', 'Actor', 'Changes'],
              d.history.map((x) => [
                when(x.created_at),
                titleCase(x.action),
                x.actor,
                JSON.stringify(x.detail),
              ])
            )
          : txt('p', 'No changes yet.', 'muted')
      )
    );
  };
}
