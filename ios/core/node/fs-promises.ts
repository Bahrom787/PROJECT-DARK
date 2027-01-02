import { promises } from './fs';

export const { readFile, writeFile, mkdir, readdir, stat, lstat, realpath, rename, copyFile, rm } = promises;
export default promises;
