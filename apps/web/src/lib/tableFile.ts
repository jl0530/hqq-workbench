/**
 * 在浏览器本地读取表格文件：Excel（.xls / .xlsx 等，用 SheetJS）和 .csv（自己解析，能识别 GBK 编码）。
 * 文件内容只在本机内存里处理，不会发到任何地方。
 */

export interface SheetData {
  name: string;
  rows: string[][];
}

/* ---------- CSV ---------- */

/** 微信、部分银行导出 UTF-8；支付宝导出常是 GBK。先按 UTF-8 严格解码，失败再按 GBK。 */
export function decodeText(buf: ArrayBuffer): string {
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    text = new TextDecoder('gbk').decode(buf);
  }
  return text.replace(/^﻿/, '');
}

function detectDelimiter(text: string): string {
  const head = text.split(/\r?\n/).slice(0, 40).join('\n');
  const count = (ch: string) => head.split(ch).length - 1;
  const cands = [',', '\t', ';'];
  return cands.reduce((best, ch) => (count(ch) > count(best) ? ch : best), ',');
}

export function parseCsv(text: string): string[][] {
  const delim = detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"' && cell.trim() === '') { quoted = true; cell = ''; continue; }
    if (ch === delim) { row.push(cell.trim()); cell = ''; continue; }
    if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = '';
      continue;
    }
    cell += ch;
  }
  if (cell !== '' || row.length) { row.push(cell.trim()); rows.push(row); }
  return rows.filter((r) => r.some((c) => c !== ''));
}

/* ---------- Excel（SheetJS，用到时才加载） ---------- */

/** .xls / .xlsx / .xlsm / .xlsb / .ods 都交给 SheetJS 解析；只在本机内存里处理 */
async function parseExcel(buf: ArrayBuffer): Promise<SheetData[]> {
  const XLSX = await import('xlsx');
  let wb;
  try {
    wb = XLSX.read(new Uint8Array(buf), { type: 'array', cellDates: true, dense: true });
  } catch {
    throw new Error('表格文件打不开，可能已损坏或有密码保护');
  }
  return wb.SheetNames.map((name) => {
    const ws = wb.Sheets[name]!;
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: false, defval: '', blankrows: false, dateNF: 'yyyy-mm-dd hh:mm' });
    return { name, rows: rows.map((r) => r.map((c) => String(c ?? '').trim())).filter((r) => r.some((c) => c !== '')) };
  });
}

/** 读取表格文件，返回所有有内容的工作表 */
export async function readTableFile(file: File): Promise<SheetData[]> {
  const name = file.name.toLowerCase();
  const buf = await file.arrayBuffer();
  if (/\.(xlsx|xlsm|xlsb|xls|ods)$/.test(name)) {
    const sheets = (await parseExcel(buf)).filter((s) => s.rows.length > 0);
    if (!sheets.length) throw new Error('表格里没有读到内容');
    return sheets;
  }
  const rows = parseCsv(decodeText(buf));
  if (!rows.length) throw new Error('文件里没有读到内容');
  return [{ name: 'CSV', rows }];
}

export const isTableFile = (f: File) => /\.(xlsx|xlsm|xlsb|xls|ods|csv|tsv|txt)$/i.test(f.name);
export const isImageFile = (f: File) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|heic)$/i.test(f.name);
