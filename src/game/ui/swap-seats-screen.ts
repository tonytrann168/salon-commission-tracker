import { getLanguage, t } from '../i18n';
import { NAIL_ART_CONFIG } from '../nail-art/design';
import { SWAP_ITEMS, SWAP_SEATS_CONFIG, heardAsRequest, matchWish, mergeHeard, swapXp } from '../swap-seats';
import type { SwapItem, SwapWish, TechHeard } from '../swap-seats';
import type { TakeTechTurn, TechMessage } from '../tech-turn-transport';
import type { EnglishLevel, Phase, Translate } from '../types';
import { createHelpMeSayIt } from './help-me-say-it';
import { el } from './dom';
import './swap-seats-screen.css';

/**
 * Story 076 (owner 11-26): Swap seats. The player is the customer: her wish card (each item ticks ✓ once the nail tech
 * has understood it), the chat with the tech (Help me say it works here too), then "Your nails" drawn from what the
 * tech understood, and the wish against what she got, with the XP.
 */
export interface SwapSeatsOptions {
  wish: SwapWish;
  level: EnglishLevel;
  takeTurn: TakeTechTurn;
  translate: Translate;
  /** The tech's face (an image), drawn by the stage. */
  techFace: Promise<string | null>;
  /** "Your nails", drawn by the game's own nail renderer from what she understood. */
  drawNails: (heard: TechHeard) => Promise<string | null>;
  /** The visit is over: the XP to add (once). */
  onFinish: (xp: number) => void;
  onLeave: () => void;
}

/** One wish item, in English (what to say) with the Vietnamese under it in Vietnamese mode. */
function wishWords(item: SwapItem | 'task', wish: SwapWish): { en: string; vi: string } {
  const both = (key: Parameters<typeof t>[0]) => ({ en: t(key, undefined, 'en'), vi: t(key, undefined, 'vi') });
  switch (item) {
    case 'service':
      return both(`swap.service.${wish.service}`);
    case 'colour': {
      const colour = NAIL_ART_CONFIG.palette.find((p) => p.id === wish.colour);
      return { en: colour?.name.en ?? wish.colour, vi: colour?.name.vi ?? wish.colour };
    }
    case 'shape':
      return both(`station.shape.${wish.shape}`);
    case 'length':
      return both(`station.length.${wish.length}`);
    case 'art':
      return both(`swap.art.${wish.art}`);
    case 'task': {
      const task = SWAP_SEATS_CONFIG.tasks.find((x) => x.id === wish.task);
      return { en: task?.en ?? '', vi: task?.vi ?? '' };
    }
  }
}

export function createSwapSeatsScreen(host: HTMLElement, options: SwapSeatsOptions): HTMLElement {
  const { wish, level } = options;
  const tech = SWAP_SEATS_CONFIG.tech;
  const vi = getLanguage() === 'vi';
  const screen = el('section', 'screen swap-screen');

  // Header: the tech's face and name, and Leave.
  const header = el('div', 'swap-header');
  const face = el('img', 'swap-face');
  face.alt = tech.name;
  void options.techFace.then((src) => {
    if (src) face.src = src;
  });
  const titles = el('div', 'swap-titles');
  titles.append(el('strong', 'swap-title', `🔄 ${t('swap.title')}`), el('span', 'swap-sub', t('swap.sub', { name: tech.name })));
  const leave = el('button', 'chat-button secondary swap-leave', t('pause.leave'));
  leave.type = 'button';
  leave.dataset.sfx = 'close';
  leave.addEventListener('click', options.onLeave);
  header.append(face, titles);

  // Your wish: each item ticks once she has understood it.
  const card = el('section', 'swap-wish');
  card.append(el('h2', '', t('swap.wishTitle')));
  const chips = new Map<SwapItem | 'task', HTMLElement>();
  const list = el('ul', 'swap-chips');
  for (const item of [...SWAP_ITEMS, 'task'] as const) {
    const words = wishWords(item, wish);
    const chip = el('li', `swap-chip${item === 'task' ? ' swap-task' : ''}`);
    chip.dataset.item = item;
    const text = el('span', 'swap-chip-text');
    const en = el('strong', '', words.en);
    en.lang = 'en';
    text.append(en);
    if (vi) {
      const gloss = el('small', '', words.vi);
      gloss.lang = 'vi';
      text.append(gloss);
    }
    chip.append(el('span', 'swap-check', '✓'), text);
    list.append(chip);
    chips.set(item, chip);
  }
  card.append(list, el('p', 'swap-wish-note', t('swap.wishNote', { name: tech.name })));

  // The chat.
  const log = el('div', 'swap-log');
  log.setAttribute('aria-live', 'polite');
  const transcript: TechMessage[] = [{ role: 'tech', content: tech.greeting }];
  const bubble = (message: TechMessage): void => {
    const b = el('p', `swap-bubble ${message.role}`, message.content);
    b.lang = 'en';
    log.append(b);
    b.scrollIntoView({ block: 'nearest' });
  };
  bubble(transcript[0] as TechMessage);
  const status = el('p', 'swap-status');
  status.setAttribute('role', 'status');

  const form = el('form', 'swap-form');
  const input = el('textarea', 'chat-input swap-input');
  input.rows = 1;
  input.placeholder = t('swap.placeholder');
  input.setAttribute('aria-label', t('swap.placeholder'));
  input.lang = 'en';
  const help = el('button', 'chat-button secondary swap-help', t('help.button'));
  help.type = 'button';
  const send = el('button', 'chat-button swap-send', t('common.send'));
  send.type = 'submit';
  const buttons = el('div', 'swap-buttons');
  buttons.append(help, send);
  form.append(input, buttons);

  screen.append(header, card, log, status, form, leave);
  host.append(screen);

  let heard: TechHeard = {};
  let taskDone = false;
  let phase: Phase = 'consultation';
  let busy = false;
  let finished = false;
  const refreshChips = (): void => {
    const matched = matchWish(wish, heard, taskDone);
    for (const [item, chip] of chips) chip.classList.toggle('done', matched[item]);
  };

  const take = async (text: string): Promise<void> => {
    if (busy || finished || !text.trim()) return;
    busy = true;
    send.disabled = true;
    status.textContent = t('swap.thinking', { name: tech.name });
    // Once the chat starts, the wish card becomes a small strip that stays in view, so every ✓ is seen as it lands.
    card.classList.add('compact');
    const message: TechMessage = { role: 'customer', content: text.trim() };
    transcript.push(message);
    bubble(message);
    try {
      const turn = await options.takeTurn(transcript, phase, level, wish.task);
      transcript.push({ role: 'tech', content: turn.reply });
      bubble({ role: 'tech', content: turn.reply });
      heard = mergeHeard(heard, turn.heard);
      taskDone = taskDone || turn.taskDone;
      phase = turn.phase;
      status.textContent = '';
      refreshChips();
      if (phase === 'done') finish();
    } catch {
      transcript.pop();
      log.lastElementChild?.remove();
      input.value = text;
      status.textContent = t('swap.error');
    } finally {
      busy = false;
      send.disabled = false;
    }
  };
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const text = input.value;
    input.value = '';
    void take(text);
  });
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      form.requestSubmit();
    }
  });
  help.addEventListener('click', () => {
    const sheet = createHelpMeSayIt({
      level,
      translate: options.translate,
      onSend: (english) => {
        sheet.element.remove();
        void take(english);
      },
      onClose: () => sheet.element.remove(),
    });
    screen.append(sheet.element);
    sheet.focus();
  });

  /** The end: "Your nails" from what she understood, your wish against what you got, and the XP. */
  function finish(): void {
    if (finished) return;
    finished = true;
    form.remove();
    leave.remove();
    const matched = matchWish(wish, heard, taskDone);
    const xp = swapXp(matched);
    options.onFinish(xp);
    const results = el('section', 'swap-results');
    results.append(el('h2', '', t('swap.resultsTitle')));
    const photo = el('img', 'swap-nails');
    photo.alt = t('swap.yourNails');
    void options.drawNails(heard).then((src) => {
      if (src) photo.src = src;
      else photo.remove();
    });
    const table = el('ul', 'swap-compare');
    for (const item of [...SWAP_ITEMS, 'task'] as const) {
      const row = el('li', `swap-compare-row ${matched[item] ? 'good' : 'missed'}`);
      row.dataset.item = item;
      row.append(el('span', 'swap-mark', matched[item] ? '✓' : '✗'), el('span', '', `${t(`swap.item.${item}`)}: ${wishWords(item, wish)[vi ? 'vi' : 'en']}`));
      table.append(row);
    }
    const count = Object.values(matched).filter(Boolean).length;
    const done = el('button', 'chat-button swap-done', t('swap.back'));
    done.type = 'button';
    done.dataset.sfx = 'primary';
    done.addEventListener('click', options.onLeave);
    results.append(photo, el('p', 'swap-score', t('swap.score', { n: count, all: SWAP_ITEMS.length + 1 })), table, el('p', 'swap-xp', t('swap.xp', { xp })), done);
    screen.append(results);
    results.scrollIntoView({ block: 'start' });
  }

  refreshChips();
  return screen;
}

/** Her understanding as a nail request (for the stage's design photo). */
export { heardAsRequest };
