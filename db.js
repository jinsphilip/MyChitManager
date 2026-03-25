const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
});

// Create all tables on startup
async function init() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS chit_configs (
      id SERIAL PRIMARY KEY,
      name TEXT DEFAULT 'Unnamed',
      sum_amount REAL NOT NULL,
      total_months INTEGER NOT NULL,
      auction_month INTEGER NOT NULL,
      commission_type TEXT NOT NULL,
      commission_value REAL NOT NULL,
      interest_rate REAL NOT NULL,
      interest_type TEXT NOT NULL,
      tax_rate REAL NOT NULL DEFAULT 0.30,
      safety_factor REAL NOT NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS historical_auctions (
      id SERIAL PRIMARY KEY,
      config_id INTEGER NOT NULL REFERENCES chit_configs(id) ON DELETE CASCADE,
      month INTEGER NOT NULL,
      amount REAL NOT NULL
    );

    CREATE TABLE IF NOT EXISTS calculations (
      id SERIAL PRIMARY KEY,
      config_id INTEGER NOT NULL REFERENCES chit_configs(id) ON DELETE CASCADE,
      commission REAL,
      amount_received REAL,
      interest_earned REAL,
      gross_interest_earned REAL,
      past_benefits REAL,
      net_gain REAL,
      max_safe_amount REAL,
      best_auction_amount REAL,
      roi_percentage REAL,
      calculated_at TIMESTAMPTZ DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS bid_analysis (
      id SERIAL PRIMARY KEY,
      calculation_id INTEGER NOT NULL REFERENCES calculations(id) ON DELETE CASCADE,
      bid_percent INTEGER,
      bid_amount REAL,
      amount_received REAL,
      interest_earned REAL,
      past_benefits REAL,
      net_gain REAL,
      roi_percentage REAL,
      recommendation TEXT
    );
  `);
}

// Save everything atomically in one transaction
async function saveAll(config, historicalAuctions, financials, bidAnalysis) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const cfgRes = await client.query(`
      INSERT INTO chit_configs
        (name, sum_amount, total_months, auction_month, commission_type, commission_value,
         interest_rate, interest_type, tax_rate, safety_factor)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
      RETURNING id
    `, [
      config.name || 'Unnamed',
      config.sumAmount, config.totalMonths, config.auctionMonth,
      config.commissionType, config.commissionValue,
      config.interestRate, config.interestType,
      config.taxRate, config.safetyFactor,
    ]);
    const configId = cfgRes.rows[0].id;

    for (const a of historicalAuctions) {
      await client.query(
        'INSERT INTO historical_auctions (config_id, month, amount) VALUES ($1,$2,$3)',
        [configId, a.month, a.amount]
      );
    }

    const calcRes = await client.query(`
      INSERT INTO calculations
        (config_id, commission, amount_received, interest_earned, gross_interest_earned,
         past_benefits, net_gain, max_safe_amount, best_auction_amount, roi_percentage)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
      RETURNING id
    `, [
      configId, financials.commission, financials.amountReceived,
      financials.interestEarned, financials.grossInterestEarned,
      financials.pastBenefits, financials.netGain,
      financials.maxSafeAmount, financials.bestAuctionAmount, financials.roiPercentage,
    ]);
    const calcId = calcRes.rows[0].id;

    for (const b of bidAnalysis) {
      await client.query(`
        INSERT INTO bid_analysis
          (calculation_id, bid_percent, bid_amount, amount_received, interest_earned,
           past_benefits, net_gain, roi_percentage, recommendation)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
      `, [
        calcId, b.bidPercent, b.bidAmount, b.amountReceived, b.interestEarned,
        b.pastBenefits, b.netGain, b.roiPercentage, b.recommendation,
      ]);
    }

    await client.query('COMMIT');
    return { configId, calcId };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function getHistory() {
  const res = await pool.query(`
    SELECT
      c.id AS calc_id, cfg.id AS config_id,
      cfg.name, cfg.sum_amount, cfg.total_months, cfg.auction_month,
      cfg.interest_rate, cfg.interest_type, cfg.tax_rate,
      cfg.commission_type, cfg.commission_value, cfg.safety_factor,
      c.net_gain, c.best_auction_amount, c.max_safe_amount, c.roi_percentage,
      c.calculated_at
    FROM calculations c
    JOIN chit_configs cfg ON cfg.id = c.config_id
    ORDER BY c.calculated_at DESC
    LIMIT 50
  `);
  return res.rows;
}

async function getCalculationDetail(calcId) {
  const calcRes = await pool.query(`
    SELECT c.*, cfg.name, cfg.sum_amount, cfg.total_months, cfg.auction_month,
           cfg.commission_type, cfg.commission_value, cfg.interest_rate,
           cfg.interest_type, cfg.tax_rate, cfg.safety_factor, cfg.id AS config_id
    FROM calculations c
    JOIN chit_configs cfg ON cfg.id = c.config_id
    WHERE c.id = $1
  `, [calcId]);

  if (calcRes.rows.length === 0) return null;
  const calc = calcRes.rows[0];

  const bidsRes = await pool.query(
    'SELECT * FROM bid_analysis WHERE calculation_id = $1 ORDER BY bid_percent',
    [calcId]
  );
  const haRes = await pool.query(
    'SELECT month, amount FROM historical_auctions WHERE config_id = $1 ORDER BY month',
    [calc.config_id]
  );

  return { calc, bids: bidsRes.rows, historicalAuctions: haRes.rows };
}

async function deleteCalculation(calcId) {
  const res = await pool.query('SELECT config_id FROM calculations WHERE id = $1', [calcId]);
  if (res.rows.length === 0) return;
  await pool.query('DELETE FROM chit_configs WHERE id = $1', [res.rows[0].config_id]);
}

module.exports = { init, saveAll, getHistory, getCalculationDetail, deleteCalculation };
