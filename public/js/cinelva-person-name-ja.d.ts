declare const PersonNameJa: {
  hasJapanese(value: any): boolean;
  foreign(value: any): boolean;
  japaneseName(person: any): string;
  localize<T>(people: T[], load: (id: number) => Promise<any>, limit?: number): Promise<T[]>;
};
export default PersonNameJa;
