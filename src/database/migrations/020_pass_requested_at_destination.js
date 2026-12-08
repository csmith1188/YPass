export async function up(knex) {
  await knex.schema.alterTable('passes', (table) => {
    table.boolean('requested_at_destination').notNullable().defaultTo(false);
  });
}

export async function down(knex) {
  await knex.schema.alterTable('passes', (table) => {
    table.dropColumn('requested_at_destination');
  });
}
