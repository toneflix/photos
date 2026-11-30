import { Migration, SchemaBuilder } from 'arkormx'

export default class AddAiLabelsToPhotosTableMigration extends Migration {
  public async up(schema: SchemaBuilder): Promise<void> {
    schema.alterTable('photos', (table) => {
      table.boolean('aiGenerated').default(false).map('ai_generated')
      table.string('aiSignal').nullable().map('ai_signal')
      table.index(['aiGenerated'])
    })
  }

  public async down(schema: SchemaBuilder): Promise<void> {
    schema.alterTable('photos', (table) => {
      table.dropColumn('aiGenerated')
      table.dropColumn('aiSignal')
    })
  }
}
