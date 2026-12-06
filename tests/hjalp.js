import fs from 'node:fs';
import { JSDOM } from 'jsdom';

export const rot = new URL('../', import.meta.url);
export const las = (relativ) => fs.readFileSync(new URL(relativ, rot), 'utf8');
export const finns = (relativ) => fs.existsSync(new URL(relativ, rot));
export const parseHtml = (html) => new JSDOM(html).window.document;
