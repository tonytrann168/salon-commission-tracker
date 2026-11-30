import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import serviceTalk from '../../game/config/service-talk.json' with { type: 'json' };
import { LANGS, dailyWith, finishAppointment, mockApi, noOverflow, playToResults, seed, toResults } from './fixtures';

/** Story 048: paint every nail on the station: rows of strokes across the whole hand area (spill does not matter here). */
async function paintEverything(page: Page): Promise<void> {
  // Pointer events sent in the page (real mouse moves wait for a frame each, too slow on software rendering).
  await page.locator('.station-touch').evaluate((touch) => {
    const box = touch.getBoundingClientRect();
    const fire = (type: string, x: number, y: number) => touch.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 7, clientX: x, clientY: y, buttons: 1 }));
    for (let y = box.top + 3; y < box.bottom - 3; y += 3) {
      fire('pointerdown', box.left + 2, y);
      for (let x = box.left + 2; x < box.right - 2; x += 3) fire('pointermove', x, y);
      fire('pointerup', box.right - 2, y);
    }
  });
}

/** Story 029: the game's main flows, end to end, at 320 px, in English and Vietnamese. */

for (const lang of LANGS) {
  test.describe(`game flows (${lang})`, () => {
    test('first run: meet the companion, pick a level, the first appointment opens with the tour', async ({ page }) => {
      await seed(page, lang, { companion: false, level: false, tourDone: false });
      await mockApi(page);
      await page.goto('/');
      await page.locator('.title-menu > .chat-button').first().click();
      await expect(page.locator('.companion-meet')).toBeVisible();
      await page.locator('.companion-meet .meet-go').click();
      await page.locator('.level-card').nth(1).click();
      await page.locator('.picker-daily').click();
      await expect(page.locator('.chat-input')).toBeVisible();
      await expect(page.locator('.tour-card')).toBeVisible();
      const companion = await page.evaluate(() => JSON.parse(localStorage.getItem('salon.companion.v1') ?? '{}'));
      expect(companion).toMatchObject({ chosen: true, relation: 'older' });
      expect(await noOverflow(page)).toBe(true);
    });

    test('a manicure appointment plays through to the results and is saved', async ({ page }) => {
      await seed(page, lang, { save: { xp: 100, appointments: 3, badges: ['first-client'], ...dailyWith('lily', 'party-tonight') } });
      const seen = await mockApi(page);
      await page.goto('/');
      await playToResults(page);
      // Story 039: the payment moment: the price, the tip in parts that add up, the stars; then the review.
      const card = page.locator('.payment-card.done');
      await expect(card).toBeVisible({ timeout: 10_000 });
      // Story 063: her order on the real menu (the total the client-turn request carried).
      const sent = seen['client-turn']![0] as { menu: { items: { price: number }[]; order: number[] } };
      const total = sent.menu.order.reduce((sum, n) => sum + sent.menu.items[n - 1]!.price, 0);
      await expect(card.locator('.payment-price .payment-bill-total')).toContainText(`$${total}`);
      const sum = await card.locator('.payment-parts li strong').evaluateAll((nodes) => nodes.reduce((total, n) => total + Number((n.textContent ?? '').replace(/[^0-9]/g, '')), 0));
      const tip = Number(((await card.locator('.payment-tip-amount').textContent()) ?? '').replace(/[^0-9]/g, ''));
      expect(tip).toBeGreaterThan(0);
      expect(sum).toBe(tip);
      await expect(page.locator('.chat-results .results-section').first()).toBeVisible();
      expect(seen['grade-appointment']).toHaveLength(1);
      const save = await page.evaluate(() => JSON.parse(localStorage.getItem('salon.save') ?? '{}'));
      expect(save.appointments).toBe(4);
      expect(await noOverflow(page)).toBe(true);
    });

    test('a hard client asks for both hands: the station switches hands', async ({ page }) => {
      await seed(page, lang, { save: { xp: 700, appointments: 20, badges: ['first-client'], ...dailyWith('brenda') } });
      await mockApi(page);
      await page.goto('/');
      await page.locator('.title-menu > .chat-button').first().click();
      await page.locator('.picker-daily').click();
      await page.locator('.chat-input').fill('Hello! Welcome. Both hands today? Please sit here.');
      await page.locator('.chat-form button[type=submit]').click();
      const hand = page.locator('.station-hand');
      await expect(hand).toBeVisible();
      await expect(hand).toContainText('✋1');
      await hand.click();
      await expect(hand).toContainText('✋2');
    });

    test('a pedicure starts with soak and scrub, then the paint tools', async ({ page }) => {
      await seed(page, lang, { save: { xp: 100, appointments: 4, badges: ['first-client'], ...dailyWith('grace', 'pedicure-day') } });
      await mockApi(page);
      await page.goto('/');
      await page.locator('.title-menu > .chat-button').first().click();
      await page.locator('.picker-daily').click();
      await page.locator('.chat-input').fill('Of course! Please put your feet in the warm water.');
      await page.locator('.chat-form button[type=submit]').click();
      await expect(page.locator('.pedi-prep')).toBeVisible();
      await expect(page.locator('.station-tools')).toBeHidden();
      const mood = Number(await page.locator('.mood-value').textContent());
      await page.locator('.pedi-start').click();
      await expect(page.locator('.pedi-prep[data-step=scrubbing]')).toBeVisible({ timeout: 10_000 });
      while (await page.locator('.pedi-scrub').count()) await page.locator('.pedi-scrub').click();
      await expect(page.locator('.pedi-prep-line')).toBeVisible();
      await expect(page.locator('.pedi-prep')).toHaveCount(0, { timeout: 6_000 });
      await expect(page.locator('.station-tools')).toBeVisible();
      expect(Number(await page.locator('.mood-value').textContent())).toBeGreaterThan(mood);
      // Story 069: toes take square or round only, and short nails only.
      await page.locator('.station-step[data-step=shape]').click();
      await expect(page.locator('.station-shape')).toHaveCount(2);
      await page.locator('.station-step[data-step=length]').click();
      await expect(page.locator('.station-length')).toHaveCount(1);
      await expect(page.locator('.service-order')).toContainText(lang === 'vi' ? 'chỉ ngón cái' : 'big toes only');
      // 069a review: at 320 px the whole order shows (never cut).
      await page.setViewportSize({ width: 320, height: 568 });
      await page.waitForTimeout(300);
      expect(await page.locator('.service-order').evaluate((node) => node.scrollHeight <= node.clientHeight + 1 && node.scrollWidth <= node.clientWidth + 1)).toBe(true);
    });

    test('a combo (story 069b): hands, then the feet with soak and scrub, then ONE checkout at the combo price', async ({ page }) => {
      test.setTimeout(90_000);
      await seed(page, lang, { save: { xp: 300, appointments: 10, badges: ['first-client'], ...dailyWith('grace', 'combo-day') } });
      await mockApi(page);
      await page.goto('/');
      await page.locator('.title-menu > .chat-button').first().click();
      await page.locator('.picker-daily').click();
      await page.locator('.chat-input').fill('Of course! Hands first, then a foot soak.');
      await page.locator('.chat-form button[type=submit]').click();
      // The hands: no soak yet; the hand shapes (more than the two toe shapes).
      await expect(page.locator('.station-tools')).toBeVisible();
      await expect(page.locator('.pedi-prep')).toHaveCount(0);
      await page.locator('.station-step[data-step=shape]').click();
      expect(await page.locator('.station-shape').count()).toBeGreaterThan(2);
      // 071b review: paint the hands hot pink (the hands' photo must keep it after the station swaps to the foot).
      await page.locator('.station-step[data-step=colour]').click();
      await page.locator('.station-swatch').nth(2).click();
      const zone = (await page.locator('.station-touch, .chat-panel .zone').first().boundingBox())!;
      for (let pass = 0; pass < 6; pass++) {
        await page.mouse.move(zone.x + zone.width * 0.2, zone.y + zone.height * (0.3 + pass * 0.05));
        await page.mouse.down();
        await page.mouse.move(zone.x + zone.width * 0.85, zone.y + zone.height * (0.3 + pass * 0.05), { steps: 12 });
        await page.mouse.up();
      }
      // Done on the hands: no checkout; she asks for her feet; the foot comes up with the soak and scrub first.
      await page.locator('.station-done').click();
      await expect(page.locator('.chat-panel')).toHaveAttribute('data-stage', 'feet', { timeout: 6_000 });
      await expect(page.locator('.pedi-prep')).toBeVisible();
      await expect(page.locator('.chat-panel')).toHaveClass(/service-mode/);
      await page.locator('.pedi-start').click();
      await expect(page.locator('.pedi-prep[data-step=scrubbing]')).toBeVisible({ timeout: 10_000 });
      while (await page.locator('.pedi-scrub').count()) await page.locator('.pedi-scrub').click();
      await expect(page.locator('.pedi-prep')).toHaveCount(0, { timeout: 6_000 });
      await expect(page.locator('.service-order')).toContainText(lang === 'vi' ? 'Giờ tới chân' : 'Now the feet');
      await page.locator('.station-step[data-step=shape]').click();
      await expect(page.locator('.station-shape')).toHaveCount(2);
      // Done on the feet: checkout (one, for the whole visit); the bill is the combo line only.
      await page.locator('.station-done').click();
      await page.waitForSelector('.chat-panel:not(.service-mode) .chat-input', { timeout: 8_000 });
      await finishAppointment(page, ['Your hands and feet are done. That is sixty dollars.', 'Thank you! See you next time.'], { stopAtTotal: true });
      const bill = page.locator('.total-step .payment-bill-line:not(.total-menu)');
      await expect(bill).toHaveCount(1);
      await expect(bill).toContainText(lang === 'vi' ? 'Combo' : /mani \+ (spa )?pedi/);
      // The menu price is that one line's price (Grace's usual is gel: the gel combo).
      const price = (await bill.textContent())!.match(/\$(\d+)/)![1]!;
      await expect(page.locator('.total-step .total-menu')).toContainText(`$${price}`);
      // Story 071: the results show both photos (hands and feet), each with its match, and the overall match.
      await toResults(page);
      const both = page.locator('.combo-photos');
      await expect(both).toBeVisible();
      await expect(both.locator('.combo-photo img')).toHaveCount(2);
      await expect(both.locator('.combo-match')).toHaveCount(2);
      await expect(both).toContainText(lang === 'vi' ? 'Khớp chung' : 'Overall match');
      // 071b review: the hands' photo has the hot-pink polish on it (taken before the station became the foot).
      const pinkPixels = await both.locator('.combo-photo img').first().evaluate(async (img: HTMLImageElement) => {
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const g = canvas.getContext('2d')!;
        g.drawImage(img, 0, 0);
        const data = g.getImageData(0, 0, canvas.width, canvas.height).data;
        let n = 0;
        for (let i = 0; i < data.length; i += 4) if (data[i]! > 220 && data[i + 1]! < 120 && data[i + 2]! > 100 && data[i + 2]! < 180) n++;
        return n;
      });
      expect(pinkPixels).toBeGreaterThan(200);
      // The owner: My work keeps both photos of a combo.
      await expect.poll(() => page.evaluate(() => (JSON.parse(localStorage.getItem('salon.gallery.v1') ?? '[]') as unknown[]).length)).toBe(2);
    });

    test('feet bookings (story 071): every day after two visits books a pedicure or combo; testers can choose the next one', async ({ page }) => {
      test.setTimeout(90_000);
      // Day 3 of the path (well past two visits); no challenge today, so every booking is a row.
      await seed(page, lang, { save: { xp: 300, appointments: 10, badges: ['first-client'], pathDone: 10, pathDayOn: '' } });
      await mockApi(page);
      await page.goto('/');
      await page.locator('.title-menu > .chat-button').first().click();
      const rows = page.locator('.path-appointments .path-appointment:not(.path-challenge)');
      await expect(rows.first()).toBeVisible();
      const feet = page.locator('.path-appointments :is(.path-appointment.booked-pedicure, .path-appointment.booked-combo)');
      expect(await feet.count()).toBeGreaterThanOrEqual(1);
      await expect(feet.first().locator('.path-appointment-service')).toContainText(lang === 'vi' ? /chân|Combo/ : /pedi|Pedicure|Combo/i);
      // A player without a tester code has no chooser.
      await expect(page.locator('.path-test-next')).toHaveCount(0);
    });

    test('tester chooser (story 071): Pedicure makes the next booked client a pedicure', async ({ page }) => {
      test.setTimeout(90_000);
      await seed(page, lang, { save: { xp: 300, appointments: 10, badges: ['first-client'], pathDone: 10, pathDayOn: '' } });
      await mockApi(page, { unlockAll: true });
      await page.goto('/');
      await page.locator('.title-menu > .chat-button').first().click();
      await expect(page.locator('.path-test-next')).toBeVisible();
      await page.locator('.path-test-option[data-service=pedicure]').click();
      await expect(page.locator('.path-test-option[data-service=pedicure]')).toHaveAttribute('aria-pressed', 'true');
      await page.locator('.path-stop.current .path-node, .path-node.current').first().click();
      await page.locator('.chat-input').fill('Of course! Please put your feet in the warm water.');
      await page.locator('.chat-form button[type=submit]').click();
      await expect(page.locator('.pedi-prep')).toBeVisible({ timeout: 10_000 });
    });

    test('buying a polish in the shop puts it in the station', async ({ page }) => {
      await seed(page, lang, { save: { wallet: 50, xp: 100, appointments: 4, badges: ['first-client'], ...dailyWith('lily', 'party-tonight') } });
      await mockApi(page);
      await page.goto('/');
      await page.locator('.title-menu-row').nth(1).locator('button').first().click();
      await page.locator('.shop-buy').first().click();
      const save = await page.evaluate(() => JSON.parse(localStorage.getItem('salon.save') ?? '{}'));
      expect(save.wallet).toBe(25);
      expect(save.owned).toContain('rose-gold');
      await page.locator('.screen > .chat-button.secondary').last().click();
      await page.locator('.title-menu > .chat-button').first().click();
      await page.locator('.picker-daily').click();
      await page.locator('.chat-input').fill('Hello! Welcome. What colour would you like?');
      await page.locator('.chat-form button[type=submit]').click();
      await expect(page.locator('.station-tools')).toBeVisible();
      await expect(page.locator(`.station-swatch[aria-label*="${lang === 'vi' ? 'Vàng hồng' : 'Rose gold'}" i]`)).toHaveCount(1);
    });

    test('colour redo (story 048): after Done she asks for a new colour; Fix it reopens the station; a new colour painted is fixed and she thanks the player', async ({ page }) => {
      test.setTimeout(90_000);
      await seed(page, lang, { save: { xp: 300, appointments: 10, badges: ['first-client'], ...dailyWith('kim', 'colour-redo') } });
      await mockApi(page);
      await page.goto('/');
      await page.locator('.title-menu > .chat-button').first().click();
      await page.locator('.picker-daily').click();
      await page.locator('.chat-input').fill('Hello! Red is lovely on you. Let me start.');
      await page.locator('.chat-form button[type=submit]').click();
      const done = page.locator('.station-done');
      await expect(done).toBeVisible();
      await page.locator('.station-swatch').nth(3).click();
      await done.click();
      // She asks for the redo herself, and the station reopens on the Fix it step (a word under the icon, selected).
      await expect(page.locator('.service-say')).toContainText('different one');
      const fix = page.locator('.station-controls .station-fix');
      await expect(fix).toBeVisible();
      await expect(fix.locator('.tab-text')).toHaveText(lang === 'vi' ? 'Sửa lại' : 'Fix it');
      await expect(fix).toHaveAttribute('aria-selected', 'true');
      await expect(page.locator('.station-status')).toContainText('🔧');
      await expect(done).toBeEnabled();
      await expect(done).toContainText('✓');
      // Remove all, a new colour (from the Fix row), and paint every nail.
      await page.locator('.station-remove-all').click();
      await page.locator('.station-row .station-swatch').nth(1).click();
      await paintEverything(page);
      await expect(page.locator('.service-say')).toContainText(/love this one|this colour is perfect/, { timeout: 5_000 });
      await expect(fix).toHaveCount(0);
      await done.click();
      await expect(page.locator('.chat-panel.service-mode')).toHaveCount(0, { timeout: 5_000 });
      await expect(page.locator('.chat-input')).toBeVisible();
    });

    test('clear steps (story 049): 1 Shape › 2 Length › 3 Colour › 4 Art with an instruction; a ✓ when a step matches her order; ? shows a 3-picture how-to', async ({ page }) => {
      await seed(page, lang, { save: { xp: 300, appointments: 10, badges: ['first-client'], ...dailyWith('lily', 'party-tonight') } });
      await mockApi(page);
      await page.goto('/');
      await page.locator('.title-menu > .chat-button').first().click();
      await page.locator('.picker-daily').click();
      await page.locator('.chat-input').fill('Hello! What colour would you like?');
      await page.locator('.chat-form button[type=submit]').click();
      const steps = page.locator('.station-steps .station-step');
      await expect(steps).toHaveCount(4);
      await expect(steps.locator('.step-num')).toHaveText(['1', '2', '3', '4']);
      const words = lang === 'vi' ? ['Dáng', 'Độ dài', 'Màu', 'Trang trí'] : ['Shape', 'Length', 'Colour', 'Art'];
      for (const [i, word] of words.entries()) await expect(steps.nth(i).locator('.tab-text')).toContainText(word);
      // Every step's word is whole at 320 px, and the path stays inside the screen.
      const fits = await steps.evaluateAll((nodes) => nodes.every((n) => { const text = n.querySelector<HTMLElement>('.tab-text')!; const r = n.getBoundingClientRect(); return text.scrollWidth <= text.clientWidth + 1 && r.left >= 0 && r.right <= window.innerWidth; }));
      expect(fits).toBe(true);
      await expect(page.locator('.station-step[data-step=colour]')).toHaveAttribute('aria-selected', 'true');
      await expect(page.locator('.station-instruction')).toContainText('3');
      // Step 1: her shape gets a ✓ (she asked for almond).
      await page.locator('.station-step[data-step=shape]').click();
      await expect(page.locator('.station-instruction')).toContainText('1');
      await expect(page.locator('.station-step[data-step=shape]')).not.toHaveClass(/matched/);
      await page.locator('.station-shape').nth(3).click();
      await expect(page.locator('.station-step[data-step=shape]')).toHaveClass(/matched/);
      // The how-to: three pictures with words, closed with one button.
      await page.locator('.station-how').click();
      await expect(page.locator('.station-howto-step')).toHaveCount(3);
      await expect(page.locator('.station-howto-step svg')).toHaveCount(3);
      expect(await noOverflow(page)).toBe(true);
      await page.locator('.station-howto-close').click();
      await expect(page.locator('.station-howto')).toHaveCount(0);
    });

    test('nail length (story 051): a Length step with her length on the order; a ✓ when it matches; "a little shorter" is a length fix', async ({ page }) => {
      await seed(page, lang, { save: { xp: 300, appointments: 10, badges: ['first-client'], ...dailyWith('lily', 'party-tonight') } });
      await mockApi(page, { replies: ['Hi!', 'Long almond nails, please!', 'Hmm, can you make them a little shorter, please?'] });
      await page.goto('/');
      await page.locator('.title-menu > .chat-button').first().click();
      await page.locator('.picker-daily').click();
      await page.locator('.chat-input').fill('Hello! How long would you like them?');
      await page.locator('.chat-form button[type=submit]').click();
      await expect(page.locator('.service-order')).toContainText(lang === 'vi' ? 'Dài' : 'Long');
      await expect(page.locator('.station-steps .station-step .tab-text')).toHaveText(lang === 'vi' ? ['Dáng', 'Độ dài', 'Màu', 'Trang trí'] : ['Shape', 'Length', 'Colour', 'Art']);
      const lengthStep = page.locator('.station-step[data-step=length]');
      await lengthStep.click();
      await expect(page.locator('.station-length')).toHaveCount(4);
      await expect(lengthStep).not.toHaveClass(/matched/);
      await page.locator('.station-length').nth(2).click();
      await expect(lengthStep).toHaveClass(/matched/);
      // She asks for shorter (her reply): Fix it, with the lengths right there; Medium fixes it.
      await page.locator('.reply-chip').click();
      await page.locator('.chat-input').fill('Of course!');
      await page.locator('.chat-form button[type=submit]').click();
      const fix = page.locator('.station-controls .station-fix');
      await expect(fix).toBeVisible();
      await expect(page.locator('.station-row .station-length')).toHaveCount(4);
      await page.locator('.station-row .station-length').nth(1).click();
      await expect(page.locator('.service-say')).toContainText(/length/, { timeout: 5_000 });
      await expect(fix).toHaveCount(0);
    });

    test('brush and clean-up (story 052): a brush under the finger, Undo the last stroke, Clean edges tidies a nail after a short wait', async ({ page }) => {
      await seed(page, lang, { save: { xp: 300, appointments: 10, badges: ['first-client'], ...dailyWith('lily', 'party-tonight') } });
      await mockApi(page);
      await page.goto('/');
      await page.locator('.title-menu > .chat-button').first().click();
      await page.locator('.picker-daily').click();
      await page.locator('.chat-input').fill('Hello! What colour would you like?');
      await page.locator('.chat-form button[type=submit]').click();
      const undo = page.locator('.station-undo');
      await expect(undo).toBeDisabled();
      await page.locator('.station-swatch').nth(3).click();
      // The brush shows while the finger is down, and goes when it lifts.
      const touch = page.locator('.station-touch');
      const at = async (type: string, fx: number, fy: number) => touch.evaluate((node, [t, x, y]) => { const b = node.getBoundingClientRect(); node.dispatchEvent(new PointerEvent(t as string, { bubbles: true, cancelable: true, pointerId: 3, clientX: b.left + b.width * (x as number), clientY: b.top + b.height * (y as number), buttons: 1 })); }, [type, fx, fy] as const);
      await at('pointerdown', 0.5, 0.5);
      await expect(page.locator('.station-brush.show')).toHaveCount(1);
      await at('pointerup', 0.5, 0.5);
      await expect(page.locator('.station-brush.show')).toHaveCount(0);
      // Undo: the swatch tap is a step; Undo takes it back.
      await expect(undo).toBeEnabled();
      await page.locator('.station-step[data-step=shape]').click();
      await page.locator('.station-shape').nth(3).click();
      await expect(page.locator('.station-step[data-step=shape]')).toHaveClass(/matched/);
      await undo.click();
      await expect(page.locator('.station-step[data-step=shape]')).not.toHaveClass(/matched/);
      // Paint everything (spill on the skin), then 🧽 Clean → Clean edges → tap a nail: a short wait, then tidy.
      await page.locator('.station-step[data-step=colour]').click();
      await paintEverything(page);
      await page.locator('.station-controls .station-clean-mode').click();
      await expect(page.locator('.station-controls .station-clean-mode')).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('.station-row .station-tidy')).toBeVisible();
      await page.locator('.station-row .station-tidy').click();
      // Story 073: several nails with polish on the skin: they pulse, so the player sees where to tap.
      expect(await page.locator('.station-touch .station-dirty').count()).toBeGreaterThanOrEqual(2);
      const busy = await touch.evaluate((node) => {
        const b = node.getBoundingClientRect();
        for (let y = b.top + 4; y < b.bottom; y += 4) {
          node.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 4, clientX: b.left + b.width / 2, clientY: y, buttons: 1 }));
          node.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 4, clientX: b.left + b.width / 2, clientY: y }));
          if (document.querySelector('.station-tools.busy')) return true;
        }
        return false;
      });
      expect(busy).toBe(true);
      await expect(page.locator('.station-status')).toContainText('✨');
      await expect(page.locator('.station-tools.busy')).toHaveCount(0, { timeout: 4_000 });
      await expect(page.locator('.station-status')).toContainText(lang === 'vi' ? 'Viền sạch' : 'Edges clean');
    });

    for (const where of ['hand', 'foot'] as const) {
      test(`rubbing the polish off (story 073, ${where}): at 320 px every spill is reachable and one rub pass clears it`, async ({ page }) => {
        test.setTimeout(90_000);
        await page.setViewportSize({ width: 320, height: 568 });
        await seed(page, lang, { save: { xp: 300, appointments: 10, badges: ['first-client'], ...dailyWith('grace', where === 'foot' ? 'pedicure-day' : 'party-tonight') } });
        await mockApi(page);
        await page.goto('/');
        await page.locator('.title-menu > .chat-button').first().click();
        await page.locator('.picker-daily').click();
        await page.locator('.chat-input').fill(where === 'foot' ? 'Of course! Please put your feet in the warm water.' : 'Hello! Welcome. What colour would you like?');
        await page.locator('.chat-form button[type=submit]').click();
        if (where === 'foot') {
          await page.locator('.pedi-start').click();
          await expect(page.locator('.pedi-prep[data-step=scrubbing]')).toBeVisible({ timeout: 10_000 });
          while (await page.locator('.pedi-scrub').count()) await page.locator('.pedi-scrub').click();
          await expect(page.locator('.pedi-prep')).toHaveCount(0, { timeout: 6_000 });
        }
        await expect(page.locator('.station-tools')).toBeVisible({ timeout: 10_000 });
        // A quick, messy job: polish everywhere, right up to the screen's left edge by the thumb.
        await page.locator('.station-step[data-step=colour]').click();
        await page.locator('.station-swatch').nth(3).click();
        await paintEverything(page);
        const touch = page.locator('.station-touch');
        expect(Number(await touch.getAttribute('data-spill'))).toBeGreaterThan(20);
        // Rub: one pass of finger strokes 20 px apart over the station (the rub reaches at least 28 px each way).
        await page.locator('.station-controls .station-clean-mode').click();
        await expect(page.locator('.station-row .station-tool').first()).toHaveAttribute('aria-pressed', 'true');
        const ring = await touch.evaluate((node) => {
          const box = node.getBoundingClientRect();
          const fire = (type: string, x: number, y: number) => node.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 9, clientX: x, clientY: y, buttons: 1 }));
          let ringSize = 0;
          for (let y = box.top + 4; y < box.bottom; y += 20) {
            fire('pointerdown', box.left + 1, y);
            for (let x = box.left + 1; x < box.right; x += 6) fire('pointermove', x, y);
            const r = node.querySelector<HTMLElement>('.station-rub-ring.show');
            if (r) ringSize = r.getBoundingClientRect().width;
            fire('pointerup', box.right - 1, y);
          }
          return ringSize;
        });
        expect(ring).toBeGreaterThanOrEqual(56);
        await expect(touch).toHaveAttribute('data-spill', '0');
      });
    }

    test('celebrate the set (story 050): her nails as a polaroid first, then the payment; the photo is kept in My work and can be saved', async ({ page }) => {
      await seed(page, lang, { save: { xp: 100, appointments: 3, badges: ['first-client'], ...dailyWith('ana') } });
      await mockApi(page);
      await page.goto('/');
      await playToResults(page);
      const polaroid = page.locator('.chat-results .polaroid');
      await expect(polaroid).toBeVisible();
      await expect(polaroid.locator('img')).toHaveAttribute('src', /^data:image\/jpeg/);
      expect(await polaroid.evaluate((node) => /polaroid-(top|good|okay|tough)/.test(node.className))).toBe(true);
      await expect(polaroid.locator('figcaption')).toContainText(lang === 'vi' ? 'Móng của' : "'s nails");
      // The photo comes first: it sits above the payment card.
      const order = await page.evaluate(() => document.querySelector('.polaroid')!.getBoundingClientRect().top < document.querySelector('.payment-card')!.getBoundingClientRect().top);
      expect(order).toBe(true);
      expect(await noOverflow(page)).toBe(true);
      // My work on the profile: one photo; tap it for the big view and Save to phone.
      await page.locator('.results-actions .chat-button.secondary').click();
      await page.locator('.title-menu-row').nth(1).locator('button').nth(1).click();
      await expect(page.locator('.my-work-tile')).toHaveCount(1);
      await page.locator('.my-work-tile').click();
      await expect(page.locator('.my-work-viewer .my-work-big')).toHaveAttribute('src', /^data:image\/jpeg/);
      await expect(page.locator('.my-work-save')).toContainText(lang === 'vi' ? 'Lưu vào điện thoại' : 'Save to phone');
      const download = page.waitForEvent('download');
      await page.locator('.my-work-save').click();
      expect((await download).suggestedFilename()).toMatch(/^salon-besties-.*\.jpg$/);
      expect(await noOverflow(page)).toBe(true);
    });

    test('salon menu (story 044): Fancy prices reach the client; 📋 Menu in consultation and at checkout with her order; the bill rings it up; my own menu saves', async ({ page }) => {
      test.setTimeout(90_000);
      await seed(page, lang, { save: { xp: 100, appointments: 3, badges: ['first-client'], ...dailyWith('ana') } });
      const seen = await mockApi(page);
      await page.goto('/');
      // Settings: Fancy prices.
      await page.locator('.title-menu-row').first().locator('button').first().click();
      await page.locator('.menu-presets [data-preset=fancy]').click();
      await expect(page.locator('.menu-presets [data-preset=fancy]')).toHaveAttribute('aria-pressed', 'true');
      // Story 063: the real menu, in groups with icons; Fancy's classic manicure is $45.
      await expect(page.locator('.menu-settings .menu-item').first()).toContainText('$45');
      await expect(page.locator('.menu-settings .menu-group-title')).toHaveCount(5);
      await expect(page.locator('.menu-settings .menu-item svg.service-icon')).toHaveCount(21);
      await page.reload();
      await page.locator('.title-menu > .chat-button').first().click();
      await page.locator('.picker-daily').click();
      // Consultation: the menu button shows the numbered menu.
      await page.locator('.chat-menu-button').click();
      await expect(page.locator('.menu-sheet .menu-item')).toHaveCount(21);
      await expect(page.locator('.menu-sheet .menu-item').first()).toContainText('Classic manicure');
      // Story 071: what each service includes, under its name.
      await expect(page.locator('.menu-sheet .menu-item').nth(3).locator('.menu-includes')).toContainText(lang === 'vi' ? 'Ngâm' : 'Soak');
      await expect(page.locator('.menu-sheet .menu-group-title')).toHaveText(lang === 'vi' ? ['Móng tay', 'Móng chân', 'Đắp / nối móng', 'Thêm', 'Combo (tay + chân)'] : ['Manicure', 'Pedicure', 'Nail enhancements', 'Add-ons', 'Combos (hands + feet)']);
      await expect(page.locator('.menu-sheet .menu-item.ordered')).toHaveCount(0);
      expect(await noOverflow(page)).toBe(true);
      await page.locator('.menu-close').click();
      await page.locator('.chat-input').fill('Hello! Here is our menu. What would you like?');
      await page.locator('.chat-form button[type=submit]').click();
      await expect.poll(() => seen['client-turn']?.length ?? 0).toBe(1);
      const sent = seen['client-turn']![0] as { menu: { items: { name: { en: string }; price: number }[]; order: number[] } };
      expect(sent.menu.items[0]).toMatchObject({ name: { en: 'Classic manicure' }, price: 45 });
      // Her usual on this menu (a manicure of some kind, maybe with an add-on), the same as the path card shows.
      const order = sent.menu.order;
      expect([1, 2, 3]).toContain(order[0]);
      const total = order.reduce((sum, n) => sum + sent.menu.items[n - 1]!.price, 0);
      // Service: no menu button. Done → checkout: her order is marked, with the total.
      await expect(page.locator('.chat-menu-button')).toBeHidden();
      await page.locator('.station-done').click();
      await page.waitForSelector('.chat-panel:not(.service-mode) .chat-input', { timeout: 6_000 });
      await page.locator('.chat-menu-button').click();
      await expect(page.locator('.menu-sheet .menu-item.ordered')).toHaveCount(order.length);
      await expect(page.locator('.menu-order')).toContainText(`$${total}`);
      await page.locator('.menu-close').click();
      for (const line of ['That is forty dollars, please.', 'Thank you! See you next time.']) {
        if (await page.locator('.chat-results:not(.hidden)').count()) break;
        await page.locator('.chat-input').fill(line);
        await page.locator('.chat-form button[type=submit]').click();
        await page.waitForFunction(() => !document.querySelector<HTMLButtonElement>('.chat-form button[type=submit]')?.disabled || document.querySelector('.chat-results:not(.hidden)'));
      }
      await toResults(page);
      await page.waitForSelector('.chat-results:not(.hidden) .payment-card', { timeout: 15_000 });
      await expect(page.locator('.payment-card .payment-bill-line')).toHaveCount(order.length);
      await expect(page.locator('.payment-card .payment-bill-line').first()).toContainText(`#${order[0]}`);
      await expect(page.locator('.payment-bill-total')).toContainText(`$${total}`);
      // My own menu: change the first price, save; the save keeps it.
      await page.locator('.results-actions .chat-button.secondary').click();
      await page.locator('.title-menu-row').first().locator('button').first().click();
      await page.locator('.menu-presets [data-preset=custom]').click();
      const price = page.locator('.menu-edit-row').first().locator('input[type=number]');
      await price.fill('30');
      await page.locator('.menu-save').click();
      await expect(page.locator('.menu-presets [data-preset=custom]')).toHaveAttribute('aria-pressed', 'true');
      const save = await page.evaluate(() => JSON.parse(localStorage.getItem('salon.save') ?? '{}'));
      expect(save.menu.preset).toBe('custom');
      expect(save.menu.items[0].price).toBe(30);
      expect(await noOverflow(page)).toBe(true);
    });

    test('speech speed (story 045): Slow / Normal / Fast in Settings, remembered; her words appear slower on Slow than on Fast', async ({ browser }) => {
      test.setTimeout(90_000);
      const revealMs = async (speed: 'slow' | 'fast'): Promise<number> => {
        const context = await browser.newContext();
        await seed(context, lang, { save: { xp: 100, appointments: 3, badges: ['first-client'], ...dailyWith('ana') }, extra: { 'salon.speechSpeed': speed } });
        await mockApi(context, { phases: ['consultation'], replies: ['Hi!', 'Hello, I would love a classic red manicure today, with short round nails, please. Is that possible?'] });
        const page = await context.newPage();
        await page.goto('/');
        await page.locator('.title-menu > .chat-button').first().click();
        await page.locator('.picker-daily').click();
        await page.locator('.chat-input').fill('Hello! What would you like today?');
        await page.locator('.chat-form button[type=submit]').click();
        await page.waitForSelector('.chat-bubble.client.revealing');
        const ms = await page.evaluate(() => new Promise<number>((resolve) => {
          const t0 = performance.now();
          const check = () => (document.querySelector('.chat-bubble.client.revealing') ? requestAnimationFrame(check) : resolve(performance.now() - t0));
          check();
        }));
        await context.close();
        return ms;
      };
      expect(await revealMs('slow')).toBeGreaterThan(await revealMs('fast'));
      // Settings: the choice, remembered.
      const context = await browser.newContext();
      await seed(context, lang);
      await mockApi(context);
      const page = await context.newPage();
      await page.goto('/');
      await page.locator('.title-menu-row').first().locator('button').first().click();
      await expect(page.locator('.speed-choices [data-speed=normal]')).toHaveAttribute('aria-pressed', 'true');
      await page.locator('.speed-choices [data-speed=slow]').click();
      await page.reload();
      await page.locator('.title-menu-row').first().locator('button').first().click();
      await expect(page.locator('.speed-choices [data-speed=slow]')).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('.speed-choices button')).toHaveText(lang === 'vi' ? ['Chậm', 'Vừa', 'Nhanh'] : ['Slow', 'Normal', 'Fast']);
      expect(await noOverflow(page)).toBe(true);
      await context.close();
    });

    test('the companion reads her tips aloud (story 043): off by default; when on, opening a tip reads it in her voice', async ({ page }) => {
      // A stand-in speech engine with an English and a Vietnamese voice; it records what is said.
      await page.addInitScript(() => {
        const w = window as unknown as { __spoken: { text: string; lang: string; rate: number }[] };
        w.__spoken = [];
        class Utterance { text: string; lang = ''; rate = 1; pitch = 1; volume = 1; voice: unknown = null; onend: (() => void) | null = null; onerror: (() => void) | null = null; constructor(text: string) { this.text = text; } }
        const synth = { getVoices: () => [{ name: 'Samantha', lang: 'en-US' }, { name: 'Linh', lang: 'vi-VN' }], speak: (u: Utterance) => { w.__spoken.push({ text: u.text, lang: u.lang, rate: u.rate }); setTimeout(() => u.onend?.(), 10); }, cancel: () => undefined, addEventListener: () => undefined, onvoiceschanged: null };
        Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
        Object.defineProperty(window, 'SpeechSynthesisUtterance', { value: Utterance, configurable: true, writable: true });
      });
      await seed(page, lang, { save: { xp: 300, appointments: 10, badges: ['first-client'], ...dailyWith('ana') }, extra: { 'salon.companionVoice': 'on', 'salon.speechSpeed': 'fast' } });
      await mockApi(page, { correct: true, phases: ['consultation'], replies: ['Hi!', 'Hello! Pink, please.'] });
      await page.goto('/');
      await page.locator('.title-menu > .chat-button').first().click();
      await page.locator('.picker-daily').click();
      await page.locator('.chat-input').fill('What color you want today?');
      await page.locator('.chat-form button[type=submit]').click();
      await expect(page.locator('.mai-bubble.has-tip')).toBeVisible();
      const spokenBefore = await page.evaluate(() => (window as unknown as { __spoken: { text: string }[] }).__spoken.length);
      await page.locator('.mai-bubble').click();
      await expect.poll(() => page.evaluate(() => (window as unknown as { __spoken: { text: string }[] }).__spoken.length)).toBeGreaterThan(spokenBefore);
      const said = await page.evaluate(() => (window as unknown as { __spoken: { text: string; lang: string; rate: number }[] }).__spoken.at(-1)!);
      expect(said.text).toContain('Nice and friendly!');
      expect(said.lang).toBe(lang === 'vi' ? 'vi-VN' : 'en-US');
      // Settings: the switch is there and on; turned off, it stays off.
      await page.goto('/');
      // Story 072: the visit was left mid-way: the game offers it back; leave it.
      await page.locator('.resume-leave').click();
      await page.locator('.title-menu-row').first().locator('button').first().click();
      await expect(page.locator('.companion-voice-toggle')).toBeChecked();
      await page.locator('.companion-voice-toggle').uncheck();
      expect(await page.evaluate(() => localStorage.getItem('salon.companionVoice'))).toBe('off');
    });

    test('menu first (story 054): the salon menu is set up once before the first client; a price-board button on home; a cotton pad when cleaning', async ({ page }) => {
      await seed(page, lang, { menuConfirmed: false, save: { xp: 100, appointments: 3, badges: ['first-client'], ...dailyWith('ana') } });
      await mockApi(page);
      await page.goto('/');
      await page.locator('.title-menu > .chat-button').first().click();
      // The setup step: the companion's line, the numbered menu, Confirm.
      await expect(page.locator('.menu-setup-title')).toContainText(lang === 'vi' ? 'Làm bảng giá cho tiệm' : 'Set up your salon menu');
      await expect(page.locator('.menu-setup-title svg.price-board-icon')).toHaveCount(1);
      await expect(page.locator('.menu-setup-mai')).toContainText('Number 3');
      await page.locator('.menu-presets [data-preset=basic]').click();
      await expect(page.locator('.menu-setup .menu-item')).toHaveCount(21);
      expect(await noOverflow(page)).toBe(true);
      await page.locator('.menu-confirm').click();
      await expect(page.locator('.picker-daily')).toBeVisible();
      const save = await page.evaluate(() => JSON.parse(localStorage.getItem('salon.save') ?? '{}'));
      expect(save).toMatchObject({ menuConfirmed: true, menu: { preset: 'basic' } });
      // Only once: the next Start goes straight to the clients.
      await page.goto('/');
      await page.locator('.title-menu > .chat-button').first().click();
      await expect(page.locator('.picker-daily')).toBeVisible();
      await expect(page.locator('.menu-setup')).toHaveCount(0);
      // Home: the price-board button views and edits the menu any time.
      await page.goto('/');
      await expect(page.locator('.title-menu-board svg.price-board-icon')).toHaveCount(1);
      await page.locator('.title-menu-board').click();
      await expect(page.locator('.menu-setup .menu-presets [data-preset=basic]')).toHaveAttribute('aria-pressed', 'true');
      await page.locator('.menu-setup > .chat-button.secondary').click();
      // In the appointment: the menu button has the icon; Clean shows a cotton pad under the finger.
      await page.locator('.title-menu > .chat-button').first().click();
      await page.locator('.picker-daily').click();
      await expect(page.locator('.chat-menu-button svg.price-board-icon')).toHaveCount(1);
      await page.locator('.chat-input').fill('Hello! Please sit down.');
      await page.locator('.chat-form button[type=submit]').click();
      await page.locator('.station-controls .station-clean-mode').click();
      await page.locator('.station-touch').evaluate((node) => { const b = node.getBoundingClientRect(); node.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerId: 9, clientX: b.left + b.width / 2, clientY: b.top + b.height / 2, buttons: 1 })); });
      await expect(page.locator('.station-brush.show[data-kind=pad]')).toHaveCount(1);
    });

    test('the companion\'s voice (story 055): Help me say it plays the line in her chosen voice; Settings picks a voice with a sample', async ({ page }) => {
      await seed(page, lang, { save: { xp: 100, appointments: 3, badges: ['first-client'], ...dailyWith('ana'), companionVoice: 'ava' } });
      const seen = await mockApi(page, { phases: ['consultation'] });
      await page.goto('/');
      await page.locator('.title-menu > .chat-button').first().click();
      await page.locator('.picker-daily').click();
      // Help me say it: ▶ Listen says the English line in the companion's chosen voice.
      await page.locator('.help-button').click();
      await page.locator('.help-input').fill('Chị muốn làm móng màu gì?');
      await page.locator('.help-sheet .chat-button').filter({ hasText: lang === 'vi' ? 'Dịch' : 'Translate' }).first().click();
      const listen = page.locator('.help-listen');
      await expect(listen).toHaveText(lang === 'vi' ? '▶ Nghe' : '▶ Listen');
      await listen.click();
      await expect.poll(() => seen['tts']?.length ?? 0).toBeGreaterThan(0);
      expect((seen['tts']![0] as { companion: unknown }).companion).toEqual({ gender: 'female', lang: 'en', voice: 'ava' });
      // Settings: 3 voices for her, the chosen one marked; another is picked and saved; ▶ plays a sample in it.
      await page.goto('/');
      // Story 072: the visit was left mid-way: the game offers it back; leave it.
      await page.locator('.resume-leave').click();
      await page.locator('.title-menu-row').first().locator('button').first().click();
      const choices = page.locator('.voice-pick-row .voice-choice-pick');
      await expect(choices).toHaveCount(3);
      await expect(page.locator('.voice-choice-pick[data-voice=ava]')).toHaveAttribute('aria-checked', 'true');
      await page.locator('.voice-choice-pick[data-voice=emma]').click();
      await expect(page.locator('.voice-choice-pick[data-voice=emma]')).toHaveAttribute('aria-checked', 'true');
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem('salon.save') ?? '{}').companionVoice)).toBe('emma');
      const before = seen['tts']?.length ?? 0;
      await page.locator('.voice-choice-play[data-voice=emma]').click();
      await expect.poll(() => seen['tts']?.length ?? 0).toBeGreaterThan(before);
      expect((seen['tts']!.at(-1) as { companion: { voice: string; lang: string } }).companion).toMatchObject({ voice: 'emma', lang });
      expect(await noOverflow(page)).toBe(true);
    });

    test('come back every day (story 056, two currencies): the gift opens once into coins, tips stay; a finished appointment lights the streak; the shop shows Coming soon', async ({ page }) => {
      test.setTimeout(90_000);
      await seed(page, lang, { save: { wallet: 10, coins: 20, xp: 100, appointments: 1, badges: ['first-client'], ...dailyWith('ana') } });
      await mockApi(page);
      await page.goto('/');
      // Home: the streak is 0 (not lit), 20 coins, tips $10, the gift waiting.
      await expect(page.locator('.home-streak strong')).toHaveText('0');
      await expect(page.locator('.home-streak')).not.toHaveClass(/lit/);
      await expect(page.locator('.home-wallet')).toContainText('$10');
      await expect(page.locator('.home-coins strong')).toHaveText('20');
      await page.locator('.home-gift.ready').click();
      await expect(page.locator('.gift-sheet .gift-amount')).toHaveText(/^\+\d+$/);
      await expect(page.locator('.gift-sheet .gift-amount svg.coin-icon')).toHaveCount(1);
      await page.locator('.gift-collect').click();
      const after = await page.evaluate(() => JSON.parse(localStorage.getItem('salon.save') ?? '{}'));
      expect(after.wallet).toBe(10);
      expect(after.coins).toBeGreaterThanOrEqual(30);
      await expect(page.locator('.home-coins strong')).toHaveText(String(after.coins));
      await expect(page.locator('.home-wallet')).toContainText('$10');
      await expect(page.locator('.home-gift')).toBeDisabled();
      // Once a day: after a reload it is still opened.
      await page.reload();
      await expect(page.locator('.home-gift')).toBeDisabled();
      expect(await noOverflow(page)).toBe(true);
      // A finished appointment: the streak is 1 and lit.
      await playToResults(page);
      await page.locator('.results-actions .chat-button.secondary').click();
      await expect(page.locator('.home-streak.lit strong')).toHaveText('1');
      // The shop: four locked "Coming soon" tiles.
      await page.locator('.title-menu-row').nth(1).locator('button').first().click();
      await expect(page.locator('.shop-soon-tile')).toHaveCount(4);
      await expect(page.locator('.shop-soon-tile').first()).toContainText(lang === 'vi' ? 'Sắp có' : 'Soon');
    });

    test('results count up (story 057c): the rewards card comes first; a tap shows stars, XP, coins and tips; the streak moves 0 to 1', async ({ page }) => {
      test.setTimeout(120_000);
      await seed(page, lang, { save: { xp: 100, appointments: 3, badges: ['first-client'], ...dailyWith('ana') } });
      await mockApi(page);
      await page.goto('/');
      await page.locator('.title-menu > .chat-button').first().click();
      await page.locator('.path-node.current').click();
      await finishAppointment(page);
      const card = page.locator('.chat-results .results-rewards');
      await expect(card).toBeVisible();
      // First in the results, before the polaroid and the payment.
      expect(await page.locator('.chat-results :is(.results-rewards, .polaroid, .payment-card)').first().evaluate((n) => n.classList.contains('results-rewards'))).toBe(true);
      await card.click();
      await expect(card).toHaveClass(/done/);
      const save = await page.evaluate(() => JSON.parse(localStorage.getItem('salon.save') ?? '{}'));
      await expect(card.locator('.rewards-stars .rewards-value')).toHaveText(/^[1-5]\/5$/);
      await expect(card.locator('.rewards-xp .rewards-value')).toHaveText(`+${save.xp - 100}`);
      await expect(card.locator('.rewards-tips .rewards-value')).toHaveText(`+$${save.wallet}`);
      // 066: a visit that earned no coins shows no coins tile (never "+0"): three tiles.
      if ((save.coins ?? 0) > 0) await expect(card.locator('.rewards-coins .rewards-value')).toHaveText(`+${save.coins}`);
      else {
        await expect(card.locator('.rewards-coins')).toHaveCount(0);
        await expect(card.locator('.rewards-tile')).toHaveCount(3);
      }
      await expect(card.locator('.rewards-streak.shown')).toHaveText(lang === 'vi' ? '🔥 Chuỗi 0 → 1 ngày!' : '🔥 Streak 0 → 1!');
      // The four tiles fit in one row at 320 px.
      const row = await card.locator('.rewards-tile').evaluateAll((tiles) => tiles.map((t) => t.getBoundingClientRect()).map((r) => ({ top: Math.round(r.top), right: r.right })));
      expect(new Set(row.map((r) => r.top)).size).toBe(1);
      expect(Math.max(...row.map((r) => r.right))).toBeLessThanOrEqual(320);
    });

    test('juice (story 057b): a perfect line pops with confetti, the appointment bar fills to the end, the gift bursts coins, the compact language switch leaves a gap', async ({ page }) => {
      test.setTimeout(120_000);
      await seed(page, lang, { save: { xp: 100, appointments: 3, coins: 20, badges: ['first-client'], ...dailyWith('ana') } });
      await mockApi(page);
      await page.goto('/');
      // The account button keeps a clear gap before EN | VI at 320 px (measured once both are drawn).
      await expect(page.locator('.home-avatar')).toBeVisible();
      await expect(page.locator('.language-toggle')).toBeVisible();
      const gap = await page.evaluate(() => document.querySelector('.language-toggle')!.getBoundingClientRect().left - document.querySelector('.home-avatar')!.getBoundingClientRect().right);
      expect(gap).toBeGreaterThanOrEqual(6);
      // The gift: coins burst out as they are collected.
      await page.locator('.home-gift.ready').click({ force: true });
      await page.locator('.gift-collect').click();
      await expect(page.locator('.burst-coins .burst-piece').first()).toBeAttached();
      await expect(page.locator('.burst')).toHaveCount(0, { timeout: 3000 });
      // An appointment: the bar starts low; a good line → "Perfect line!" with confetti; full at the end.
      await page.locator('.title-menu > .chat-button').first().click();
      await page.locator('.path-node.current').click();
      await page.waitForSelector('.chat-input');
      expect(Number(await page.locator('.chat-progress').getAttribute('aria-valuenow'))).toBeLessThan(34);
      await page.locator('.chat-input').fill('Hello! Welcome to our salon. Please have a seat.');
      await page.locator('.chat-form button[type=submit]').click();
      await expect(page.locator('.perfect-line')).toBeVisible();
      await expect(page.locator('.perfect-line')).toContainText(lang === 'vi' ? 'Câu chuẩn luôn!' : 'Perfect line!');
      await expect(page.locator('.burst-confetti')).toBeAttached();
      await expect.poll(async () => Number(await page.locator('.chat-progress').getAttribute('aria-valuenow'))).toBeGreaterThan(0);
      // The service moves on at the station; Done brings the chat back.
      await page.waitForSelector('.chat-panel.service-mode');
      await page.locator('.station-done').click();
      await finishAppointment(page, ['Which colour would you like today?', 'Your nails are done. That is twenty-five dollars.', 'Thank you! See you next time.']);
      await expect(page.locator('.chat-progress')).toHaveAttribute('aria-valuenow', '100');
    });

    test('the salon path (story 057a): a top bar with streak, level and the goal ring; the current node seats its client; a lesson node; one home bar', async ({ page }) => {
      test.setTimeout(120_000);
      const yesterday = (() => { const d = new Date(); d.setDate(d.getDate() - 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
      const streak = { streak: 3, best: 3, lastDay: yesterday, freezes: 0, freezeWeek: '', giftDay: '', milestones: [3], dayCount: 0 };
      await seed(page, lang, { save: { xp: 100, appointments: 3, badges: ['first-client'], play: streak, ...dailyWith('ana') } });
      await mockApi(page);
      await page.goto('/');
      // Home: streak, coins, tips and the account button in one bar that overlaps nothing.
      const bar = await page.evaluate(() => {
        const b = document.querySelector('.home-status')!.getBoundingClientRect();
        const toggle = document.querySelector('.language-toggle')!.getBoundingClientRect();
        const kids = [...document.querySelectorAll('.home-status > *')].map((n) => n.getBoundingClientRect());
        return { oneRow: kids.every((k) => Math.abs(k.top - kids[0]!.top) < 4), clearOfToggle: b.right <= toggle.left, inside: kids.every((k) => k.right <= b.right + 1) };
      });
      expect(bar).toEqual({ oneRow: true, clearOfToggle: true, inside: true });
      await expect(page.locator('.home-status > *')).toHaveCount(4);
      // Start → the path: the bar, today's challenge, the day's nodes.
      await page.locator('.title-menu > .chat-button').first().click();
      await expect(page.locator('.path-bar .path-level')).toContainText(lang === 'vi' ? 'Cấp' : 'Level');
      await expect(page.locator('.path-goal-count')).toHaveText('0/3');
      await expect(page.locator('.path-screen .picker-daily')).toBeVisible();
      // 057a part 2: with a 3-day streak, today's challenge says keep it (never "start a streak").
      await expect(page.locator('.path-screen .picker-daily .picker-line')).toHaveText(lang === 'vi' ? 'Làm xong khách hôm nay để giữ chuỗi 3 ngày.' : "Finish today's client to keep your 3-day streak.");
      await expect(page.locator('.path-node.current')).toHaveCount(1);
      await expect(page.locator('.path-node.current')).toHaveAttribute('data-index', '0');
      await expect(page.locator('.path-node.locked').first()).toBeDisabled();
      expect(await noOverflow(page)).toBe(true);
      // The current node: an appointment with its client, played to the results; Next client → back on the path.
      await page.locator('.path-node.current').click();
      await finishAppointment(page);
      await page.locator('.results-actions .chat-button').first().click();
      await expect(page.locator('.path-node.done[data-index="0"]')).toHaveCount(1);
      await expect(page.locator('.path-node.current')).toHaveAttribute('data-index', '1');
      await expect(page.locator('.path-goal-count')).toHaveText('1/3');
      // A lesson node: three phrases, Listen, "I've got it" → the node is done and a little XP.
      await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('salon.save') ?? '{}'); s.pathDone = 2; localStorage.setItem('salon.save', JSON.stringify(s)); });
      await page.reload();
      await page.locator('.title-menu > .chat-button').first().click();
      const xpBefore = await page.evaluate(() => JSON.parse(localStorage.getItem('salon.save') ?? '{}').xp);
      await page.locator('.path-node.current.lesson').click();
      await expect(page.locator('.lesson-phrase')).toHaveCount(3);
      await expect(page.locator('.lesson-phrase .lesson-en').first()).not.toBeEmpty();
      await page.locator('.lesson-done').click();
      await expect(page.locator('.path-node.done[data-index="2"]')).toHaveCount(1);
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem('salon.save') ?? '{}').xp)).toBe(xpBefore + 5);
      // Other clients: the full picker, and Back returns to the path.
      await page.locator('.path-more').click();
      await expect(page.locator('.client-picker')).toBeVisible();
    });

    test('a fix asked mid-service (story 048): her reply asks to fix the edge; Fix it shows with Clean up ready; one clean-up stroke fixes it', async ({ page }) => {
      await seed(page, lang, { save: { xp: 300, appointments: 10, badges: ['first-client'], ...dailyWith('lily', 'party-tonight') } });
      await mockApi(page, { replies: ['Hi!', 'Red, please. Oh, can you fix that edge? There is polish on my skin.'] });
      await page.goto('/');
      await page.locator('.title-menu > .chat-button').first().click();
      await page.locator('.picker-daily').click();
      await page.locator('.chat-input').fill('Hello! What colour would you like?');
      await page.locator('.chat-form button[type=submit]').click();
      const fix = page.locator('.station-controls .station-fix');
      await expect(fix).toBeVisible();
      await expect(page.locator('.station-row .station-tool[aria-pressed=true] .tab-text')).toHaveText(lang === 'vi' ? 'Chà' : 'Rub');
      await expect(page.locator('.station-remove-all')).toBeVisible();
      await paintEverything(page);
      await expect(page.locator('.service-say')).toContainText(/much better|edge looks clean/, { timeout: 5_000 });
      await expect(fix).toHaveCount(0);
      // Clean up is back in its place in the row.
      await expect(page.locator('.station-controls .station-tool .tab-text')).toHaveText(lang === 'vi' ? 'Lau' : 'Clean');
    });

    test("flexible days (story 062): back on a later day, continue the day or start the next (Day 1: 2 clients); today's appointments with times and services", async ({ browser }) => {
      test.setTimeout(90_000);
      const d = new Date();
      d.setDate(d.getDate() - 1);
      const yesterday = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const open = async () => {
        const context = await browser.newContext({ viewport: { width: 320, height: 568 } });
        await seed(context, lang, { save: { xp: 100, appointments: 3, badges: ['first-client'], pathDone: 3, pathDayOn: yesterday, ...dailyWith('ana') } });
        await mockApi(context);
        const page = await context.newPage();
        await page.goto('/');
        await page.locator('.title-menu > .chat-button').first().click();
        return { context, page };
      };
      // Start the next day: the old day closes with the clients served; the path moves to Day 2's first stop.
      let { context, page } = await open();
      await expect(page.locator('.path-choice')).toBeVisible();
      await expect(page.locator('.path-continue')).toContainText(lang === 'vi' ? 'Ngày 1' : 'Day 1');
      await expect(page.locator('.path-appointments')).toHaveCount(0);
      await page.locator('.path-next-day').click();
      await expect(page.locator('.path-choice')).toHaveCount(0);
      await expect(page.locator('.path-summary')).toHaveText(lang === 'vi' ? 'Ngày 1: 2 khách ✓' : 'Day 1: 2 clients ✓');
      const per = await page.evaluate(() => JSON.parse(localStorage.getItem('salon.save') ?? '{}').pathDone);
      await expect(page.locator('.path-node.current')).toHaveAttribute('data-index', String(per));
      // Today's appointments: the day's booked guests, each with a time and a service from the menu.
      // One "today" card: today's challenge (⭐) first, then the booked guests (062 review).
      await expect(page.locator('.path-appointments .path-challenge .picker-daily')).toHaveCount(1);
      await expect(page.locator('.path-screen > .picker-daily')).toHaveCount(0);
      const rows = page.locator('.path-appointment:not(.path-challenge)');
      expect(await rows.count()).toBeGreaterThan(0);
      // Each guest once (the challenge guest is not booked again below her ⭐ row).
      const names = await page.locator('.path-appointments strong').allTextContents();
      expect(new Set(names).size).toBe(names.length);
      await expect(rows.first().locator('.path-appointment-time')).toHaveText(/^\d\d:\d\d$/);
      await expect(rows.first().locator('.path-appointment-service')).toContainText('#');
      expect(await noOverflow(page)).toBe(true);
      await context.close();
      // Continue: the same day, where it was left; no question again today.
      ({ context, page } = await open());
      await page.locator('.path-continue').click();
      await expect(page.locator('.path-choice')).toHaveCount(0);
      await expect(page.locator('.path-node.current')).toHaveAttribute('data-index', '3');
      await page.reload();
      await page.locator('.title-menu > .chat-button').first().click();
      await expect(page.locator('.path-choice')).toHaveCount(0);
      await context.close();
    });

    test('hard level (story 064): a hangnail; a quick snip slips (a tiny dot), first aid and a sorry win back mood; a steady hold trims it clean', async ({ browser }) => {
      test.setTimeout(120_000);
      // Hana (hard, one hand): with 10 appointments her visit has a hangnail on the pinky; with 11, on the index finger.
      const open = async (appointments: number) => {
        const context = await browser.newContext({ viewport: { width: 320, height: 568 } });
        await seed(context, lang, { save: { xp: 2000, appointments, badges: ['first-client'], ...dailyWith('hana') } });
        await mockApi(context, { replies: ['Hi!', 'Red, long oval, please.', 'Okay.', 'Thanks!'] });
        const page = await context.newPage();
        await page.goto('/');
        await page.locator('.title-menu > .chat-button').first().click();
        await page.locator('.path-screen .picker-daily').click();
        await page.locator('.chat-input').fill('Hello! Please have a seat.');
        await page.locator('.chat-form button[type=submit]').click();
        await page.waitForSelector('.chat-panel.service-mode');
        await expect(page.locator('.service-nudge')).toContainText(lang === 'vi' ? 'Kềm' : 'Nipper');
        await page.locator('.station-clean-mode').click();
        await page.locator('.station-nipper').click();
        await expect(page.locator('.station-touch.nipping .hangnail')).toBeVisible();
        return { context, page };
      };
      const mood = async (page: import('@playwright/test').Page) => Number(await page.locator('.mood-value').textContent());

      // A quick snip: it slips (a tiny dot), her ouch, a mood dip; first aid (styptic, then a bandage); then a sorry.
      let { context, page } = await open(10);
      const before = await mood(page);
      await page.locator('.hangnail').evaluate((spot) => {
        spot.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 3, pointerType: 'touch', pressure: 0.4 }));
        spot.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 3, pointerType: 'touch', pressure: 0.4 }));
      });
      await expect(page.locator('.hangnail.nicked')).toHaveCount(1);
      // 064 review: the strip names the first-aid step (the trimming notice is gone).
      await expect(page.locator('.service-nudge')).toBeHidden();
      await expect(page.locator('.station-status')).toContainText(lang === 'vi' ? 'Cầm máu' : 'Styptic');
      // First aid's two steps are the tool row (nothing covers the hand or the nick).
      await expect(page.locator('.station-row .first-aid-styptic')).toBeVisible();
      expect(await page.evaluate(() => document.querySelector('.station-tools')!.getBoundingClientRect().top >= document.querySelector('.hangnail')!.getBoundingClientRect().bottom)).toBe(true);
      await expect.poll(() => mood(page)).toBeLessThan(before);
      const dipped = await mood(page);
      await expect(page.locator('.first-aid-bandage')).toBeDisabled();
      await page.locator('.first-aid-styptic').click();
      await page.locator('.first-aid-bandage').click();
      await expect(page.locator('.hangnail.bandaged')).toHaveCount(1);
      await expect(page.locator('.station-status')).toContainText(lang === 'vi' ? 'xin lỗi' : 'Say sorry');
      await expect(page.locator('.station-row .first-aid-bandage')).toHaveCount(0);
      await expect.poll(() => mood(page)).toBeGreaterThan(dipped);
      const cared = await mood(page);
      await page.locator('.focus-bar .reply-chip').click();
      await page.locator('.reply-sheet .chat-input').fill(lang === 'vi' ? 'Em xin lỗi chị nha!' : "I'm so sorry!");
      await page.locator('.reply-sheet .chat-form button[type=submit]').click();
      // The sorry (+3) and her reply (+3 in this mock) both lift her mood.
      await expect.poll(() => mood(page)).toBeGreaterThan(cared + 3);
      await context.close();

      // A steady hold: trimmed clean; Done brings no "hangnail still bugging me".
      ({ context, page } = await open(11));
      const box = (await page.locator('.hangnail').boundingBox())!;
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(1100);
      await page.mouse.up();
      await expect(page.locator('.hangnail')).toHaveCount(0, { timeout: 3000 });
      await expect(page.locator('.station-nipper')).toHaveCount(0);
      await page.locator('.station-done').click();
      await page.waitForSelector('.chat-panel:not(.service-mode) .chat-input', { timeout: 6_000 });
      await expect(page.locator('.chat-log')).not.toContainText('still bugging me');
      await context.close();
    });

    test('her picture (story 065): a hard client brings a reference picture (drawn by the nail renderer); the results show it next to the work with a match %', async ({ page }) => {
      test.setTimeout(120_000);
      // Hana (hard) with 15 appointments brings a picture this visit (and has no hangnail).
      await seed(page, lang, { save: { xp: 2000, appointments: 15, badges: ['first-client'], ...dailyWith('hana') } });
      await mockApi(page, { replies: ['Hi! Here is a picture of what I want.', 'Red, long oval, like the picture.', 'How much is it?', 'Thank you, see you!'] });
      await page.goto('/');
      await page.locator('.title-menu > .chat-button').first().click();
      await page.locator('.path-screen .picker-daily').click();
      // 📷 in the mood row; it opens her picture, a polaroid drawn by the game.
      const button = page.locator('.mood .chat-picture-button');
      await expect(button).toBeVisible();
      // 066: 📋 then 📷 in the mood row (the menu stays reachable), nothing overlapping, all inside 320 px.
      await expect(page.locator('.mood .chat-menu-button')).toBeVisible();
      const row = await page.locator('.mood > *').evaluateAll((nodes) => nodes.map((n) => ({ cls: n.className, ...(({ left, right }) => ({ left, right }))(n.getBoundingClientRect()) })).filter((n) => n.right > n.left));
      const menuAt = row.findIndex((n) => String(n.cls).includes('chat-menu-button'));
      const pictureAt = row.findIndex((n) => String(n.cls).includes('chat-picture-button'));
      expect(menuAt).toBeGreaterThanOrEqual(0);
      expect(pictureAt).toBe(menuAt + 1);
      for (let i = 1; i < row.length; i++) expect(row[i]!.left).toBeGreaterThanOrEqual(row[i - 1]!.right - 0.5);
      expect(Math.max(...row.map((n) => n.right))).toBeLessThanOrEqual(320);
      // 067: the picture notice is its own row under the mood bar (not over her face).
      const note = page.locator('.picture-note');
      await expect(note).toContainText('📷');
      expect(await page.evaluate(() => document.querySelector('.picture-note')!.getBoundingClientRect().bottom <= document.querySelector('.portrait-zone')!.getBoundingClientRect().top + 1)).toBe(true);
      // 067: her mood is a number in a pill (band colour, "Mood N of 100"), one width beside 📋 and 📷.
      const pill = page.locator('.mood .mood-pill');
      await expect(pill).toHaveAttribute('data-band', /^(good|mid|low)$/);
      await expect(pill).toHaveAttribute('aria-label', lang === 'vi' ? /^Tâm trạng \d+ trên 100$/ : /^Mood \d+ of 100$/);
      expect((await pill.boundingBox())!.width).toBeGreaterThanOrEqual(70);
      await expect(page.locator('.mood-track')).toHaveCount(0);
      await button.click();
      const photo = page.locator('.picture-sheet img.picture-photo');
      await expect(photo).toBeVisible();
      expect(await photo.getAttribute('src')).toMatch(/^data:image\//);
      expect(await photo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(50);
      expect(await noOverflow(page)).toBe(true);
      await page.locator('.picture-close').click();
      await expect(page.locator('.picture-sheet')).toHaveCount(0);
      // Painted red with polish spilled on the skin (a quick, messy job), then to the results.
      await page.locator('.chat-input').fill('Hello! Red, long oval, like your picture.');
      await page.locator('.chat-form button[type=submit]').click();
      await page.waitForSelector('.chat-panel.service-mode');
      await page.locator('.station-swatch').nth(3).click();
      await paintEverything(page);
      await page.locator('.station-done').click();
      await finishAppointment(page, ['That is fifty dollars, please.', 'Thank you! See you next time.']);
      const compare = page.locator('.picture-compare');
      await expect(compare).toBeVisible();
      await expect(compare.locator('img.picture-photo')).toHaveCount(2);
      // 066: both drawn the same way (same renderer, pose and crop), even with polish spilled on the skin: the two
      // pictures come out the same size (before, the spill widened the crop and shrank the hand).
      const sizes = await compare.locator('img.picture-photo').evaluateAll((imgs) => imgs.map((n) => [(n as HTMLImageElement).naturalWidth, (n as HTMLImageElement).naturalHeight]));
      expect(Math.abs(sizes[0]![0]! - sizes[1]![0]!)).toBeLessThanOrEqual(2);
      expect(Math.abs(sizes[0]![1]! - sizes[1]![1]!)).toBeLessThanOrEqual(2);
      await expect(compare.locator('.picture-match')).toHaveText(lang === 'vi' ? /^Giống \d+%$/ : /^Match \d+%$/);
      await expect(page.locator('.chat-results .polaroid')).toHaveCount(0);
      // 067: the streak once on the results card (the chip; no second "Daily client done! Streak" line).
      await expect(page.locator('.chat-results .rewards-streak')).toHaveCount(1);
      await expect(page.locator('.chat-results .progress-streak')).toHaveCount(0);
    });

    test('feeling stuck (story 068): her question waits in a line; one miss opens the companion; two and the next turn asks her to pick; the Try this chip shows the better line', async ({ page }) => {
      test.setTimeout(90_000);
      await seed(page, lang, { save: { xp: 300, appointments: 10, badges: ['first-client'], ...dailyWith('lily') } });
      // The owner's playtest: a gel client asks; "Got it." (a real fix); "say that again"; then she picks.
      const seen = await mockApi(page, { correct: true, replies: ['Hi!', 'Short or medium nails, please?', 'Sorry, dear, can you say that again? Slowly, please.', "Okay, let's do short, then.", 'Thanks!'], phases: ['consultation', 'consultation', 'consultation', 'service'] });
      await page.goto('/');
      await page.locator('.title-menu > .chat-button').first().click();
      await page.locator('.path-screen .picker-daily').click();
      const send = async (line: string) => {
        await page.waitForFunction(() => !document.querySelector<HTMLButtonElement>('.chat-form button[type=submit]')?.disabled);
        await page.locator('.chat-input').fill(line);
        await page.locator('.chat-form button[type=submit]').click();
      };
      await send('Hello! What would you like today?');
      const waiting = page.locator('.waiting-for');
      await expect(waiting).toContainText('Short or medium nails, please?');
      // "Got it." is graded Try this (a miss): the companion opens on her own; the chip shows the better line.
      await send('Got it.');
      await expect(page.locator('.mai-panel')).not.toHaveClass(/hidden/);
      // Story 068b: the companion's top card answers HER question (short or medium), with no praise header.
      const top = page.locator('.mai-panel > :nth-child(2)');
      await expect(top).toContainText(lang === 'vi' ? 'Trả lời câu khách hỏi:' : 'Answer her question:');
      await expect(top).toContainText(/\b(short|medium)\b/i);
      // 068b review: tapping an answer fills the reply box (not sent: the player taps Send).
      await top.locator('.mai-answer-use').first().click();
      await expect(page.locator('.chat-input')).toHaveValue('Short, please.');
      await page.locator('.chat-input').fill('');
      const chip = page.locator('.chat-bubble.player .line-grade.tappable').last();
      await expect(chip).toBeVisible();
      await page.locator('.mai-panel').evaluate((panel) => panel.classList.add('hidden'));
      await chip.click();
      await expect(page.locator('.better-line .better-en')).not.toBeEmpty();
      await page.locator('.better-close').click();
      // Her "say that again" (the second miss): the line says she will choose; the next turn tells the AI to pick.
      await expect(waiting).toContainText('Short or medium nails, please?');
      await expect(waiting).toContainText(lang === 'vi' ? 'tự chọn' : 'will choose');
      await send('I got you.');
      await expect.poll(() => seen['client-turn']?.length ?? 0).toBe(3);
      expect((seen['client-turn']![2] as { stuck?: boolean }).stuck).toBe(true);
      expect((seen['client-turn']![1] as { stuck?: boolean }).stuck).toBeUndefined();
      expect((seen['client-turn']![0] as { picture?: boolean }).picture).toBeUndefined();
      // Her choice closes the question.
      await expect(waiting).toBeHidden();
    });

    test('button sounds (story 070): each main button makes its kind; disabled bonks; fast taps make one sound; a touch scroll is silent; the press squashes 3 px', async ({ page }) => {
      test.setTimeout(90_000);
      await page.addInitScript(() => {
        const heard: string[] = [];
        (window as unknown as { __ui: string[] }).__ui = heard;
        window.addEventListener('salon:ui-sound', (event) => heard.push((event as CustomEvent<{ kind: string }>).detail.kind));
      });
      await seed(page, lang, { save: { xp: 300, appointments: 10, badges: ['first-client'], ...dailyWith('lily', 'party-tonight') } });
      await mockApi(page);
      await page.goto('/');
      const heard = (): Promise<string[]> => page.evaluate(() => (window as unknown as { __ui: string[] }).__ui.splice(0));
      // Taps far enough apart for the 40 ms gap.
      const tap = async (selector: string): Promise<string[]> => {
        await page.waitForTimeout(60);
        await heard();
        await page.locator(selector).first().click();
        return heard();
      };
      expect(await tap('.title-menu > .chat-button')).toEqual(['primary']);
      expect(await tap('.path-screen .picker-daily')).toEqual(['primary']);
      const speakerOn = (await page.locator('.speaker-button').getAttribute('aria-pressed')) === 'true';
      expect(await tap('.speaker-button')).toEqual([speakerOn ? 'toggleOff' : 'toggleOn']);
      expect(await tap('.chat-menu-button')).toEqual(['open']);
      expect(await tap('.menu-sheet .menu-close')).toEqual(['close']);
      expect(await tap('.mood .pause-button')).toEqual(['open']);
      expect(await tap('.pause-resume')).toEqual(['primary']);
      await page.locator('.chat-input').fill('Hello! Welcome. What colour would you like?');
      expect(await tap('.chat-form button[type=submit]')).toEqual(['primary']);
      // The service: steps are small buttons; a disabled Undo bonks; Done is a big one.
      await expect(page.locator('.station-tools')).toBeVisible({ timeout: 10_000 });
      expect(await tap('.station-step[data-step=colour]')).toEqual(['secondary']);
      await page.waitForTimeout(60);
      await heard();
      const undo = page.locator('.station-undo');
      await expect(undo).toBeDisabled();
      await undo.click({ force: true });
      expect(await heard()).toEqual(['blocked']);
      // Two presses at once: one sound (the 40 ms gap).
      await page.waitForTimeout(60);
      const twice = await page.locator('.station-step[data-step=shape]').evaluate((node) => {
        const box = node.getBoundingClientRect();
        const init = { bubbles: true, pointerType: 'mouse', pointerId: 1, clientX: box.x + 5, clientY: box.y + 5 };
        node.dispatchEvent(new PointerEvent('pointerdown', init));
        node.dispatchEvent(new PointerEvent('pointerdown', init));
        return (window as unknown as { __ui: string[] }).__ui.splice(0);
      });
      expect(twice).toEqual(['secondary']);
      // A finger: a scroll (moved, or cancelled) is silent; a tap sounds on release.
      await page.waitForTimeout(60);
      const touches = await page.locator('.station-step[data-step=art]').evaluate((node) => {
        const box = node.getBoundingClientRect();
        const at = (x: number, id: number) => ({ bubbles: true, pointerType: 'touch', pointerId: id, clientX: box.x + x, clientY: box.y + 8 });
        const log = (window as unknown as { __ui: string[] }).__ui;
        node.dispatchEvent(new PointerEvent('pointerdown', at(8, 7)));
        node.dispatchEvent(new PointerEvent('pointercancel', at(8, 7)));
        node.dispatchEvent(new PointerEvent('pointerup', at(8, 7)));
        node.dispatchEvent(new PointerEvent('pointerdown', at(8, 8)));
        node.dispatchEvent(new PointerEvent('pointerup', at(40, 8)));
        const scrolled = log.splice(0);
        node.dispatchEvent(new PointerEvent('pointerdown', at(8, 9)));
        const beforeRelease = log.slice(0);
        node.dispatchEvent(new PointerEvent('pointerup', at(10, 9)));
        return { scrolled, beforeRelease, tapped: log.splice(0) };
      });
      expect(touches).toEqual({ scrolled: [], beforeRelease: [], tapped: ['secondary'] });
      // The press: Done squashes down 3 px while held, and springs back.
      const done = page.locator('.station-done');
      const box = (await done.boundingBox())!;
      const top = (): Promise<number> => done.evaluate((node) => node.getBoundingClientRect().top);
      const resting = await top();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(150);
      expect((await top()) - resting).toBeCloseTo(3, 0);
      await page.mouse.up();
      await page.waitForTimeout(400);
      expect(await top()).toBeCloseTo(resting, 0);
    });

    test('button press with Reduce motion (story 070): no movement, only a colour change', async ({ page }) => {
      await seed(page, lang, { save: { xp: 300, appointments: 10, badges: ['first-client'], ...dailyWith('lily') } });
      await page.addInitScript(() => localStorage.setItem('salon.comfort.v1', JSON.stringify({ textSize: 'normal', reduceMotion: true, vibration: true, highContrast: false })));
      await mockApi(page);
      await page.goto('/');
      const button = page.locator('.title-menu > .chat-button').first();
      const box = (await button.boundingBox())!;
      const resting = await button.evaluate((node) => [node.getBoundingClientRect().top, getComputedStyle(node).filter]);
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(150);
      const pressed = await button.evaluate((node) => [node.getBoundingClientRect().top, getComputedStyle(node).filter]);
      await page.mouse.up();
      expect(pressed[0]).toBe(resting[0]);
      expect(pressed[1]).not.toBe(resting[1]);
    });

    test('resume after a reload (story 072): Continue brings back the same nails, mood, chat and phase', async ({ page }) => {
      test.setTimeout(90_000);
      await seed(page, lang, { save: { xp: 300, appointments: 10, badges: ['first-client'], ...dailyWith('grace', 'party-tonight') } });
      await mockApi(page, { moodDelta: 4 });
      await page.goto('/');
      await page.locator('.title-menu > .chat-button').first().click();
      await page.locator('.picker-daily').click();
      await page.locator('.chat-input').fill('Hello! Welcome. What colour would you like?');
      await page.locator('.chat-form button[type=submit]').click();
      await expect(page.locator('.station-tools')).toBeVisible({ timeout: 10_000 });
      // Paint two nails (two short strokes across the middle of the hand).
      await page.locator('.station-step[data-step=colour]').click();
      await page.locator('.station-swatch').nth(3).click();
      const touch = page.locator('.station-touch');
      const box = (await touch.boundingBox())!;
      for (const x of [0.42, 0.62]) {
        await touch.evaluate((node, at) => {
          const fire = (type: string, y: number) => node.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: 5, clientX: at.x, clientY: y, buttons: 1 }));
          fire('pointerdown', at.top);
          for (let y = at.top; y < at.top + 60; y += 3) fire('pointermove', y);
          fire('pointerup', at.top + 60);
        }, { x: box.x + box.width * x, top: box.y + box.height * 0.45 });
      }
      const painted = Number(await touch.getAttribute('data-painted'));
      expect(painted).toBeGreaterThan(10);
      const mood = await page.locator('.mood-value').textContent();
      await page.waitForTimeout(400);
      const savedChat = (): Promise<{ role: string; content: string }[]> => page.evaluate(() => JSON.parse(localStorage.getItem('salon.visit') ?? '{}').appointment?.transcript ?? []);
      const chat = await savedChat();
      expect(chat.length).toBeGreaterThanOrEqual(3);
      // The game closes mid-visit (a reload or a crash).
      await page.reload();
      await expect(page.locator('.resume-visit')).toBeVisible({ timeout: 10_000 });
      await expect(page.locator('.resume-visit h2')).toContainText('Grace');
      await page.locator('.resume-continue').click();
      await expect(page.locator('.chat-panel')).toHaveClass(/service-mode/, { timeout: 10_000 });
      await expect(page.locator('.station-touch')).toHaveAttribute('data-painted', String(painted));
      await expect(page.locator('.mood-value')).toHaveText(mood!);
      expect(await savedChat()).toEqual(chat);
      for (const message of chat) await expect(page.locator('.chat-log')).toContainText(message.content, { timeout: 10_000 });
      // The visit goes on to the results as usual, and then nothing is left to continue.
      await page.locator('.station-done').click();
      await page.waitForSelector('.chat-panel:not(.service-mode) .chat-input', { timeout: 8_000 });
      await finishAppointment(page, ['That is forty dollars, please.', 'Thank you! See you next time.']);
      expect(await page.evaluate(() => localStorage.getItem('salon.visit'))).toBeNull();
      await page.reload();
      await expect(page.locator('.title-menu')).toBeVisible();
      await expect(page.locator('.resume-visit')).toHaveCount(0);
    });

    test('resume after a reload (story 072): a pedicure past its soak and scrub does not repeat them', async ({ page }) => {
      test.setTimeout(90_000);
      await seed(page, lang, { save: { xp: 100, appointments: 4, badges: ['first-client'], ...dailyWith('grace', 'pedicure-day') } });
      await mockApi(page);
      await page.goto('/');
      await page.locator('.title-menu > .chat-button').first().click();
      await page.locator('.picker-daily').click();
      await page.locator('.chat-input').fill('Of course! Please put your feet in the warm water.');
      await page.locator('.chat-form button[type=submit]').click();
      await page.locator('.pedi-start').click();
      await expect(page.locator('.pedi-prep[data-step=scrubbing]')).toBeVisible({ timeout: 10_000 });
      while (await page.locator('.pedi-scrub').count()) await page.locator('.pedi-scrub').click();
      await expect(page.locator('.pedi-prep')).toHaveCount(0, { timeout: 6_000 });
      await expect(page.locator('.station-tools')).toBeVisible();
      await page.waitForTimeout(400);
      await page.reload();
      await page.locator('.resume-continue').click();
      await expect(page.locator('.station-tools')).toBeVisible({ timeout: 10_000 });
      await page.waitForTimeout(800);
      await expect(page.locator('.pedi-prep')).toHaveCount(0);
      // Still the foot (toes take two shapes).
      await page.locator('.station-step[data-step=shape]').click();
      await expect(page.locator('.station-shape')).toHaveCount(2);
    });

    test('resume after a reload (story 072): Leave visit ends it with no penalty, and a save of another version is dropped', async ({ page }) => {
      test.setTimeout(60_000);
      await seed(page, lang, { save: { xp: 300, appointments: 10, badges: ['first-client'], ...dailyWith('lily') } });
      await mockApi(page);
      await page.goto('/');
      await page.locator('.title-menu > .chat-button').first().click();
      await page.locator('.picker-daily').click();
      await expect(page.locator('.chat-input')).toBeVisible();
      const before = await page.evaluate(() => JSON.parse(localStorage.getItem('salon.save') ?? '{}'));
      await page.reload();
      await page.locator('.resume-leave').click();
      await expect(page.locator('.resume-visit')).toHaveCount(0);
      const after = await page.evaluate(() => JSON.parse(localStorage.getItem('salon.save') ?? '{}'));
      expect(after).toMatchObject({ xp: before.xp, appointments: before.appointments });
      expect(await page.evaluate(() => localStorage.getItem('salon.visit'))).toBeNull();
      // A save from another version of the game: dropped, no prompt.
      await page.evaluate(() => localStorage.setItem('salon.visit', JSON.stringify({ v: 999, savedAt: Date.now(), clientId: 'lily' })));
      await page.reload();
      await expect(page.locator('.title-menu')).toBeVisible();
      await expect(page.locator('.resume-visit')).toHaveCount(0);
      expect(await page.evaluate(() => localStorage.getItem('salon.visit'))).toBeNull();
    });

    test('swap seats (story 076): the player is the customer; her wish ticks as the tech understands; then her nails and wish vs got', async ({ page }) => {
      test.setTimeout(90_000);
      await seed(page, lang, { save: { xp: 300, appointments: 10, badges: ['first-client'] } });
      const seen = await mockApi(page);
      await page.goto('/');
      await page.locator('.title-menu > .chat-button').first().click();
      await page.locator('.path-swap').click();
      await expect(page.locator('.swap-screen')).toBeVisible();
      await expect(page.locator('.swap-bubble.tech').first()).toContainText('What can I do for you today?');
      // The wish, as the card says it (English words), turned back into the game's ids.
      const word = (item: string) => page.locator(`.swap-chip[data-item=${item}] strong`).textContent().then((x) => (x ?? '').trim().toLowerCase());
      const service = (await word('service')).includes('pedicure') ? 'pedicure' : 'manicure';
      const colour = (await word('colour')).replace(/ /g, '-');
      const shape = await word('shape');
      // The tech hears the service and colour, then the shape; then the visit is done.
      await page.unroute('**/api/**');
      let turn = 0;
      await page.route('**/api/**', async (route) => {
        const name = new URL(route.request().url()).pathname.replace('/api/', '');
        if (name !== 'tech-turn') return route.fulfill({ json: { ok: true } });
        (seen['tech-turn'] ??= []).push(route.request().postDataJSON());
        turn += 1;
        const turns = [
          { reply: `Lovely, a ${service} in ${colour}. What shape?`, phase: 'consultation', heard: { service, colour }, taskDone: false },
          { reply: `${shape}, got it. Let's start!`, phase: 'service', heard: { shape }, taskDone: false },
          { reply: 'All done! That is $35.', phase: 'done', heard: {}, taskDone: true },
        ];
        return route.fulfill({ json: turns[Math.min(turn - 1, turns.length - 1)] });
      });
      const say = async (text: string) => {
        await expect(page.locator('.swap-send')).toBeEnabled();
        await page.locator('.swap-input').fill(text);
        await page.locator('.swap-send').click();
      };
      await say(`I want a ${service}, ${colour} please.`);
      await expect(page.locator('.swap-chip[data-item=service]')).toHaveClass(/done/);
      await expect(page.locator('.swap-chip[data-item=colour]')).toHaveClass(/done/);
      await expect(page.locator('.swap-chip[data-item=shape]')).not.toHaveClass(/done/);
      // The tech never gets the wish: only the chat and the task id.
      const sent = seen['tech-turn']![0] as Record<string, unknown>;
      expect(Object.keys(sent).sort()).toEqual(['level', 'phase', 'task', 'transcript']);
      await say(`${shape}, please.`);
      await expect(page.locator('.swap-chip[data-item=shape]')).toHaveClass(/done/);
      await say('How much is it?');
      // The end: her nails, wish vs got (4 of 6), and the XP saved.
      await expect(page.locator('.swap-results')).toBeVisible();
      await expect(page.locator('.swap-compare-row.good')).toHaveCount(4);
      await expect(page.locator('.swap-score')).toContainText('4');
      await expect(page.locator('.swap-nails')).toHaveAttribute('src', /^data:image/, { timeout: 10_000 });
      expect(await page.evaluate(() => JSON.parse(localStorage.getItem('salon.save') ?? '{}').xp)).toBe(300 + 10 + 4 * 4);
      expect(await noOverflow(page)).toBe(true);
      await page.locator('.swap-done').click();
      await expect(page.locator('.path-screen')).toBeVisible();
    });

    test('swap seats (story 076): locked until the player has had 2 visits', async ({ page }) => {
      await seed(page, lang, { save: { xp: 0, appointments: 1, badges: ['first-client'] } });
      await mockApi(page);
      await page.goto('/');
      await page.locator('.title-menu > .chat-button').first().click();
      await expect(page.locator('.path-swap')).toBeDisabled();
    });

    test('pause (story 068): ⏸ stops the visit out of world; Resume returns; Leave visit goes home and counts nothing', async ({ page }) => {
      test.setTimeout(90_000);
      await seed(page, lang, { save: { xp: 300, appointments: 10, badges: ['first-client'], ...dailyWith('lily') } });
      await mockApi(page);
      await page.goto('/');
      await page.locator('.title-menu > .chat-button').first().click();
      await page.locator('.path-screen .picker-daily').click();
      await page.locator('.mood .pause-button').click();
      await expect(page.locator('.pause-overlay')).toBeVisible();
      await expect(page.locator('.pause-overlay')).toContainText(lang === 'vi' ? 'Tạm dừng trò chơi. Cứ từ từ nha.' : 'Game paused. Take your time.');
      await page.locator('.pause-resume').click();
      await expect(page.locator('.pause-overlay')).toBeHidden();
      await expect(page.locator('.chat-input')).toBeVisible();
      // The mood row still fits 320 px with ⏸.
      expect(await page.locator('.mood > *').evaluateAll((nodes) => Math.max(...nodes.map((n) => n.getBoundingClientRect().right)))).toBeLessThanOrEqual(320);
      const before = await page.evaluate(() => JSON.parse(localStorage.getItem('salon.save') ?? '{}'));
      await page.locator('.mood .pause-button').click();
      await page.locator('.pause-leave').click();
      await expect(page.locator('.path-screen')).toBeVisible();
      const after = await page.evaluate(() => JSON.parse(localStorage.getItem('salon.save') ?? '{}'));
      expect(after).toMatchObject({ xp: before.xp, appointments: before.appointments, wallet: before.wallet });
      // Today's client is still there.
      await expect(page.locator('.path-screen .picker-daily')).toBeEnabled();
    });

    test('every line graded (story 061): a line with a real fix is Try this, a short line is Good, a fine long line is Perfect (only Perfect has confetti)', async ({ page }) => {
      test.setTimeout(90_000);
      await seed(page, lang, { save: { xp: 300, appointments: 10, badges: ['first-client'], ...dailyWith('lily') } });
      // The check finds a fix on every line (its better line shares few words with these).
      await mockApi(page, { correct: true, phases: ['consultation', 'consultation', 'consultation', 'service'] });
      await page.goto('/');
      await page.locator('.title-menu > .chat-button').first().click();
      await page.locator('.path-screen .picker-daily').click();
      const send = async (line: string) => {
        await page.locator('.chat-input').fill(line);
        await page.locator('.chat-form button[type=submit]').click();
      };
      await send('Hello! Please have a seat here.');
      // Pinned to the top-right corner of the line it grades, clear of its words (061 review).
      const pinned = page.locator('.chat-bubble.player .line-grade.grade-try');
      await expect(pinned).toHaveText(lang === 'vi' ? 'Thử câu này 💡' : 'Try this 💡');
      const place = await pinned.evaluate((badge) => {
        const b = badge.getBoundingClientRect();
        const bubble = badge.parentElement!.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(badge.parentElement!.firstChild!);
        const words = range.getBoundingClientRect();
        return { aboveWords: b.bottom <= words.top + 1, atRight: b.right >= bubble.right - 8, onScreen: b.right <= window.innerWidth };
      });
      expect(place).toEqual({ aboveWords: true, atRight: true, onScreen: true });
      await expect(page.locator('.burst-confetti')).toHaveCount(0);
      await page.waitForFunction(() => !document.querySelector<HTMLButtonElement>('.chat-form button[type=submit]')?.disabled);
      await send('Okay!');
      await expect(page.locator('.chat-bubble.player .line-grade.grade-good')).toHaveText(lang === 'vi' ? 'Được đó 👍' : 'Good 👍');
      // Each graded line keeps its own badge.
      await expect(page.locator('.chat-bubble.player .line-grade')).toHaveCount(2);
      await expect(page.locator('.burst-confetti')).toHaveCount(0);
    });

    test('focus mode (story 060): 📋 sits in the mood row, off her face; while painting her line pops and stays until read (✕ or tap to reply); the chat is a slim bar', async ({ page }) => {
      test.setTimeout(90_000);
      await seed(page, lang, { save: { xp: 300, appointments: 10, badges: ['first-client'], ...dailyWith('lily') } });
      await mockApi(page, { replies: ['Hi!', 'Coral, please. Do you have any plans for the weekend?', 'Lovely, thank you!'] });
      await page.goto('/');
      await page.locator('.title-menu > .chat-button').first().click();
      await page.locator('.path-screen .picker-daily').click();
      // Consultation: the menu button is a small icon in the mood row, above the portraits (never over her face).
      const menu = page.locator('.mood .chat-menu-button');
      await expect(menu).toBeVisible();
      const apart = await page.evaluate(() => document.querySelector('.mood .chat-menu-button')!.getBoundingClientRect().bottom <= document.querySelector('.portrait-zone')!.getBoundingClientRect().top + 1);
      expect(apart).toBe(true);
      // The service: her line pops with ✕; the slim bar shows an unread dot.
      await page.locator('.chat-input').fill('Hello! What colour would you like?');
      await page.locator('.chat-form button[type=submit]').click();
      await page.waitForSelector('.chat-panel.service-mode');
      await expect(page.locator('.service-say')).toHaveText('Coral, please. Do you have any plans for the weekend?');
      await expect(page.locator('.service-dismiss')).toBeVisible();
      const bar = page.locator('.focus-bar .reply-chip');
      await expect(bar).toBeVisible();
      await expect(bar).toHaveClass(/unread/);
      await expect(page.locator('.chat-panel.service-mode .chat-form')).toBeHidden();
      // The bar has its own space: clear of the station's buttons (060 review: it sat on the bottom row).
      const clearance = () => page.evaluate(() => document.querySelector('.focus-bar .reply-chip')!.getBoundingClientRect().top - Math.max(...[...document.querySelectorAll('.station-tools button')].map((b) => b.getBoundingClientRect().bottom)));
      expect(await clearance()).toBeGreaterThanOrEqual(10);
      // ✕: the bubble goes, the dot goes; the bar stays.
      await page.locator('.service-dismiss').click();
      await expect(page.locator('.service-say')).toBeHidden();
      await expect(bar).not.toHaveClass(/unread/);
      await expect(bar).toBeVisible();
      // The bar opens the reply sheet; replying brings back the nails.
      await bar.click();
      await expect(page.locator('.chat-panel.reply-open')).toHaveCount(1);
      await page.locator('.reply-sheet .chat-input').fill('I am going to the beach!');
      await page.locator('.reply-sheet .chat-form button[type=submit]').click();
      await expect(page.locator('.chat-panel.reply-open')).toHaveCount(0);
      await expect(page.locator('.service-say')).toHaveText('Lovely, thank you!');
      // Tapping her bubble opens the reply sheet too (and marks it read).
      await page.locator('.service-say').click();
      await expect(page.locator('.chat-panel.reply-open')).toHaveCount(1);
      await expect(bar).not.toHaveClass(/unread/);
    });

    test('the agreed price (story 059): a discount agreed in the chat fills the Total step; the receipt shows the discount; she pays the agreed price', async ({ page }) => {
      test.setTimeout(120_000);
      await seed(page, lang, { save: { xp: 300, appointments: 10, badges: ['first-client'], ...dailyWith('ana') } });
      // She accepts $30 for today in her first reply.
      await mockApi(page, { agreedTotal: { fromTurn: 0, dollars: 30 } });
      await page.goto('/');
      await page.locator('.title-menu > .chat-button').first().click();
      await page.locator('.path-node.current').click();
      await finishAppointment(page, ['Hello! Today I can do it for thirty dollars instead of the menu price. Okay?', 'Which colour would you like today?', 'Your nails are done. That is thirty dollars, as we agreed.', 'Thank you! See you next time.'], { stopAtTotal: true });
      // The Total step: the menu price, the agreed price pre-filled, the discount.
      const step = page.locator('.chat-results .total-step');
      await expect(step.locator('.total-agreed')).toContainText('$30');
      await expect(step.locator('.total-amount')).toHaveValue('30');
      const menu = Number(((await step.locator('.total-menu span').last().textContent()) ?? '').replace(/[^0-9]/g, ''));
      expect(menu).toBeGreaterThan(30);
      await expect(step.locator('.total-discount')).toContainText(`${menu - 30}`);
      // − and + move the total; the menu-price chip resets it; back to the agreed price and charge.
      await step.locator('.total-plus').click();
      await expect(step.locator('.total-amount')).toHaveValue('31');
      await step.locator('.total-chip-menu').click();
      await expect(step.locator('.total-amount')).toHaveValue(String(menu));
      await step.locator('.total-amount').fill('30');
      await step.locator('.total-amount').blur();
      await expect(step.locator('.total-charge')).toContainText('$30');
      await step.locator('.total-charge').click();
      // The receipt: the discount line and the $30 she pays; her reaction.
      const card = page.locator('.payment-card.done');
      await expect(card).toBeVisible({ timeout: 10_000 });
      await expect(card.locator('.payment-discount')).toContainText(`${menu - 30}`);
      await expect(card.locator('.payment-bill-total')).toContainText('$30');
      await expect(page.locator('.results-note.charge-agreed')).toBeVisible();
    });

    test('Fix it after Done (story 058): her checkout complaint shows Fix it; the station reopens on the Fix it step; Done → her thanks → payment', async ({ page }) => {
      test.setTimeout(120_000);
      // The owner's playtest: Grace at checkout, after a normal Done.
      const complaint = 'Oh wait, there is some polish on my skin near one nail… and it is a bit more red than coral.';
      await seed(page, lang, { save: { xp: 300, appointments: 10, badges: ['first-client'], ...dailyWith('lily') } });
      await mockApi(page, { replies: ['Hi!', 'Coral, please.', complaint, 'Thank you so much, see you next time!'] });
      await page.goto('/');
      await page.locator('.title-menu > .chat-button').first().click();
      await page.locator('.path-screen .picker-daily').click();
      await page.locator('.chat-input').fill('Hello! What colour would you like?');
      await page.locator('.chat-form button[type=submit]').click();
      await page.waitForSelector('.chat-panel.service-mode');
      await page.locator('.station-swatch').nth(3).click();
      await paintEverything(page);
      await page.locator('.station-done').click();
      await expect(page.locator('.chat-panel.service-mode')).toHaveCount(0, { timeout: 6_000 });
      // Checkout: she complains after the Done; no Fix it before that.
      await expect(page.locator('.fix-now')).toBeHidden();
      await page.locator('.chat-input').fill('Your nails are done. That is forty dollars.');
      await page.locator('.chat-form button[type=submit]').click();
      await expect(page.locator('.chat-log')).toContainText('polish on my skin');
      const fixNow = page.locator('.fix-now');
      await expect(fixNow).toBeVisible();
      await expect(fixNow).toContainText(lang === 'vi' ? 'Sửa lại' : 'Fix it');
      // Fix it → the station on the Fix it step; clean the skin and change the colour; Done.
      await fixNow.click();
      await expect(page.locator('.chat-panel.service-mode')).toHaveCount(1);
      await expect(page.locator('.station-controls .station-fix')).toBeVisible();
      // 060 review: the reply bar keeps clear of the Fix it step's buttons too.
      expect(await page.evaluate(() => document.querySelector('.focus-bar .reply-chip')!.getBoundingClientRect().top - Math.max(...[...document.querySelectorAll('.station-tools button')].map((b) => b.getBoundingClientRect().bottom)))).toBeGreaterThanOrEqual(10);
      await page.locator('.station-swatch').nth(1).click();
      await paintEverything(page);
      // Then rub the polish off her skin.
      await page.locator('.station-row .station-tool').first().click();
      await paintEverything(page);
      await page.locator('.station-done').click();
      // Back at checkout: her thanks (no Fix it now), then the payment.
      await expect(page.locator('.chat-panel.service-mode')).toHaveCount(0, { timeout: 6_000 });
      await expect(page.locator('.chat-log')).toContainText(/much better|edge looks clean|love this one|colour is perfect/);
      await expect(fixNow).toBeHidden();
      await page.locator('.chat-input').fill('Thank you! See you next time.');
      await page.locator('.chat-form button[type=submit]').click();
      await toResults(page);
      await expect(page.locator('.results-fix.good').first()).toBeVisible();
    });

    test('a fix left open (story 048): Done again without fixing: her reaction, and the results and the companion say so', async ({ page }) => {
      test.setTimeout(90_000);
      await seed(page, lang, { save: { xp: 300, appointments: 10, badges: ['first-client'], ...dailyWith('kim', 'colour-redo') } });
      await mockApi(page);
      await page.goto('/');
      await page.locator('.title-menu > .chat-button').first().click();
      await page.locator('.picker-daily').click();
      await page.locator('.chat-input').fill('Hello! Let me start.');
      await page.locator('.chat-form button[type=submit]').click();
      const done = page.locator('.station-done');
      await page.locator('.station-swatch').nth(3).click();
      await done.click();
      await expect(page.locator('.station-controls .station-fix')).toBeVisible();
      await done.click();
      await expect(page.locator('.chat-panel.service-mode')).toHaveCount(0, { timeout: 5_000 });
      await expect(page.locator('.chat-log')).toContainText(/old colour|different colour/);
      for (const line of ['That is twenty-five dollars, please.', 'Thank you! See you next time.']) {
        if (await page.locator('.chat-results:not(.hidden)').count()) break;
        await page.locator('.chat-input').fill(line);
        await page.locator('.chat-form button[type=submit]').click();
        await page.waitForFunction(() => !document.querySelector<HTMLButtonElement>('.chat-form button[type=submit]')?.disabled || document.querySelector('.chat-results:not(.hidden)'));
      }
      await toResults(page);
      await expect(page.locator('.results-fix.bad')).toHaveCount(1);
      // The companion's cheer and the come-back line say it kindly (overseer, on 048).
      await expect(page.locator('.payment-cheer')).toContainText(lang === 'vi' ? 'sửa trước' : 'fix what the client asks');
      await expect(page.locator('.results-note').filter({ hasText: lang === 'vi' ? 'có thể quay lại' : 'might come back' })).toHaveCount(1);
      await expect(page.locator('.bestie-fix.bad')).toHaveCount(1);
    });

    test('the service is full screen: her own line, the Reply sheet, an ignored question costs a little, Done → checkout', async ({ page }) => {
      await seed(page, lang, { save: { xp: 300, appointments: 10, badges: ['first-client'], ...dailyWith('lily', 'party-tonight') } });
      test.setTimeout(80_000);
      await mockApi(page, { replies: ['Hi!', 'Red, please. Is that okay?', 'Great, thank you!'] });
      await page.goto('/');
      await page.locator('.title-menu > .chat-button').first().click();
      await page.locator('.picker-daily').click();
      await page.locator('.chat-input').fill('Hello! What colour would you like?');
      await page.locator('.chat-form button[type=submit]').click();
      // The station takes the screen; the chat and the reply box are out of sight.
      await expect(page.locator('.chat-panel.service-mode')).toHaveCount(1);
      await expect(page.locator('.chat-input')).toBeHidden();
      await expect(page.locator('.service-say')).toHaveText('Red, please. Is that okay?');
      await expect(page.locator('.reply-chip')).toBeVisible();
      // 035 fixes: the colours are in plain sight (5+ swatches inside the screen, the next one cut off at the edge),
      // tappable at once, and the chosen one is marked; the order reminder shows; nothing covers the hint line.
      const inView = await page.locator('.station-swatch').evaluateAll((nodes) => nodes.filter((n) => { const r = n.getBoundingClientRect(); return r.left >= 0 && r.right <= window.innerWidth; }).length);
      expect(inView).toBeGreaterThanOrEqual(5);
      expect(await page.locator('.station-row').evaluate((row) => row.scrollWidth > row.clientWidth)).toBe(true);
      await page.locator('.station-swatch').nth(3).click();
      await expect(page.locator('.station-swatch').nth(3)).toHaveAttribute('aria-pressed', 'true');
      // Story 047: the bottom row: every button shows a word, at least 8 px apart, all inside the screen.
      const row = await page.locator('.station-controls').evaluate((controls) => {
        const buttons = [...controls.querySelectorAll<HTMLElement>('button')].filter((b) => b.offsetParent !== null);
        const boxes = buttons.map((b) => b.getBoundingClientRect()).sort((a, b) => a.left - b.left);
        const gaps = boxes.slice(1).map((b, i) => b.left - boxes[i]!.right);
        return { words: buttons.map((b) => b.querySelector('.tab-text')?.textContent?.trim() ?? ''), minGap: Math.min(...gaps), inside: boxes.every((b) => b.left >= 0 && b.right <= window.innerWidth), minHeight: Math.min(...boxes.map((b) => b.height)) };
      });
      expect(row.words.every((w) => w.length > 0)).toBe(true);
      expect(row.minGap).toBeGreaterThanOrEqual(8);
      expect(row.inside).toBe(true);
      expect(row.minHeight).toBeGreaterThanOrEqual(44);
      await expect(page.locator('.service-order')).toContainText('🎨');
      const overlap = await page.evaluate(() => {
        const box = (sel: string) => document.querySelector(sel)?.getBoundingClientRect();
        const hit = (a?: DOMRect, b?: DOMRect) => !!a && !!b && a.width > 0 && b.width > 0 && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
        return { chipHint: hit(box('.reply-chip'), box('.station-status')), chipOrder: hit(box('.reply-chip'), box('.service-order')), sayOrder: hit(box('.service-say'), box('.service-order')) };
      });
      expect(overlap).toEqual({ chipHint: false, chipOrder: false, sayOrder: false });
      // Reply from the sheet; sending closes it and the service goes on (the AI can't end it).
      await page.locator('.reply-chip').click();
      await expect(page.locator('.reply-sheet .chat-input')).toBeVisible();
      await page.locator('.reply-sheet .chat-input').fill('Yes, red is perfect!');
      await page.locator('.reply-sheet button[type=submit]').click();
      await expect(page.locator('.reply-sheet')).toHaveCount(0);
      await expect(page.locator('.chat-panel.service-mode')).toHaveCount(1);
      // Her own line comes ~10 s into the service (all of Lily's are questions); left unanswered for 20 s it costs a
      // little mood, once, with a nudge.
      await expect(page.locator('.service-say')).toHaveText('Great, thank you!');
      await expect(page.locator('.service-say')).not.toHaveText('Great, thank you!', { timeout: 15_000 });
      const before = Number(await page.locator('.mood-value').textContent());
      await expect(page.locator('.service-nudge')).toBeVisible({ timeout: 25_000 });
      expect(Number(await page.locator('.mood-value').textContent())).toBe(before - 3);
      // Done → a short transition → checkout in the chat, opened by her line.
      await page.locator('.station-done').click();
      await expect(page.locator('.chat-panel.service-mode')).toHaveCount(0, { timeout: 5_000 });
      await expect(page.locator('.chat-bubble.client').last()).toContainText(/owe|total|How much/i);
      // At checkout the job is finished: no tools, no pill over the hand.
      await expect(page.locator('.station-tools')).toBeHidden();
      await expect(page.locator('.station-status')).toBeHidden();
    });

    test('the phrasebook has useful phrases by topic, even before any are earned', async ({ page }) => {
      await seed(page, lang);
      await mockApi(page);
      await page.goto('/');
      await page.locator('.title-menu-row').first().locator('button').nth(1).click();
      await expect(page.locator('.phrasebook-fold')).toHaveCount(5);
      await page.locator('.phrasebook-fold summary').first().click();
      await expect(page.locator('.phrasebook-fold').first().locator('.learning-phrase')).toHaveCount(10);
      expect(await noOverflow(page)).toBe(true);
    });

    test('her longest line is readable in full on the service screen, and the order is never cut', async ({ page }) => {
      const longest = Object.values(serviceTalk.lines).flat().sort((a, b) => b.length - a.length)[0]!;
      await seed(page, lang, { save: { xp: 300, appointments: 10, badges: ['first-client'], ...dailyWith('lily', 'party-tonight') } });
      await mockApi(page, { replies: ['Hi!', longest] });
      await page.goto('/');
      await page.locator('.title-menu > .chat-button').first().click();
      await page.locator('.picker-daily').click();
      await page.locator('.chat-input').fill('Hello! What colour would you like?');
      await page.locator('.chat-form button[type=submit]').click();
      await expect(page.locator('.service-say')).toHaveText(longest);
      const fits = (selector: string) => page.locator(selector).evaluate((node) => node.scrollHeight <= node.clientHeight + 1 && node.scrollWidth <= node.clientWidth + 1);
      expect(await fits('.service-say')).toBe(true);
      expect(await fits('.service-order')).toBe(true);
      // The hand is laid out below the block: no nail under her bubble or the order.
      const blockBottom = await page.locator('.service-top').evaluate((node) => node.getBoundingClientRect().bottom);
      const zoneBottom = await page.locator('.portrait-zone').evaluate((node) => node.getBoundingClientRect().bottom);
      expect(zoneBottom - blockBottom).toBeGreaterThan(150);
      expect(await noOverflow(page)).toBe(true);
    });

    test('a waiting tip stands out: a glow ring and a label by the companion, gone once opened', async ({ page }) => {
      await seed(page, lang, { save: { xp: 300, appointments: 10, badges: ['first-client'], ...dailyWith('ana') } });
      // The chat view (consultation): the client's face is large there, the label must stay off it.
      await mockApi(page, { correct: true, phases: ['consultation'], replies: ['Hi!', 'Hello! Pink, please.'] });
      await page.goto('/');
      await page.locator('.title-menu > .chat-button').first().click();
      await page.locator('.picker-daily').click();
      await page.locator('.chat-input').fill('What color you want today?');
      await page.locator('.chat-form button[type=submit]').click();
      await expect(page.locator('.mai-bubble.has-tip')).toBeVisible();
      await expect(page.locator('.mai-cue')).toHaveText(lang === 'vi' ? 'Chị có mẹo nè! 💡' : 'Tip for you! 💡');
      const inside = await page.locator('.mai-cue').evaluate((node) => { const r = node.getBoundingClientRect(); return r.left >= 0 && r.right <= window.innerWidth; });
      expect(inside).toBe(true);
      // The label never covers the client's face (her expression shows the mood).
      const touchesFace = await page.evaluate(() => {
        const zone = document.querySelector<HTMLElement>('.portrait-zone')!;
        const [x, y, w, h] = (zone.dataset.face ?? '0,0,0,0').split(',').map(Number) as [number, number, number, number];
        const z = zone.getBoundingClientRect();
        const c = document.querySelector('.mai-cue')!.getBoundingClientRect();
        return c.left < z.left + x + w && z.left + x < c.right && c.top < z.top + y + h && z.top + y < c.bottom;
      });
      expect(touchesFace).toBe(false);
      await page.locator('.mai-bubble').click();
      await expect(page.locator('.mai-cue')).toBeHidden();
      await expect(page.locator('.mai-bubble.has-tip')).toHaveCount(0);
    });

    test('speaking: the words wait so they can be fixed; tapping the box never sends; left alone they send', async ({ page }) => {
      // A stand-in microphone: it "hears" a slightly wrong line.
      await page.addInitScript(() => {
        class FakeRecognition {
          lang = ''; interimResults = false; continuous = false; maxAlternatives = 1;
          onresult: ((e: unknown) => void) | null = null; onerror: ((e: unknown) => void) | null = null; onend: (() => void) | null = null;
          start() {
            setTimeout(() => {
              const heard = (window as unknown as { __heard?: string }).__heard ?? 'Hello welcome to are salon';
              const result = Object.assign([{ transcript: heard }], { isFinal: true });
              this.onresult?.({ resultIndex: 0, results: [result] });
              this.onend?.();
            }, 50);
          }
          stop() {}
        }
        for (const name of ['SpeechRecognition', 'webkitSpeechRecognition']) Object.defineProperty(window, name, { value: FakeRecognition, configurable: true, writable: true });
      });
      await seed(page, lang, { save: { xp: 100, appointments: 3, badges: ['first-client'], ...dailyWith('ana') } });
      const seen = await mockApi(page, { phases: ['consultation'] });
      await page.goto('/');
      await page.locator('.title-menu > .chat-button').first().click();
      await page.locator('.picker-daily').click();
      const input = page.locator('.chat-input');
      const turns = () => seen['client-turn']?.length ?? 0;
      // 1. Tap the box during the countdown: nothing is sent, the words can be fixed, Send sends them.
      await page.locator('.mic-button').click();
      await expect(input).toHaveValue('Hello welcome to are salon');
      await expect(page.locator('.chat-form button[type=submit].counting')).toHaveCount(1);
      await expect(page.locator('.mic-button')).toContainText(lang === 'vi' ? 'Nói lại' : 'Again');
      await input.click();
      await expect(page.locator('.chat-form button[type=submit].counting')).toHaveCount(0);
      await page.waitForTimeout(3600);
      expect(turns()).toBe(0);
      await input.fill('Hello, welcome to our salon!');
      await page.locator('.chat-form button[type=submit]').click();
      await expect.poll(turns).toBe(1);
      expect((seen['client-turn']![0] as { transcript: { content: string }[] }).transcript.at(-1)!.content).toBe('Hello, welcome to our salon!');
      // 2. Left alone, the spoken words send by themselves after the countdown. Story 047: a long line shows whole while
      // it waits (the box grows), so it can be checked before it goes.
      const long = 'Hello and welcome to our salon, please sit down and pick a colour today';
      await page.evaluate((line) => ((window as unknown as { __heard?: string }).__heard = line), long);
      await expect(input).toBeEnabled();
      await page.locator('.mic-button').click();
      await expect(input).toHaveValue(long);
      await expect(page.locator('.chat-form button[type=submit].counting')).toHaveCount(1);
      const fit = await input.evaluate((box) => ({ scroll: box.scrollHeight, client: box.clientHeight, scrollW: box.scrollWidth, clientW: box.clientWidth, font: parseFloat(getComputedStyle(box).fontSize) }));
      expect(fit.scroll).toBeLessThanOrEqual(fit.client);
      expect(fit.scrollW).toBeLessThanOrEqual(fit.clientW);
      expect(fit.font).toBeGreaterThanOrEqual(16);
      await expect.poll(turns, { timeout: 6000 }).toBe(2);
      await expect(input).toHaveValue('');
      expect(await input.evaluate((box) => box.getBoundingClientRect().height)).toBeLessThan(60);
      await page.evaluate(() => delete (window as unknown as { __heard?: string }).__heard);
      // 3. With the setting off, the words always wait for Send.
      await page.evaluate(() => localStorage.setItem('salon.voiceAutoSend', 'off'));
      await expect(input).toBeEnabled();
      await page.locator('.mic-button').click();
      await expect(input).toHaveValue('Hello welcome to are salon');
      await expect(page.locator('.chat-form button[type=submit].counting')).toHaveCount(0);
      await page.waitForTimeout(3600);
      expect(turns()).toBe(2);
    });

    test('reaching a new rank shows the celebration', async ({ page }) => {
      await seed(page, lang, { save: { xp: 55, appointments: 2, badges: ['first-client'], ...dailyWith('lily', 'party-tonight') } });
      await mockApi(page);
      await page.goto('/');
      await playToResults(page);
      await expect(page.locator('.celebration .celebration-card')).toBeVisible({ timeout: 8_000 });
      const save = await page.evaluate(() => JSON.parse(localStorage.getItem('salon.save') ?? '{}'));
      expect(save.xp).toBeGreaterThanOrEqual(60);
    });
  });
}
