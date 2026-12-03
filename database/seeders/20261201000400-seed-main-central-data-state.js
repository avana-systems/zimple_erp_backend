'use strict';

/** main.central_data_state — GST state / UT codes (CBIC list; 25 Daman & Diu merged into 26). */
const STATES = [
  ['01', 'Jammu and Kashmir', true], ['02', 'Himachal Pradesh', false], ['03', 'Punjab', false],
  ['04', 'Chandigarh', true], ['05', 'Uttarakhand', false], ['06', 'Haryana', false], ['07', 'Delhi', true],
  ['08', 'Rajasthan', false], ['09', 'Uttar Pradesh', false], ['10', 'Bihar', false], ['11', 'Sikkim', false],
  ['12', 'Arunachal Pradesh', false], ['13', 'Nagaland', false], ['14', 'Manipur', false], ['15', 'Mizoram', false],
  ['16', 'Tripura', false], ['17', 'Meghalaya', false], ['18', 'Assam', false], ['19', 'West Bengal', false],
  ['20', 'Jharkhand', false], ['21', 'Odisha', false], ['22', 'Chhattisgarh', false], ['23', 'Madhya Pradesh', false],
  ['24', 'Gujarat', false], ['26', 'Dadra and Nagar Haveli and Daman and Diu', true], ['27', 'Maharashtra', false],
  ['28', 'Andhra Pradesh (before 2014)', false], ['29', 'Karnataka', false], ['30', 'Goa', false],
  ['31', 'Lakshadweep', true], ['32', 'Kerala', false], ['33', 'Tamil Nadu', false], ['34', 'Puducherry', true],
  ['35', 'Andaman and Nicobar Islands', true], ['36', 'Telangana', false], ['37', 'Andhra Pradesh', false],
  ['38', 'Ladakh', true], ['97', 'Other Territory', true],
];

module.exports = {
  async up(queryInterface) {
    const values = STATES.map((_, i) => `($${i * 3 + 1}, $${i * 3 + 2}, $${i * 3 + 3})`).join(',');

    await queryInterface.sequelize.query(
      `INSERT INTO main.central_data_state (state_code, state_name, is_union_territory) VALUES ${values}
       ON CONFLICT (state_code) DO UPDATE SET state_name = EXCLUDED.state_name, is_union_territory = EXCLUDED.is_union_territory;`,
      { bind: STATES.flat() },
    );
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete({ schema: 'main', tableName: 'central_data_state' }, { state_code: STATES.map((s) => s[0]) });
  },
};
