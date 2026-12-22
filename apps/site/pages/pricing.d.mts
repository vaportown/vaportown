// What the Worker uses from pricing.mjs. The site's build skips this file.

export type Field = 'name' | 'email' | 'company' | 'need' | 'message';
export type Typed = Readonly<Record<Field, string>>;
export type Wrong = Readonly<Partial<Record<Field, string>>>;

export const LIMITS: Readonly<Record<Exclude<Field, 'need'>, number>>;
export const NEEDS: Readonly<Record<'team' | 'license', string>>;
export function answer(page: { readonly title: string; readonly note: string; readonly typed?: Typed; readonly wrong?: Wrong }): string;
