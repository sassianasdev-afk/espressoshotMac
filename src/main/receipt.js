import fs from 'node:fs'
import { readImage, getPaths } from './storage.js'

const esc = (value) => String(value ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;')

export const money = (centsOrDirhams, isCents = true) => {
  const value = (isCents ? Number(centsOrDirhams) / 100 : Number(centsOrDirhams)).toFixed(2).replace('.', ',')
  return `${value} DH`
}

function logoHtml(settings) {
  const src = readImage(settings.logo)
  if (!src) return ''
  return `<img class="logo" src="${src}" alt="" />`
}

function baseHtml(settings, dir, body) {
  const ar = dir === 'rtl'
  return `<!doctype html><html lang="${ar ? 'ar' : 'fr'}" dir="${dir}"><head><meta charset="utf-8" />
<title>Ticket</title><style>
@page { size: ${settings.receipt_width === '58' ? '58mm' : '80mm'} auto; margin: 0; }
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body { width: ${settings.receipt_width === '58' ? '58mm' : '80mm'}; padding: 4mm 3mm; background: #fff; color: #000;
  font-family: ${ar ? "'Segoe UI', Tahoma, Arial" : "'Consolas', 'Courier New', monospace"}; font-size: 10.5px; line-height: 1.35; }
.center { text-align: center; }
.logo { display: block; max-width: 26mm; max-height: 16mm; margin: 0 auto 2mm auto; object-fit: contain; }
.shop { font-size: 15px; font-weight: 700; letter-spacing: .3px; }
.meta { font-size: 10px; margin-top: 1mm; }
.dash { border-top: 1px dashed #000; margin: 3mm 0; }
table { width: 100%; border-collapse: collapse; }
th, td { padding: 1.1mm 0; vertical-align: top; }
th { text-align: ${ar ? 'right' : 'left'}; border-bottom: 1px dashed #000; font-size: 10px; }
td.qty, td.price { text-align: ${ar ? 'left' : 'right'}; white-space: nowrap; }
td.price { width: 22mm; }
.total { display: flex; justify-content: space-between; font-size: 14px; font-weight: 700; margin-top: 2mm; }
.footer { margin-top: 4mm; font-size: 10px; }
.small { font-size: 9px; color: #444; }
h2 { font-size: 13px; margin: 0 0 2mm; }
.stats { display: flex; justify-content: space-between; padding: 1mm 0; border-bottom: 1px dotted #999; }
.bar { height: 4px; background: #000; margin: .5mm 0 1.5mm; }
</style></head><body>${body}</body></html>`
}

export function orderReceiptHtml(order, settings, lang = 'fr') {
  const dir = lang === 'ar' ? 'rtl' : 'ltr'
  const ar = lang === 'ar'
  const rows = (order.items || []).map((i) => {
    const name = ar && i.nameAr ? i.nameAr : i.nameFr
    return `<tr><td class="qty">${i.qty} x</td><td>${esc(name)}</td><td class="price">${esc(money(i.lineTotal, false))}</td></tr>`
  }).join('')

  const body = `
    ${logoHtml(settings)}
    <div class="center shop">${esc(settings.shop_name || 'EspressoShot')}</div>
    ${settings.shop_address ? `<div class="center meta">${esc(settings.shop_address)}</div>` : ''}
    ${settings.shop_phone ? `<div class="center meta">${esc(settings.shop_phone)}</div>` : ''}
    <div class="dash"></div>
    <div class="stats"><span>${ar ? 'رقم' : 'N°'}</span><span>${esc(order.number)}</span></div>
    <div class="stats"><span>${ar ? 'التاريخ' : 'Date'}</span><span>${esc(order.createdAt?.replace('T', ' ').slice(0, 16))}</span></div>
    <div class="dash"></div>
    <table><thead><tr><th class="qty">${ar ? 'العدد' : 'Qté'}</th><th>${ar ? 'المنتوج' : 'Désignation'}</th><th class="price">${ar ? 'المبلغ' : 'Prix'}</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="dash"></div>
    <div class="total"><span>${ar ? 'الإجمالي' : 'TOTAL'}</span><span>${esc(money(order.total, false))}</span></div>
    <div class="center small">${ar ? 'دفع نقدي' : 'Payé en espèces'}</div>
    ${order.note ? `<div class="dash"></div><div class="small">${ar ? 'ملاحظة' : 'Note'} : ${esc(order.note)}</div>` : ''}
    <div class="dash"></div>
    <div class="center footer">${esc(settings.shop_footer || '')}</div>
    <div class="center small">${ar ? 'شكرا لزيارتكم' : 'Merci pour votre visite !'}</div>
  `
  return baseHtml(settings, dir, body)
}

export function reportHtml(report, settings, lang = 'fr') {
  const ar = lang === 'ar'
  const max = Math.max(1, ...report.hourly.map((h) => h.total))
  const rows = report.top.map((t) => `<div class="stats"><span>${esc(ar && t.nameAr ? t.nameAr : t.nameFr)} × ${t.qty}</span><span>${esc(money(t.total, false))}</span></div>`).join('')
  const bars = report.hourly.map((h) => `<div class="small">${esc(h.hour)} — ${esc(money(h.total, false))}</div><div class="bar" style="width:${Math.max(2, (h.total / max) * 100)}%"></div>`).join('')
  const body = `
    ${logoHtml(settings)}
    <div class="center shop">${esc(settings.shop_name || 'EspressoShot')}</div>
    <div class="center meta">${ar ? 'تقرير اليوم' : 'Rapport journalier'} — ${esc(report.date)}</div>
    <div class="dash"></div>
    <h2>${ar ? 'الملخص' : 'Résumé'}</h2>
    <div class="stats"><span>${ar ? 'المبيعات' : 'Ventes'}</span><span>${esc(money(report.total, false))}</span></div>
    <div class="stats"><span>${ar ? 'عدد الطلبات' : 'Commandes'}</span><span>${report.count}</span></div>
    <div class="stats"><span>${ar ? 'متوسط الطلب' : 'Panier moyen'}</span><span>${esc(money(report.average, false))}</span></div>
    <div class="dash"></div>
    <h2>${ar ? 'الأكثر مبيعا' : 'Top produits'}</h2>${rows || `<div class="small">${ar ? 'لا توجد بيانات' : 'Aucune donnée'}</div>`}
    <div class="dash"></div>
    <h2>${ar ? 'حسب الساعة' : 'Par heure'}</h2>${bars || `<div class="small">${ar ? 'لا توجد بيانات' : 'Aucune donnée'}</div>`}
    <div class="dash"></div>
    <div class="center small">EspressoShot — ${new Date().toLocaleString(ar ? 'ar-MA' : 'fr-FR')}</div>
  `
  return baseHtml(settings, ar ? 'rtl' : 'ltr', body)
}

export function writeTempHtml(html) {
  const { tmpDir } = getPaths()
  const file = `${tmpDir}/ticket-${Date.now()}-${Math.random().toString(36).slice(2)}.html`
  fs.writeFileSync(file, html, 'utf8')
  return file
}
