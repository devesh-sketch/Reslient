const express = require('express');
const { queryOne, queryAll, execute, asyncHandler } = require('../db');
const { RURAL_HIERARCHY, findBlockInfo } = require('../data/ruralAreas');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

function serializeArea(row) {
  let villages = [];
  try {
    villages = JSON.parse(row.villages_json || '[]');
  } catch {
    villages = [];
  }
  const blockInfo = findBlockInfo(row.state, row.district, row.block);
  return {
    id: row.id,
    state: row.state,
    district: row.district,
    block: row.block,
    pincode: row.pincode || blockInfo?.pincode || '',
    terrain: blockInfo?.terrain || 'Rural Block Area',
    villages,
    isActive: Boolean(row.is_active),
  };
}

router.get('/hierarchy', (_req, res) => {
  res.json({ states: RURAL_HIERARCHY });
});

router.get(
  '/my-areas',
  requireAuth,
  asyncHandler(async (req, res) => {
    const rows = await queryAll(
      'SELECT * FROM partner_areas WHERE partner_id = ? ORDER BY is_active DESC, id DESC',
      req.partner.id
    );

    const areas = rows.map(serializeArea);
    const activeArea = areas.find((a) => a.isActive) || areas[0] || null;
    res.json({ areas, activeArea });
  })
);

router.post(
  '/select',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { state, district, block, pincode = '', villages = [] } = req.body || {};

    if (!state || !district || !block) {
      return res.status(400).json({
        error: 'Please select (a) State, (b) District, and (c) Block.',
      });
    }

    const blockInfo = findBlockInfo(state, district, block);
    const resolvedState = blockInfo ? blockInfo.state : String(state).trim();
    const resolvedDistrict = blockInfo ? blockInfo.district : String(district).trim();
    const resolvedBlock = blockInfo ? blockInfo.block : String(block).trim();
    const resolvedPincode = String(pincode || blockInfo?.pincode || '').trim();
    const resolvedVillages =
      Array.isArray(villages) && villages.length > 0
        ? villages
        : blockInfo?.villages || [`${resolvedBlock} Main`, `${resolvedBlock} Rural`];

    await execute('UPDATE partner_areas SET is_active = 0 WHERE partner_id = ?', req.partner.id);

    const existing = await queryOne(
      `SELECT id FROM partner_areas
       WHERE partner_id = ? AND lower(state) = lower(?) AND lower(district) = lower(?) AND lower(block) = lower(?)`,
      req.partner.id,
      resolvedState,
      resolvedDistrict,
      resolvedBlock
    );

    if (existing) {
      await execute(
        `UPDATE partner_areas
         SET pincode = ?, villages_json = ?, is_active = 1
         WHERE id = ?`,
        resolvedPincode,
        JSON.stringify(resolvedVillages),
        existing.id
      );
    } else {
      await execute(
        `INSERT INTO partner_areas (partner_id, state, district, block, pincode, villages_json, is_active)
         VALUES (?, ?, ?, ?, ?, ?, 1)`,
        req.partner.id,
        resolvedState,
        resolvedDistrict,
        resolvedBlock,
        resolvedPincode,
        JSON.stringify(resolvedVillages)
      );
    }

    const rows = await queryAll(
      'SELECT * FROM partner_areas WHERE partner_id = ? ORDER BY is_active DESC, id DESC',
      req.partner.id
    );

    const areas = rows.map(serializeArea);
    const activeArea = areas.find((a) => a.isActive) || areas[0] || null;

    return res.json({
      message: `Operating area set to ${resolvedBlock}, ${resolvedDistrict}, ${resolvedState}`,
      areas,
      activeArea,
    });
  })
);

router.delete(
  '/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const areaId = Number(req.params.id);
    await execute('DELETE FROM partner_areas WHERE id = ? AND partner_id = ?', areaId, req.partner.id);

    const rows = await queryAll(
      'SELECT * FROM partner_areas WHERE partner_id = ? ORDER BY is_active DESC, id DESC',
      req.partner.id
    );

    if (rows.length > 0 && !rows.some((r) => r.is_active === 1)) {
      await execute('UPDATE partner_areas SET is_active = 1 WHERE id = ?', rows[0].id);
      rows[0].is_active = 1;
    }

    const areas = rows.map(serializeArea);
    return res.json({
      areas,
      activeArea: areas.find((a) => a.isActive) || null,
    });
  })
);

module.exports = router;
