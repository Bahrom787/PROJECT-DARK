import { host } from '../host';

interface SystemInfo {
  totalMemory: number;
  freeMemory: number;
  cpus: { model: string; times: { user: number; nice: number; sys: number; idle: number; irq: number } }[];
}
const info = () => host.sync<SystemInfo>('system.info');
export const totalmem = (): number => info().totalMemory;
export const freemem = (): number => info().freeMemory;
export const cpus = (): SystemInfo['cpus'] => info().cpus;
export default { totalmem, freemem, cpus };
