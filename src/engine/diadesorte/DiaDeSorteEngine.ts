
export class DiaDeSorteEngine {
  static validateIntegrity(game: number[], _month?: number): boolean {
    return game.length === 7;
  }
}
