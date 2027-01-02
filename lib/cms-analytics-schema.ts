import type { CmsDatabase } from "@/lib/cms-db";

export async function migrateCmsAnalyticsEventTypes(database: CmsDatabase): Promise<void> {
  await database.exec(`
    ALTER TABLE cms_analytics_events
    DROP CONSTRAINT IF EXISTS cms_analytics_events_event_type_check,
    ADD CONSTRAINT cms_analytics_events_event_type_check
    CHECK (event_type IN (
      'page_view',
      'appointment_submit',
      'phone_click',
      'whatsapp_click',
      'unique_visitor'
    ));
  `);
}
