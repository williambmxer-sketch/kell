import test from 'node:test';
import assert from 'node:assert/strict';
import { createPwaInstallController } from '../hooks/usePwaInstall.ts';

const createWindow = (standalone = false) => {
  const target = new EventTarget();
  const mode = Object.assign(new EventTarget(), { matches: standalone });
  target.matchMedia = () => mode;
  return { target, mode };
};

const makePrompt = outcome => {
  let calls = 0;
  const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
    prompt: async () => { calls++; },
    userChoice: Promise.resolve({ outcome })
  });
  return { event, calls: () => calls };
};

test('oferece instalação somente quando o navegador disponibiliza o diálogo', async () => {
  const { target } = createWindow();
  const controller = createPwaInstallController(target);
  assert.equal(controller.getSnapshot(), false);
  const dismissed = makePrompt('dismissed');
  target.dispatchEvent(dismissed.event);
  assert.equal(dismissed.event.defaultPrevented, true);
  assert.equal(controller.getSnapshot(), true);
  await controller.install();
  assert.equal(dismissed.calls(), 1);
  assert.equal(controller.getSnapshot(), false);
  await controller.install();
  assert.equal(dismissed.calls(), 1);

  const accepted = makePrompt('accepted');
  target.dispatchEvent(accepted.event);
  await controller.install();
  assert.equal(accepted.calls(), 1);
  assert.equal(controller.getSnapshot(), false);
  target.dispatchEvent(makePrompt('accepted').event);
  assert.equal(controller.getSnapshot(), false);
  controller.dispose();
});

test('oculta a instalação em janela independente ou após appinstalled', () => {
  const standalone = createWindow(true);
  const installed = createPwaInstallController(standalone.target);
  standalone.target.dispatchEvent(makePrompt('accepted').event);
  assert.equal(installed.getSnapshot(), false);
  installed.dispose();

  const { target, mode } = createWindow();
  const controller = createPwaInstallController(target);
  target.dispatchEvent(makePrompt('dismissed').event);
  target.dispatchEvent(new Event('appinstalled'));
  assert.equal(controller.getSnapshot(), false);
  controller.dispose();

  const other = createWindow();
  const changing = createPwaInstallController(other.target);
  other.target.dispatchEvent(makePrompt('dismissed').event);
  other.mode.matches = true;
  other.mode.dispatchEvent(new Event('change'));
  assert.equal(changing.getSnapshot(), false);
  changing.dispose();
});

test('mantém ajuda disponível sem evento e recupera o convite capturado cedo', async () => {
  const { target } = createWindow();
  const early = makePrompt('dismissed');
  target.__kellPwaPrompt = early.event;
  const controller = createPwaInstallController(target);
  assert.equal(controller.getStatus(), 'available');
  await controller.install();
  assert.equal(early.calls(), 1);
  assert.equal(controller.getStatus(), 'manual');
  assert.equal(target.__kellPwaPrompt, undefined);
  target.dispatchEvent(new Event('appinstalled'));
  assert.equal(controller.getStatus(), 'installed');
  controller.dispose();
});
