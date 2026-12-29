const { expectSuccess } = require('./assertions');

let counter = 0;
/** Short unique suffix, so that repeated runs never clash on unique fields. */
const uid = () => `${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 5)}`.toUpperCase();

const NIL_UUID = '00000000-0000-4000-8000-000000000000';
const MISSING_ID = 2147483647; // the largest Postgres integer: valid, but never in use
const STRONG_PASSWORD = 'QaAuto@12345';

const address = {
  address_line_1: 'Plot No. 1, QA Estate',
  address_line_2: 'Automation Road',
  city: 'Surat',
  state: 'Gujarat',
  pincode: '395010',
};

/** Valid request bodies. Every name starts with "QA" so that test data is easy to find. */
const build = {
  unit: (o) => ({ unit_code: `QA-${uid()}`, plant_name: `QA Plant ${uid()}`, ...address, status: 'active', ...o }),
  company: (o) => ({
    name: `QA Company ${uid()}`, code: `QA_${uid()}`, ...address,
    contact_person: 'QA Bot', contact_email: 'qa.company@example.com', contact_phone: '+91 90000 00000',
    status: 'active', ...o,
  }),
  instrument: (o) => ({ name: `QA Instrument ${uid()}`, type: 'Chromatography', status: 'active', ...o }),
  chemical: (o) => ({
    name: `QA Chemical ${uid()}`, formula: 'NaCl', molecular_weight: 58.44, qty: 100, unit: 'kg',
    usage_type: 'both', status: 'in_stock', ...o,
  }),
  user: (o) => ({
    name: `QA User ${uid()}`, email: `qa.${uid().toLowerCase()}@example.com`, phone_number: '9876543210',
    password: STRONG_PASSWORD, role: 'lab_chemist', status: 'active', ...o,
  }),
  product: (o) => ({
    name: `QA Product ${uid()}`, format_no: `QA-FMT-${uid()}`, technical: 'Cypermethrin', ai_range: '9.5% - 10.5%',
    column_type: 'C18', pack_size: '500ml', per_box: 12, is_active: true, ...o,
  }),
  setting: (o) => ({ key: `qa_auto_${uid().toLowerCase()}`, value: 'initial', description: 'Created by API tests', ...o }),
};

class Factory {
  constructor(api) {
    this.api = api;
    this.created = [];
  }

  async create(path, body, idOf = (data) => data.id) {
    const data = expectSuccess(await this.api.post(path, body), 201);
    this.created.push(`${path}/${idOf(data)}`);
    return data;
  }

  unit(o) { return this.create('/units', build.unit(o)); }
  company(o) { return this.create('/companies', build.company(o)); }
  instrument(o) { return this.create('/instruments', build.instrument(o)); }
  chemical(o) { return this.create('/chemicals', build.chemical(o)); }
  setting(o) { return this.create('/settings', build.setting(o)); }

  /** Returns the user together with the password, so tests can log in. */
  async user(o) {
    const body = build.user(o);
    return { ...(await this.create('/users', body)), password: body.password };
  }

  /** Ids of a new unit, company and instrument, which every product needs. */
  async productParents() {
    const unit = await this.unit();
    const company = await this.company();
    const instrument = await this.instrument({ unit_id: unit.id });
    return { unit_id: unit.id, company_id: company.id, instrument_id: instrument.id };
  }

  async product(o = {}) {
    const parents = o.unit_id && o.company_id && o.instrument_id ? {} : await this.productParents();
    return this.create('/product-master', build.product({ ...parents, ...o }));
  }

  recipeMaterial(productId, chemicalId, o) {
    return this.create('/recipe-materials', {
      product_id: productId, chemical_id: chemicalId, step_no: 1, recipe_pct: 10, is_qs: false, qty_unit: 'kg', ...o,
    });
  }

  /** A batch in status "new". The API has no endpoint that deletes a batch,
   *  so it is not registered for cleanup and stays in the database. */
  async batch(product, chemical, o) {
    return expectSuccess(await this.api.post('/batches', build.batch(product, chemical, o)), 201);
  }

  /** Deletes everything in reverse order, so children go before parents. */
  async cleanup() {
    for (const path of this.created.reverse()) {
      const res = await this.api.delete(path);
      if (![200, 404].includes(res.status)) console.warn(`Cleanup failed: DELETE ${path} -> ${res.status} ${res.text.slice(0, 200)}`);
    }
    this.created = [];
  }
}

build.batch = (product, chemical, o) => ({
  product_id: product.id,
  unit_id: product.unit_id,
  batch_no: `QA${uid()}`,
  batch_size_kg: 50,
  mfg_date: '2026-04-27',
  exp_date: '2028-04-27',
  destination_type: 'domestic',
  base_pct: '98.5',
  materials: [{
    step_no: 1, step_name: 'Mixing', chemical_id: chemical.id, material_name: chemical.name,
    recipe_pct: 10, is_qs: false, qty_required: 5, charging_qty: 5, qty_unit: 'kg',
  }],
  ...o,
});

module.exports = { Factory, build, uid, NIL_UUID, MISSING_ID, STRONG_PASSWORD };
