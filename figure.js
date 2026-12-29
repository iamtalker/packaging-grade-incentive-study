// results/summary.json → results/figure1.svg
const fs = require('fs'), S = require('./results/summary.json');
const W = 760, x0 = 190, w = 470, rowH = 74, top = 78, X = v => x0 + w * v, H = top + rowH * S.length + 50;
let o = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="Malgun Gothic, Apple SD Gothic Neo, sans-serif" font-size="14" fill="#1d2621"><title>한 부품을 개선해도 분담금이 그대로인 비율</title><rect width="${W}" height="${H}" fill="#fff"/>`;
o += `<rect x="${x0}" y="20" width="14" height="14" fill="#a92f23"/><text x="${x0 + 20}" y="32">현행형 (등급별 구간)</text><rect x="${x0 + 200}" y="20" width="14" height="14" fill="#17624a"/><text x="${x0 + 220}" y="32">대안 (어려움 부품 수 비례)</text>`;
for (let v = 0; v <= 1.001; v += .25) o += `<line x1="${X(v)}" x2="${X(v)}" y1="${top - 14}" y2="${H - 44}" stroke="#d5dcd6"/><text x="${X(v)}" y="${H - 24}" text-anchor="middle" fill="#56635b">${Math.round(v * 100)}%</text>`;
S.forEach((s, i) => {
  const y = top + i * rowH;
  o += `<text x="${x0 - 12}" y="${y + 27}" text-anchor="end">${s.name}</text>`;
  [['hardNoFee', '#a92f23'], ['hardAltNoFee', '#17624a']].forEach(([m, c], k) => {
    const v = s.equal[m], yy = y + k * 24;
    o += `<rect x="${x0}" y="${yy}" width="${w * v}" height="20" fill="${c}"/><text x="${X(v) + 8}" y="${yy + 15}">${(v * 100).toFixed(1)}%</text>`;
  });
});
fs.writeFileSync(__dirname + '/results/figure1.svg', o + '</svg>\n');
