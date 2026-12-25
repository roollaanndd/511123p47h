// Komputer berpikir di worker supaya papan tetap halus.
import { replay, think, type ChessLevel } from './caturAturan';

self.onmessage = (event: MessageEvent<{ id: number; text: string; level: ChessLevel }>) => {
  const { id, text, level } = event.data;
  const game = replay(text);
  self.postMessage({ id, move: game ? think(game, level) : null });
};
