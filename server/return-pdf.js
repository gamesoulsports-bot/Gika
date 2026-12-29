import PDFDocument from 'pdfkit';
import { db } from './db.js';
import { HttpError } from './crud.js';
import { ENTITIES, GS_CHANNELS, GS_RETURN_REASONS, GS_RETURN_STATUS, optionLabel } from '../shared/schema.js';

const br = (s) => (s ? String(s).slice(0, 10).split('-').reverse().join('/') : '—');
const money = (v) => (v == null || v === '' ? '—' : `R$ ${Number(v).toFixed(2).replace('.', ',')}`);
const opts = (name) => ENTITIES.gs_returns.fields.find((f) => f.name === name).options;

/** Formulário de troca / devolução da Game Soul em PDF (preenchido pela equipe). */
export function returnPdf(res, id) {
  const r = db.prepare('SELECT * FROM gs_returns WHERE id = ?').get(id);
  if (!r) throw new HttpError(404, 'Troca / devolução não encontrada.');
  const o = db.prepare('SELECT o.*, p.name AS product FROM gs_orders o LEFT JOIN gs_products p ON p.id = o.product_id WHERE o.id = ?').get(r.order_id) || {};
  const doc = new PDFDocument({ size: 'A4', margin: 50, info: { Title: `Troca e devolução — ${r.customer}`, Author: 'Game Soul Sports' } });
  const slug = String(r.customer || 'cliente').normalize('NFD').replace(/[^\w]+/g, '_').replace(/_+/g, '_').toLowerCase();
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="troca_devolucao_${slug}.pdf"`);
  doc.pipe(res);
  const W = doc.page.width;
  doc.rect(0, 0, W, 78).fill('#111111');
  doc.fillColor('#E8C547').font('Helvetica-Bold').fontSize(18).text('GAME SOUL SPORTS', 50, 22);
  doc.fillColor('#FFFFFF').font('Helvetica').fontSize(11).text('Formulário de troca e devolução', 50, 46);
  doc.fillColor('#FFFFFF').fontSize(9).text(`Nº ${String(r.id).padStart(4, '0')}  ·  Aberta em ${br(r.opened_at)}`, W - 250, 30, { width: 200, align: 'right' });
  doc.y = 100;

  const section = (t) => {
    if (doc.y > doc.page.height - 140) doc.addPage();
    doc.moveDown(0.5).font('Helvetica-Bold').fontSize(10.5).fillColor('#111').text(t.toUpperCase(), 50);
    doc.moveTo(50, doc.y + 2).lineTo(W - 50, doc.y + 2).strokeColor('#E8C547').lineWidth(1.2).stroke();
    doc.moveDown(0.6);
  };
  const grid = (pairs) => {
    const colW = (W - 100) / 2;
    for (let i = 0; i < pairs.length; i += 2) {
      const y = doc.y;
      let h = 0;
      pairs.slice(i, i + 2).forEach(([l, v], k) => {
        const x = 50 + k * colW;
        doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#6B7078').text(l, x, y, { width: colW - 12 });
        doc.font('Helvetica').fontSize(10.5).fillColor('#111').text(v == null || v === '' ? '—' : String(v), x, doc.y + 1, { width: colW - 12 });
        h = Math.max(h, doc.y - y);
      });
      doc.y = y + h + 8;
    }
  };

  section('Cliente e pedido');
  grid([
    ['Cliente', r.customer], ['Telefone', o.phone],
    ['Data do pedido', br(o.date)], ['Canal', optionLabel(GS_CHANNELS, o.channel)],
    ['Produto', o.product], ['Quantidade do pedido', o.quantity],
    ['Valor do pedido', money(o.total)], ['Código de rastreio do envio', o.tracking],
  ]);
  section('Solicitação');
  grid([
    ['Tipo', optionLabel(opts('kind'), r.kind)], ['Motivo', optionLabel(GS_RETURN_REASONS, r.reason)],
    ['Quantidade que volta', r.quantity], ['Prazo (regras de troca)', br(r.deadline)],
    ['Como o produto volta', optionLabel(opts('return_method'), r.return_method)], ['Código da postagem / coleta', r.tracking],
  ]);
  if (r.photos_link) grid([['Fotos do produto', r.photos_link]]);
  section('Conferência e resolução');
  grid([
    ['Situação', optionLabel(GS_RETURN_STATUS, r.status)], ['Produto voltou em bom estado', r.product_ok ? 'Sim' : r.status === 'recebida' || r.status === 'resolvida' ? 'Não' : '—'],
    ['Resolução', optionLabel(opts('resolution'), r.resolution)], ['Valor do reembolso', r.resolution === 'reembolso' ? money(r.refund_amount) : '—'],
  ]);
  section('Observações');
  doc.font('Helvetica').fontSize(10.5).fillColor('#111').text(r.notes || '—', 50, doc.y, { width: W - 100 });

  // Assinaturas
  if (doc.y > doc.page.height - 150) doc.addPage();
  doc.y = Math.max(doc.y + 50, doc.page.height - 170);
  const sw = (W - 140) / 2;
  const sy = doc.y;
  [['Cliente', 50], ['Game Soul Sports', 90 + sw]].forEach(([l, x]) => {
    doc.moveTo(x, sy).lineTo(x + sw, sy).strokeColor('#111').lineWidth(0.8).stroke();
    doc.font('Helvetica').fontSize(9).fillColor('#6B7078').text(l, x, sy + 6, { width: sw, align: 'center' });
  });
  doc.font('Helvetica').fontSize(8.5).fillColor('#9CA3AF').text(`Data: ____/____/________   ·   Documento gerado em ${br(new Date().toISOString())}`, 50, sy + 40, { width: W - 100, align: 'center' });
  doc.end();
}

/** Pedido da Game Soul em PDF (comprovante / romaneio para conferência e envio). */
export function orderPdf(res, id) {
  const o = db.prepare('SELECT o.*, p.name AS product FROM gs_orders o LEFT JOIN gs_products p ON p.id = o.product_id WHERE o.id = ?').get(id);
  if (!o) throw new HttpError(404, 'Pedido não encontrado.');
  const doc = new PDFDocument({ size: 'A4', margin: 50, info: { Title: `Pedido — ${o.customer}`, Author: 'Game Soul Sports' } });
  const slug = String(o.customer || 'cliente').normalize('NFD').replace(/[^\w]+/g, '_').replace(/_+/g, '_').toLowerCase();
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="pedido_${slug}.pdf"`);
  doc.pipe(res);
  const W = doc.page.width;
  doc.rect(0, 0, W, 78).fill('#111111');
  doc.fillColor('#E8C547').font('Helvetica-Bold').fontSize(18).text('GAME SOUL SPORTS', 50, 22);
  doc.fillColor('#FFFFFF').font('Helvetica').fontSize(11).text('Pedido', 50, 46);
  doc.fillColor('#FFFFFF').fontSize(9).text(`Nº ${String(o.id).padStart(4, '0')}  ·  ${br(o.date)}`, W - 250, 30, { width: 200, align: 'right' });
  doc.y = 100;
  const section = (t) => {
    doc.moveDown(0.5).font('Helvetica-Bold').fontSize(10.5).fillColor('#111').text(t.toUpperCase(), 50);
    doc.moveTo(50, doc.y + 2).lineTo(W - 50, doc.y + 2).strokeColor('#E8C547').lineWidth(1.2).stroke();
    doc.moveDown(0.6);
  };
  const grid = (pairs) => {
    const colW = (W - 100) / 2;
    for (let i = 0; i < pairs.length; i += 2) {
      const y = doc.y;
      let h = 0;
      pairs.slice(i, i + 2).forEach(([l, v], k) => {
        const x = 50 + k * colW;
        doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#6B7078').text(l, x, y, { width: colW - 12 });
        doc.font('Helvetica').fontSize(10.5).fillColor('#111').text(v == null || v === '' ? '—' : String(v), x, doc.y + 1, { width: colW - 12 });
        h = Math.max(h, doc.y - y);
      });
      doc.y = y + h + 8;
    }
  };
  const status = ENTITIES.gs_orders.fields.find((f) => f.name === 'status').options;
  section('Cliente');
  grid([['Cliente', o.customer], ['Telefone', o.phone], ['Canal', optionLabel(GS_CHANNELS, o.channel)], ['Situação', optionLabel(status, o.status)]]);
  section('Produto e valores');
  grid([
    ['Produto', o.product], ['Quantidade', o.quantity],
    ['Valor total', money(o.total)], ['Frete', money(o.shipping)],
    ['Taxas do canal', money(o.fees)], ['Código de rastreio', o.tracking],
  ]);
  section('Observações');
  doc.font('Helvetica').fontSize(10.5).fillColor('#111').text(o.notes || '—', 50, doc.y, { width: W - 100 });
  section('Conferência do envio');
  ['Produto e quantidade conferidos', 'Embalagem conforme o manual', 'Etiqueta e nota anexadas', 'Código de rastreio enviado ao cliente'].forEach((t) => {
    const y = doc.y;
    doc.rect(50, y + 1, 9, 9).strokeColor('#111').lineWidth(0.8).stroke();
    doc.font('Helvetica').fontSize(10).fillColor('#111').text(t, 66, y);
    doc.moveDown(0.4);
  });
  doc.y = Math.max(doc.y + 50, doc.page.height - 150);
  const sy = doc.y;
  const sw = (W - 140) / 2;
  doc.moveTo(50, sy).lineTo(50 + sw, sy).strokeColor('#111').lineWidth(0.8).stroke();
  doc.font('Helvetica').fontSize(9).fillColor('#6B7078').text('Conferido por', 50, sy + 6, { width: sw, align: 'center' });
  doc.font('Helvetica').fontSize(8.5).fillColor('#9CA3AF').text(`Documento gerado em ${br(new Date().toISOString())}`, 50, sy + 40, { width: W - 100, align: 'center' });
  doc.end();
}
