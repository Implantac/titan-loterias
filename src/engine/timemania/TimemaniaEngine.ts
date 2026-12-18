
export class TimemaniaEngine {
  static validateIntegrity(game: number[], _teamId?: number): boolean {
    return game.length === 10;
  }
}
