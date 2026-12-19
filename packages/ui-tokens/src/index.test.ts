import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GIAO_DIEN, doTuongPhan } from './index.js';

for (const t of Object.values(GIAO_DIEN)) {
  test(`giao diện ${t.ten}: chữ chính, chữ phụ, nút đạt AA 4.5:1`, () => {
    assert.ok(doTuongPhan(t.chu, t.nen) >= 4.5, 'chữ/nền');
    assert.ok(doTuongPhan(t.chu, t.beMat) >= 4.5, 'chữ/bề mặt');
    assert.ok(doTuongPhan(t.chuPhu, t.nen) >= 4.5, 'chữ phụ/nền');
    assert.ok(doTuongPhan(t.chuTrenNhan, t.nhan) >= 4.5, 'nút chính');
  });
  test(`giao diện ${t.ten}: 6 ô chức năng đạt 4.5:1 (chữ phụ trên ô cỡ 24px)`, () => {
    t.oMau.forEach((o, i) => assert.ok(doTuongPhan(o.chu, o.nen) >= 4.5, `ô ${i + 1}: ${doTuongPhan(o.chu, o.nen).toFixed(2)}`));
  });
}
