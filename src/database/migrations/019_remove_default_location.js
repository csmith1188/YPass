/**
 * @param {import('knex').Knex} knex
 */
export async function up(knex) {
  if (await knex.schema.hasColumn('locations', 'default_location')) {
    await knex.schema.alterTable('locations', (table) => {
      table.dropColumn('default_location');
    });
  }
}

/**
 * @param {import('knex').Knex} knex
 */
export async function down(knex) {
  if (!(await knex.schema.hasColumn('locations', 'default_location'))) {
    await knex.schema.alterTable('locations', (table) => {
      table.boolean('default_location').notNullable().defaultTo(false);
    });
  }
}
