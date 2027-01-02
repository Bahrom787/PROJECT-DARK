export type WindowOpenHandler = (details: { url: string; disposition: string; features: string; frameName: string }) => { action: string };
export const defaultHandler: WindowOpenHandler = () => ({ action: 'deny' });
