export const nowISO = () => new Date().toISOString();
export function plusSeconds(sec) { return new Date(Date.now() + sec * 1000).toISOString(); }
export function expDelay(base, attempts) { return Math.pow(base, attempts); }
