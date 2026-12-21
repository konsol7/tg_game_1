/**
 * Отладочный тест серверной логики «Цветовая реакция» (только 2 игрока).
 */

import { ColorReactionModule } from './src/games/colorReaction';
import type { Player } from '@tg_game/shared';

const colors: ('red' | 'blue' | 'green' | 'yellow')[] = ['red', 'blue', 'green', 'yellow'];
const players: Player[] = [
  { id: 'p1', userId: 1001, name: 'P1', avatar: undefined, color: 'red', isReady: true, isConnected: true, isAdmin: true, joinedAt: Date.now() },
  { id: 'p2', userId: 1002, name: 'P2', avatar: undefined, color: 'blue', isReady: true, isConnected: true, isAdmin: false, joinedAt: Date.now() },
];

const module = new ColorReactionModule();
let state = module.createState(players);
let now = Date.now();

console.log('Initial state:', JSON.stringify({ round: state.round, status: state.status, phase: (state as any).phase }));

// Тик до начала раунда
let r = module.tick!(state, now, 50);
state = r.state;
now += 50;
console.log('After first tick:', JSON.stringify({ round: (state as any).round, phase: (state as any).phase, currentColor: (state as any).currentColor, colorShownAt: (state as any).colorShownAt }));

// Прямой вызов handleInput для p1 (цвет red)
const s1 = state as any;
console.log('Looking for player with color:', s1.currentColor);
const p = players.find((pl) => pl.color === s1.currentColor);
console.log('Found player:', p?.id, p?.color);

if (p && s1.currentColor && s1.colorShownAt) {
  const tapNow = s1.colorShownAt + 200;
  console.log('Calling handleInput with nowMs=', tapNow, 'colorShownAt=', s1.colorShownAt, 'expected reactionTime=', tapNow - s1.colorShownAt);
  const r2 = module.handleInput(state, p.id, { type: 'tap' }, tapNow);
  state = r2.state;
  now = tapNow;
  console.log('After handleInput: reactions=', JSON.stringify((state as any).reactions));
  console.log('Events from handleInput:', r2.events.map((e: any) => e.type));
}

// Ещё несколько тиков
for (let i = 0; i < 20; i++) {
  r = module.tick!(state, now, 50);
  state = r.state;
  now += 50;
  for (const ev of r.events) {
    if (ev.type === 'round_over' || ev.type === 'game_state') {
      console.log(`Event ${ev.type} at now=${now}: round=${(state as any).round}, currentColor=${(state as any).currentColor}`);
    }
  }
}

console.log('Final state:', JSON.stringify({ round: (state as any).round, status: (state as any).status, scores: (state as any).scores }));
