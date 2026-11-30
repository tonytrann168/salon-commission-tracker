import { pedicureRequest } from './game/nail-art/design';
import { afterLeaving } from './game/pause';
import { bringsPicture, referenceTarget } from './game/reference';
import { planHangnail } from './game/hangnail';
import { DAILY_CONFIG, NEW_PLAY, liveStreak as playStreak, welcomeCoins } from './game/daily';
import { createPathScreen } from './game/ui/path-screen';
import { createLessonScreen } from './game/ui/lesson-screen';
import { PATH_CONFIG, finishNode, startNextDay } from './game/path';
import type { BookedService, PathNode } from './game/path';
import { companionSpeech } from './game/companion-voice';
import { ACCOUNT_EVENT, createHomeStatus } from './game/ui/home-status';
import { createMenuSetupScreen } from './game/ui/menu-setup';
import { MENU_CONFIG, menuItems, orderFor } from './game/menu';
import { comboScore, comboStages } from './game/combo';
import { installUiSounds } from './game/ui/ui-sound-listener';
import { VISIT_SAVE_KEY, parseVisitSave, visitSaveOf } from './game/visit-save';
import type { VisitSave } from './game/visit-save';
import { createResumeCard } from './game/ui/resume-card';
import { SWAP_SEATS_CONFIG, heardAsRequest, wishFor } from './game/swap-seats';
import { createSwapSeatsScreen } from './game/ui/swap-seats-screen';
import { fetchTechTurn } from './game/tech-turn-transport';
import type { Container, Rectangle } from 'pixi.js';
import { GALLERY_CONFIG, addToGallery } from './game/gallery';
import type { FixOutcome } from './game/fix-requests';
import type { SceneName, Stage } from './game/stage';
import { createAppointment } from './game/appointment';
import { createFetchTransport } from './game/client-turn-transport';
import { createGradeTransport } from './game/grade-appointment-transport';
import { DEFAULT_CLIENT } from './game/clients/default-client';
import { ROSTER, clientsByDifficulty, pickShift } from './game/clients/roster';
import { createClientPicker } from './game/ui/client-picker';
import { NAIL_ART_CONFIG } from './game/nail-art/design';
import { applyAppointment, dailyChallenge, dailyDoneToday, liveStreak, rankUnlocking, stationPalette, unlockedDifficulties, upgradeEffects, hashDay } from './game/progression';
import { loadSave, writeSave } from './game/save';
import { afterHello, localDay } from './game/bestie-memory';
import { celebrationsFor, createProgressPanel } from './game/ui/progress-panel';
import { celebrate } from './game/ui/celebration';
import { companionIdentity, loadCompanion } from './game/companion';
import { createDressUpScreen, createMeetScreen } from './game/ui/companion-screens';
import { gainFriendship } from './game/ui/friendship';
import { createStaleBuildGuard, isChunkLoadError } from './game/stale-build';
import { SCENARIOS, SCENARIO_ODDS, applyScenario, eligibleScenarios, feetScenario, getScenario, pickScenario } from './game/scenarios';
import type { Scenario } from './game/scenarios';
import { startTour } from './game/ui/tour';
import { feedbackButton } from './game/ui/feedback-sheet';
import { SCORING_CONFIG } from './game/scoring';
import { createTitleMenu } from './game/ui/title-menu';
import { createBestieTransport } from './game/bestie';
import { createTranslateTransport } from './game/translate-transport';
import { createTranslationCache } from './game/translation-cache';
import { getClientVoiceEnabled, setClientVoiceEnabled, getCorrectionsEnabled, getEnglishLevel, getHelpLanguage, getHintsEnabled, chooseEnglishLevel, setHelpLanguage } from './game/settings';
import { loadMemory } from './game/bestie-memory';
import { createCorrectionsTransport } from './game/learning/corrections';
import { addPhrases, loadPhrasebook, savePhrasebook } from './game/learning/phrasebook';
import { createPhrasebookScreen } from './game/ui/phrasebook-screen';
import { askForInvite, getSession } from './game/ui/invite-screen';
import { openPracticeSheet } from './game/ui/practice-sheet';
import { createBrowserVoice, withSpeakingSignal } from './game/voice';
import { withNaturalVoice } from './game/natural-voice';
import type { AudioLike } from './game/natural-voice';
import { describeDesign } from './game/nail-art/match';
import type { MatchResult } from './game/nail-art/match';
import type { NailDesign } from './game/nail-art/design';
import { createAudioEngine } from './game/audio';
import { emitSound } from './game/sound-events';
import type { SpeechHost } from './game/voice';
import { createLearningPanel, createLevelChangePanel } from './game/ui/recap-screen';
import { applyDocumentLanguage, companionParams, fillTemplate, getLanguage, t } from './game/i18n';
import { nextTagline, taglineText } from './game/taglines';
import { loadRecent, saveRecent } from './game/fresh-lines';
import { createDebriefPanel } from './game/ui/bestie-panel';
import { el } from './game/ui/dom';
import { createLevelPicker } from './game/ui/level-picker';
import { createResultsScreen } from './game/ui/results-screen';
import { createSettingsScreen } from './game/ui/settings-screen';
import { DIFFICULTIES } from './game/types';
import type { ClientPersona, EnglishLevel, Grading, Outcome } from './game/types';
import type { ScoreResult } from './game/scoring';
import './game/ui/global.css';
import './game/ui/comfort.css';
import './game/ui/press.css';
import { applyComfort } from './game/comfort';
import { installErrorHandling } from './game/ui/error-screen';
import { APP_VERSION } from './game/feedback';
import { markWhatsNewSeen, notesFor, shouldShowWhatsNew, whatsNewSeen } from './game/whats-new';
import { openWhatsNew } from './game/ui/whats-new';
import { getAccount, useCloudForTesting } from './game/account/account';
import { accountNudge, createAccountSection, openSignInSheet, showSyncOutcome } from './game/ui/account-panel';
import { createWelcomeScreen } from './game/ui/welcome-screen';
import { isBackedUp } from './game/backup';
import { onStoredWrite, readStored, writeStored } from './game/safe-storage';
import { CORNER_SEEN_KEY, shouldCue } from './game/corner';
import { SEASON_KEY, activeSeason, giftDue, openGift, parseSeasonState, seasonOverride, seasonPalette, seasonStickers } from './game/seasons';
import type { Season } from './game/seasons';


/** Story 068: the iPhone silent-switch hint was shown once. */
const SILENT_HINT_KEY = 'salon.silentHint';

/** 057a part 2: the welcome front page was answered on this phone (an account, or play without one). */
const WELCOME_KEY = 'salon.welcomeDone';

async function boot(): Promise<void> {
  const host = document.getElementById('app');
  if (!host) throw new Error('#app element missing');
  const appHost: HTMLElement = host;
  applyDocumentLanguage();
  // Story 023: text size, reduced motion and contrast from the saved comfort settings.
  applyComfort();
  // Story 025: accounts (only when this build has the account settings). Saved changes go up after a quiet moment;
  // a remembered session is matched with the cloud at start.
  onStoredWrite((key) => {
    if (isBackedUp(key)) getAccount()?.changed();
  });
  const account = getAccount();
  // 057a part 2: the top bar's account button follows the account (a restored session, sign in, sign out).
  account?.onChange(() => window.dispatchEvent(new Event(ACCOUNT_EVENT)));
  if (account) void account.start().then((outcome) => (outcome.kind !== 'error' || navigator.onLine) && showSyncOutcome(appHost, outcome));
  // Dev builds only: evidence scripts swap in a stand-in cloud.
  if (import.meta.env.DEV) (window as unknown as { salonUseCloud?: typeof useCloudForTesting }).salonUseCloud = useCloudForTesting;
  // Hosted preview only (VITE_INVITE_GATE=1, set by scripts/build-preview.mjs): ask for an invite code first.
  // Tester codes the owner lists in UNLOCK_ALL_CODES open every client difficulty; the server decides, each load.
  let unlockAll = false;
  // Story 018: offline the invite check can't run; the title opens and Start explains a connection is needed (the
  // server still needs the cookie for every AI call).
  if (import.meta.env.VITE_INVITE_GATE === '1' && navigator.onLine) {
    if (!(await getSession()).signedIn) await askForInvite(host);
    unlockAll = (await getSession()).unlockAll;
  } else if (navigator.onLine) {
    // Story 071: without the invite gate the server can still say a tester session unlocks everything (the testers'
    // next-client chooser); anywhere without a session route this is simply "no". Asked once, in the background.
    void getSession().then((session) => {
      unlockAll = session.unlockAll;
    });
  }

  // A new deploy while the game is open: an old lazy chunk is gone → "New version!" and one reload (never a loop).
  const staleBuild = createStaleBuildGuard({
    storage: (() => {
      try {
        return window.sessionStorage;
      } catch {
        return null;
      }
    })(),
    reload: () => window.location.reload(),
    note: (kind) => showNote(t(kind === 'updating' ? 'app.updating' : navigator.onLine ? 'app.loadFailed' : 'title.needsConnection')),
    now: () => Date.now(),
    online: () => navigator.onLine,
  });
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    staleBuild.chunkFailed();
  });
  /** Load a lazy part of the game; a failure is handled as a stale build (or no connection) and rethrown. */
  const lazy = async <T>(load: () => Promise<T>): Promise<T> => {
    try {
      return await load();
    } catch (error) {
      staleBuild.chunkFailed();
      throw error;
    }
  };

  // Story 018: PixiJS and everything drawn with it load in the background; the HTML title menu shows at once.
  const stageReady: Promise<Stage> = lazy(() => import('./game/stage'))
    .then((module) => module.createStage(appHost))
    .then((stage) => {
      // Only a stage that really started proves the build's files are all there.
      staleBuild.loadedOk();
      return stage;
    })
    .catch((error: unknown) => {
      // PixiJS loads its own parts while starting: a stale one of those is the same "new version" case.
      if (isChunkLoadError(error)) staleBuild.chunkFailed();
      throw error;
    });
  let scene: SceneName = 'title';
  const showScene = (next: SceneName): void => {
    scene = next;
    void stageReady.then((stage) => stage.show(scene)).catch(() => undefined);
  };
  let teardownDom: () => void = () => undefined;

  // Story 042: one tagline per visit (page load), never one of the last few.
  const taglinePick = nextTagline(loadRecent('tagline'), Math.random());
  saveRecent('tagline', taglinePick.recent);
  const visitTagline = taglinePick.pick;
  const showTitle = () => {
    teardownDom();
    // Story 013: the first open of the day is Mai's daily hello (a little friendship; a new level gets her card).
    gainFriendship((memory) => afterHello(memory, localDay()));
    showScene('title');
    const menu = createTitleMenu(host, startAppointment, showSettings, showPhrasebook, showShop, showProfile, showCorner, shouldCue(readStored(CORNER_SEEN_KEY)), {
      // Story 042: this visit's line, in the current language (companion tokens filled).
      tagline: fillTemplate(taglineText(visitTagline, getLanguage()), companionParams()),
      // Story 041: EN | VI switches the whole interface at once (the same setting as full Vietnamese mode).
      language: getLanguage(),
      onLanguage: (language) => {
        setHelpLanguage(language === 'vi' ? 'full' : 'tap');
        applyDocumentLanguage();
        showTitle();
      },
      onMenu: () => showMenuSetup(false, showTitle),
    });
    // Story 025: once, after a few appointments, the companion suggests an account.
    const account = getAccount();
    // 054 fix: the suggestion is a compact banner in the companion's greeting's place (it is her speaking), so the
    // menu never grows over the companion or the title; the greeting comes back when it is closed.
    const greeting = menu.querySelector('.bestie-greeting');
    const nudge = account ? accountNudge(host, account, loadSave().appointments, () => greeting && menu.prepend(greeting)) : null;
    if (nudge) {
      if (greeting) greeting.replaceWith(nudge);
      else menu.prepend(nudge);
    }
    // Story 028: during a season, the companion's daily gift (Tết: a lì xì envelope of in-game tips; free).
    const season = activeSeason(localDay(), seasonOverride());
    const seasonState = parseSeasonState(readStored(SEASON_KEY));
    if (season && giftDue(seasonState, season, localDay())) menu.prepend(seasonGiftCard(season));
    // Story 027: the "tap me" cue appears only once the companion is drawn (the menu shows before PixiJS loads).
    void stageReady
      .then(() => requestAnimationFrame(() => requestAnimationFrame(() => menu.querySelector('.companion-cue')?.classList.add('ready'))))
      .catch(() => undefined);
    // Story 034: after an update, What's new once (a first run has nothing new: it is marked seen quietly).
    const firstRun = !loadCompanion().chosen;
    if (shouldShowWhatsNew(APP_VERSION, whatsNewSeen(), firstRun)) openWhatsNew(appHost, notesFor(APP_VERSION)!);
    if (whatsNewSeen() !== APP_VERSION) markWhatsNewSeen(APP_VERSION);
    // Owner decision (two currencies): a one-time welcome gift of coins, for new players and saves from before coins.
    if (!loadSave().coinsWelcomed) {
      writeSave(welcomeCoins(loadSave()));
      showNote(t('coins.welcome', { coins: DAILY_CONFIG.coins.welcome }));
    }
    // Story 056, 057a part 2: the ONE top bar: streak, coins, tips and the account button; today's gift below it.
    menu.append(
      createHomeStatus(appHost, {
        load: loadSave,
        save: writeSave,
        today: localDay(),
        ...(account
          ? {
              avatar: () => ({
                signedIn: account.user !== null,
                initial: (account.user?.email.trim()[0] ?? '').toUpperCase(),
                onClick: () => (account.user ? openAccountSheet(account, showTitle) : openSignInSheet(appHost, account, { onDone: showTitle })),
              }),
            }
          : {}),
      }),
    );
    teardownDom = () => menu.remove();
  };

  /** 057a part 2: "Your account" from the top bar: the email, Sign out, Delete (the Settings section, in a sheet). */
  const openAccountSheet = (account: NonNullable<ReturnType<typeof getAccount>>, onClose: () => void) => {
    const overlay = el('div', 'feedback-overlay');
    const sheet = el('section', 'feedback-sheet account-sheet account-home-sheet');
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    sheet.setAttribute('aria-label', t('account.yourAccount'));
    const close = el('button', 'chat-button secondary account-sheet-close', t('common.back'));
    close.type = 'button';
    close.addEventListener('click', () => {
      overlay.remove();
      onClose();
    });
    sheet.append(createAccountSection(appHost, account), close);
    overlay.append(sheet);
    appHost.append(overlay);
    close.focus({ preventScroll: true });
  };

  /** 057a part 2 (owner request): the welcome front page, on a first open while not signed in. */
  const showWelcome = (account: NonNullable<ReturnType<typeof getAccount>>) => {
    teardownDom();
    showScene('title');
    const done = () => {
      writeStored(WELCOME_KEY, '1');
      showTitle();
    };
    const screen = createWelcomeScreen(host, {
      onCreate: () => openSignInSheet(appHost, account, { mode: 'signUp', onDone: done }),
      onSignIn: () => openSignInSheet(appHost, account, { mode: 'signIn', onDone: done }),
      onGuest: done,
    });
    teardownDom = () => screen.remove();
  };

  const showSettings = () => {
    teardownDom();
    const screen = createSettingsScreen(host, showTitle, () => showDressUp(showSettings));
    teardownDom = () => screen.remove();
  };

  /** Story 007: the shop and the profile. */
  const showShop = async () => {
    const module = await lazy(() => import('./game/ui/shop-screen')).catch(() => null);
    if (!module) return;
    const { createShopScreen } = module;
    teardownDom();
    const screen = createShopScreen(host, { load: loadSave, save: writeSave, onBack: showTitle });
    teardownDom = () => screen.remove();
  };

  const showProfile = async () => {
    const module = await lazy(() => import('./game/ui/profile-screen')).catch(() => null);
    if (!module) return;
    const { createProfileScreen } = module;
    teardownDom();
    const screen = createProfileScreen(host, { save: loadSave(), today: localDay(), onBack: showTitle, onDressUp: () => showDressUp(showProfile) });
    teardownDom = () => screen.remove();
  };

  /** Story 021: tap the companion on the title. */
  const showCorner = async () => {
    const module = await lazy(() => import('./game/ui/companion-corner')).catch(() => null);
    if (!module) return;
    teardownDom();
    // Story 027: the corner has been found; the title's "tap me" cue goes away for good.
    writeStored(CORNER_SEEN_KEY, '1');
    const screen = module.createCompanionCorner(host, showTitle);
    teardownDom = () => screen.remove();
  };

  const showPhrasebook = () => {
    teardownDom();
    const screen = createPhrasebookScreen(host, showTitle, practice);
    teardownDom = () => screen.remove();
  };

  /** First appointment: the player picks an English level before anything starts. */
  const showLevelPicker = () => {
    teardownDom();
    const screen = el('section', 'screen');
    const title = el('h1', '', t('level.pickerTitle'));
    const back = el('button', 'chat-button secondary', t('common.back'));
    back.type = 'button';
    back.addEventListener('click', showTitle);
    screen.append(
      title,
      createLevelPicker({
        current: null,
        onPick: (level) => {
          if (chooseEnglishLevel(level)) applyDocumentLanguage();
          toClients();
        },
      }),
      back,
    );
    host.appendChild(screen);
    teardownDom = () => screen.remove();
  };

  const gradeAppointment = createGradeTransport();
  // Story 013: every bestie and corrections request carries the companion's name and gender.
  // Story 036: the client in the chair, so Vietnamese help uses that client's own words (Tom says "anh").
  let currentClientId: string | undefined;
  const bestie = createBestieTransport(companionIdentity, () => currentClientId);
  const corrections = createCorrectionsTransport(companionIdentity, () => currentClientId);
  // Voice: the phone's own speech recognition and synthesis (story 004). No key, nothing on the server.
  // Music and sound (story 012): silent until the first tap; music ducks while anything is spoken.
  const audio = createAudioEngine({
    createContext: () => {
      const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      return Context ? new Context() : null;
    },
    setInterval: (handler, ms) => window.setInterval(handler, ms),
    clearInterval: (id) => window.clearInterval(id),
    addEventListener: (type, listener, options) => window.addEventListener(type, listener, options),
    removeEventListener: (type, listener, options) => window.removeEventListener(type, listener, options),
    isHidden: () => document.visibilityState === 'hidden',
  });
  // Story 068: on an iPhone the ring/silent switch mutes web audio: a gentle hint, once, at the first tap.
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isIOS && readStored(SILENT_HINT_KEY) !== '1') {
    const hint = (): void => {
      window.removeEventListener('pointerdown', hint, true);
      writeStored(SILENT_HINT_KEY, '1');
      window.setTimeout(() => showNote(t('audio.silentHint')), 800);
    };
    window.addEventListener('pointerdown', hint, true);
  }
  // Story 037: natural voices from the server when it has them; the browser's voice otherwise.
  const voice = withSpeakingSignal(
    withNaturalVoice(createBrowserVoice(window as unknown as SpeechHost), { fetch: (input, init) => fetch(input, init), createAudio: () => new Audio() as unknown as AudioLike }),
    (speaking) => audio.duck(speaking),
  );
  /** Pronunciation practice, where the phone can listen. Uses the saved level (Beginner if none yet). */
  const practice = voice.canListen
    ? (line: string) => openPracticeSheet(host, { voice, line, level: getEnglishLevel() ?? 'beginner' })
    : undefined;
  const rawTranslate = createTranslateTransport();
  const translateTransport: typeof rawTranslate = (text, direction, level, clientId) => rawTranslate(text, direction, level, clientId ?? currentClientId);
  // Every client's opening line is fixed text, so its translation is also kept on the device.
  const translations = createTranslationCache(translateTransport, [...ROSTER.map((client) => client.openingLine), ...SCENARIOS.map((scenario) => scenario.openingLine)], () => currentClientId);

  /** Story 006: the clients still to come in a shift (empty outside a shift) and its size. */
  let shift: { queue: ClientPersona[]; total: number } = { queue: [], total: 0 };
  const SHIFT_SIZE = 3;
  const NOTE_MS = 4000;
  /** Let the stars land before a celebration card covers them. */
  const CELEBRATE_DELAY_MS = 900;

  const startAppointment = () => {
    // Inside the Start tap: lets the client's voice play on iPhone (story 004).
    voice.unlock();
    // Story 018: clients are AI, so offline the title explains instead of starting.
    if (!navigator.onLine) return showNote(t('title.needsConnection'));
    // Story 013: the first time, meet your bestie (female or male, and a name) before anything else.
    if (!loadCompanion().chosen) return showMeet();
    if (getEnglishLevel() === null) showLevelPicker();
    else toClients();
  };

  /** Story 054: the salon menu set up once before the first client (also older saves); from home, view or edit. */
  const showMenuSetup = (firstTime: boolean, next: () => void) => {
    teardownDom();
    const screen = createMenuSetupScreen(host, { firstTime, onDone: next });
    teardownDom = () => screen.remove();
  };
  const toClients = () => (loadSave().menuConfirmed ? showPath() : showMenuSetup(true, showPath));

  const showMeet = () => {
    teardownDom();
    const screen = createMeetScreen(host, () => {
      applyDocumentLanguage();
      if (getEnglishLevel() === null) showLevelPicker();
      else toClients();
    });
    teardownDom = () => screen.remove();
  };

  const showDressUp = (back: () => void) => {
    teardownDom();
    const screen = createDressUpScreen(host, back);
    teardownDom = () => screen.remove();
  };

  /** The client picker's faces: each client's placeholder portrait (neutral), drawn once and kept as an image. */
  const faces = new Map<string, Promise<string | null>>();
  const FACE_PX = 96;
  const faceImage = (client: ClientPersona): Promise<string | null> => {
    const cached = faces.get(client.id);
    if (cached) return cached;
    const drawn = stageReady.then((stage) => stage.faceImage(client.portraitId, FACE_PX)).catch(() => null);
    faces.set(client.id, drawn);
    return drawn;
  };

  /** Story 006: choose a difficulty, then a client, a random one, or a shift. */
  /** Story 019: scenarios this client can have now (unlocked, fits, "returning" only after a real visit). */
  const scenariosFor = (client: ClientPersona) => eligibleScenarios(client, SCENARIOS, { unlocked: unlockAll ? [...DIFFICULTIES] : unlockedDifficulties(loadSave().xp), visits: loadSave().history[client.id] ?? null });
  /** Story 007: today's challenge (fixed in the save once offered); story 057a: shown on the path and in the picker. */
  const dailyOffer = (begin: (client: ClientPersona, daily: boolean, scenario?: Scenario) => void) => {
    const today = localDay();
    const offered = dailyChallenge(loadSave(), today, ROSTER, undefined, (client) => pickScenario(hashDay(`${today}:${client.id}`), scenariosFor(client), SCENARIO_ODDS.dailyChance)?.id ?? null);
    if (!offered) return undefined;
    writeSave(offered.save);
    const save = loadSave();
    const scenario = getScenario(offered.scenarioId);
    return { client: offered.client, done: dailyDoneToday(save, today), streak: playStreak(save.play ?? NEW_PLAY, today), onPick: () => begin(offered.client, true, scenario), ...(scenario ? { tag: scenario.tag[getLanguage()] } : {}) };
  };

  const showClientPicker = () => {
    teardownDom();
    shift = { queue: [], total: 0 };
    const begin = (client: ClientPersona, daily = false, scenario?: Scenario) => beginAppointment(getEnglishLevel() ?? 'beginner', client, daily, scenario);
    const daily = dailyOffer(begin);
    const save = loadSave();
    const screen = createClientPicker(host, {
      unlocked: unlockAll ? DIFFICULTIES : unlockedDifficulties(save.xp),
      lockedLine: (difficulty) => t('picker.locked', { rank: `${rankUnlocking(difficulty).name[getLanguage()]} ${rankUnlocking(difficulty).icon}` }),
      ...(daily ? { daily } : {}),
      shiftSize: SHIFT_SIZE,
      onPick: begin,
      onRandom: (difficulty) => {
        const client = pickShift(clientsByDifficulty(difficulty), 1)[0] ?? DEFAULT_CLIENT;
        // Story 019: Random sometimes brings a situation too.
        begin(client, false, pickScenario(Math.floor(Math.random() * 1e9), scenariosFor(client), SCENARIO_ODDS.randomChance) ?? undefined);
      },
      onShift: (difficulty) => {
        const clients = pickShift(clientsByDifficulty(difficulty), SHIFT_SIZE);
        shift = { queue: clients.slice(1), total: clients.length };
        begin(clients[0] ?? DEFAULT_CLIENT);
      },
      onBack: showPath,
      faceImage,
    });
    teardownDom = () => screen.remove();
  };

  /** Story 071: testers (unlock-all code) can choose what the next booked client comes in for. */
  let testNext: BookedService | null = null;
  /**
   * Story 071: a path booking: a pedicure or combo booking brings its scenario (her own variant first). `current`: the
   * tester's choice applies to the next stop.
   */
  const bookingFor = (node: PathNode, current: boolean): { client: ClientPersona; scenario: Scenario | undefined } => {
    const persona = node.client ?? DEFAULT_CLIENT;
    const service = (current && testNext) || node.service || 'manicure';
    if (service === 'manicure') return { client: persona, scenario: undefined };
    const scenario = feetScenario(scenariosFor(persona), persona.id, service, hashDay(`feet:${node.index}`)) ?? undefined;
    return { client: applyScenario(persona, scenario), scenario };
  };

  /** Story 072: "Continue your visit with Grace?" when a visit was left in progress (saved on this phone). */
  function offerSavedVisit(): void {
    let saved: VisitSave | null = null;
    try {
      saved = parseVisitSave(localStorage.getItem(VISIT_SAVE_KEY), Date.now());
      if (!saved) localStorage.removeItem(VISIT_SAVE_KEY);
    } catch {
      saved = null;
    }
    const persona = saved ? ROSTER.find((c) => c.id === saved.clientId) : undefined;
    if (!saved || !persona) return;
    const visit = saved;
    createResumeCard(appHost, {
      name: persona.name,
      onContinue: () => {
        voice.unlock();
        void beginAppointment(visit.level, persona, visit.daily, getScenario(visit.scenarioId), visit.pathNode, visit);
      },
      onLeave: () => {
        try {
          localStorage.removeItem(VISIT_SAVE_KEY);
        } catch {
          // Nothing to do.
        }
        writeSave(afterLeaving(loadSave()));
      },
    });
  }

  /** Story 057a: the salon path, the hub after Start: a top bar, today's challenge, the day's nodes. */
  const showPath = () => {
    teardownDom();
    shift = { queue: [], total: 0 };
    const level = getEnglishLevel() ?? 'beginner';
    const daily = dailyOffer((client, isDaily, scenario) => beginAppointment(level, client, isDaily, scenario));
    const screen = createPathScreen(host, {
      save: loadSave(),
      today: localDay(),
      roster: ROSTER,
      unlocked: unlockAll ? DIFFICULTIES : unlockedDifficulties(loadSave().xp),
      ...(daily ? { daily } : {}),
      faceImage,
      onNode: (node) => {
        if (node.kind === 'lesson' && node.lesson) showLesson(node);
        else if (node.client) {
          const current = node.index === (loadSave().pathDone ?? 0);
          const booking = bookingFor(node, current);
          if (current) testNext = null;
          beginAppointment(level, node.client, false, booking.scenario, node.index);
        }
      },
      onMore: showClientPicker,
      onBack: showTitle,
      // Story 076: Swap seats (the player is the customer), after a few visits.
      swapSeats: { locked: !unlockAll && loadSave().appointments < SWAP_SEATS_CONFIG.unlockAfterVisits, onOpen: showSwapSeats },
      // Story 062: continue an unfinished day, or close it (however many were served) and start the next.
      onDayChoice: (choice) => {
        const now = loadSave();
        if (choice === 'continue') writeSave({ ...now, pathDayOn: localDay() });
        else {
          const next = startNextDay(now.pathDone ?? 0);
          writeSave({ ...now, pathDone: next.done, pathDayOn: localDay(), pathLog: [...(now.pathLog ?? []), next.log].slice(-7) });
        }
        showPath();
      },
      ...(unlockAll
        ? {
            testNext: {
              value: testNext,
              onPick: (service: BookedService | null) => {
                testNext = service;
                showPath();
              },
            },
          }
        : {}),
      serviceFor: (persona, node) => {
        // 062 review: short names ("#2 Gel mani + French"); a player's own menu keeps its own names.
        // Story 071: a pedicure or combo booking shows that service.
        const client = node ? bookingFor(node, node.index === (loadSave().pathDone ?? 0)).client : persona;
        const choice = loadSave().menu ?? { preset: MENU_CONFIG.default };
        const order = orderFor(client.nailRequest ? pedicureRequest(client.nailRequest) : undefined, menuItems(choice), client.id);
        const short = (line: (typeof order)[number]): string => (choice.preset === 'custom' ? line.item.name[getLanguage()] : t(`menu.short.${line.item.tag}`));
        return order.map((line, i) => (i === 0 ? `#${line.number} ${short(line)}` : short(line))).join(' + ');
      },
    });
    teardownDom = () => screen.remove();
  };

  /** Story 076: Swap seats: the player is the customer and the AI is the nail tech. */
  const showSwapSeats = () => {
    teardownDom();
    voice.unlock();
    const level = getEnglishLevel() ?? 'beginner';
    const wish = wishFor(`${localDay()}:${loadSave().appointments}:${Math.floor(Math.random() * 1e9)}`);
    let earned = false;
    const screen = createSwapSeatsScreen(host, {
      wish,
      level,
      takeTurn: fetchTechTurn,
      translate: translateTransport,
      techFace: stageReady.then((stage) => stage.faceImage(SWAP_SEATS_CONFIG.tech.portraitId, 112)).catch(() => null),
      drawNails: (heard) =>
        stageReady
          .then((stage) => {
            const target = referenceTarget(heardAsRequest(heard, wish));
            return stage.designPhoto(target.design, target.request, GALLERY_CONFIG.width, GALLERY_CONFIG.quality);
          })
          .catch(() => null),
      onFinish: (xp) => {
        if (earned) return;
        earned = true;
        const save = loadSave();
        writeSave({ ...save, xp: save.xp + xp });
      },
      onLeave: showPath,
    });
    teardownDom = () => screen.remove();
  };

  /** Story 057a: a short lesson node: phrases with ▶ Listen (the companion's voice) and 🎤 Say it. */
  const showLesson = (node: PathNode) => {
    teardownDom();
    const level = getEnglishLevel() ?? 'beginner';
    const screen = createLessonScreen(host, {
      title: t(`path.lesson.${node.lesson?.topic ?? 'greeting'}`),
      phrases: node.lesson?.phrases ?? [],
      ...(voice.canSpeak ? { speak: (english: string) => void voice.speak(english, companionSpeech('en', level)) } : {}),
      ...(practice ? { practice } : {}),
      onDone: () => {
        const save = loadSave();
        const done = save.pathDone ?? 0;
        // A lesson finishes its node once (and gives a little XP the first time).
        writeSave({ ...save, pathDone: finishNode(done, node.index), pathDayOn: localDay(), xp: save.xp + (node.index === done ? PATH_CONFIG.lessonXp : 0) });
        emitSound('phraseSaved');
        showPath();
      },
      onBack: showPath,
    });
    teardownDom = () => screen.remove();
  };

  /** After the results: the next client in the shift, or back to the picker. */
  const nextClient = () => {
    voice.unlock();
    const next = shift.queue.shift();
    if (next) beginAppointment(getEnglishLevel() ?? 'beginner', next);
    else showPath();
  };

  /** `pathNode` (story 057a): the salon path's node this appointment is (it finishes the node). */
  const beginAppointment = async (level: EnglishLevel, persona: ClientPersona, daily = false, scenario?: Scenario, pathNode?: number, restore?: VisitSave) => {
    // Story 018: the appointment needs the PixiJS stage (usually loaded by now) and a connection.
    let stage: Stage;
    try {
      stage = await stageReady;
    } catch {
      // The stale-build guard already showed "New version!" (and reloads) or the connection message.
      return;
    }
    // Story 007: owned upgrades (a comfier chair starts clients happier; finer brush; better clean-up pen).
    const effects = upgradeEffects(loadSave());
    // Story 019: the scenario's opening line and nail request; the AI gets the situation (and past visits if returning).
    currentClientId = persona.id;
    const client: ClientPersona = applyScenario({ ...persona, startingMood: Math.min(90, persona.startingMood + effects.startMood) }, scenario);
    const visits = loadSave().history[persona.id];
    const scenarioFields = scenario ? { scenarioId: scenario.id, ...(scenario.eligible.returning && visits ? { visits } : {}) } : undefined;
    const shiftPosition = shift.total > 0 ? shift.total - shift.queue.length : 0;
    teardownDom();
    showScene('salon');
    // Story 005: what the client hears about her nails, and the finished result for the review and the stars.
    const nails: { note: string | undefined; finished: { description: string; match: number; fixes?: FixOutcome[] } | undefined; photo?: Promise<string | null>; workForPicture?: Promise<string | null> } = { note: undefined, finished: undefined };
    // Story 072: a visit continued after a reload: the finished set and its photo, if Done was already tapped.
    if (restore?.finished) nails.finished = restore.finished;
    if (restore?.photo) nails.photo = Promise.resolve(restore.photo);
    /** Story 072: the finished set's photo, once ready (kept with the saved visit). */
    let photoData: string | undefined = restore?.photo;
    // Story 044: the salon menu and her order on it (she orders by number; checkout rings it up).
    // Story 068: facts the client turn reads each time: she brought a picture; the player is stuck on her question.
    const turnFlags = { picture: false, pickNext: false };
    const menuList = menuItems(loadSave().menu ?? { preset: MENU_CONFIG.default });
    // Story 063: her usual follows who she is (the same order the path's appointments card shows).
    const order = orderFor(client.nailRequest, menuList, client.id);
    const appointment = createAppointment({
      client,
      takeTurn: createFetchTransport(() => level, () => nails.note, client.id, scenarioFields, { items: menuList, order: order.map((line) => line.number) }, turnFlags),
      level,
      // Grading starts from the chat panel's onEnded, once the final line has finished revealing (story 002).
      onFinished: () => undefined,
      ...(restore ? { restore: restore.appointment } : {}),
    });
    // Story 065 (hard clients): she may bring a picture: her request narrows to it, drawn by the nail renderer.
    // Story 069: a pedicure request is kept to what toes take (short; square or round); pictures work for feet too.
    const nailRequest = client.nailRequest ? pedicureRequest(client.nailRequest) : undefined;
    // Story 069b: a combo is the hands, then the feet, then one checkout (no picture for a combo).
    const combo = nailRequest ? comboStages(nailRequest) : null;
    let handsDone: { description: string; score: number; photo: Promise<string | null> | null } | null = restore?.handsDone ? { description: restore.handsDone.description, score: restore.handsDone.score, photo: Promise.resolve(restore.handsDone.photo ?? null) } : null;
    let handsPhotoData: string | undefined = restore?.handsDone?.photo;
    /** Story 071: the feet's own match, for the combo results (both photos, each with its match). */
    let feetMatch: number | null = null;
    const picture = nailRequest && !combo && (scenario?.picture || bringsPicture(client.difficulty, `${client.id}:${loadSave().appointments}`)) ? referenceTarget(nailRequest) : null;
    turnFlags.picture = picture !== null;
    const referencePhoto = picture ? stage.designPhoto(picture.design, picture.request, GALLERY_CONFIG.width, GALLERY_CONFIG.quality) : null;
    const panel = stage.createChatPanel(host, appointment, {
      client,
      layer: stage.layer,
      level,
      helpLanguage: getHelpLanguage(),
      translations,
      translate: translateTransport,
      menu: { items: menuList, order },
      // Story 068: Leave visit (from the pause): nothing is counted; back to the path (any penalty is in config).
      onLeave: () => {
        clearVisit();
        writeSave(afterLeaving(loadSave()));
        showPath();
      },
      ...(restore?.service ? { restore: restore.service } : {}),
      // Story 068: two misses on her question: the next turn asks her to pick a sensible answer and move on.
      onStuck: () => {
        turnFlags.pickNext = true;
      },
      ...(client.nailRequest
        ? {
            nailArt: {
              request: combo?.hands ?? picture?.request ?? nailRequest ?? client.nailRequest,
              ...(combo
                ? {
                    feet: combo.feet,
                    onHandsDone: (design: NailDesign, result: MatchResult, source: { target: Container; frame: Rectangle | null } | null) => {
                      // Story 071: the hands' photo now, while the hand is still on the stage.
                      handsDone = { description: describeDesign(design, undefined, 'manicure'), score: result.score, photo: source ? stage.snapshot(source.target, GALLERY_CONFIG.width, GALLERY_CONFIG.quality, source.frame ?? undefined) : null };
                      void handsDone.photo?.then((photo) => {
                        handsPhotoData = photo ?? undefined;
                        saveVisit();
                      });
                    },
                  }
                : {}),
              ...(referencePhoto ? { reference: referencePhoto } : {}),
              // Story 028: seasonal polishes and stickers only while their season runs.
              palette: seasonPalette(stationPalette(NAIL_ART_CONFIG.palette, loadSave()), activeSeason(localDay(), seasonOverride())),
              stickers: seasonStickers(NAIL_ART_CONFIG.stickers, activeSeason(localDay(), seasonOverride())),
              // Story 033: the "Colour redo" scenario lets the client ask for one redo after Done.
              ...(scenario?.redo ? { redos: 1 } : {}),
              tools: { brushRadius: NAIL_ART_CONFIG.brushRadius * effects.brushScale, cleanupRadius: NAIL_ART_CONFIG.cleanupRadius * effects.cleanupScale },
              // Story 064 (hard clients): maybe a hangnail (stable for this visit).
              ...(() => {
                const nail = planHangnail(client.difficulty, `${client.id}:${loadSave().appointments}`, client.nailRequest?.hands === 2 ? 10 : 5);
                return nail === null || client.nailRequest?.service === 'pedicure' ? {} : { hangnail: nail };
              })(),
              onNote: (note: string | undefined) => {
                nails.note = note;
                // Story 072: the set changed: keep the visit.
                saveVisit();
              },
              onDone: (design: NailDesign, result: MatchResult) => {
                const feet = combo ? describeDesign(design, undefined, 'pedicure') : null;
                if (combo) feetMatch = result.score;
                nails.finished = handsDone && feet
                  ? { description: `hands: ${handsDone.description}; feet: ${feet}`, match: comboScore(handsDone.score, result.score) }
                  : { description: describeDesign(design, undefined, client.nailRequest?.service), match: result.score };
                // 066: next to her picture, your work is drawn the same way (same renderer, pose, crop and size).
                if (picture) nails.workForPicture = stage.designPhoto(design, picture.request, GALLERY_CONFIG.width, GALLERY_CONFIG.quality, picture.design);
              },
              // Story 050: the finished set's photo (taken now, shown first on the results and kept in My work).
              onPhoto: (source: { target: Container; frame: Rectangle | null }) => {
                nails.photo = stage.snapshot(source.target, GALLERY_CONFIG.width, GALLERY_CONFIG.quality, source.frame ?? undefined);
                void nails.photo.then((photo) => {
                  photoData = photo ?? undefined;
                  saveVisit();
                });
              },
              // Story 048: the fixes she asked for go to the review, the scorecard and the debrief.
              onFixes: (fixes: FixOutcome[]) => {
                if (nails.finished) nails.finished = { ...nails.finished, fixes };
              },
            },
          }
        : {}),
      voice: { io: voice, clientId: client.id, speakReplies: getClientVoiceEnabled(), onSpeakerChange: setClientVoiceEnabled },
      bestie: {
        transport: bestie,
        language: getLanguage(),
        hints: getHintsEnabled(),
        ...(getCorrectionsEnabled()
          ? {
              corrections: {
                transport: corrections,
                // A whispered correction's better line goes straight into the phrasebook.
                onPhrase: (phrase) => {
                  const { book, added } = addPhrases(loadPhrasebook(), [{ ...phrase, source: 'correction', session: loadMemory().sessions + 1 }]);
                  savePhrasebook(book);
                  if (added > 0) emitSound('phraseSaved');
                },
              },
            }
          : {}),
      },
      onEnded: (container, result) => {
        // Story 072: the visit is over (results): nothing left to continue.
        clearVisit();
        return createResultsScreen(container, {
          clientName: client.name,
          clientId: client.id,
          clientPronoun: client.pronoun,
          ...(client.nailRequest ? { service: { kind: client.nailRequest.service ?? 'manicure', hands: client.nailRequest.hands ?? 1 } } : {}),
          ...(scenarioFields ? { scenario: scenarioFields } : {}),
          result,
          level,
          config: SCORING_CONFIG,
          grade: gradeAppointment,
          onNextClient: nextClient,
          ...(shift.total > 0
            ? { nextLabel: shift.queue.length > 0 ? t('results.nextInShift', { n: shiftPosition + 1, total: shift.total }) : t('results.shiftDone') }
            : {}),
          onBackToMenu: showTitle,
          translations,
          helpLanguage: getHelpLanguage(),
          ...(nails.finished ? { nails: nails.finished } : {}),
          bill: order.map((line) => ({ number: line.number, label: line.item.name[getLanguage()], price: line.item.price })),
          // Story 071: after a combo, both photos (hands and feet), each with its own match, and the average.
          ...(handsDone && feetMatch !== null && nails.photo ? { combo: { hands: handsDone.photo ?? Promise.resolve(null), handsMatch: handsDone.score, feetMatch } } : {}),
          ...(referencePhoto ? { reference: referencePhoto, ...(nails.workForPicture ? { workForPicture: nails.workForPicture } : {}) } : {}),
          ...(nails.photo ? { photo: nails.photo, onPhoto: (photo: string, stars: number) => void addToGallery({ photo, clientName: client.name, stars, day: localDay() }) } : {}),
          extras: (grading, score) => [
            // Story 007: tips into the wallet, XP and rank, badges and the daily streak, once per appointment.
            progressPanel(grading, score, result.outcome),
            // Story 016: feedback with this visit's details; the chat only if the tester ticks the box.
            feedbackButton(appHost, { details: { clientId: client.id, difficulty: client.difficulty, level, language: getLanguage(), stars: score.stars }, chat: result.transcript }),
            createDebriefPanel({ transport: bestie, level, language: getLanguage(), outcome: result.outcome, transcript: result.transcript, grading, score, clientPronoun: client.pronoun, ...(nails.finished?.fixes ? { fixes: nails.finished.fixes } : {}) }),
            createLearningPanel({ transport: corrections, level, language: getLanguage(), outcome: result.outcome, transcript: result.transcript, ...(practice ? { onPractice: practice } : {}) }),
            ...[createLevelChangePanel(level, score.englishScore)].filter((panel): panel is HTMLElement => panel !== null),
          ],
        }).destroy;
      },
    });
    teardownDom = panel.destroy;
    // Story 072: the visit is saved on this phone on every change (her turn, the mood, the set), so a reload or a crash
    // can continue it; cleared at the results or on Leave visit.
    let visitOver = false;
    function saveVisit(): void {
      if (visitOver || typeof panel === 'undefined') return;
      const snapshot = appointment.getSnapshot();
      if (snapshot.status === 'finished') return;
      const save = visitSaveOf(
        {
          clientId: persona.id,
          ...(scenario ? { scenarioId: scenario.id } : {}),
          daily,
          ...(pathNode !== undefined ? { pathNode } : {}),
          level,
          appointment: { phase: snapshot.phase, mood: snapshot.mood, transcript: [...snapshot.transcript], moodHistory: [...snapshot.moodHistory], ...(snapshot.agreedTotal !== undefined ? { agreedTotal: snapshot.agreedTotal } : {}) },
          service: panel.visitState(),
          ...(nails.finished ? { finished: { description: nails.finished.description, match: nails.finished.match } } : {}),
          ...(photoData ? { photo: photoData } : {}),
          ...(handsDone ? { handsDone: { description: handsDone.description, score: handsDone.score, ...(handsPhotoData ? { photo: handsPhotoData } : {}) } } : {}),
        },
        Date.now(),
      );
      try {
        localStorage.setItem(VISIT_SAVE_KEY, JSON.stringify(save));
      } catch {
        // Storage full or blocked: the visit simply can't be continued after a reload.
      }
    }
    function clearVisit(): void {
      visitOver = true;
      try {
        localStorage.removeItem(VISIT_SAVE_KEY);
      } catch {
        // Nothing to do.
      }
    }
    appointment.subscribe((snapshot) => {
      if (snapshot.status === 'finished') clearVisit();
      else saveVisit();
    });
    saveVisit();
    // Story 015: the first appointment comes with the companion's tour (once; replayable from Settings).
    startTour(appHost);

    let progress: HTMLElement | null = null;
    function progressPanel(grading: Grading, score: ScoreResult, outcome: Outcome): HTMLElement {
      if (progress) return progress;
      const update = applyAppointment(loadSave(), {
        stars: score.stars,
        tip: score.tip,
        goalMet: score.goalMet,
        walkedOut: outcome === 'walked_out',
        skills: grading.skills,
        englishScore: score.englishScore,
        ...(nails.finished ? { nailMatch: nails.finished.match } : {}),
        difficulty: persona.difficulty,
        daily,
        clientId: persona.id,
        today: localDay(),
        // Story 062: a booked guest (the path's next stop) gives a little extra XP.
        ...(pathNode !== undefined && pathNode === (loadSave().pathDone ?? 0) ? { booked: true } : {}),
      });
      // Story 057a: an appointment from the salon path finishes its node.
      writeSave(pathNode === undefined ? update.save : { ...update.save, pathDone: finishNode(update.save.pathDone ?? 0, pathNode), pathDayOn: localDay() });
      // Story 025: signed in → the appointment's progress goes to the account now.
      void getAccount()?.appointmentDone();
      const items = celebrationsFor(update);
      // Story 057c: the rewards card counts up at the top of the results (its streak chip has the streak sound).
      const panel = createProgressPanel(update, score.stars);
      // Only while the results are still showing (the player may already have tapped Next).
      // Story 050: her nails' polaroid and the payment have the first moment; badges and rank-ups come once the payment
      // card is done (the results lose their "paying" class), only while the results are still showing.
      if (items.length > 0) {
        const started = Date.now();
        const wait = (): void => {
          if (Date.now() - started > 20_000) return;
          const paying = !panel.isConnected || panel.closest('.paying') !== null || document.querySelector('.chat-results.hidden') !== null;
          if (paying) return void window.setTimeout(wait, 250);
          window.setTimeout(() => panel.isConnected && celebrate(appHost, items), CELEBRATE_DELAY_MS);
        };
        window.setTimeout(wait, 250);
      }
      progress = panel;
      return panel;
    }
  };

  /** Story 028: the season's daily gift card on the title. Opening it adds tips (and the outfit the first time). */
  function seasonGiftCard(season: Season): HTMLElement {
    const card = el('div', 'bestie-bubble account-nudge season-gift');
    card.setAttribute('role', 'status');
    const line = el('p', '', t('tet.wish'));
    const later = el('button', 'chat-button secondary', t('tet.later'));
    later.type = 'button';
    later.addEventListener('click', () => card.remove());
    const open = el('button', 'chat-button', t('tet.open'));
    open.type = 'button';
    open.addEventListener('click', () => {
      const result = openGift(loadSave(), parseSeasonState(readStored(SEASON_KEY)), season, localDay());
      actions.remove();
      if (!result) return card.remove();
      writeSave(result.save);
      writeStored(SEASON_KEY, JSON.stringify(result.state));
      emitSound('moodUp');
      line.textContent = t(result.outfit ? 'tet.gotOutfit' : 'tet.got', { tips: result.tips });
      window.setTimeout(() => card.isConnected && card.remove(), 6000);
    });
    const actions = el('div', 'feedback-actions');
    actions.append(later, open);
    card.append(el('strong', '', t('tet.envelope')), line, actions);
    return card;
  }

  /** A short message over the current screen (e.g. no connection). */
  function showNote(text: string): void {
    const note = el('p', 'app-note', text);
    note.setAttribute('role', 'alert');
    appHost.append(note);
    window.setTimeout(() => note.remove(), NOTE_MS);
  }

  // Story 070 (was 057b's single tap): every button sounds by its kind (press, primary, secondary, open/close,
  // toggle, blocked), throttled; the sound-effects setting covers it.
  installUiSounds(document);

  // 057a part 2: a first open while not signed in (no account remembered on this phone) starts on the welcome page.
  const firstAccount = getAccount();
  if (firstAccount && !firstAccount.user && !firstAccount.memory().email && readStored(WELCOME_KEY) !== '1') showWelcome(firstAccount);
  else showTitle();
  // Story 072: a visit was in progress when the game closed (a reload or a crash): offer to continue it.
  offerSavedVisit();

  // Story 018: installable app with an offline title (built files only; never /api). Production builds only.
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => void navigator.serviceWorker.register('/sw.js').catch(() => undefined));
  }
}

// Story 032: a friendly screen (and a privacy-safe report) for any error the game did not catch, boot included.
const failApp = installErrorHandling({
  host: document.getElementById('app') ?? document.body,
  version: APP_VERSION,
  usable: () => document.querySelector('.title-menu, .screen, .chat-panel') !== null,
});
void boot().catch(failApp);
