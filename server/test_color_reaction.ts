/**
 * Тест серверной логики «Цветовая реакция» с отладкой.
 * Прямо вызывает handleInput в момент показа цвета.
 *
 * Запуск: npx tsx server/test_color_reaction.ts
 */

import { ColorReactionModule } from './src/games/colorReaction';
import type { Player } from '@tg_game/shared';

function makePlayers(count: number): Player[] {
  const colors: ('red' | 'blue' | 'green' | 'yellow')[] = ['red', 'blue', 'green', 'yellow'];
  return Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    userId: 1000 + i,
    name: `Игрок ${i + 1}`,
    avatar: undefined,
    color: colors[i] as any,
    isReady: true,
    isConnected: true,
    isAdmin: i === 0,
    joinedAt: Date.now(),
  }));
}

function runTest(playerCount: number) {
  console.log(`\n=== Тест на ${playerCount} игрока(ов) ===`);
  const module = new ColorReactionModule();
  const players = makePlayers(playerCount);
  let state = module.createState(players);
  let now = Date.now();
  const events: any[] = [];
  let totalTaps = 0;

  function tick(dt = 50) {
    const r = module.tick!(state, now, dt);
    state = r.state;
    now += dt;
    for (const ev of r.events) events.push(ev);
    return r;
  }

  function tapPlayer(playerId: string, delayAfterShow: number) {
    const s = state as any;
    if (!s.currentColor || !s.colorShownAt) {
      if (!debugLogged) console.log(`    [TAP FAIL] no currentColor or colorShownAt`);
      return false;
    }
    const player = s.players[playerId];
    if (!player || player.color !== s.currentColor) {
      if (!debugLogged) console.log(`    [TAP FAIL] player not found or color mismatch: ${player?.color} !== ${s.currentColor}`);
      return false;
    }
    const alreadyReacted = s.reactions[playerId]?.timeMs !== null;
    if (alreadyReacted) {
      if (!debugLogged) console.log(`    [TAP FAIL] already reacted`);
      return false;
    }
    const tapNow = s.colorShownAt + delayAfterShow;
    const r = module.handleInput(state, playerId, { type: 'tap' }, tapNow);
    state = r.state;
    now = tapNow;
    for (const ev of r.events) events.push(ev);
    totalTaps++;
    return true;
  }

  let round = 0;
  let debugLogged = false;
  while (state.status !== 'game_over' && round < 2000) {
    const r = module.tick!(state, now, 50);
    state = r.state;
    now += 50;
    round++;

    if (!debugLogged && state.round >= 1) {
      const s = state as any;
      console.log(`  [DEBUG] round=${s.round}, phase=${s.phase}, currentColor=${s.currentColor}, colorShownAt=${s.colorShownAt}, playerColors=${JSON.stringify(s.playerColors)}`);
      debugLogged = true;
    }

    for (const ev of r.events) events.push(ev);

    const s = state as any;
    if (s.currentColor && s.colorShownAt && s.phase === 'showing') {
      const player = players.find((p) => p.color === s.currentColor);
      console.log(`  [DEBUG CHECK] currentColor=${s.currentColor}, phase=${s.phase}, player=${player?.id}, reactions=${JSON.stringify(s.reactions[player?.id ?? ''])}`);
      if (player && !s.reactions[player.id]?.timeMs) {
        console.log(`  [DEBUG TAP] calling tapPlayer(${player.id}, 200)`);
        const ok = tapPlayer(player.id, 200);
        console.log(`  [DEBUG TAP] returned ${ok}`);
      }
    }
  }

  const gameOver = events.find((e) => e.type === 'game_over');
  const roundOvers = events.filter((e) => e.type === 'round_over');

  console.log(`  Раундов сыграно: ${state.round}`);
  console.log(`  Статус: ${state.status}`);
  console.log(`  round_over событий: ${roundOvers.length}`);
  console.log(`  Всего нажатий: ${totalTaps}`);
  console.log(`  Финальные очки:`, JSON.stringify(gameOver?.finalScores));
  console.log(`  Победители:`, JSON.stringify(gameOver?.winners));

  const colors = new Set(players.map((p) => p.color));
  console.log(`  Уникальных цветов: ${colors.size} (ожидалось ${playerCount})`);

  if (totalTaps > 0) {
    const scores = Object.values(gameOver?.finalScores ?? {});
    const hasPoints = scores.some((sc: any) => sc > 0);
    console.log(`  Очки начислены: ${hasPoints}`);
  }

  return { state, events, gameOver, totalTaps };
}

const r2 = runTest(2);

const allOk =
  r2.state.round === 5 &&
  r2.state.status === 'game_over' &&
  r2.totalTaps > 0;

console.log(`\n${allOk ? '✅' : '❌'} Тест ${allOk ? 'пройден' : 'НЕ пройден'}`);
