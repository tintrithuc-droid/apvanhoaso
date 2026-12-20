import { writeFileSync } from 'node:fs';
import { GIAO_DIEN, GIAO_DIEN_MAC_DINH, cssBien } from './index.js';

const macDinh = cssBien(GIAO_DIEN[GIAO_DIEN_MAC_DINH]).replace(/^\[[^\]]+\]/, ':root');
const css = [macDinh, ...Object.values(GIAO_DIEN).map(cssBien)].join('\n') + '\n';
writeFileSync(new URL('./themes.css', import.meta.url), css);
